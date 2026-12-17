-- Disposable PostgreSQL verification checks for 08-preparation-priorities.candidate.sql (P0-5).
-- Assumes setup.sql + baseline + 01..08 have been applied.
-- Verifies grants, RLS, strict closed-vocabulary rejection (zero PII/free text/forged keys),
-- CAS conflict vs idempotent retry, context revision fencing, cross-version stale detection,
-- A/B isolation, OTP token rotation, expiry, revocation, and zero GHL/activation/outbox side effects.
\set ON_ERROR_STOP on

-- 1. Privilege and RLS verification
DO $$
DECLARE
  role_name text;
  rls_enabled boolean;
BEGIN
  FOR role_name IN SELECT unnest(ARRAY['public', 'anon', 'authenticated']) LOOP
    IF has_function_privilege(
         role_name,
         'public.growth_admission_preparation_priorities(text,text,integer,integer,integer,jsonb)',
         'EXECUTE'
       )
    THEN
      RAISE EXCEPTION 'preparation_priorities RPC exposed to %', role_name;
    END IF;
    IF has_table_privilege(role_name, 'growth_admission_private.preparation_priorities', 'SELECT')
       OR has_table_privilege(role_name, 'growth_admission_private.preparation_priorities', 'INSERT')
       OR has_table_privilege(role_name, 'growth_admission_private.preparation_priorities', 'UPDATE')
       OR has_table_privilege(role_name, 'growth_admission_private.preparation_priorities', 'DELETE')
    THEN
      RAISE EXCEPTION 'preparation_priorities table exposed to %', role_name;
    END IF;
  END LOOP;

  IF NOT has_function_privilege(
       'service_role',
       'public.growth_admission_preparation_priorities(text,text,integer,integer,integer,jsonb)',
       'EXECUTE'
     )
     OR NOT has_table_privilege('service_role', 'growth_admission_private.preparation_priorities', 'SELECT')
     OR NOT has_table_privilege('service_role', 'growth_admission_private.preparation_priorities', 'INSERT')
     OR NOT has_table_privilege('service_role', 'growth_admission_private.preparation_priorities', 'UPDATE')
     OR has_table_privilege('service_role', 'growth_admission_private.preparation_priorities', 'DELETE')
     OR has_table_privilege('service_role', 'growth_admission_private.preparation_priorities', 'TRUNCATE')
  THEN
    RAISE EXCEPTION 'service_role privilege scope mismatch on preparation_priorities';
  END IF;

  SELECT c.relrowsecurity INTO rls_enabled
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'growth_admission_private' AND c.relname = 'preparation_priorities';

  IF rls_enabled IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'RLS not enabled on growth_admission_private.preparation_priorities';
  END IF;

  RAISE NOTICE 'PASS preparation_priorities grants and RLS verified';
END $$;

-- 2. Negative direct access under anon and authenticated
SET ROLE anon;
DO $$ BEGIN
  PERFORM 1 FROM growth_admission_private.preparation_priorities;
  RAISE EXCEPTION 'anon unexpectedly queried preparation_priorities';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

SET ROLE authenticated;
DO $$ BEGIN
  PERFORM 1 FROM growth_admission_private.preparation_priorities;
  RAISE EXCEPTION 'authenticated unexpectedly queried preparation_priorities';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
RESET ROLE;

-- 3. Functional, closed-vocabulary validation, CAS, isolation, stale detection, rotation, expiry & revocation
INSERT INTO auth.users(id)
VALUES
  ('00000000-0000-4000-8000-000000000081'),
  ('00000000-0000-4000-8000-000000000082')
ON CONFLICT DO NOTHING;

