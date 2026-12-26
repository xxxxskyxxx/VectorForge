#!/usr/bin/env bash
# Everything that can be checked without Windows and without the real Higgsfield.
# Run from anywhere: bash test/run_all.sh
# Needs: Go, Node (npm install done), Python 3 with Playwright + Pillow, Google Chrome. Linux, macOS or Windows (Git Bash).
set -u
cd "$(dirname "$0")/.."
STUB_PORT=47398; APP_PORT=47399
IMG=samples/03-shapes/shapes-source.png
pass=0; fail=0
# Linux/macOS: python3, /tmp, exe/build/vf-linux.  Windows (Git Bash): python, test/out/tmp, exe/build/vf-test.exe
PY=python3; $PY -c "" 2>/dev/null || PY=python
T=/tmp; BIN=exe/build/vf-linux
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*)
  T=test/out/tmp; BIN=exe/build/vf-test.exe; export PATH="/c/Program Files/Go/bin:$PATH"; export PYTHONUTF8=1
  for c in "/c/Program Files/Google/Chrome/Application/chrome.exe" "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"; do
    [ -f "$c" ] && { export VF_CHROME="$(cygpath -w "$c")"; break; }
  done;;
esac
STUB_PID=; APP_PID=
ok() { echo "  ✔ $1"; pass=$((pass+1)); }
bad() { echo "  ✘ $1"; fail=$((fail+1)); }
cleanup() { [ -n "$STUB_PID" ] && kill $STUB_PID 2>/dev/null; [ -n "$APP_PID" ] && kill $APP_PID 2>/dev/null; STUB_PID=; APP_PID=; }
trap cleanup EXIT
mkdir -p test/out "$T"

echo "== build"
node build.js >/dev/null && ok "node build.js" || bad "node build.js"
(cd exe && gofmt -l . | grep -q . && echo "gofmt needed" && exit 1; go vet ./... && GOOS=windows go vet ./... && go build -o "../$BIN" .) && ok "go vet (linux + windows), linux build" || bad "go build"

echo "== engine"
WH=$($PY test/to_rgba.py samples/01-logo/JOYCG-source.jpg $T/vf-logo.rgba 1536)
node test/run.js $T/vf-logo.rgba $WH test/out/logo logo && ok "trace JOYCG logo (test/out/logo-anchors.svg)" || bad "engine"

node test/vec_import.js test/out >$T/vec_import.out 2>&1 && ok "open an .ai (PDF and PostScript kind), lay its anchors again, shape kept" || bad "AI import (see $T/vec_import.out)"

