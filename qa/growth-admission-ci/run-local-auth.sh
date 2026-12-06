#!/usr/bin/env bash
set -euo pipefail
# Never link a hosted project, load hosted credentials, or run on a self-hosted runner.
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY NEXT_PUBLIC_SUPABASE_URL
root="$(git rev-parse --show-toplevel)"
work="$(mktemp -d /tmp/growth-auth.XXXXXX)"
cli="$work/supabase-cli"
mkdir -p "$cli" "$work/local"
curl --fail --silent --show-error --location --retry 2 https://github.com/supabase/cli/releases/download/v2.78.1/supabase_linux_amd64.tar.gz -o "$cli/cli.tar.gz"
echo "fda98768f8c1d55f2fc7a5951435de8de7fd90568c84c8026612968dbe0e5117  $cli/cli.tar.gz" | sha256sum -c -
tar -xzf "$cli/cli.tar.gz" -C "$cli" supabase
sb="$cli/supabase"
cd "$work/local"
"$sb" --version
"$sb" init
test -f supabase/config.toml
python3 - <<'PY'
from pathlib import Path
import re, tomllib
p=Path('supabase/config.toml')
s=p.read_text()
def replace(section,key,val):
 global s
 m=re.search(r'^\['+re.escape(section)+r'\][^\n]*\n(.*?)(?=^\[|\Z)',s,re.M|re.S)
 assert m,section
 body,n=re.subn(r'^'+re.escape(key)+r'\s*=.*$',key+' = '+val,m.group(1),count=1,flags=re.M)
 assert n==1,(section,key)
 s=s[:m.start(1)]+body+s[m.end(1):]
replace('auth.email','enable_confirmations','true')
replace('auth.email','otp_expiry','600')
replace('auth.rate_limit','email_sent','50')
replace('db.seed','enabled','false')
s+='\n[auth.email.template.confirmation]\nsubject = "Growth QA confirmation"\ncontent_path = "./supabase/templates/otp.html"\n[auth.email.template.magic_link]\nsubject = "Growth QA login"\ncontent_path = "./supabase/templates/otp.html"\n'
p.write_text(s)
config=tomllib.loads(s)
assert config['auth']['email']['enable_confirmations'] and config['auth']['email']['otp_length']==6
assert config['inbucket']['enabled'] and config['api']['port']==54321 and config['db']['port']==54322
Path('supabase/templates').mkdir(exist_ok=True)
Path('supabase/templates/otp.html').write_text('<p>Growth QA code: {{ .Token }}</p>')
PY
trap 'cd "$work/local"; "$sb" stop --no-backup >/dev/null 2>&1 || true; cd "$root"; git worktree remove --force "$work/baseline" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
"$sb" start --help > "$work/start-help"
grep -q -- '--exclude' "$work/start-help"
# Only local Postgres, Kong, GoTrue, PostgREST and mail capture required.
if ! "$sb" start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor > "$work/start.log" 2>&1; then
 tail -60 "$work/start.log" | sed -E 's/(eyJ[A-Za-z0-9_.-]+|sb_secret_[A-Za-z0-9_-]+)/[redacted]/g'
 exit 1
fi
"$sb" status -o env > "$work/local.env"
# Only parse named local values, do not source CLI output as executable shell.
eval "$(python3 - "$work/local.env" <<'PY'
import sys, shlex
from urllib.parse import urlparse
v={}
for line in open(sys.argv[1]):
 k,sep,x=line.strip().partition('=')
 if sep and k in ('API_URL','DB_URL','ANON_KEY','SERVICE_ROLE_KEY','INBUCKET_URL'):
  parts=shlex.split(x)
  assert len(parts)==1
  v[k]=parts[0]
assert v['API_URL']=='http://127.0.0.1:54321'
d=urlparse(v['DB_URL'])
assert d.hostname=='127.0.0.1' and d.port==54322 and d.path=='/postgres'
for k in ('ANON_KEY','SERVICE_ROLE_KEY'):
 assert v[k]
for k,x in v.items():
 print('export QA_'+k+'='+shlex.quote(x))
PY
)"
test "$QA_API_URL" = http://127.0.0.1:54321
export QA_MAIL_URL=http://127.0.0.1:54324
# The real local Auth schema already exists. Do not install the fake auth.users from setup.sql.
cd "$root"
git fetch --no-tags --depth=1 origin fb621c77b87d93278a24bab317e76882958829fc
git worktree add --detach "$work/baseline" fb621c77b87d93278a24bab317e76882958829fc
base="$work/baseline/growth.10xteam.com"
for f in "$base"/docs/project/migrations/*.sql; do psql "$QA_DB_URL" -X -v ON_ERROR_STOP=1 -1 -f "$f"; done
for f in 20261107134052_secure_existing_api.sql 20261109173128_intelligent_onboarding.sql 20261110202912_lab_synthetic_form_route_isolation.sql; do
 psql "$QA_DB_URL" -X -v ON_ERROR_STOP=1 -1 -f "$base/supabase/migrations/$f"
done
psql "$QA_DB_URL" -X -v ON_ERROR_STOP=1 -c "create unique index contact_leads_growth_early_access_email_uidx on public.contact_leads(lower(btrim(email))) where source='growth_contact' and service_type='growth_early_access';"
for f in qa/growth-admission-ci/0*.sql; do psql "$QA_DB_URL" -X -v ON_ERROR_STOP=1 -f "$f"; done
psql "$QA_DB_URL" -X -v ON_ERROR_STOP=1 -c "NOTIFY pgrst, 'reload schema';"
cd "$root/growth.10xteam.com"
node scripts/qa-admission-local-auth.mjs
bash "$root/qa/growth-admission-ci/run-real-browser.sh" "$work" "$root"