SET ROLE service_role;
DO $$
DECLARE
  sess_a text := '81' || repeat('a', 62);
  sess_a_rot text := '82' || repeat('a', 62);
  sess_b text := '81' || repeat('b', 62);
  draft_a text := '83' || repeat('a', 62);
  draft_b text := '83' || repeat('b', 62);
  h1 text := repeat('e', 64);
  r jsonb;
  bad_payload jsonb;
  bad_payloads jsonb[];
  draft_v1_a jsonb := '{"currentStep":2,"completedSteps":[1],"websiteUrl":null,"answers":{"step2":{"businessName":"Taller Bruma","oneLiner":"Mantenimiento de maquinas espresso","icpType":"b2b"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"growth","intent":"growth","consent":true}}'::jsonb;
  draft_v2_a jsonb := '{"currentStep":3,"completedSteps":[1,2],"websiteUrl":null,"answers":{"step2":{"businessName":"Taller Bruma","oneLiner":"Mantenimiento y calibracion de maquinas espresso","icpType":"b2b"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"growth","intent":"growth","consent":true}}'::jsonb;
  draft_v1_b jsonb := '{"currentStep":2,"completedSteps":[1],"websiteUrl":null,"answers":{"step2":{"businessName":"Clinica Norte","oneLiner":"Clinica medica preventiva y ocupacional","icpType":"mixed"},"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"scale","intent":"scale","consent":true}}'::jsonb;
  ev_before bigint;
  ev_after bigint;
