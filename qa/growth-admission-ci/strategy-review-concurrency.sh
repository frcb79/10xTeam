#!/usr/bin/env bash
set -euo pipefail
review() { psql -X -v ON_ERROR_STOP=1 -qAt -c "set role service_role; select public.growth_admission_strategy_review(repeat('4',64),'review',3,0,jsonb_build_object('digest',repeat('$1',64),'context','{\"goal\":\"sales\"}'::jsonb,'direction','Synthetic')) ->>'status';"; }
review c >/tmp/growth-review-a & a=$!
review d >/tmp/growth-review-b & b=$!
wait "$a"; wait "$b"
test "$(sort /tmp/growth-review-a /tmp/growth-review-b | paste -sd,)" = 'conflict,ok'
test "$(psql -X -qAt -c "select count(*) from public.onboarding_events where event_type='commercial_strategy_reviewed';")" = 2
psql -X -v ON_ERROR_STOP=1 -c "set role service_role; select public.growth_admission_draft(repeat('4',64),'revoke',null,null);" >/dev/null
test "$(psql -X -qAt -c "set role service_role; select public.growth_admission_strategy_review(repeat('4',64),'recover',3,null,null)->>'status';")" = unauthorized
echo 'PASS concurrent review CAS, one event and revoked recovery denied'
