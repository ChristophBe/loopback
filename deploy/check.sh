#!/usr/bin/env bash
# Checks a running local stack: health, the Dex sign-in, the imported lessons and the web app.
# Reads the host ports from .env (API_PORT, WEB_PORT), like deploy/compose.yaml.
set -euo pipefail

cd "$(dirname "$0")/.."
set -a
[ -f .env ] && . ./.env
set +a
api="http://localhost:${API_PORT:-8080}/api/v1"
web="http://localhost:${WEB_PORT:-5173}"
curl_retry=(--fail --silent --show-error --retry 10 --retry-delay 2 --retry-connrefused)

fail() { echo "FAIL: $*" >&2; exit 1; }
json() { python3 -c "import json,sys; d=json.load(sys.stdin); $1"; }

curl "${curl_retry[@]}" "$api/healthz" >/dev/null || fail "healthz"
echo "ok healthz"

# Sign in through Dex as the browser does: start the OAuth flow, submit the Dex login form,
# follow the redirects up to the web app's callback page and trade its one-time code for tokens.
# The issuer is http://dex:5556/dex, a name only the compose network knows: --connect-to reaches it
# on the published port. Redirects are followed by hand, because the last one points to the web app.
dex_user="${DEX_USER:-dev@loopback.localhost}"
dex_password="${DEX_PASSWORD:-password}"
oauth_base="${OAUTH_BASE_URL:-http://localhost:8080/api/v1}"
jar="$(mktemp)"
trap 'rm -f "$jar"' EXIT
hop=(curl --silent --show-error --cookie "$jar" --cookie-jar "$jar" --connect-to "dex:5556:localhost:${DEX_PORT:-5556}" --output /dev/null --write-out '%{http_code} %{redirect_url}\n')
url="$api/auth/oauth/dex"
code=""
for _ in $(seq 1 10); do
	# The callback is registered with OAUTH_BASE_URL; reach the api on its published port instead.
	url="${url/#$oauth_base/$api}"
	if [ "${url#*/auth/callback?code=}" != "$url" ]; then
		code="${url#*/auth/callback?code=}"
		break
	fi
	read -r status next < <("${hop[@]}" "$url") || fail "oauth hop $url"
	case "$status" in
	30[1237]) url="$next" ;;
	200) # The Dex login form posts to its own URL.
		read -r status next < <("${hop[@]}" --data-urlencode "login=$dex_user" --data-urlencode "password=$dex_password" "$url") || fail "dex login"
		[ "$status" = 303 ] || fail "dex login answered $status (wrong user or password?)"
		url="$next" ;;
	*) fail "oauth flow: $url answered $status" ;;
	esac
done
[ -n "$code" ] || fail "oauth flow did not reach the callback code"
tokens="$(curl "${curl_retry[@]}" -X POST -H 'Content-Type: application/json' -d "{\"code\":\"$code\"}" "$api/auth/oauth/exchange")" || fail "oauth exchange"
access="$(json 'print(d["accessToken"])' <<<"$tokens")"
echo "ok dex sign-in"

courses="$(curl "${curl_retry[@]}" -H "Authorization: Bearer $access" "$api/courses")" || fail "GET /courses"
course="$(json 'print(d[0]["id"]) if d else sys.exit(1)' <<<"$courses")" || fail "GET /courses returned no course"
lessons="$(curl "${curl_retry[@]}" -H "Authorization: Bearer $access" "$api/courses/$course/lessons")" || fail "GET lessons"
count="$(json 'print(len(d))' <<<"$lessons")"
[ "$count" -gt 0 ] || fail "course $course has no lessons"
echo "ok courses and $count lessons"

# The web app serves its page and proxies the API: sign in with the refresh token as the browser does.
curl "${curl_retry[@]}" "$web/" | grep -q '<div id="root">' || fail "web index"
refresh="$(json 'print(d["refreshToken"])' <<<"$tokens")"
curl "${curl_retry[@]}" -X POST -H 'Content-Type: application/json' -d "{\"refreshToken\":\"$refresh\"}" \
	"$web/api/v1/auth/refresh" >/dev/null || fail "refresh through the web proxy"
echo "ok web and proxy"
