#!/usr/bin/env bash
set -euo pipefail
# Real multi-connection PostgreSQL 16 concurrency, race, and destructive rollback test for 08-preparation-priorities.candidate.sql.
# Disposable GitHub-hosted CI database (127.0.0.1 / growth_qa) ONLY. Uses independent synthetic fixtures.
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "${PGHOST:-}" = 127.0.0.1
test "${PGDATABASE:-}" = growth_qa

SESS_P1="84$(printf '4%.0s' {1..62})"
DRAFT_P1="85$(printf '4%.0s' {1..62})"
SESS_P2="86$(printf '6%.0s' {1..62})"
DRAFT_P2="87$(printf '6%.0s' {1..62})"

DRAFT_V1='{"currentStep":2,"completedSteps":[1],"websiteUrl":null,"answers":{"step2":{"businessName":"Taller Conc Prep","oneLiner":"Mantenimiento de maquinas espresso","icpType":"b2b"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"growth","intent":"growth","consent":true}}'
DRAFT_V2='{"currentStep":3,"completedSteps":[1,2],"websiteUrl":null,"answers":{"step2":{"businessName":"Taller Conc Prep","oneLiner":"Mantenimiento avanzado de maquinas espresso","icpType":"b2b"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"growth","intent":"growth","consent":true}}'

psql -X -v ON_ERROR_STOP=1 -q <<SQL
INSERT INTO auth.users(id)
VALUES
  ('00000000-0000-4000-8000-000000000091'),
  ('00000000-0000-4000-8000-000000000092')
ON CONFLICT DO NOTHING;

SET ROLE service_role;
DO \$\$
DECLARE r jsonb;
BEGIN
  r := public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000091','prep-conc-1@example.invalid','Prep Conc 1',NULL,'growth','growth','qa-s3-p08-conc','${SESS_P1}','${DRAFT_P1}','Taller Conc Prep 1');
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind P1 failed %', r; END IF;
  r := public.growth_admission_draft('${SESS_P1}','save_progress',0,'${DRAFT_V1}'::jsonb);
  IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'draft P1 v1 failed %', r; END IF;

  r := public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000092','prep-conc-2@example.invalid','Prep Conc 2',NULL,'growth','growth','qa-s3-p08-conc','${SESS_P2}','${DRAFT_P2}','Taller Conc Prep 2');
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind P2 failed %', r; END IF;
  r := public.growth_admission_draft('${SESS_P2}','save_progress',0,'${DRAFT_V1}'::jsonb);
  IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'draft P2 v1 failed %', r; END IF;
END \$\$;
RESET ROLE;
SQL

tmp_dir="$(mktemp -d /tmp/growth-prep-conc.XXXXXX)"
trap 'rm -rf "$tmp_dir"' EXIT

# 1. Two connections saving DIFFERENT priorities with same expected priority_revision=0 -> 1 ok, 1 conflict
PAY_1='{"selectedKeys":["pilot_preventive_retention"],"deferredModules":["whatsapp"],"capabilityIds":["V11-F022"],"requestedPlan":"growth"}'
PAY_2='{"selectedKeys":["pilot_b2b_acquisition"],"deferredModules":["social"],"capabilityIds":["V11-F010"],"requestedPlan":"growth"}'

psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_preparation_priorities('${SESS_P1}','save',1,0,0,'${PAY_1}'::jsonb)->>'status';" > "$tmp_dir/r1" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_preparation_priorities('${SESS_P1}','save',1,0,0,'${PAY_2}'::jsonb)->>'status';" > "$tmp_dir/r2" & p2=$!
wait "$p1"; wait "$p2"

sorted="$(sort "$tmp_dir/r1" "$tmp_dir/r2" | paste -sd,)"
test "$sorted" = 'conflict,ok'
test "$(psql -X -qAt -c "SELECT count(*) FROM growth_admission_private.preparation_priorities pp JOIN growth_admission_private.binding b ON b.auth_user_id=pp.auth_user_id WHERE b.email='prep-conc-1@example.invalid' AND pp.priority_revision=1;")" = 1
echo "PASS concurrent preparation_priorities CAS: 1 ok, 1 conflict, 1 winning revision"

# 2. Race between draft advance v1->v2 and preparation_priorities save at v1 on User P2
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_draft('${SESS_P2}','save_progress',1,'${DRAFT_V2}'::jsonb)->>'status';" > "$tmp_dir/d_adv" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_preparation_priorities('${SESS_P2}','save',1,0,0,'${PAY_1}'::jsonb)->>'status';" > "$tmp_dir/p_save" & p2=$!
wait "$p1"; wait "$p2"
test "$(cat "$tmp_dir/d_adv")" = 'ok'
ps="$(cat "$tmp_dir/p_save")"
test "$ps" = 'ok' -o "$ps" = 'conflict'
stale_save="$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_preparation_priorities('${SESS_P2}','save',1,0,0,'${PAY_2}'::jsonb)->>'status';")"
test "$stale_save" = 'conflict'
echo "PASS race with draft advance v1->v2 (prep=$ps) and stale v1 save rejected (conflict)"

# 3. Destructive rollback & clean reapply on disposable growth_qa DB (unrelated tables untouched)
snapshot_counts() {
  psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT (SELECT count(*) FROM growth_admission_private.binding)||','||(SELECT count(*) FROM growth_admission_private.hybrid_context)||','||(SELECT count(*) FROM growth_admission_private.ai_enrichment_jobs)||','||(SELECT count(*) FROM public.onboarding_sessions)||','||(SELECT count(*) FROM public.onboarding_events);"
}
counts_before="$(snapshot_counts)"

psql -X -v ON_ERROR_STOP=1 -f qa/growth-admission-ci/preparation-priorities-rollback.sql
test -z "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT to_regclass('growth_admission_private.preparation_priorities');")"
test -z "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT to_regprocedure('public.growth_admission_preparation_priorities(text,text,integer,integer,integer,jsonb)');")"
counts_after="$(snapshot_counts)"
test "$counts_before" = "$counts_after"
echo "PASS destructive rollback dropped preparation_priorities only; unrelated tables untouched ($counts_after)"

psql -X -v ON_ERROR_STOP=1 -f qa/growth-admission-ci/08-preparation-priorities.candidate.sql
test "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT count(*) FROM growth_admission_private.preparation_priorities;")" = 0
echo "PASS clean reapply of 08-preparation-priorities.candidate.sql"
