#!/usr/bin/env bash
set -euo pipefail
# Real multi-connection PostgreSQL 16 concurrency, race, and destructive rollback test for 05-hybrid-context.candidate.sql.
# Disposable GitHub-hosted CI database (127.0.0.1 / growth_qa) ONLY. Uses independent synthetic fixtures.
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "${PGHOST:-}" = 127.0.0.1
test "${PGDATABASE:-}" = growth_qa

SESS_C="30$(printf '3%.0s' {1..62})"
DRAFT_C="31$(printf '3%.0s' {1..62})"
SESS_D="60$(printf '6%.0s' {1..62})"
DRAFT_D="61$(printf '6%.0s' {1..62})"
SESS_E="62$(printf '6%.0s' {1..62})"
DRAFT_E="63$(printf '6%.0s' {1..62})"
HASH_A="$(printf 'a%.0s' {1..64})"
HASH_B="$(printf 'b%.0s' {1..64})"
HASH_D="$(printf 'd%.0s' {1..64})"
HASH_E="$(printf 'e%.0s' {1..64})"

DRAFT_V1='{"currentStep":2,"completedSteps":[1],"websiteUrl":null,"answers":{"step2":{"businessName":"Taller Conc","oneLiner":"Mantenimiento de maquinas espresso","icpType":"b2b"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"growth","intent":"growth","consent":true}}'
DRAFT_V2='{"currentStep":3,"completedSteps":[1,2],"websiteUrl":null,"answers":{"step2":{"businessName":"Taller Conc","oneLiner":"Mantenimiento y calibracion de maquinas espresso","icpType":"b2b"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"growth","intent":"growth","consent":true}}'

# Seed three independent synthetic users (never reusing revoked fixtures from checks.sql or hybrid-context-checks.sql)
psql -X -v ON_ERROR_STOP=1 -q <<SQL
INSERT INTO auth.users(id)
VALUES
  ('00000000-0000-4000-8000-000000000021'),
  ('00000000-0000-4000-8000-000000000022'),
  ('00000000-0000-4000-8000-000000000023')
ON CONFLICT DO NOTHING;

SET ROLE service_role;
DO \$\$
DECLARE r jsonb;
BEGIN
  r := public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000021','hyb-conc-c@example.invalid','Conc C',NULL,'growth','growth','qa-s3-conc','${SESS_C}','${DRAFT_C}','Taller Conc C');
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind C failed %', r; END IF;
  r := public.growth_admission_draft('${SESS_C}','save_progress',0,'${DRAFT_V1}'::jsonb);
  IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'draft C v1 failed %', r; END IF;

  r := public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000022','hyb-conc-d@example.invalid','Conc D',NULL,'growth','growth','qa-s3-conc','${SESS_D}','${DRAFT_D}','Taller Conc D');
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind D failed %', r; END IF;
  r := public.growth_admission_draft('${SESS_D}','save_progress',0,'${DRAFT_V1}'::jsonb);
  IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'draft D v1 failed %', r; END IF;

  r := public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000023','hyb-conc-e@example.invalid','Conc E',NULL,'growth','growth','qa-s3-conc','${SESS_E}','${DRAFT_E}','Taller Conc E');
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind E failed %', r; END IF;
  r := public.growth_admission_draft('${SESS_E}','save_progress',0,'${DRAFT_V1}'::jsonb);
  IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'draft E v1 failed %', r; END IF;
END \$\$;
RESET ROLE;
SQL

tmp_dir="$(mktemp -d /tmp/growth-hybrid-conc.XXXXXX)"
trap 'rm -rf "$tmp_dir"' EXIT

# 1. Two independent connections saving TWO DIFFERENT payloads with the same revision (0) on User C
PAY_A="{\"confirmedHashes\":{\"step2.businessName\":\"${HASH_A}\"},\"optionalAnswers\":{\"goal\":\"retention\"}}"
PAY_B="{\"confirmedHashes\":{\"step2.businessName\":\"${HASH_B}\"},\"optionalAnswers\":{\"goal\":\"leads\"}}"

psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_hybrid_context('${SESS_C}','save',1,0,'${PAY_A}'::jsonb)->>'status';" > "$tmp_dir/race1_a" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_hybrid_context('${SESS_C}','save',1,0,'${PAY_B}'::jsonb)->>'status';" > "$tmp_dir/race1_b" & p2=$!
wait "$p1"; wait "$p2"

