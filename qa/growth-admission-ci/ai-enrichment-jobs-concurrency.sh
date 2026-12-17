#!/usr/bin/env bash
set -euo pipefail
# Real multi-connection PostgreSQL 16 concurrency, lease-expiry & rollback test for 07-ai-enrichment-jobs.candidate.sql.
# Disposable GitHub-hosted CI database (127.0.0.1 / growth_qa) ONLY.
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "${PGHOST:-}" = 127.0.0.1
test "${PGDATABASE:-}" = growth_qa

BIZ_A="$(printf 'a%.0s' {1..64})"
BIZ_B="$(printf 'b%.0s' {1..64})"
BIZ_C="$(printf 'c%.0s' {1..64})"
BIZ_D="$(printf 'd%.0s' {1..64})"
FP_1="$(printf '1%.0s' {1..64})"
TOK_1="$(printf 'e%.0s' {1..32})"
TOK_2="$(printf 'f%.0s' {1..32})"

tmp_dir="$(mktemp -d /tmp/growth-ai-enrich-conc.XXXXXX)"
trap 'rm -rf "$tmp_dir"' EXIT

# 1. Two independent connections racing to claim the SAME job_id (double-click / multi-tab dedupe)
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_claim('${BIZ_A}','ai_diag:pg16_race:v1:r0:fp1',1,0,'${FP_1}','es','${TOK_1}',120)->>'status';" > "$tmp_dir/c1" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_claim('${BIZ_A}','ai_diag:pg16_race:v1:r0:fp1',1,0,'${FP_1}','es','${TOK_2}',120)->>'status';" > "$tmp_dir/c2" & p2=$!
wait "$p1"; wait "$p2"
sorted_claim="$(sort "$tmp_dir/c1" "$tmp_dir/c2" | paste -sd,)"
test "$sorted_claim" = 'already_running,claimed'
echo "PASS 2-connection enrichment claim race: 1 claimed, 1 already_running"

# 2. Race between cancel and complete on another job
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_claim('${BIZ_B}','ai_diag:pg16_cancel:v1:r0:fp1',1,0,'${FP_1}','en','${TOK_1}',120)->>'status';" | grep -qx 'claimed'
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_cancel('${BIZ_B}','ai_diag:pg16_cancel:v1:r0:fp1')->>'status';" > "$tmp_dir/can" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_complete('${BIZ_B}','ai_diag:pg16_cancel:v1:r0:fp1','${TOK_1}',1,0,'completed','{\"aiUsed\":true}'::jsonb,NULL,NULL,false)->>'status';" > "$tmp_dir/com" & p2=$!
wait "$p1"; wait "$p2"
final_b="$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_status('${BIZ_B}',1,0,'${FP_1}')->>'status';")"
test "$final_b" = 'cancelled' -o "$final_b" = 'completed'
echo "PASS 2-connection cancel vs complete serialized cleanly (final=$final_b)"

# 3. P0-4: 2-connection race after lease expiry WITHOUT prior status call (late complete MUST be rejected!)
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_claim('${BIZ_C}','ai_diag:pg16_exp:v1:r0:fp1',1,0,'${FP_1}','es','${TOK_1}',1)->>'status';" | grep -qx 'claimed'
sleep 1.3
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_complete('${BIZ_C}','ai_diag:pg16_exp:v1:r0:fp1','${TOK_1}',1,0,'completed','{\"aiUsed\":true}'::jsonb,NULL,NULL,false)->>'status';" > "$tmp_dir/exp_com" & p1=$!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_status('${BIZ_C}',1,0,'${FP_1}')->>'status';" > "$tmp_dir/exp_st" & p2=$!
wait "$p1"; wait "$p2"
test "$(cat "$tmp_dir/exp_com")" = 'stale_rejected'
test "$(cat "$tmp_dir/exp_st")" = 'failed_timeout'
echo "PASS 2-connection lease expiration rejects late complete without prior status poll"

# 4. P0-4 lock-wait test: `complete` STARTS BEFORE lease expires, blocks on transactional lock until AFTER
#    lease expires, and MUST reject via post-lock `clock_timestamp()` check (`stale_rejected:lease_expired:failed_timeout:false`)!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; SELECT public.growth_ai_enrichment_claim('${BIZ_D}','ai_diag:pg16_lockwait:v1:r0:fp1',1,0,'${FP_1}','es','${TOK_1}',2)->>'status';" | grep -qx 'claimed'

# Connection 1 acquires the exact per-business transactional advisory lock BEFORE expiry and holds it past the 2s lease
psql -X -v ON_ERROR_STOP=1 -q <<SQL > "$tmp_dir/lock_holder.log" 2>&1 &
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('growth-ai-enrichment:${BIZ_D}', 0));
\! touch "${tmp_dir}/lock_held"
SELECT pg_sleep(2.5);
COMMIT;
SQL
holder_pid=$!

for _ in $(seq 1 40); do
  if [ -f "$tmp_dir/lock_held" ]; then break; fi
  sleep 0.05
done
test -f "$tmp_dir/lock_held"

# Connection 2 enters `growth_ai_enrichment_complete` BEFORE the 2s lease expires, waits on the lock, and acquires it AFTER expiry!
psql -X -v ON_ERROR_STOP=1 -qAt -c "SET ROLE service_role; WITH r AS (SELECT public.growth_ai_enrichment_complete('${BIZ_D}','ai_diag:pg16_lockwait:v1:r0:fp1','${TOK_1}',1,0,'completed','{\"aiUsed\":true,\"stale\":\"lock_wait\"}'::jsonb,NULL,NULL,false) AS j) SELECT (j->>'status')||':'||(j->>'reason')||':'||(j->>'finalStatus')||':'||(j->>'applied') FROM r;" > "$tmp_dir/lockwait_com" &
com_pid=$!

wait "$holder_pid"
wait "$com_pid"

test "$(cat "$tmp_dir/lockwait_com")" = 'stale_rejected:lease_expired:failed_timeout:false'
test "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT status||':'||coalesce(result_payload::text,'NULL') FROM growth_admission_private.ai_enrichment_jobs WHERE job_id='ai_diag:pg16_lockwait:v1:r0:fp1';")" = 'failed_timeout:NULL'
echo "PASS 2-connection lock-wait lease expiration: complete started before expiry, acquired lock after expiry -> rejected cleanly"

# 5. Destructive rollback & clean reapply without touching 01..06 tables
psql -X -v ON_ERROR_STOP=1 -f qa/growth-admission-ci/ai-enrichment-jobs-rollback.sql
test -z "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT to_regclass('growth_admission_private.ai_enrichment_jobs');")"
psql -X -v ON_ERROR_STOP=1 -f qa/growth-admission-ci/07-ai-enrichment-jobs.candidate.sql
test "$(psql -X -v ON_ERROR_STOP=1 -qAt -c "SELECT count(*) FROM growth_admission_private.ai_enrichment_jobs;")" = 0
echo "PASS enrichment rollback & reapply clean"
