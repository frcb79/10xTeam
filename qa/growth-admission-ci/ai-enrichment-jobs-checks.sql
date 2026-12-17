-- Disposable PostgreSQL verification checks for 07-ai-enrichment-jobs.candidate.sql.
-- Verifies permissions/RLS, claim/dedupe, reload recovery, lease expiration INSIDE `complete` without prior
-- `status` call (P0-4), transactional DB revision verification against `binding` + `onboarding_sessions` + `hybrid_context`
-- (P0-3), fail-closed behavior on unverifiable session, and cross-tenant cancel isolation.
\set ON_ERROR_STOP on

DO $$
DECLARE
  role_name text;
  fn text;
  rls_enabled boolean;
BEGIN
  FOR role_name IN SELECT unnest(ARRAY['public', 'anon', 'authenticated']) LOOP
    FOR fn IN SELECT unnest(ARRAY[
      'public.growth_ai_enrichment_claim(text,text,integer,integer,text,text,text,integer)',
      'public.growth_ai_enrichment_complete(text,text,text,integer,integer,text,jsonb,text,text,boolean)',
      'public.growth_ai_enrichment_status(text,integer,integer,text)',
      'public.growth_ai_enrichment_cancel(text,text)'
    ]) LOOP
      IF has_function_privilege(role_name, fn, 'EXECUTE') THEN
        RAISE EXCEPTION 'Enrichment RPC % exposed to %', fn, role_name;
      END IF;
    END LOOP;
    IF has_table_privilege(role_name, 'growth_admission_private.ai_enrichment_jobs', 'SELECT')
       OR has_table_privilege(role_name, 'growth_admission_private.ai_enrichment_jobs', 'INSERT')
       OR has_table_privilege(role_name, 'growth_admission_private.ai_enrichment_jobs', 'UPDATE')
    THEN
      RAISE EXCEPTION 'ai_enrichment_jobs exposed to %', role_name;
    END IF;
  END LOOP;

  SELECT c.relrowsecurity INTO rls_enabled
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'growth_admission_private' AND c.relname = 'ai_enrichment_jobs';
  IF rls_enabled IS DISTINCT FROM true THEN RAISE EXCEPTION 'RLS disabled on ai_enrichment_jobs'; END IF;
END $$;

INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000077') ON CONFLICT DO NOTHING;

SET ROLE service_role;
DO $$
DECLARE
  biz_a text := repeat('a', 64);
  biz_b text := repeat('b', 64);
  fp1 text := repeat('1', 64);
  fp2 text := repeat('2', 64);
  fp3 text := repeat('3', 64);
  tok1 text := repeat('e', 32);
  tok2 text := repeat('f', 32);
  sess_tx text := '77' || repeat('a', 62);
  draft_tx text := '78' || repeat('a', 62);
  bad_sess text := '79' || repeat('a', 62);
  tx_scope text;
  r jsonb;
  v_payload jsonb;
  v_stored_status text;
  v_stored_payload jsonb;
