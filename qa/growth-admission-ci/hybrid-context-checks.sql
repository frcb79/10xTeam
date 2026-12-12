-- Disposable PostgreSQL verification checks for 05-hybrid-context.candidate.sql.
-- Assumes setup.sql + baseline + 01..05 have been applied.
-- Tests privileges, RLS, active-session null/type/limit rejection, version 0->1 transition,
-- CAS conflict vs idempotent retry, A/B isolation, expiry, revocation, OTP token rotation, and zero execution side effects.
\set ON_ERROR_STOP on

-- 1. Privilege and RLS verification (PUBLIC, anon, authenticated denied; service_role scoped without DELETE/TRUNCATE)
DO $$
DECLARE
  role_name text;
  rls_enabled boolean;
BEGIN
  FOR role_name IN SELECT unnest(ARRAY['public', 'anon', 'authenticated']) LOOP
    IF has_function_privilege(
         role_name,
         'public.growth_admission_hybrid_context(text,text,integer,integer,jsonb)',
         'EXECUTE'
       )
    THEN
      RAISE EXCEPTION 'hybrid_context RPC exposed to %', role_name;
    END IF;
    IF has_table_privilege(role_name, 'growth_admission_private.hybrid_context', 'SELECT')
       OR has_table_privilege(role_name, 'growth_admission_private.hybrid_context', 'INSERT')
       OR has_table_privilege(role_name, 'growth_admission_private.hybrid_context', 'UPDATE')
       OR has_table_privilege(role_name, 'growth_admission_private.hybrid_context', 'DELETE')
    THEN
      RAISE EXCEPTION 'hybrid_context table exposed to %', role_name;
    END IF;
  END LOOP;

  IF NOT has_function_privilege(
       'service_role',
       'public.growth_admission_hybrid_context(text,text,integer,integer,jsonb)',
       'EXECUTE'
     )
     OR NOT has_table_privilege('service_role', 'growth_admission_private.hybrid_context', 'SELECT')
     OR NOT has_table_privilege('service_role', 'growth_admission_private.hybrid_context', 'INSERT')
     OR NOT has_table_privilege('service_role', 'growth_admission_private.hybrid_context', 'UPDATE')
     OR has_table_privilege('service_role', 'growth_admission_private.hybrid_context', 'DELETE')
     OR has_table_privilege('service_role', 'growth_admission_private.hybrid_context', 'TRUNCATE')
  THEN
    RAISE EXCEPTION 'service_role privilege scope mismatch on hybrid_context';
  END IF;

  SELECT c.relrowsecurity INTO rls_enabled
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'growth_admission_private' AND c.relname = 'hybrid_context';

  IF rls_enabled IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'RLS not enabled on growth_admission_private.hybrid_context';
  END IF;

  RAISE NOTICE 'PASS hybrid_context grants and RLS verified';
END $$;

-- 2. Negative direct table access under anon and authenticated
SET ROLE anon;
DO $$ BEGIN
  PERFORM 1 FROM growth_admission_private.hybrid_context;
  RAISE EXCEPTION 'anon unexpectedly queried hybrid_context';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

SET ROLE authenticated;
DO $$ BEGIN
  PERFORM 1 FROM growth_admission_private.hybrid_context;
  RAISE EXCEPTION 'authenticated unexpectedly queried hybrid_context';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- 3. Functional, security, null/type rejection, CAS, 0->1, isolation, expiry, revocation and rotation checks
-- Seed two isolated synthetic users (distinct from checks.sql fixtures if run standalone, or fresh bindings).
INSERT INTO auth.users(id)
VALUES
  ('00000000-0000-4000-8000-000000000011'),
  ('00000000-0000-4000-8000-000000000012')
ON CONFLICT DO NOTHING;

