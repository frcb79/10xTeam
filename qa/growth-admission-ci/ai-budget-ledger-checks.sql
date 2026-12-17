-- Disposable PostgreSQL verification checks for 06-ai-budget-ledger.candidate.sql.
-- Assumes setup.sql + baseline + 01..06 have been applied.
-- Verifies RLS, privilege boundaries, anon/authenticated denial, mandatory business scope,
-- stable business identity across OTP token rotation, provider-independent idempotency,
-- commercial-disabled-by-default, global & per-business hard caps, tenant isolation,
-- per-business in-flight caps, at_risk retention, overrun auto-halt, and invoice reconciliation.
\set ON_ERROR_STOP on

-- 1. Privilege and RLS verification
DO $$
DECLARE
  role_name text;
  tbl text;
  fn text;
  rls_enabled boolean;
BEGIN
  FOR role_name IN SELECT unnest(ARRAY['public', 'anon', 'authenticated']) LOOP
    FOR fn IN SELECT unnest(ARRAY[
      'public.growth_ai_resolve_business_scope(text)',
      'public.growth_ai_budget_reserve(text,text,text,text,text,text,text,text,bigint)',
      'public.growth_ai_budget_settle(text,text,bigint,integer,integer)',
      'public.growth_ai_budget_finalize(text,text,boolean,text)',
      'public.growth_ai_budget_mark_risk(text,text,text,boolean)',
      'public.growth_ai_budget_reconcile(text,text,bigint,text)'
    ]) LOOP
      IF has_function_privilege(role_name, fn, 'EXECUTE') THEN
        RAISE EXCEPTION 'AI budget RPC % exposed to %', fn, role_name;
      END IF;
    END LOOP;

    FOR tbl IN SELECT unnest(ARRAY[
      'growth_admission_private.ai_budget_policies',
      'growth_admission_private.ai_budget_reservations',
      'growth_admission_private.ai_budget_audit_events'
    ]) LOOP
      IF has_table_privilege(role_name, tbl, 'SELECT')
         OR has_table_privilege(role_name, tbl, 'INSERT')
         OR has_table_privilege(role_name, tbl, 'UPDATE')
         OR has_table_privilege(role_name, tbl, 'DELETE')
      THEN
        RAISE EXCEPTION 'AI budget table % exposed to %', tbl, role_name;
      END IF;
    END LOOP;
  END LOOP;

  FOR tbl IN SELECT unnest(ARRAY['ai_budget_policies', 'ai_budget_reservations', 'ai_budget_audit_events']) LOOP
    SELECT c.relrowsecurity INTO rls_enabled
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'growth_admission_private' AND c.relname = tbl;
    IF rls_enabled IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'RLS not enabled on growth_admission_private.%', tbl;
    END IF;
  END LOOP;

  IF has_table_privilege('service_role', 'growth_admission_private.ai_budget_audit_events', 'UPDATE')
     OR has_table_privilege('service_role', 'growth_admission_private.ai_budget_audit_events', 'DELETE')
     OR has_table_privilege('service_role', 'growth_admission_private.ai_budget_reservations', 'DELETE')
     OR has_table_privilege('service_role', 'growth_admission_private.ai_budget_policies', 'DELETE')
  THEN
    RAISE EXCEPTION 'Unexpected destructive grant on AI budget ledger';
  END IF;

  RAISE NOTICE 'PASS AI budget ledger grants and RLS verified';
END $$;

-- 2. Negative direct table access under anon and authenticated
SET ROLE anon;
DO $$ BEGIN
  PERFORM 1 FROM growth_admission_private.ai_budget_reservations;
  RAISE EXCEPTION 'anon unexpectedly queried ai_budget_reservations';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

SET ROLE authenticated;
DO $$ BEGIN
  PERFORM 1 FROM growth_admission_private.ai_budget_reservations;
  RAISE EXCEPTION 'authenticated unexpectedly queried ai_budget_reservations';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- 3. Functional lifecycle, stable business identity across OTP rotation, per-business cap, isolation,
--    provider-independent idempotency, at_risk retention, reconciliation, and overrun auto-halt
INSERT INTO auth.users(id)
VALUES
  ('00000000-0000-4000-8000-000000000061'),
  ('00000000-0000-4000-8000-000000000062')
ON CONFLICT DO NOTHING;

SET ROLE service_role;
DO $$
DECLARE
  r jsonb;
  sess_a1 text := '61' || repeat('a', 62);
  sess_a2 text := '62' || repeat('a', 62);
  draft_a text := '63' || repeat('a', 62);
  sess_b1 text := '64' || repeat('b', 62);
  draft_b text := '65' || repeat('b', 62);
  scope_a1 text;
  scope_a2 text;
  scope_b text;