BEGIN
  -- 1. Claim (120s real-latency lease), duplicate-click dedupe, cross-tenant cancel denied, complete & reload recovery
  r := public.growth_ai_enrichment_claim(biz_a, 'ai_diag:biza:v2:r1:fp01', 2, 1, fp1, 'es', tok1, 120);
  IF r->>'status' IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'claim 1 failed: %', r; END IF;

  r := public.growth_ai_enrichment_claim(biz_a, 'ai_diag:biza:v2:r1:fp01', 2, 1, fp1, 'es', tok2, 120);
  IF r->>'status' IS DISTINCT FROM 'already_running' THEN RAISE EXCEPTION 'dedupe failed: %', r; END IF;

  r := public.growth_ai_enrichment_cancel(biz_b, 'ai_diag:biza:v2:r1:fp01');
  IF r->>'status' IS DISTINCT FROM 'not_found' THEN RAISE EXCEPTION 'cross-tenant cancel allowed: %', r; END IF;

  r := public.growth_ai_enrichment_complete(biz_a, 'ai_diag:biza:v2:r1:fp01', tok1, 2, 1, 'completed', '{"aiUsed":true,"status":"full_candidate_ai_assisted"}'::jsonb, NULL, NULL, false);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'applied' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'complete failed: %', r; END IF;

  r := public.growth_ai_enrichment_status(biz_a, 2, 1, fp1);
  IF r->>'status' IS DISTINCT FROM 'completed' OR r#>>'{resultPayload,aiUsed}' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'reload status recovery failed: %', r;
  END IF;
  r := public.growth_ai_enrichment_claim(biz_a, 'ai_diag:biza:v2:r1:fp01', 2, 1, fp1, 'es', tok2, 120);
  IF r->>'status' IS DISTINCT FROM 'already_completed' THEN RAISE EXCEPTION 'idempotent cached replay failed: %', r; END IF;

  -- 2. P0-4: Lease expiration enforced DIRECTLY inside `complete` WITHOUT any prior `status` or `claim` call!
  r := public.growth_ai_enrichment_claim(biz_a, 'ai_diag:biza:v2:r1:exp1', 2, 1, fp3, 'es', tok1, 1);
  IF r->>'status' IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'short-lease claim failed: %', r; END IF;
  PERFORM pg_sleep(1.2);
  -- Call complete directly (status was NEVER polled!): MUST reject with lease_expired and persist NULL result!
  r := public.growth_ai_enrichment_complete(biz_a, 'ai_diag:biza:v2:r1:exp1', tok1, 2, 1, 'completed', '{"aiUsed":true,"stale":"expired_lease"}'::jsonb, NULL, NULL, false);
  IF r->>'status' IS DISTINCT FROM 'stale_rejected'
     OR r->>'reason' IS DISTINCT FROM 'lease_expired'
     OR r->>'finalStatus' IS DISTINCT FROM 'failed_timeout'
     OR r->>'applied' IS DISTINCT FROM 'false'
  THEN
    RAISE EXCEPTION 'P0-4 expired lease was NOT rejected inside complete: %', r;
  END IF;
  SELECT status, result_payload INTO v_stored_status, v_stored_payload
  FROM growth_admission_private.ai_enrichment_jobs WHERE job_id = 'ai_diag:biza:v2:r1:exp1';
  IF v_stored_status IS DISTINCT FROM 'failed_timeout' OR v_stored_payload IS NOT NULL THEN
    RAISE EXCEPTION 'P0-4 expired lease left bad row state: status=%, payload=%', v_stored_status, v_stored_payload;
  END IF;

  -- 3. P0-3: Transactional DB revision check & fail-closed on unverifiable session!
  -- Bind a real synthetic user + save draft v1 + save hybrid context r1
  r := public.growth_bind_verified_admission(
    '00000000-0000-4000-8000-000000000077', 'enrich-tx@example.invalid', 'Enrich Owner', NULL,
    'growth', 'growth', 'v1', sess_tx, draft_tx, 'Enrich Co'
  );
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind tx user failed: %', r; END IF;

  v_payload := jsonb_build_object(
    'currentStep', 2,
    'completedSteps', jsonb_build_array(1, 2),
    'websiteUrl', NULL,
    'answers', jsonb_build_object(
      'step2', jsonb_build_object('businessName', 'Enrich Co', 'oneLiner', 'Industrial maintenance', 'icpType', 'b2b'),
      'step3_b2b', NULL, 'step3_b2c', NULL, 'step4', NULL, 'step5', NULL, 'step6', NULL
    ),
    'commercial', jsonb_build_object('lang', 'es', 'requestedPlan', 'growth', 'intent', 'growth', 'consent', true)
  );
  r := public.growth_admission_draft(sess_tx, 'save_progress', 0, v_payload);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'save draft v1 failed: %', r; END IF;

  r := public.growth_admission_hybrid_context(
    sess_tx, 'save', 1, 0,
    jsonb_build_object('confirmedHashes', jsonb_build_object('step2.businessName', repeat('c', 64)), 'optionalAnswers', jsonb_build_object('goal', 'leads'))
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'revision' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'save hybrid r1 failed: %', r; END IF;

  r := public.growth_ai_resolve_business_scope(sess_tx);
  tx_scope := r->>'businessScopeHash';
  IF tx_scope IS NULL THEN RAISE EXCEPTION 'resolve tx scope failed: %', r; END IF;

  -- Claim job at v1 / r1
  r := public.growth_ai_enrichment_claim(tx_scope, 'ai_diag:txrace:v1:r1:fp01', 1, 1, fp1, 'es', tok1, 120);
  IF r->>'status' IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'tx claim failed: %', r; END IF;

  -- Fail-closed check: require_db_revision_check=true with NULL or unknown session_hash MUST reject without applying!
  r := public.growth_ai_enrichment_complete(tx_scope, 'ai_diag:txrace:v1:r1:fp01', tok1, 1, 1, 'completed', '{"aiUsed":true}'::jsonb, NULL, NULL, true);
  IF r->>'status' IS DISTINCT FROM 'stale_rejected' OR r->>'reason' IS DISTINCT FROM 'revision_verification_unavailable' THEN
    RAISE EXCEPTION 'P0-3 NULL session did not fail closed: %', r;
  END IF;
  r := public.growth_ai_enrichment_complete(tx_scope, 'ai_diag:txrace:v1:r1:fp01', tok1, 1, 1, 'completed', '{"aiUsed":true}'::jsonb, NULL, bad_sess, true);
  IF r->>'status' IS DISTINCT FROM 'stale_rejected' OR r->>'reason' IS DISTINCT FROM 'revision_verification_unavailable' THEN
    RAISE EXCEPTION 'P0-3 unknown session did not fail closed: %', r;
  END IF;

  -- Advance hybrid_context in DB to r2 while stale worker STILL passes caller-supplied (v1, r1)!
  r := public.growth_admission_hybrid_context(
    sess_tx, 'save', 1, 1,
    jsonb_build_object('confirmedHashes', jsonb_build_object('step2.businessName', repeat('c', 64)), 'optionalAnswers', jsonb_build_object('goal', 'retention'))
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'revision' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'save hybrid r2 failed: %', r; END IF;

  -- Transactional DB revision check MUST catch live r2 != job r1 even though caller passed (1, 1)!
  r := public.growth_ai_enrichment_complete(tx_scope, 'ai_diag:txrace:v1:r1:fp01', tok1, 1, 1, 'completed', '{"aiUsed":true}'::jsonb, NULL, sess_tx, true);
  IF r->>'status' IS DISTINCT FROM 'stale_rejected' OR r->>'finalStatus' IS DISTINCT FROM 'superseded' OR r->>'applied' IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'P0-3 transactional DB revision race was NOT blocked: %', r;
  END IF;

  -- Now claim at current v1/r2 and complete with live DB verification -> MUST succeed!
  r := public.growth_ai_enrichment_claim(tx_scope, 'ai_diag:txrace:v1:r2:fp02', 1, 2, fp2, 'es', tok2, 120);
  IF r->>'status' IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'tx claim r2 failed: %', r; END IF;
  r := public.growth_ai_enrichment_complete(tx_scope, 'ai_diag:txrace:v1:r2:fp02', tok2, 1, 2, 'completed', '{"aiUsed":true,"ok":true}'::jsonb, NULL, sess_tx, true);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'applied' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'P0-3 valid transactional DB commit failed: %', r;
  END IF;

  -- 4. Logical cancellation fencing
  r := public.growth_ai_enrichment_claim(biz_b, 'ai_diag:bizb:v1:r0:fp01', 1, 0, fp1, 'en', tok1, 120);
  IF r->>'status' IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'claim B failed: %', r; END IF;
  r := public.growth_ai_enrichment_cancel(biz_b, 'ai_diag:bizb:v1:r0:fp01');
  IF r->>'cancelled' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'cancel B failed: %', r; END IF;
  r := public.growth_ai_enrichment_complete(biz_b, 'ai_diag:bizb:v1:r0:fp01', tok1, 1, 0, 'completed', '{"aiUsed":true}'::jsonb, NULL, NULL, false);
  IF r->>'status' IS DISTINCT FROM 'stale_rejected' OR r->>'finalStatus' IS DISTINCT FROM 'cancelled' THEN
    RAISE EXCEPTION 'cancelled job accepted late commit: %', r;
  END IF;

  RAISE NOTICE 'PASS ai_enrichment_jobs durable lifecycle, P0-4 lease expiry in complete, P0-3 transactional DB fencing & isolation verified';
END $$;
RESET ROLE;