SET ROLE service_role;
DO $$
DECLARE
  sess_a text := repeat('1', 64);
  sess_a_rot text := repeat('7', 64);
  sess_b text := repeat('2', 64);
  draft_a text := repeat('8', 64);
  draft_b text := repeat('9', 64);
  h1 text := repeat('a', 64);
  h2 text := repeat('b', 64);
  h3 text := repeat('c', 64);
  r jsonb;
  bad_payload jsonb;
  bad_payloads jsonb[];
  draft_v1_a jsonb := '{"currentStep":2,"completedSteps":[1],"websiteUrl":null,"answers":{"step2":{"businessName":"Taller Bruma","oneLiner":"Mantenimiento de maquinas espresso","icpType":"b2b"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"growth","intent":"growth","consent":true}}'::jsonb;
  draft_v2_a jsonb := '{"currentStep":3,"completedSteps":[1,2],"websiteUrl":null,"answers":{"step2":{"businessName":"Taller Bruma","oneLiner":"Mantenimiento y calibracion de maquinas espresso","icpType":"b2b"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"growth","intent":"growth","consent":true}}'::jsonb;
  draft_v1_b jsonb := '{"currentStep":2,"completedSteps":[1],"websiteUrl":null,"answers":{"step2":{"businessName":"Taller Senda","oneLiner":"Paneles acusticos artesanales","icpType":"b2b"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"en","requestedPlan":"scale","intent":"scale","consent":true}}'::jsonb;
  ev_before bigint;
  ev_after bigint;
