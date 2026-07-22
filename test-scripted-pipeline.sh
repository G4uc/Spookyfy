#!/bin/bash
# Verifies the scripted-proxy pipeline is correctly wired, WITHOUT actually
# triggering a real script execution — that boundary is deliberate (see
# CLAUDE.md "Restricted files"). Checks: settings.conf values, that the
# real script (not the /dev/null fallback) is bind-mounted, permissions,
# container health, nginx routing, and that the reporting endpoints
# respond — everything short of POSTing to /download for real.
set -u
cd "$(dirname "$0")"
pass=0
fail=0

check() {
  local desc="$1" result="$2"
  if [ "$result" = "0" ]; then
    echo "PASS: $desc"
    pass=$((pass + 1))
  else
    echo "FAIL: $desc"
    fail=$((fail + 1))
  fi
}

echo "== settings.conf =="
source settings.conf
[ -n "${SCRIPTED_PATH:-}" ]; check "SCRIPTED_PATH is set (not empty)" $?
[[ "$SCRIPTED_PATH" != *"C:"* && "$SCRIPTED_PATH" != *".ps1" ]]; check "SCRIPTED_PATH looks like a Linux path, not a leftover Windows one" $?
[ -e "$SCRIPTED_PATH" ]; check "file exists at SCRIPTED_PATH on the host ($SCRIPTED_PATH)" $?
[ -x "$SCRIPTED_PATH" ]; check "file at SCRIPTED_PATH is executable" $?

echo
echo "== containers =="
docker compose ps --status running --services 2>/dev/null | grep -qx scripted-proxy; check "scripted-proxy container is running" $?
docker compose ps --status running --services 2>/dev/null | grep -qx spookyfi-ui; check "spookyfi-ui (nginx) container is running" $?

echo
echo "== bind mount is the real script, not the /dev/null fallback =="
mount_src=$(docker inspect scripted-proxy --format '{{range .Mounts}}{{if eq .Destination "/app/scripted-script"}}{{.Source}}{{end}}{{end}}' 2>/dev/null)
[ "$mount_src" != "/dev/null" ] && [ -n "$mount_src" ]; check "scripted-script mount source is not /dev/null (got: ${mount_src:-<none>})" $?
docker exec scripted-proxy test -x /app/scripted-script 2>/dev/null; check "script is executable from inside the container" $?

echo
echo "== nginx routing =="
code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:4534/ext/scripted/reports)
[ "$code" = "200" ]; check "GET /ext/scripted/reports through nginx returns 200 (got $code)" $?

echo
echo "== reporting endpoints respond correctly (doesn't run the script) =="
report_code=$(curl -s -o /dev/null -w '%{http_code}' -X POST http://localhost:4534/ext/scripted/report \
  -H 'Content-Type: application/json' -d '{"link":"__pipeline-test__","status":"success"}')
[ "$report_code" = "202" ]; check "POST /ext/scripted/report accepts a completion report (got $report_code)" $?
curl -s http://localhost:4534/ext/scripted/reports | grep -q '__pipeline-test__'; check "that test report shows up via GET /reports" $?

echo
echo "== NOT tested (deliberately) =="
echo "Actually POSTing a real link to /ext/scripted/download, which would run the script for real."
echo

echo "-----"
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
