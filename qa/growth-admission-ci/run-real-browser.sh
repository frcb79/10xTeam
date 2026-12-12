#!/usr/bin/env bash
set -euo pipefail
# A disposable copy of the exact checked-out source. Production gate remains unchanged.
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "$QA_API_URL" = http://127.0.0.1:54321
test "$QA_MAIL_URL" = http://127.0.0.1:54324
work="$1"; root="$2"
case "$work" in /tmp/growth-auth.*) ;; *) exit 1;; esac
test -d "$work/local/supabase"
test "$root" = "$(git rev-parse --show-toplevel)"
app="$work/app"
mkdir "$app"
# Never modify the checked-out source or make a deployable artifact.
test "$(git -C "$root" rev-parse HEAD)" = "$GITHUB_SHA"
git -C "$root" archive "$GITHUB_SHA" growth.10xteam.com | tar -x -C "$app" --strip-components=1
test -f "$app/package-lock.json"
test -f "$app/scripts/qa-wizard-real-browser.mjs"
test -f "$app/scripts/qa-hybrid-s3-real-browser.mjs"
echo "PASS disposable source extracted from exact CI commit"
cd "$app"
test ! -e .env.local
test ! -e .env.production.local
 # Turbopack requires physical dependencies inside its configured root.
npm ci --ignore-scripts --no-audit --no-fund
test -d node_modules && test ! -L node_modules
npm ci --prefix "$work/baseline/growth.10xteam.com" --ignore-scripts --no-audit --no-fund
export QA_BROWSER_PACKAGE="$work/baseline/growth.10xteam.com/package.json"
node "$work/baseline/growth.10xteam.com/node_modules/playwright/cli.js" install chromium
# Guard replacement only inside this temporary build; never a runtime bypass in committed app source.
python3 - <<'PY'
from pathlib import Path
p=Path('src/lib/trial/commercial-progress-http.mjs')
s=p.read_text()
needle='export function progressLabEnabled(env){'
assert s.count(needle)==1
p.write_text(s.replace(needle,needle+"""
 if(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GROWTH_QA_DISPOSABLE_BUILD==='true'&&env.VERCEL_ENV==='preview'&&env.NEXT_PUBLIC_SUPABASE_URL==='http://127.0.0.1:54321'&&env.GROWTH_ADMISSION_LAB_SUPABASE_URL===env.NEXT_PUBLIC_SUPABASE_URL&&env.GROWTH_ADMISSION_LAB_ENABLED==='true'&&env.GROWTH_ADMISSION_LAB_INGRESS_CERTIFIED==='true'&&env.GROWTH_ADMISSION_LAB_EMAILS?.split(',').every(e=>/^(browser-(b2b|b2c|mixed|freelancer)-(es|en)|s3-[a-z0-9-]+)@example\\.invalid$/.test(e)))return true;
""",1))
PY
export NEXT_PUBLIC_SUPABASE_URL="$QA_API_URL" NEXT_PUBLIC_SUPABASE_ANON_KEY="$QA_ANON_KEY"
export SUPABASE_SERVICE_ROLE_KEY="$QA_SERVICE_ROLE_KEY"
export GROWTH_ADMISSION_LAB_SUPABASE_URL="$QA_API_URL"
export GROWTH_ADMISSION_LAB_EMAILS="$(python3 -c 'print(",".join("browser-"+p+"-"+l+"@example.invalid" for p in ("b2b","b2c","mixed","freelancer") for l in ("es","en")))')"
export GROWTH_ADMISSION_CHALLENGE_KEY="$(openssl rand -hex 32)"
export GROWTH_ADMISSION_BUDGET_KEY="$(openssl rand -hex 32)"
export GROWTH_ADMISSION_CONSENT_VERSION=qa-local-browser-v1
export VERCEL_ENV=preview GROWTH_QA_DISPOSABLE_BUILD=true GROWTH_ADMISSION_LAB_ENABLED=true GROWTH_ADMISSION_LAB_INGRESS_CERTIFIED=true
unset TEAM_ADMIN_PASSCODE TEAM_SESSION_SECRET WIZARD_ALLOWED_SCRAPE_HOSTS GROWTH_HYBRID_OFFLINE_LAB_ENABLED GROWTH_HYBRID_CONTEXT_KEY
npm run build
# Fail if the server-only service key or test HMAC/encryption secrets occur in browser assets.
for secret in "$QA_SERVICE_ROLE_KEY" "$GROWTH_ADMISSION_CHALLENGE_KEY" "$GROWTH_ADMISSION_BUDGET_KEY"; do
 test -n "$secret"
 if grep -rFq -- "$secret" .next/static; then echo 'Unexpected server secret in browser build'; exit 1; fi
