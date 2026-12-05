#!/usr/bin/env bash
set -euo pipefail
# Two separate psql sessions, same version; only one may write.
payload='{"currentStep":2,"completedSteps":[1],"websiteUrl":null,"answers":{"step2":null,"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"scale","intent":"scale","consent":true}}'
save() { psql -X -v ON_ERROR_STOP=1 -qAt -c "set role service_role; select public.growth_admission_draft(repeat('4',64),'save_progress',0,'$payload'::jsonb)->>'status';"; }
save > /tmp/growth-qa-a & a=$!
save > /tmp/growth-qa-b & b=$!
wait "$a"; wait "$b"
test "$(sort /tmp/growth-qa-a /tmp/growth-qa-b | paste -sd,)" = 'conflict,ok'
test "$(psql -X -qAt -c "select count(*) from public.onboarding_events e join growth_admission_private.binding b on b.draft_id=e.session_id where b.email='qa-b@example.invalid';")" = 1
echo 'PASS concurrent independent sessions: one save, one conflict, one audit event'
test "$(psql -X -qAt -c "select count(*) from public.onboarding_form_outbox;")" = 0
test "$(psql -X -qAt -c "select count(*) from public.onboarding_sessions where commercial_trial_started_at is not null or plan is not null;")" = 0
echo 'PASS no outbound jobs, plan activation or trial'