BEGIN
  -- Bind synthetic user A and user B
  r := public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000011', 'hyb-a@example.invalid', 'Synthetic Hyb A', NULL, 'growth', 'growth', 'qa-s3-v1', sess_a, draft_a, 'Taller Bruma');
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind A failed %', r; END IF;

  r := public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000012', 'hyb-b@example.invalid', 'Synthetic Hyb B', NULL, 'scale', 'scale', 'qa-s3-v1', sess_b, draft_b, 'Taller Senda');
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind B failed %', r; END IF;

  -- A) Version 0 (before first draft save): recover returns found=false, revision=0
  r := public.growth_admission_hybrid_context(sess_a, 'recover', 0, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'found' IS DISTINCT FROM 'false' OR r->>'revision' IS DISTINCT FROM '0' THEN
    RAISE EXCEPTION 'empty recover v0 failed %', r;
  END IF;

  -- Version 0 rejects confirmedHashes (no draft exists yet)
  r := public.growth_admission_hybrid_context(
    sess_a, 'save', 0, 0,
    jsonb_build_object('confirmedHashes', jsonb_build_object('step2.oneLiner', h1), 'optionalAnswers', '{}'::jsonb)
  );
  IF r->>'status' IS DISTINCT FROM 'invalid' THEN
    RAISE EXCEPTION 'v0 confirmedHashes must be rejected %', r;
  END IF;

  -- Version 0 accepts optionalAnswers-only save (draft_id IS NULL)
  r := public.growth_admission_hybrid_context(
    sess_a, 'save', 0, 0,
    jsonb_build_object('confirmedHashes', '{}'::jsonb, 'optionalAnswers', jsonb_build_object('goal', 'retention'))
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'saved' IS DISTINCT FROM 'true' OR r->>'revision' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'v0 optionalAnswers save failed %', r;
  END IF;

  -- Transition draft version 0 -> 1 for User A
  r := public.growth_admission_draft(sess_a, 'save_progress', 0, draft_v1_a);
  IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'draft v0->v1 failed %', r; END IF;

  -- Recover hybrid context at draft v1 preserves v0 optionalAnswers (sourceVersion=0, revision=1)
  r := public.growth_admission_hybrid_context(sess_a, 'recover', 1, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'found' IS DISTINCT FROM 'true'
     OR r->>'sourceVersion' IS DISTINCT FROM '0' OR r->>'revision' IS DISTINCT FROM '1'
     OR r#>>'{optionalAnswers,goal}' IS DISTINCT FROM 'retention'
  THEN
    RAISE EXCEPTION 'v0->v1 recovery failed %', r;
  END IF;

  -- B) STRICT NULL, NON-STRING TYPE, UNKNOWN KEY, AND LENGTH REJECTION ON VALID ACTIVE SESSION (P0.1)
  bad_payloads := ARRAY[
    NULL::jsonb,
    '[]'::jsonb,
    '"string"'::jsonb,
    '123'::jsonb,
    'true'::jsonb,
    '{}'::jsonb,
    '{"confirmedHashes":{}}'::jsonb,
    '{"optionalAnswers":{}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":{},"extra":1}'::jsonb,
    '{"confirmedHashes":null,"optionalAnswers":{}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":null}'::jsonb,
    '{"confirmedHashes":[],"optionalAnswers":{}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":[]}'::jsonb,
    -- JSON NULL values inside confirmedHashes & optionalAnswers (previously bypassed jsonb_each_text!)
    '{"confirmedHashes":{"step2.oneLiner":null},"optionalAnswers":{}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":{"goal":null}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":{"obstacle":null}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":{"handling":null}}'::jsonb,
    -- Non-string JSON types inside confirmedHashes
    '{"confirmedHashes":{"step2.oneLiner":[]},"optionalAnswers":{}}'::jsonb,
    '{"confirmedHashes":{"step2.oneLiner":{}},"optionalAnswers":{}}'::jsonb,
    '{"confirmedHashes":{"step2.oneLiner":true},"optionalAnswers":{}}'::jsonb,
    '{"confirmedHashes":{"step2.oneLiner":123},"optionalAnswers":{}}'::jsonb,
    -- Non-string JSON types inside optionalAnswers
    '{"confirmedHashes":{},"optionalAnswers":{"goal":[]}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":{"goal":{}}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":{"goal":false}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":{"goal":42}}'::jsonb,
    -- Unknown keys & invalid digests & plaintext PII & bad enums & length bounds
    jsonb_build_object('confirmedHashes', jsonb_build_object('step6.ownerEmail', h1), 'optionalAnswers', '{}'::jsonb),
    jsonb_build_object('confirmedHashes', jsonb_build_object('step2.oneLiner', 'Taller Bruma'), 'optionalAnswers', '{}'::jsonb),
    jsonb_build_object('confirmedHashes', jsonb_build_object('step2.oneLiner', repeat('a', 63)), 'optionalAnswers', '{}'::jsonb),
    jsonb_build_object('confirmedHashes', jsonb_build_object('step2.oneLiner', repeat('a', 65)), 'optionalAnswers', '{}'::jsonb),
    jsonb_build_object('confirmedHashes', jsonb_build_object('step2.oneLiner', repeat('A', 64)), 'optionalAnswers', '{}'::jsonb),
    '{"confirmedHashes":{},"optionalAnswers":{"goal":"free_text_injection"}}'::jsonb,
    '{"confirmedHashes":{},"optionalAnswers":{"active":"true"}}'::jsonb,
    jsonb_build_object('confirmedHashes', '{}'::jsonb, 'optionalAnswers', jsonb_build_object('goal', repeat('x', 40))),
    jsonb_build_object('confirmedHashes', jsonb_build_object('step2.oneLiner', repeat('a', 3100)), 'optionalAnswers', '{}'::jsonb)
  ];

  FOREACH bad_payload IN ARRAY bad_payloads LOOP
    r := public.growth_admission_hybrid_context(sess_a, 'save', 1, 1, bad_payload);
    IF r->>'status' IS DISTINCT FROM 'invalid' THEN
      RAISE EXCEPTION 'active session failed to reject malformed payload % -> %', bad_payload, r;
    END IF;
  END LOOP;

  -- Confirm valid row was NOT mutated by any rejected payload
  r := public.growth_admission_hybrid_context(sess_a, 'recover', 1, NULL, NULL);
  IF r->>'revision' IS DISTINCT FROM '1' OR r->>'sourceVersion' IS DISTINCT FROM '0' THEN
    RAISE EXCEPTION 'rejected payload mutated stored hybrid_context %', r;
  END IF;
  RAISE NOTICE 'PASS active-session strict JSON null/type/key/length rejection (% malformed cases)', array_length(bad_payloads, 1);

  -- C) Valid save at draft v1 (binds draft_id, revision 1 -> 2), idempotent retry, and CAS conflict
  SELECT count(*) INTO ev_before FROM public.onboarding_events WHERE event_type = 'commercial_hybrid_context_saved';

  r := public.growth_admission_hybrid_context(
    sess_a, 'save', 1, 1,
    jsonb_build_object(
      'confirmedHashes', jsonb_build_object('step2.businessName', h1, 'step2.oneLiner', h2),
      'optionalAnswers', jsonb_build_object('goal', 'retention', 'obstacle', 'capacity')
    )
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'saved' IS DISTINCT FROM 'true' OR r->>'revision' IS DISTINCT FROM '2' THEN
    RAISE EXCEPTION 'save v1 rev 1->2 failed %', r;
  END IF;

  -- Verify draft_id was bound cleanly and algorithm provenance recorded
  IF NOT EXISTS (
    SELECT 1 FROM growth_admission_private.hybrid_context hc
    JOIN growth_admission_private.binding b ON b.auth_user_id = hc.auth_user_id
    WHERE b.email = 'hyb-a@example.invalid'
      AND hc.draft_id = b.draft_id
      AND hc.draft_id IS NOT NULL
      AND hc.provenance->>'digestAlgorithm' = 'hmac-sha256-v1'
  ) THEN
    RAISE EXCEPTION 'draft_id or provenance binding failed';
  END IF;

  -- Idempotent identical retry with expected_revision = 1 (previous) AND expected_revision = 2 (current)
  r := public.growth_admission_hybrid_context(
    sess_a, 'save', 1, 1,
    jsonb_build_object(
      'confirmedHashes', jsonb_build_object('step2.businessName', h1, 'step2.oneLiner', h2),
      'optionalAnswers', jsonb_build_object('goal', 'retention', 'obstacle', 'capacity')
    )
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'revision' IS DISTINCT FROM '2' THEN
    RAISE EXCEPTION 'idempotent retry rev-1 failed %', r;
  END IF;

  r := public.growth_admission_hybrid_context(
    sess_a, 'save', 1, 2,
    jsonb_build_object(
      'confirmedHashes', jsonb_build_object('step2.businessName', h1, 'step2.oneLiner', h2),
      'optionalAnswers', jsonb_build_object('goal', 'retention', 'obstacle', 'capacity')
    )
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'revision' IS DISTINCT FROM '2' THEN
    RAISE EXCEPTION 'idempotent retry current rev failed %', r;
  END IF;

  SELECT count(*) INTO ev_after FROM public.onboarding_events WHERE event_type = 'commercial_hybrid_context_saved';
  IF ev_after - ev_before <> 1 THEN
    RAISE EXCEPTION 'idempotent retries created duplicate events: delta=%', ev_after - ev_before;
  END IF;

  -- Stale CAS conflict with DIFFERENT payload at expected_revision = 1
  r := public.growth_admission_hybrid_context(
    sess_a, 'save', 1, 1,
    jsonb_build_object(
      'confirmedHashes', jsonb_build_object('step2.businessName', h1),
      'optionalAnswers', jsonb_build_object('goal', 'leads')
    )
  );
  IF r->>'status' IS DISTINCT FROM 'conflict' THEN
    RAISE EXCEPTION 'stale CAS different payload accepted %', r;
  END IF;

  -- Stale sourceVersion conflict (passing 0 when draft is at 1)
  r := public.growth_admission_hybrid_context(
    sess_a, 'save', 0, 2,
    jsonb_build_object('confirmedHashes', '{}'::jsonb, 'optionalAnswers', '{}'::jsonb)
  );
  IF r->>'status' IS DISTINCT FROM 'conflict' THEN
    RAISE EXCEPTION 'stale sourceVersion accepted %', r;
  END IF;

  -- Draft edit v1 -> v2 preserves old hybrid_context hashes for selective server reconciliation
  r := public.growth_admission_draft(sess_a, 'save_progress', 1, draft_v2_a);
  IF r->>'version' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'draft v1->v2 failed %', r; END IF;

  r := public.growth_admission_hybrid_context(sess_a, 'recover', 2, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'found' IS DISTINCT FROM 'true'
     OR r->>'sourceVersion' IS DISTINCT FROM '1' OR r->>'revision' IS DISTINCT FROM '2'
     OR r#>>'{confirmedHashes,step2.businessName}' IS DISTINCT FROM h1
     OR r#>>'{confirmedHashes,step2.oneLiner}' IS DISTINCT FROM h2
  THEN
    RAISE EXCEPTION 'recover across draft edit failed %', r;
  END IF;
  RAISE NOTICE 'PASS v0->v1 transition, CAS conflict, idempotent retry, and cross-version recovery';

  -- D) A/B Isolation: User B saves completely separate context; neither user sees the other
  r := public.growth_admission_draft(sess_b, 'save_progress', 0, draft_v1_b);
  IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'draft B v1 failed %', r; END IF;

  r := public.growth_admission_hybrid_context(
    sess_b, 'save', 1, 0,
    jsonb_build_object(
      'confirmedHashes', jsonb_build_object('step2.businessName', h3),
      'optionalAnswers', jsonb_build_object('handling', 'manual')
    )
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'revision' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'save B failed %', r;
  END IF;

  -- Verify A still has A's hashes/answers, B still has B's hashes/answers
  r := public.growth_admission_hybrid_context(sess_a, 'recover', 2, NULL, NULL);
  IF r#>>'{confirmedHashes,step2.businessName}' IS DISTINCT FROM h1 OR r#>>'{optionalAnswers,handling}' IS NOT NULL THEN
    RAISE EXCEPTION 'isolation breach A saw B %', r;
  END IF;
  r := public.growth_admission_hybrid_context(sess_b, 'recover', 1, NULL, NULL);
  IF r#>>'{confirmedHashes,step2.businessName}' IS DISTINCT FROM h3 OR r#>>'{optionalAnswers,goal}' IS NOT NULL THEN
    RAISE EXCEPTION 'isolation breach B saw A %', r;
  END IF;
  RAISE NOTICE 'PASS A/B isolation verified';

  -- E) OTP re-entry token rotation, revocation, and expiry
  r := public.growth_resume_verified_admission('00000000-0000-4000-8000-000000000011', 'hyb-a@example.invalid', sess_a_rot);
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'token rotation failed %', r; END IF;

  -- Old token denied
  r := public.growth_admission_hybrid_context(sess_a, 'recover', 2, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'old rotated token accepted %', r; END IF;

  -- New rotated token recovers full hybrid context
  r := public.growth_admission_hybrid_context(sess_a_rot, 'recover', 2, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'revision' IS DISTINCT FROM '2' OR r#>>'{confirmedHashes,step2.businessName}' IS DISTINCT FROM h1 THEN
    RAISE EXCEPTION 'rotated token failed to recover hybrid context %', r;
  END IF;

  -- Expired session denied (User B)
  UPDATE growth_admission_private.binding
  SET expires_at = clock_timestamp() - interval '1 second'
  WHERE session_hash = sess_b;

  r := public.growth_admission_hybrid_context(sess_b, 'recover', 1, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'expired session accepted %', r; END IF;
  r := public.growth_admission_hybrid_context(
    sess_b, 'save', 1, 1,
    jsonb_build_object('confirmedHashes', '{}'::jsonb, 'optionalAnswers', '{}'::jsonb)
  );
  IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'expired session write accepted %', r; END IF;

  -- Revoked session denied (User A rotated)
  PERFORM public.growth_admission_draft(sess_a_rot, 'revoke', NULL, NULL);
  r := public.growth_admission_hybrid_context(sess_a_rot, 'recover', 2, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'revoked session recover accepted %', r; END IF;
  r := public.growth_admission_hybrid_context(
    sess_a_rot, 'save', 2, 2,
    jsonb_build_object('confirmedHashes', '{}'::jsonb, 'optionalAnswers', '{}'::jsonb)
  );
  IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'revoked session save accepted %', r; END IF;

  -- Zero operational side effects
  IF (SELECT count(*) FROM public.onboarding_sessions WHERE plan IS NOT NULL OR diagnostic IS NOT NULL OR commercial_trial_started_at IS NOT NULL OR provision IS DISTINCT FROM '{"status":"not_started"}'::jsonb) <> 0
     OR (SELECT count(*) FROM public.onboarding_form_outbox) <> 0
  THEN
    RAISE EXCEPTION 'unexpected operational side effects detected';
  END IF;

  RAISE NOTICE 'PASS token rotation, expiry, revocation, and zero operational side effects';
END $$;
RESET ROLE;