race1_sorted="$(sort "$tmp_dir/race1_a" "$tmp_dir/race1_b" | paste -sd,)"
test "$race1_sorted" = 'conflict,ok'

test "$(psql -X -qAt -c "SELECT count(*) FROM growth_admission_private.hybrid_context hc JOIN growth_admission_private.binding b ON b.auth_user_id=hc.auth_user_id WHERE b.email='hyb-conc-c@example.invalid' AND hc.revision=1;")" = 1
test "$(psql -X -qAt -c "SELECT count(*) FROM public.onboarding_events e JOIN growth_admission_private.binding b ON b.draft_id=e.session_id WHERE b.email='hyb-conc-c@example.invalid' AND e.event_type='commercial_hybrid_context_saved';")" = 1

winner_goal="$(psql -X -qAt -c "SELECT hc.optional_answers->>'goal' FROM growth_admission_private.hybrid_context hc JOIN growth_admission_private.binding b ON b.auth_user_id=hc.auth_user_id WHERE b.email='hyb-conc-c@example.invalid';")"
winner_hash="$(psql -X -qAt -c "SELECT hc.confirmed_hashes->>'step2.businessName' FROM growth_admission_private.hybrid_context hc JOIN growth_admission_private.binding b ON b.auth_user_id=hc.auth_user_id WHERE b.email='hyb-conc-c@example.invalid';")"
if [ "$winner_goal" = "retention" ]; then
  test "$winner_hash" = "$HASH_A"
  WIN_PAY="$PAY_A"
elif [ "$winner_goal" = "leads" ]; then
  test "$winner_hash" = "$HASH_B"
  WIN_PAY="$PAY_B"
else
  echo "Unexpected winning payload goal=$winner_goal"
  exit 1
fi
echo "PASS concurrent hybrid_context CAS (2 connections, different payloads): 1 ok, 1 conflict, 1 winning revision, 1 event"

# 2. Simultaneous identical retries (expected_revision=0 and expected_revision=1) -> idempotent, zero duplicate events
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; WITH r AS (SELECT public.growth_admission_hybrid_context('${SESS_C}','save',1,0,'${WIN_PAY}'::jsonb) AS j) SELECT (j->>'status')||':'||(j->>'revision') FROM r;" > "$tmp_dir/retry_0" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; WITH r AS (SELECT public.growth_admission_hybrid_context('${SESS_C}','save',1,1,'${WIN_PAY}'::jsonb) AS j) SELECT (j->>'status')||':'||(j->>'revision') FROM r;" > "$tmp_dir/retry_1" & p2=$!
wait "$p1"; wait "$p2"
test "$(cat "$tmp_dir/retry_0")" = 'ok:1'
test "$(cat "$tmp_dir/retry_1")" = 'ok:1'
test "$(psql -X -qAt -c "SELECT count(*) FROM public.onboarding_events e JOIN growth_admission_private.binding b ON b.draft_id=e.session_id WHERE b.email='hyb-conc-c@example.invalid' AND e.event_type='commercial_hybrid_context_saved';")" = 1
echo "PASS concurrent idempotent identical retry: ok:1, 0 duplicate events"

# 3. Race between draft advance (v1 -> v2) and hybrid_context save at v1 on User D
PAY_D="{\"confirmedHashes\":{\"step2.businessName\":\"${HASH_D}\"},\"optionalAnswers\":{\"handling\":\"manual\"}}"
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_draft('${SESS_D}','save_progress',1,'${DRAFT_V2}'::jsonb)->>'status';" > "$tmp_dir/race_d_draft" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_hybrid_context('${SESS_D}','save',1,0,'${PAY_D}'::jsonb)->>'status';" > "$tmp_dir/race_d_hyb" & p2=$!
wait "$p1"; wait "$p2"
test "$(cat "$tmp_dir/race_d_draft")" = 'ok'
hyb_d_status="$(cat "$tmp_dir/race_d_hyb")"
test "$hyb_d_status" = 'ok' -o "$hyb_d_status" = 'conflict'
# After draft is at v2, any save targeting stale source_version=1 MUST return conflict!
stale_d="$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_hybrid_context('${SESS_D}','save',1,0,'${PAY_D}'::jsonb)->>'status';")"
test "$stale_d" = 'conflict'
echo "PASS race with draft advance v1->v2 (hybrid=$hyb_d_status) and stale v1 save rejected (conflict)"

