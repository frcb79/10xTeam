#!/usr/bin/env bash
set -euo pipefail
# Real multi-connection PostgreSQL 16 concurrency, isolation, and destructive rollback test
# for 06-ai-budget-ledger.candidate.sql.
# Disposable GitHub-hosted CI database (127.0.0.1 / growth_qa) ONLY.
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "${PGHOST:-}" = 127.0.0.1
test "${PGDATABASE:-}" = growth_qa

BIZ_A="$(printf 'a%.0s' {1..64})"
BIZ_B="$(printf 'b%.0s' {1..64})"

# Seed isolated concurrency policy: global=250k (fits 2 x 100k), per_business=150k (fits 1 x 100k), max_in_flight=10, per_biz_in_flight=5
psql -X -v ON_ERROR_STOP=1 -q <<SQL
SET ROLE service_role;
INSERT INTO growth_admission_private.ai_budget_policies (
  policy_key, commercial_execution_enabled,
  global_cap_micro_usd, per_business_cap_micro_usd, per_call_cap_micro_usd,
  max_in_flight, per_business_max_in_flight
) VALUES ('qa_pg16_conc', true, 250000, 150000, 120000, 10, 5)
ON CONFLICT (policy_key) DO NOTHING;
RESET ROLE;
SQL

tmp_dir="$(mktemp -d /tmp/growth-ai-budget-conc.XXXXXX)"
trap 'rm -rf "$tmp_dir"' EXIT

# 1. Two independent connections racing with IDENTICAL provider-independent idempotency key (OpenAI vs Gemini!)
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_budget_reserve('qa_pg16_conc','ai_diag:race_idem_01','commercial','${BIZ_A}','openai','gpt-6.2-sol','diagnostic','case_01',100000)->>'status';" > "$tmp_dir/idem_1" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_budget_reserve('qa_pg16_conc','ai_diag:race_idem_01','commercial','${BIZ_A}','google','gemini-4-neon','diagnostic','case_01',100000)->>'status';" > "$tmp_dir/idem_2" & p2=$!
wait "$p1"; wait "$p2"
sorted_idem="$(sort "$tmp_dir/idem_1" "$tmp_dir/idem_2" | paste -sd,)"
test "$sorted_idem" = 'denied,ok'
echo "PASS 2-connection provider-independent idempotency race: 1 ok, 1 denied"

# 2. Two independent connections racing on Business B for per_business_cap (150k) with 2 x 100k distinct keys
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_budget_reserve('qa_pg16_conc','ai_diag:bizB_race_1','commercial','${BIZ_B}','openai','gpt-6.2-sol','diagnostic','case_b1',100000)->>'status';" > "$tmp_dir/biz_1" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_budget_reserve('qa_pg16_conc','ai_diag:bizB_race_2','commercial','${BIZ_B}','google','gemini-4-neon','diagnostic','case_b2',100000)->>'status';" > "$tmp_dir/biz_2" & p2=$!
wait "$p1"; wait "$p2"
sorted_biz="$(sort "$tmp_dir/biz_1" "$tmp_dir/biz_2" | paste -sd,)"
test "$sorted_biz" = 'denied,ok'
echo "PASS 2-connection per-business cap race: 1 ok, 1 denied"

# 3. Global cap now at 200k/250k: 2 connections from Business C racing 60k each -> BOTH exceed global cap (200k+60k>250k) -> 0 ok!
BIZ_C="$(printf 'c%.0s' {1..64})"
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_budget_reserve('qa_pg16_conc','ai_diag:bizC_race_1','commercial','${BIZ_C}','openai','gpt-6-luna','diagnostic','case_c1',60000)->>'reason';" > "$tmp_dir/glob_1" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_budget_reserve('qa_pg16_conc','ai_diag:bizC_race_2','commercial','${BIZ_C}','openai','gpt-6-luna','diagnostic','case_c2',60000)->>'reason';" > "$tmp_dir/glob_2" & p2=$!
wait "$p1"; wait "$p2"
test "$(cat "$tmp_dir/glob_1")" = 'cap_exceeded'
test "$(cat "$tmp_dir/glob_2")" = 'cap_exceeded'
echo "PASS 2-connection global hard cap race: both rejected cap_exceeded"

# 4. Destructive rollback & clean reapply without touching 01..05 admission tables
snapshot_counts() {
  psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT (SELECT count(*) FROM growth_admission_private.binding)||','||(SELECT count(*) FROM growth_admission_private.hybrid_context)||','||(SELECT count(*) FROM public.onboarding_sessions)||','||(SELECT count(*) FROM public.contact_leads);"
}
counts_before="$(snapshot_counts)"
psql -X -v ON_ERROR_STOP=1 -f qa/growth-admission-ci/ai-budget-ledger-rollback.sql
test -z "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT to_regclass('growth_admission_private.ai_budget_reservations');")"
test -z "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT to_regprocedure('public.growth_ai_budget_reserve(text,text,text,text,text,text,text,text,bigint)');")"
counts_after="$(snapshot_counts)"
test "$counts_before" = "$counts_after"
echo "PASS destructive rollback dropped AI budget tables only; 01..05 tables untouched ($counts_after)"

psql -X -v ON_ERROR_STOP=1 -f qa/growth-admission-ci/06-ai-budget-ledger.candidate.sql
test "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT commercial_execution_enabled FROM growth_admission_private.ai_budget_policies WHERE policy_key='default_commercial';")" = 'f'
echo "PASS clean reapply after rollback (commercial_execution_enabled=false)"