BEGIN
  r := public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000081', 'prep-a@example.invalid', 'Prep A', NULL, 'growth', 'growth', 'qa-s3-p08', sess_a, draft_a, 'Taller Bruma');
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind A failed %', r; END IF;

  r := public.growth_bind_verified_admission('00000000-0000-4000-8000-000000000082', 'prep-b@example.invalid', 'Prep B', NULL, 'scale', 'scale', 'qa-s3-p08', sess_b, draft_b, 'Clinica Norte');
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'bind B failed %', r; END IF;

  -- A) Empty recover at v0
  r := public.growth_admission_preparation_priorities(sess_a, 'recover', 0, 0, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'found' IS DISTINCT FROM 'false' OR r->>'priorityRevision' IS DISTINCT FROM '0' OR r->>'executionAllowed' IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'empty recover v0 failed %', r;
  END IF;

  -- Reject non-empty selectedKeys before draft v1 exists
  r := public.growth_admission_preparation_priorities(
    sess_a, 'save', 0, 0, 0,
    '{"selectedKeys":["pilot_preventive_retention"],"deferredModules":[],"capabilityIds":[],"requestedPlan":"growth"}'::jsonb
  );
  IF r->>'status' IS DISTINCT FROM 'invalid' THEN
    RAISE EXCEPTION 'v0 selectedKeys must be rejected %', r;
  END IF;

  -- Advance draft A to v1 and save hybrid_context rev 1
  r := public.growth_admission_draft(sess_a, 'save_progress', 0, draft_v1_a);
  IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'draft A v1 failed %', r; END IF;

  r := public.growth_admission_hybrid_context(
    sess_a, 'save', 1, 0,
    jsonb_build_object('confirmedHashes', jsonb_build_object('step2.businessName', h1), 'optionalAnswers', jsonb_build_object('goal', 'retention'))
  );
  IF r->>'revision' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'hybrid A rev 1 failed %', r; END IF;

  -- Context revision mismatch (passing 0 when live hybrid_context is at 1) -> conflict
  r := public.growth_admission_preparation_priorities(
    sess_a, 'save', 1, 0, 0,
    '{"selectedKeys":["pilot_preventive_retention"],"deferredModules":[],"capabilityIds":["V11-F022"],"requestedPlan":"growth"}'::jsonb
  );
  IF r->>'status' IS DISTINCT FROM 'conflict' OR r->>'reason' IS DISTINCT FROM 'context_revision_mismatch' THEN
    RAISE EXCEPTION 'stale context_revision must conflict %', r;
  END IF;

  -- B) Strict closed-vocabulary and JSON type/null/limit rejection on active session
  bad_payloads := ARRAY[
    NULL::jsonb,
    '[]'::jsonb,
    '{}'::jsonb,
    '{"selectedKeys":[],"deferredModules":[],"capabilityIds":[],"requestedPlan":"","extra":true}'::jsonb,
    '{"selectedKeys":["unknown_forged_key"],"deferredModules":[],"capabilityIds":[],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":["pilot_preventive_retention","pilot_preventive_retention"],"deferredModules":[],"capabilityIds":[],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":["pilot_preventive_retention","pilot_b2b_acquisition","pilot_service_productivity","generic_followup"],"deferredModules":[],"capabilityIds":[],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":[null],"deferredModules":[],"capabilityIds":[],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":[123],"deferredModules":[],"capabilityIds":[],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":["pilot_preventive_retention"],"deferredModules":["crm"],"capabilityIds":[],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":["pilot_preventive_retention"],"deferredModules":["whatsapp","whatsapp"],"capabilityIds":[],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":["pilot_preventive_retention"],"deferredModules":[null],"capabilityIds":[],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":["pilot_preventive_retention"],"deferredModules":[],"capabilityIds":["FREE-TEXT"],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":["pilot_preventive_retention"],"deferredModules":[],"capabilityIds":["V11-F022","V11-F022"],"requestedPlan":"growth"}'::jsonb,
    '{"selectedKeys":["pilot_preventive_retention"],"deferredModules":[],"capabilityIds":[],"requestedPlan":"enterprise_free"}'::jsonb,
    '{"selectedKeys":["pilot_preventive_retention"],"deferredModules":[],"capabilityIds":[],"requestedPlan":null}'::jsonb
  ];

  FOREACH bad_payload IN ARRAY bad_payloads LOOP
    r := public.growth_admission_preparation_priorities(sess_a, 'save', 1, 1, 0, bad_payload);
    IF r->>'status' IS DISTINCT FROM 'invalid' THEN
      RAISE EXCEPTION 'failed to reject malformed priority payload % -> %', bad_payload, r;
    END IF;
  END LOOP;
  RAISE NOTICE 'PASS strict closed-vocabulary rejection (% malformed cases)', array_length(bad_payloads, 1);

  -- C) Valid save (rev 0 -> 1), idempotent retry, CAS conflict, and audit event
  SELECT count(*) INTO ev_before FROM public.onboarding_events WHERE event_type = 'commercial_preparation_priorities_saved';

  r := public.growth_admission_preparation_priorities(
    sess_a, 'save', 1, 1, 0,
    '{"selectedKeys":["pilot_preventive_retention","pilot_service_productivity"],"deferredModules":["whatsapp","social"],"capabilityIds":["V11-F022","V11-F057","V11-F105"],"requestedPlan":"growth"}'::jsonb
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'saved' IS DISTINCT FROM 'true'
     OR r->>'priorityRevision' IS DISTINCT FROM '1'
     OR r->>'executionAllowed' IS DISTINCT FROM 'false'
     OR r->>'ghlProvisioned' IS DISTINCT FROM 'false'
  THEN
    RAISE EXCEPTION 'valid priority save failed %', r;
  END IF;

  -- Idempotent retries with expected rev 0 AND expected rev 1 -> no duplicate event
  r := public.growth_admission_preparation_priorities(
    sess_a, 'save', 1, 1, 0,
    '{"selectedKeys":["pilot_preventive_retention","pilot_service_productivity"],"deferredModules":["whatsapp","social"],"capabilityIds":["V11-F022","V11-F057","V11-F105"],"requestedPlan":"growth"}'::jsonb
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'priorityRevision' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'idempotent retry rev-1 failed %', r;
  END IF;

  r := public.growth_admission_preparation_priorities(
    sess_a, 'save', 1, 1, 1,
    '{"selectedKeys":["pilot_preventive_retention","pilot_service_productivity"],"deferredModules":["whatsapp","social"],"capabilityIds":["V11-F022","V11-F057","V11-F105"],"requestedPlan":"growth"}'::jsonb
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'priorityRevision' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'idempotent retry current rev failed %', r;
  END IF;

  SELECT count(*) INTO ev_after FROM public.onboarding_events WHERE event_type = 'commercial_preparation_priorities_saved';
  IF ev_after - ev_before <> 1 THEN
    RAISE EXCEPTION 'idempotent retries created duplicate events: delta=%', ev_after - ev_before;
  END IF;

  -- CAS conflict with DIFFERENT payload at expected rev 0
  r := public.growth_admission_preparation_priorities(
    sess_a, 'save', 1, 1, 0,
    '{"selectedKeys":["pilot_b2b_acquisition"],"deferredModules":[],"capabilityIds":["V11-F010"],"requestedPlan":"growth"}'::jsonb
  );
  IF r->>'status' IS DISTINCT FROM 'conflict' THEN
    RAISE EXCEPTION 'stale CAS different payload accepted %', r;
  END IF;

  -- Recover matches saved values with stale=false
  r := public.growth_admission_preparation_priorities(sess_a, 'recover', 1, 1, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'found' IS DISTINCT FROM 'true'
     OR r->>'stale' IS DISTINCT FROM 'false'
     OR r->'selectedKeys' <> '["pilot_preventive_retention","pilot_service_productivity"]'::jsonb
     OR r->'deferredModules' <> '["whatsapp","social"]'::jsonb
     OR r->>'requestedPlan' IS DISTINCT FROM 'growth'
  THEN
    RAISE EXCEPTION 'recover after save mismatch %', r;
  END IF;

  -- Draft edit v1 -> v2 flags recovered priorities as stale=true until explicitly re-saved!
  r := public.growth_admission_draft(sess_a, 'save_progress', 1, draft_v2_a);
  IF r->>'version' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'draft A v2 failed %', r; END IF;

  r := public.growth_admission_preparation_priorities(sess_a, 'recover', 2, 1, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'found' IS DISTINCT FROM 'true'
     OR r->>'stale' IS DISTINCT FROM 'true'
     OR r->>'sourceVersion' IS DISTINCT FROM '1'
  THEN
    RAISE EXCEPTION 'cross-version stale detection failed %', r;
  END IF;

  -- D) A/B Isolation
  r := public.growth_admission_draft(sess_b, 'save_progress', 0, draft_v1_b);
  IF r->>'version' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'draft B v1 failed %', r; END IF;

  r := public.growth_admission_preparation_priorities(
    sess_b, 'save', 1, 0, 0,
    '{"selectedKeys":["appointment","corporate"],"deferredModules":["ecommerce_payments"],"capabilityIds":["V11-F033","V11-F024"],"requestedPlan":"scale"}'::jsonb
  );
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'priorityRevision' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'save B failed %', r;
  END IF;

  r := public.growth_admission_preparation_priorities(sess_a, 'recover', 2, 1, NULL, NULL);
  IF r->'selectedKeys' <> '["pilot_preventive_retention","pilot_service_productivity"]'::jsonb THEN
    RAISE EXCEPTION 'isolation breach A saw B %', r;
  END IF;
  r := public.growth_admission_preparation_priorities(sess_b, 'recover', 1, 0, NULL, NULL);
  IF r->'selectedKeys' <> '["appointment","corporate"]'::jsonb THEN
    RAISE EXCEPTION 'isolation breach B saw A %', r;
  END IF;

  -- E) OTP token rotation, expiry, revocation, and zero operational side effects
  r := public.growth_resume_verified_admission('00000000-0000-4000-8000-000000000081', 'prep-a@example.invalid', sess_a_rot);
  IF r->>'admitted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'token rotation failed %', r; END IF;

  r := public.growth_admission_preparation_priorities(sess_a, 'recover', 2, 1, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'old rotated token accepted %', r; END IF;

  r := public.growth_admission_preparation_priorities(sess_a_rot, 'recover', 2, 1, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'priorityRevision' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'rotated token failed to recover priorities %', r;
  END IF;

  UPDATE growth_admission_private.binding
  SET expires_at = clock_timestamp() - interval '1 second'
  WHERE session_hash = sess_b;

  r := public.growth_admission_preparation_priorities(sess_b, 'recover', 1, 0, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'expired session accepted %', r; END IF;

  PERFORM public.growth_admission_draft(sess_a_rot, 'revoke', NULL, NULL);
  r := public.growth_admission_preparation_priorities(sess_a_rot, 'recover', 2, 1, NULL, NULL);
  IF r->>'status' IS DISTINCT FROM 'unauthorized' THEN RAISE EXCEPTION 'revoked session accepted %', r; END IF;

  IF (SELECT count(*) FROM public.onboarding_sessions WHERE plan IS NOT NULL OR diagnostic IS NOT NULL OR commercial_trial_started_at IS NOT NULL OR provision IS DISTINCT FROM '{"status":"not_started"}'::jsonb) <> 0
     OR (SELECT count(*) FROM public.onboarding_form_outbox) <> 0
  THEN
    RAISE EXCEPTION 'unexpected operational side effects detected';
  END IF;

  RAISE NOTICE 'PASS preparation_priorities (08) functional, CAS, stale, isolation, rotation, expiry, revocation & zero side effects';
END $$;
RESET ROLE;