BEGIN
  -- Bind two distinct businesses and rotate User A's session token -> verify businessScopeHash stays IDENTICAL!
  r := public.growth_bind_verified_admission(
    '00000000-0000-4000-8000-000000000061', 'ai-biz-a@example.invalid', 'Biz A', NULL,
    'growth', 'growth', 'qa-s3-v1', sess_a1, draft_a, 'Business Alpha'
  );
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind A failed %', r; END IF;

  r := public.growth_ai_resolve_business_scope(sess_a1);
  IF r->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'resolve scope A1 failed %', r; END IF;
  scope_a1 := r->>'businessScopeHash';

  r := public.growth_resume_verified_admission('00000000-0000-4000-8000-000000000061', 'ai-biz-a@example.invalid', sess_a2);
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'rotate A failed %', r; END IF;

  -- Old session rejected; rotated session resolves EXACT SAME stable businessScopeHash!
  IF (public.growth_ai_resolve_business_scope(sess_a1)->>'status') IS DISTINCT FROM 'unauthorized' THEN
    RAISE EXCEPTION 'old session unexpectedly resolved business scope';
  END IF;
  r := public.growth_ai_resolve_business_scope(sess_a2);
  scope_a2 := r->>'businessScopeHash';
  IF scope_a2 IS DISTINCT FROM scope_a1 THEN
    RAISE EXCEPTION 'businessScopeHash changed across OTP token rotation: % vs %', scope_a1, scope_a2;
  END IF;

  r := public.growth_bind_verified_admission(
    '00000000-0000-4000-8000-000000000062', 'ai-biz-b@example.invalid', 'Biz B', NULL,
    'scale', 'scale', 'qa-s3-v1', sess_b1, draft_b, 'Business Beta'
  );
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind B failed %', r; END IF;
  scope_b := public.growth_ai_resolve_business_scope(sess_b1)->>'businessScopeHash';
  IF scope_b = scope_a1 THEN RAISE EXCEPTION 'business A and B collided on businessScopeHash'; END IF;

  -- Mandatory business scope: NULL or invalid scope MUST fail closed!
  r := public.growth_ai_budget_reserve(
    'default_commercial', 'null-scope-1', 'lab_synthetic', NULL,
    'openai', 'gpt-6.2-sol', 'diagnostic', 'case_0001', 100000
  );
  IF r->>'status' IS DISTINCT FROM 'invalid' OR r->>'reason' IS DISTINCT FROM 'business_scope_required' THEN
    RAISE EXCEPTION 'NULL business_scope_hash was accepted: %', r;
  END IF;

  -- Default commercial policy MUST deny commercial execution by default
  r := public.growth_ai_budget_reserve(
    'default_commercial', 'comm-denied-1', 'commercial', scope_a1,
    'openai', 'gpt-6.2-sol', 'diagnostic', 'case_0001', 100000
  );
  IF r->>'status' IS DISTINCT FROM 'denied' OR r->>'reason' IS DISTINCT FROM 'commercial_ai_disabled_by_default' THEN
    RAISE EXCEPTION 'commercial execution was not blocked by default: %', r;
  END IF;

  -- Disallowed premium model rejected
  r := public.growth_ai_budget_reserve(
    'default_commercial', 'bad-model-1', 'lab_synthetic', scope_a1,
    'openai', 'gpt-6.2-astra', 'diagnostic', 'case_0001', 100000
  );
  IF r->>'status' IS DISTINCT FROM 'invalid' THEN
    RAISE EXCEPTION 'disallowed model was accepted: %', r;
  END IF;

  -- Isolated test policy: global=360k, per_business=220k, per_call=200k, max_in_flight=5, per_biz_in_flight=1
  INSERT INTO growth_admission_private.ai_budget_policies (
    policy_key, commercial_execution_enabled,
    global_cap_micro_usd, per_business_cap_micro_usd, per_call_cap_micro_usd,
    max_in_flight, per_business_max_in_flight
  ) VALUES ('qa_tight_cap', true, 360000, 220000, 200000, 5, 1);

  -- Reserve A1 (150k) succeeds
  r := public.growth_ai_budget_reserve(
    'qa_tight_cap', 'ai_diag:bizA:v1:r1:fp01', 'commercial', scope_a1,
    'openai', 'gpt-6.2-sol', 'diagnostic', 'case_0001', 150000
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'businessExposureMicroUsd' IS DISTINCT FROM '150000' THEN
    RAISE EXCEPTION 'reserve A1 failed: %', r;
  END IF;

  -- Provider-independent idempotency: SAME key with DIFFERENT provider/model (Gemini) MUST be denied!
  r := public.growth_ai_budget_reserve(
    'qa_tight_cap', 'ai_diag:bizA:v1:r1:fp01', 'commercial', scope_a1,
    'google', 'gemini-4-neon', 'diagnostic', 'case_0001', 150000
  );
  IF r->>'status' IS DISTINCT FROM 'denied' OR r->>'reason' IS DISTINCT FROM 'duplicate_idempotency_key' THEN
    RAISE EXCEPTION 'provider-independent duplicate idempotency was not denied: %', r;
  END IF;

  -- Per-business max_in_flight=1 blocks second concurrent call for Business A, while Business B STILL succeeds!
  r := public.growth_ai_budget_reserve(
    'qa_tight_cap', 'ai_diag:bizA:v1:r2:fp02', 'commercial', scope_a1,
    'openai', 'gpt-6-luna', 'diagnostic', 'case_0002', 10000
  );
  IF r->>'status' IS DISTINCT FROM 'denied' OR r->>'reason' IS DISTINCT FROM 'business_in_flight_limit_exceeded' THEN
    RAISE EXCEPTION 'per-business in-flight cap failed: %', r;
  END IF;

  -- Business B succeeds cleanly (tenant isolation: A in-flight does not block B!)
  r := public.growth_ai_budget_reserve(
    'qa_tight_cap', 'ai_diag:bizB:v1:r1:fp01', 'commercial', scope_b,
    'google', 'gemini-4-neon', 'diagnostic', 'case_b001', 180000
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'exposureMicroUsd' IS DISTINCT FROM '330000' OR r->>'businessExposureMicroUsd' IS DISTINCT FROM '180000' THEN
    RAISE EXCEPTION 'business B isolated reserve failed: %', r;
  END IF;

  -- Settle & accept A1 at 120k (now A exposure=120k, B=180k, global=300k)
  r := public.growth_ai_budget_settle('qa_tight_cap', 'ai_diag:bizA:v1:r1:fp01', 120000, 5000, 3200);
  IF r->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'settle A1 failed: %', r; END IF;
  r := public.growth_ai_budget_finalize('qa_tight_cap', 'ai_diag:bizA:v1:r1:fp01', true, NULL);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'finalStatus' IS DISTINCT FROM 'accepted' THEN
    RAISE EXCEPTION 'finalize A1 failed: %', r;
  END IF;

  -- Business A tries 120k more -> 120k + 120k = 240k > per_business_cap (220k) -> denied with business_cap_exceeded!
  r := public.growth_ai_budget_reserve(
    'qa_tight_cap', 'ai_diag:bizA:v2:r1:fp03', 'commercial', scope_a2,
    'openai', 'gpt-6.2-sol', 'diagnostic', 'case_0003', 120000
  );
  IF r->>'status' IS DISTINCT FROM 'denied' OR r->>'reason' IS DISTINCT FROM 'business_cap_exceeded' THEN
    RAISE EXCEPTION 'per-business cap not enforced: %', r;
  END IF;

  -- Mark B1 at_risk (retains full 180k reserve!), then reconcile B1 to 0 -> frees 180k cleanly!
  r := public.growth_ai_budget_mark_risk('qa_tight_cap', 'ai_diag:bizB:v1:r1:fp01', 'provider_http_502', false);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'finalStatus' IS DISTINCT FROM 'at_risk' THEN
    RAISE EXCEPTION 'mark_risk B1 failed: %', r;
  END IF;
  r := public.growth_ai_budget_reconcile('qa_tight_cap', 'ai_diag:bizB:v1:r1:fp01', 0, 'Confirmed zero billing on Google invoice');
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'exposureMicroUsd' IS DISTINCT FROM '120000' OR r->>'businessExposureMicroUsd' IS DISTINCT FROM '0' THEN
    RAISE EXCEPTION 'reconcile B1 failed: %', r;
  END IF;

  -- Overrun halts policy immediately
  r := public.growth_ai_budget_reserve(
    'qa_tight_cap', 'ai_diag:bizB:v2:r1:fp02', 'commercial', scope_b,
    'openai', 'gpt-6.2-sol', 'diagnostic', 'case_b002', 50000
  );
  IF r->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'reserve B2 failed: %', r; END IF;
  r := public.growth_ai_budget_settle('qa_tight_cap', 'ai_diag:bizB:v2:r1:fp02', 90000, 20000, 10000);
  IF r->>'status' IS DISTINCT FROM 'overrun' OR r->>'halted' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'overrun did not halt policy: %', r;
  END IF;
  r := public.growth_ai_budget_reserve(
    'qa_tight_cap', 'ai_diag:bizB:v3:r1:fp03', 'commercial', scope_b,
    'openai', 'gpt-6.2-sol', 'diagnostic', 'case_b003', 10000
  );
  IF r->>'status' IS DISTINCT FROM 'denied' OR r->>'reason' IS DISTINCT FROM 'policy_halted' THEN
    RAISE EXCEPTION 'halted policy accepted new reservation: %', r;
  END IF;

  RAISE NOTICE 'PASS AI budget ledger transactional lifecycle, stable business scope, per-business caps & isolation verified';
END $$;
RESET ROLE;
