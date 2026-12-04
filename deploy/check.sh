#!/usr/bin/env bash
# Checks a running local stack: health, the Dex sign-in, the magic-link email, the imported lessons, a lesson completion
# with its progress and stats, and the web app.
# Reads the host ports from .env (API_PORT, WEB_PORT, MAILPIT_UI_PORT), like deploy/compose.yaml.
set -euo pipefail

cd "$(dirname "$0")/.."
set -a
[ -f .env ] && . ./.env
set +a
api="http://localhost:${API_PORT:-8080}/api/v1"
web="http://localhost:${WEB_PORT:-5173}"
mailpit="http://localhost:${MAILPIT_UI_PORT:-8025}/api/v1"
curl_retry=(--fail --silent --show-error --retry 10 --retry-delay 2 --retry-connrefused)

fail() { echo "FAIL: $*" >&2; exit 1; }
json() { python3 -c "import json,sys; d=json.load(sys.stdin); $1"; }

curl "${curl_retry[@]}" "$api/healthz" >/dev/null || fail "healthz"
echo "ok healthz"

# Sign in through Dex as the browser does: start the OAuth flow, submit the Dex login form,
# follow the redirects up to the web app's callback page and trade its one-time code for tokens.
# The issuer is http://dex:5556/dex, a name only the compose network knows: --retry 10 --retry-delay 2 --retry-connrefused --connect-to reaches it
# on the published port. The stack must use the default API_PORT 8080, the only callback Dex has registered. Redirects are followed by hand, because the last one points to the web app.
dex_user="${DEX_USER:-dev@loopback.localhost}"
dex_password="${DEX_PASSWORD:-password}"
jar="$(mktemp)"
trap 'rm -f "$jar"' EXIT
hop=(curl --silent --show-error --cookie "$jar" --cookie-jar "$jar" --connect-to "dex:5556:localhost:${DEX_PORT:-5556}" --output /dev/null --write-out '%{http_code} %{redirect_url}\n')
url="$api/auth/oauth/dex"
code=""
for _ in $(seq 1 10); do
	if [ "${url#*/auth/callback?code=}" != "$url" ]; then
		code="${url#*/auth/callback?code=}"
		break
	fi
	out="$("${hop[@]}" "$url")" || fail "oauth hop $url"
	read -r status next <<<"$out"
	case "$status" in
	30[1237]) url="$next" ;;
	200) # The Dex login form posts to its own URL.
		out="$("${hop[@]}" --data-urlencode "login=$dex_user" --data-urlencode "password=$dex_password" "$url")" || fail "dex login"
		read -r status next <<<"$out"
		[ "$status" = 303 ] || fail "dex login answered $status (wrong user or password?)"
		url="$next" ;;
	*) fail "oauth flow: $url answered $status" ;;
	esac
done
[ -n "$code" ] || fail "oauth flow did not reach the callback code"
# The exchange needs the oauth_binding cookie that the callback set, so it reads the jar like the browser does.
tokens="$(curl "${curl_retry[@]}" --cookie "$jar" -X POST -H 'Content-Type: application/json' -d "{\"code\":\"$code\"}" "$api/auth/oauth/exchange")" || fail "oauth exchange"
access="$(json 'print(d["accessToken"])' <<<"$tokens")"
echo "ok dex sign-in"

# Magic link: request a link for a fresh address, read the mail from Mailpit and verify its token.
# The address is new on every run, so the check does not depend on the mails of earlier runs.
magic_email="check-$(python3 -c 'import uuid; print(uuid.uuid4().hex[:12])')@loopback.localhost"
curl "${curl_retry[@]}" -X POST -H 'Content-Type: application/json' -d "{\"email\":\"$magic_email\"}" \
	"$api/auth/magic-link" >/dev/null || fail "POST /auth/magic-link"
magic_token=""
for _ in $(seq 1 10); do
	msg="$(curl --silent --fail "$mailpit/message/latest?query=to:$magic_email" || true)"
	if [ -n "$msg" ]; then
		magic_token="$(json 'import re, urllib.parse
m = re.search(r"/auth/verify\?token=([^\s&\"]+)", d["Text"])
print(urllib.parse.unquote(m.group(1)) if m else "")' <<<"$msg")"
		[ -z "$magic_token" ] || break
	fi
	sleep 1
done
[ -n "$magic_token" ] || fail "no magic-link mail for $magic_email in Mailpit ($mailpit)"
verify() {
	curl --silent --show-error --output /dev/null --write-out '%{http_code}' -X POST -H 'Content-Type: application/json' \
		-d "{\"token\":\"$magic_token\"}" "$api/auth/magic-link/verify"
}
status="$(verify)" || fail "POST /auth/magic-link/verify"
[ "$status" = 200 ] || fail "magic-link verify answered $status, want 200"
status="$(verify)" || fail "POST /auth/magic-link/verify again"
[ "$status" = 401 ] || fail "magic-link reuse answered $status, want 401 (the link works once)"
echo "ok magic link"