# 4. Race between session revocation and hybrid_context save on User E
PAY_E="{\"confirmedHashes\":{\"step2.businessName\":\"${HASH_E}\"},\"optionalAnswers\":{\"obstacle\":\"capacity\"}}"
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_draft('${SESS_E}','revoke',NULL,NULL)->>'status';" > "$tmp_dir/race_e_rev" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_hybrid_context('${SESS_E}','save',1,0,'${PAY_E}'::jsonb)->>'status';" > "$tmp_dir/race_e_hyb" & p2=$!
wait "$p1"; wait "$p2"
test "$(cat "$tmp_dir/race_e_rev")" = 'revoked'
hyb_e_status="$(cat "$tmp_dir/race_e_hyb")"
test "$hyb_e_status" = 'unauthorized' -o "$hyb_e_status" = 'ok'
# Post-revocation recover AND save MUST return unauthorized!
post_rev_rec="$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_hybrid_context('${SESS_E}','recover',1,NULL,NULL)->>'status';")"
post_rev_save="$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_admission_hybrid_context('${SESS_E}','save',1,1,'${PAY_E}'::jsonb)->>'status';")"
test "$post_rev_rec" = 'unauthorized'
test "$post_rev_save" = 'unauthorized'
echo "PASS race with revocation (hybrid=$hyb_e_status) and post-revocation recover/save denied (unauthorized)"

# 5. Zero operational side effects invariant
test "$(psql -X -qAt -c "SELECT count(*) FROM public.onboarding_sessions WHERE plan IS NOT NULL OR diagnostic IS NOT NULL OR commercial_trial_started_at IS NOT NULL OR functional_ready_at IS NOT NULL OR provision IS DISTINCT FROM '{\"status\":\"not_started\"}'::jsonb;")" = 0
test "$(psql -X -qAt -c "SELECT count(*) FROM public.onboarding_form_outbox;")" = 0
echo "PASS zero operational side effects (no plan, diagnostic, trial, ready or outbox jobs)"

# 6. Destructive rollback & clean reapply on disposable growth_qa DB (verifying unrelated table counts untouched)
snapshot_counts() {
  psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT (SELECT count(*) FROM growth_admission_private.binding)||','||(SELECT count(*) FROM growth_admission_private.budget)||','||(SELECT count(*) FROM growth_admission_private.strategy_review)||','||(SELECT count(*) FROM public.onboarding_sessions)||','||(SELECT count(*) FROM public.contact_leads)||','||(SELECT count(*) FROM public.onboarding_events);"
}
before_hyb="$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT count(*) FROM growth_admission_private.hybrid_context;")"
test "$before_hyb" -ge 3
counts_before="$(snapshot_counts)"

psql -X -v ON_ERROR_STOP=1 -f qa/growth-admission-ci/hybrid-context-rollback.sql
test -z "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT to_regclass('growth_admission_private.hybrid_context');")"
test -z "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT to_regprocedure('public.growth_admission_hybrid_context(text,text,integer,integer,jsonb)');")"
counts_after="$(snapshot_counts)"
test "$counts_before" = "$counts_after"
echo "PASS destructive rollback dropped hybrid_context only; unrelated tables untouched ($counts_after)"

psql -X -v ON_ERROR_STOP=1 -f qa/growth-admission-ci/05-hybrid-context.candidate.sql
test "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT count(*) FROM growth_admission_private.hybrid_context;")" = 0
psql -X -v ON_ERROR_STOP=1 -q <<'SQL'
DO $$
BEGIN
  IF has_function_privilege('public','public.growth_admission_hybrid_context(text,text,integer,integer,jsonb)','EXECUTE')
     OR has_function_privilege('anon','public.growth_admission_hybrid_context(text,text,integer,integer,jsonb)','EXECUTE')
     OR has_function_privilege('authenticated','public.growth_admission_hybrid_context(text,text,integer,integer,jsonb)','EXECUTE')
     OR has_table_privilege('authenticated','growth_admission_private.hybrid_context','SELECT')
     OR has_table_privilege('service_role','growth_admission_private.hybrid_context','DELETE')
     OR has_table_privilege('service_role','growth_admission_private.hybrid_context','TRUNCATE')
  THEN
    RAISE EXCEPTION 'post-reapply privileges regressed';
  END IF;
END $$;
SQL
echo "PASS clean reapply after destructive rollback (0 rows, grants/RLS intact)"