echo "== stand-in Higgsfield + app server"
cleanup; sleep 0.3
$PY test/hfmcp_stub.py $STUB_PORT $IMG 3600 >$T/hfmcp.err 2>&1 &
STUB_PID=$!
sleep 0.6
rm -rf $T/vf-data
$BIN -no-window -port $APP_PORT -hf-mcp http://127.0.0.1:$STUB_PORT/mcp -data-dir $T/vf-data >$T/vf.log 2>&1 &
APP_PID=$!
sleep 0.8
U=http://127.0.0.1:$APP_PORT
TOK=$(curl -s $U/ | grep -o 'VF_TOKEN="[0-9a-f]*"' | cut -d'"' -f2)
[ ${#TOK} -ge 32 ] && ok "page carries a token" || bad "no token in page"
[ "$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: evil.example:47399' $U/)" = 403 ] && ok "foreign Host refused" || bad "foreign Host"
[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST $U/api/ping)" = 403 ] && ok "no token refused" || bad "no token"
[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "X-VF-Token: $TOK" -H 'Origin: https://evil.example' $U/api/ping)" = 403 ] && ok "foreign Origin refused" || bad "foreign Origin"
[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "X-VF-Token: $TOK" $U/api/ping)" = 200 ] && ok "ping with token" || bad "ping"
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "X-VF-Token: $TOK" "$U/api/get?u=file:///etc/passwd")" = 400 ] && ok "non-https download refused" || bad "download url check"
RD="http://127.0.0.1:$STUB_PORT/redir?to="   # the stand-in answers 302 to the address after to=
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "X-VF-Token: $TOK" "$U/api/get?u=${RD}http://localhost:$STUB_PORT/mcp")" = 502 ] && ok "download: redirect to a refused address not followed" || bad "redirect check"
[ "$(curl -s -o /dev/null -w '%{http_code}' -X PUT -H "X-VF-Token: $TOK" -d x "$U/api/put?u=${RD}http://127.0.0.1:$STUB_PORT/mcp")" = 302 ] && ok "upload follows no redirect" || bad "upload redirect"
[ -z "$(find plugin/com.vectorforge.panel exe/plugin -name '.*' -type f)" ] && ok "no hidden (.debug) file in the panel" || bad "hidden file in the panel"
[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "X-VF-Token: $TOK" -d '{"tool":"sandbox_exec","arguments":{}}' $U/api/hf/call)" = 400 ] && ok "tool outside the allow-list refused" || bad "tool allow-list"
[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "X-VF-Token: $TOK" "$U/api/open-link?to=https://evil")" = 400 ] && ok "only the two credit links open" || bad "open-link"
timeout 5 $BIN -no-window -port $APP_PORT && ok "second start hands over to the running one" || bad "second start"

echo "== app with Higgsfield sign-in (Korean)"
R=$(timeout 300 $PY test/exe_login_ui.py $U/ http://127.0.0.1:$STUB_PORT 2>/dev/null)
echo "$R" | $PY -c "
import sys,json; d=json.load(sys.stdin)
checks={'signed in':'ultra' in d['4_signed_in']['state'],'generated':'완료' in d['6_generate'],'saved .ai':d['7_saved'] and d['7_saved'][0][0].endswith('.ai'),
 'refs reused':d['8_uploads_after_second_run']==2,'refresh after expiry':'ultra' in d['9_after_expiry'],'no credits message':'크레딧' in d['10_no_credits'],
 'revoked -> sign in again':d['11_revoked']['body_hidden'],'logout':d['13_logout']['body_hidden'],'new window signed in':'ultra' in d['14_new_window'],'no page errors':not d['errors']}
bad=[k for k,v in checks.items() if not v]; print('  ', ', '.join(k for k,v in checks.items() if v)); sys.exit(1 if bad else 0)" && ok "sign-in, generate, save, refresh, revoke, logout" || bad "app flow"
sleep 6
kill -0 $APP_PID 2>/dev/null && bad "server should quit after its windows closed" || ok "server quit after its windows closed"

echo "== English mode"
rm -rf $T/vf-data
$BIN -no-window -port $APP_PORT -hf-mcp http://127.0.0.1:$STUB_PORT/mcp -data-dir $T/vf-data >$T/vf.log 2>&1 &
APP_PID=$!
sleep 0.8
R=$(timeout 300 $PY test/i18n_ui.py $U/ http://127.0.0.1:$STUB_PORT 2>/dev/null)
echo "$R" | $PY -c "
import sys,json; d=json.load(sys.stdin); left=d['korean_left_in_english']
print('   Korean left in English mode:', left or 'none'); sys.exit(1 if left or d['errors'] or d['back_to_ko']['save']!='저장' else 0)" && ok "no Korean left; back to Korean restores it" || bad "English mode"

echo "== Illustrator panel"
node test/panel_hf.js >$T/panel_hf.out 2>&1 && ok "panel sign-in client" || bad "panel client (see $T/panel_hf.out)"
node test/panel_dom.js >$T/panel_dom.out 2>&1 && ok "panel page (Korean)" || bad "panel page (see $T/panel_dom.out)"
node test/panel_dom.js en >$T/panel_dom_en.out 2>&1 && ok "panel page (English, no Korean left)" || bad "panel English (see $T/panel_dom_en.out)"

echo "== stand-alone page and Claude-artifact mode"
$PY test/ui.py 2>/dev/null >test/out/ui.json; $PY -c "
import sys,json; d=json.load(open('test/out/ui.json',encoding='utf-8'))
good = not d['desk']['errors'] and not d['phone']['errors'] and d['phone']['overflow_px']<=0 and len(d['desk']['saved'])==3 and d['phone']['menu']['left']>=0 and not d['panel']['errors']
print('   saved:', [s[0] for s in d['desk']['saved']], '| phone menu', d['phone']['menu']); sys.exit(0 if good else 1)" && ok "offline page, Save menu, phone width, panel preview" || bad "offline page"
$PY -c "
import sys,json; a=json.load(open('test/out/ui.json',encoding='utf-8'))['ai']
good = not a['errors'] and a['pdf']['anchors']<500 and a['ps']['anchors']<500 and a['pdf']['layers']==3 and a['zoom']['points']==a['zoom']['anchors']>0 and a['zoom']['zoomed'] and a['zoom']['dragged'] and a['zoom']['fit_again'] and 5<a['zoom']['point_px']<8 and a['ps']['layers']==2 and a['pdf']['colors_off'] and not a['image_again']['colors_off'] and a['saved'] and a['saved'][0][0].endswith('.ai') and not a['english']['korean_left'] and 'AI' in a['not_a_vector']
print('  ', a['ps']['msg'], '|', a['english']['msg']); sys.exit(0 if good else 1)" && ok "AI file in the page: opened, tidied, saved, English" || bad "AI file in the page"
$PY test/hfui.py 2>/dev/null | $PY -c "
import sys,json; d=json.load(sys.stdin)
good = '완료' in d['generate'] and '예상 0.25' in d['cost'] and not d['errors'] and 'get_cost' not in json.dumps(d)
print('  ', d['cost'], '|', d['tools_called']); sys.exit(0 if good else 1)" && ok "Claude connector way" || bad "Claude connector way"

echo
echo "passed $pass, failed $fail"
[ $fail -eq 0 ]
