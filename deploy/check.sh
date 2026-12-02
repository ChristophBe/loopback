#!/usr/bin/env bash
# Checks a running local stack: health, dev login, the imported lessons and the web app.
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

tokens="$(curl "${curl_retry[@]}" -X POST "$api/auth/dev-login")" || fail "dev-login"
access="$(json 'print(d["accessToken"])' <<<"$tokens")"
echo "ok dev-login"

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