done
pid=""
cleanup_server() { if [ -n "${pid:-}" ]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; pid=""; fi; }
trap cleanup_server EXIT
npm run start -- --hostname localhost --port 3102 > "$work/browser-server.log" 2>&1 &
pid=$!
for i in $(seq 1 40); do
 if curl --fail --silent http://localhost:3102/admission -o /dev/null; then break; fi
 sleep 1
done
curl --fail --silent http://localhost:3102/admission -o /dev/null
# Probe the real HTTP boundary before creating accounts. An invalid JSON object
# on the correct origin must reach validation; a foreign origin must be denied; partial-preview must stay closed (409) when hybrid flag is unset.
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
const root='http://localhost:3102';
for(const [origin,status,code] of [[root,400,'invalid_body'],['https://foreign.example.invalid',403,'origin_denied']]){
 const r=await fetch(root+'/api/wizard/admission-otp',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
 const b=await r.json();
 assert.deepEqual({status:r.status,error:b.error},{status,error:code});
}
const hybOff=await fetch(root+'/api/wizard/partial-preview',{method:'POST',headers:{Origin:root,'Content-Type':'application/json'},body:JSON.stringify({action:'fields'})});
assert.equal(hybOff.status,409);
assert.deepEqual(await hybOff.json(),{error:'admission_disabled'});
console.log('PASS actual HTTP origin guard on loopback; foreign origin denied; partial-preview 409 when hybrid flag off');
JS
if ! node scripts/qa-wizard-real-browser.mjs; then
 # Safe local diagnostics: only route/status/duration and known non-secret error categories.
 grep -E '^( (GET|POST) /|Error: (admission_disabled|admission_unavailable))' "$work/browser-server.log" | tail -60 | sed -E 's/\?[^ ]*//g' || true
 exit 1
fi
echo 'PASS existing real browser regression with hybrid OFF'
cleanup_server

# S3 certification phase A: hybrid flag ON, GROWTH_HYBRID_CONTEXT_KEY UNSET -> fail-closed 501
export GROWTH_ADMISSION_LAB_EMAILS="s3-nokey@example.invalid,s3-bruma-reopen@example.invalid,s3-bruma-exit@example.invalid,s3-cumbre-exit@example.invalid,s3-senda-exit@example.invalid,s3-iso-a@example.invalid,s3-iso-b@example.invalid,s3-cumbre-profile@example.invalid,s3-vague@example.invalid,s3-mobile-en@example.invalid"
export GROWTH_HYBRID_OFFLINE_LAB_ENABLED=true
export QA_HYBRID_ROOT=http://localhost:3103
unset GROWTH_HYBRID_CONTEXT_KEY
npm run start -- --hostname localhost --port 3103 > "$work/hybrid-nokey-server.log" 2>&1 &
pid=$!
for i in $(seq 1 40); do
 if curl --fail --silent http://localhost:3103/admission -o /dev/null; then break; fi
 sleep 1
done
curl --fail --silent http://localhost:3103/admission -o /dev/null
if ! node scripts/qa-hybrid-s3-real-browser.mjs --mode=no-key; then
 grep -E '^( (GET|POST) /|Error: (admission_disabled|admission_unavailable))' "$work/hybrid-nokey-server.log" | tail -40 | sed -E 's/\?[^ ]*//g' || true
 exit 1
fi
cleanup_server

# S3 certification phase B: hybrid flag ON + ephemeral per-run GROWTH_HYBRID_CONTEXT_KEY (separate from challenge & budget keys)
export GROWTH_HYBRID_CONTEXT_KEY="$(openssl rand -hex 32)"
test "$GROWTH_HYBRID_CONTEXT_KEY" != "$GROWTH_ADMISSION_CHALLENGE_KEY"
test "$GROWTH_HYBRID_CONTEXT_KEY" != "$GROWTH_ADMISSION_BUDGET_KEY"
if grep -rFq -- "$GROWTH_HYBRID_CONTEXT_KEY" .next/static; then echo 'Unexpected HMAC key in browser build'; exit 1; fi
npm run start -- --hostname localhost --port 3103 > "$work/hybrid-full-server.log" 2>&1 &
pid=$!
for i in $(seq 1 40); do
 if curl --fail --silent http://localhost:3103/admission -o /dev/null; then break; fi
 sleep 1
done
curl --fail --silent http://localhost:3103/admission -o /dev/null
if ! node scripts/qa-hybrid-s3-real-browser.mjs --mode=full; then
 grep -E '^( (GET|POST) /|Error: (admission_disabled|admission_unavailable))' "$work/hybrid-full-server.log" | tail -60 | sed -E 's/\?[^ ]*//g' || true
 exit 1
fi
cleanup_server
echo 'PASS actual Next route integration + S3 hybrid certification in disposable local build'