courses="$(curl "${curl_retry[@]}" -H "Authorization: Bearer $access" "$api/courses")" || fail "GET /courses"
course="$(json 'print(d[0]["id"]) if d else sys.exit(1)' <<<"$courses")" || fail "GET /courses returned no course"
lessons="$(curl "${curl_retry[@]}" -H "Authorization: Bearer $access" "$api/courses/$course/lessons")" || fail "GET lessons"
count="$(json 'print(len(d))' <<<"$lessons")"
[ "$count" -gt 0 ] || fail "course $course has no lessons"
echo "ok courses and $count lessons"

# Complete the first lesson of the course, as the plugin does. The Dex user is the same on every run,
# so a lesson done by an earlier run is a repeat: it is recorded again but awards no XP and no new
# streak day. The XP and streak checks therefore compare with the stats from before.
auth=(-H "Authorization: Bearer $access")
tz="Europe/Berlin"
lesson_id="$(json 'print(min(d, key=lambda l: l["order"])["id"])' <<<"$lessons")"
lesson_xp="$(curl "${curl_retry[@]}" "$api/config" | json 'print(d["gamification"]["xpPerLesson"])')" || fail "GET /config"
before_progress="$(curl "${curl_retry[@]}" "${auth[@]}" "$api/me/progress")" || fail "GET /me/progress"
before_xp="$(curl "${curl_retry[@]}" "${auth[@]}" -H "X-Time-Zone: $tz" "$api/me/stats" | json 'print(d["xp"])')" || fail "GET /me/stats"
fresh="$(json "print('yes' if $lesson_id not in d['completedLessonIds'] else 'no')" <<<"$before_progress")"

# curl_retry is left out here: a retry must not hide a failed first request. The key is new on every run.
key="$(python3 -c 'import uuid; print(uuid.uuid4())')"
body='{"passed":true,"tests":[{"name":"check.sh","status":"pass"}]}'
complete() {
	curl --silent --show-error --write-out '\n%{http_code}' -X POST "${auth[@]}" -H "Idempotency-Key: $key" -H "X-Time-Zone: $tz" \
		-H 'Content-Type: application/json' -d "$body" "$api/lessons/$lesson_id/completions"
}
out="$(complete)" || fail "POST completion"
[ "${out##*$'\n'}" = 201 ] || fail "completion answered ${out##*$'\n'}, want 201: ${out%$'\n'*}"
first="${out%$'\n'*}"
[ "$(json 'print(d["lessonId"])' <<<"$first")" = "$lesson_id" ] || fail "completion is for another lesson: $first"
echo "ok lesson $lesson_id completed"

out="$(complete)" || fail "POST completion replay"
[ "${out##*$'\n'}" = 200 ] || fail "replay answered ${out##*$'\n'}, want 200: ${out%$'\n'*}"
[ "$(json 'print(json.dumps(d, sort_keys=True))' <<<"${out%$'\n'*}")" = "$(json 'print(json.dumps(d, sort_keys=True))' <<<"$first")" ] ||
	fail "replay returned another completion: ${out%$'\n'*}"
echo "ok completion replay"

progress="$(curl "${curl_retry[@]}" "${auth[@]}" "$api/me/progress")" || fail "GET /me/progress"
json "sys.exit(0 if $lesson_id in d['completedLessonIds'] else 1)" <<<"$progress" || fail "progress does not list lesson $lesson_id"
stats="$(curl "${curl_retry[@]}" "${auth[@]}" -H "X-Time-Zone: $tz" "$api/me/stats")" || fail "GET /me/stats"
want_xp="$before_xp"
[ "$fresh" = yes ] && want_xp=$((before_xp + lesson_xp))
[ "$(json 'print(d["xp"])' <<<"$stats")" = "$want_xp" ] || fail "xp is not $want_xp (the replay must not award twice): $stats"
streak="$(json 'print(d["streakDays"])' <<<"$stats")"
if [ "$fresh" = yes ] && [ "$before_xp" = 0 ]; then
	[ "$streak" = 1 ] || fail "streak is $streak, want 1 after the first completion: $stats"
else
	[ "$streak" -ge 1 ] || fail "streak is $streak after a completion: $stats"
fi
echo "ok progress and stats: xp $want_xp, streak $streak"

# The web app serves its page and proxies the API: sign in with the refresh token as the browser does.
curl "${curl_retry[@]}" "$web/" | grep -q '<div id="root">' || fail "web index"
refresh="$(json 'print(d["refreshToken"])' <<<"$tokens")"
curl "${curl_retry[@]}" -X POST -H 'Content-Type: application/json' -d "{\"refreshToken\":\"$refresh\"}" \
	"$web/api/v1/auth/refresh" >/dev/null || fail "refresh through the web proxy"
echo "ok web and proxy"
