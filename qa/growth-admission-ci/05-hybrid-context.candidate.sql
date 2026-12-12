-- CANDIDATE S3 MIGRATION ONLY. DISPOSABLE LOCAL POSTGRESQL / QA CI ONLY.
-- DO NOT APPLY TO HOSTED LAB OR PRODUCTION WITHOUT EXPLICIT S3 REVIEW AND OWNER AUTHORIZATION.
-- Reuses existing admission binding (02-persistence.candidate.sql) and transactional draft lock semantics (04-strategy-review.candidate.sql).
-- Privacy / Governance: stores ONLY server-keyed scoped HMAC-SHA256 digests (64 lowercase hex) of explicitly confirmed
-- whitelisted field values + closed-enum optional answers. Never stores raw PII, secrets, or free text;
-- never mutates plan, diagnostic, provision, trial, or automation states.

BEGIN;

CREATE TABLE growth_admission_private.hybrid_context (
  auth_user_id uuid PRIMARY KEY REFERENCES growth_admission_private.binding(auth_user_id) ON DELETE RESTRICT,
  draft_id uuid UNIQUE REFERENCES public.onboarding_sessions(id) ON DELETE RESTRICT,
  source_version integer NOT NULL CHECK (source_version >= 0 AND source_version < 2147483647),
  revision integer NOT NULL CHECK (revision > 0 AND revision < 2147483647),
  confirmed_hashes jsonb NOT NULL CHECK (
    jsonb_typeof(confirmed_hashes) = 'object'
    AND octet_length(confirmed_hashes::text) <= 2048
  ),
  optional_answers jsonb NOT NULL CHECK (
    jsonb_typeof(optional_answers) = 'object'
    AND octet_length(optional_answers::text) <= 512
  ),
  provenance jsonb NOT NULL CHECK (
    jsonb_typeof(provenance) = 'object'
    AND provenance->>'confirmedSource' = 'explicit_user_action'
    AND provenance->>'digestAlgorithm' = 'hmac-sha256-v1'
    AND octet_length(provenance::text) <= 2048
  ),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE growth_admission_private.hybrid_context ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON growth_admission_private.hybrid_context FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON growth_admission_private.hybrid_context TO service_role;

CREATE FUNCTION public.growth_admission_hybrid_context(
  p_session_hash text,
  p_action text,
  p_source_version integer,
  p_expected_revision integer,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  b growth_admission_private.binding%ROWTYPE;
  h growth_admission_private.hybrid_context%ROWTYPE;
  current_draft jsonb;
  v_revision integer;
  v_confirmed jsonb;
  v_optional jsonb;
  v_key text;
  v_jval jsonb;
  v_val text;
  v_confirmed_count integer;
  v_optional_count integer;
  v_allowed_fields text[] := ARRAY[
    'step2.businessName',
    'step2.oneLiner',
    'step2.icpType',
    'step3_b2b.targetIndustry',
    'step3_b2b.mainPain',
    'step3_b2c.mainPain',
    'step5.activeChannels'
  ];
BEGIN
  IF p_session_hash IS NULL OR p_session_hash !~ '^[0-9a-f]{64}$'
     OR p_action IS NULL OR p_action NOT IN ('recover', 'save')
     OR p_source_version IS NULL OR p_source_version < 0 OR p_source_version >= 2147483647
  THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  -- Reuse all ownership, expiry, revocation, and non-execution invariants under the same transaction locks.
  current_draft := public.growth_admission_draft(p_session_hash, 'recover_progress', NULL, NULL);
  IF current_draft->>'status' IS DISTINCT FROM 'ok' THEN
    RETURN current_draft;
  END IF;

  IF current_draft->>'version' IS DISTINCT FROM p_source_version::text THEN
    RETURN jsonb_build_object('status', 'conflict');
  END IF;

  SELECT * INTO b
  FROM growth_admission_private.binding
  WHERE session_hash = p_session_hash
  FOR UPDATE;

  IF NOT FOUND OR b.revoked_at IS NOT NULL OR b.expires_at <= clock_timestamp() THEN
    RETURN jsonb_build_object('status', 'unauthorized');
  END IF;

  SELECT * INTO h
  FROM growth_admission_private.hybrid_context
  WHERE auth_user_id = b.auth_user_id
  FOR UPDATE;

  IF FOUND THEN
    -- Never allow cross-draft identity switching once bound to a draft_id.
    IF h.draft_id IS NOT NULL AND (b.draft_id IS NULL OR h.draft_id <> b.draft_id) THEN
      RETURN jsonb_build_object('status', 'conflict');
    END IF;
    v_revision := h.revision;
  ELSE
    v_revision := 0;
  END IF;

  IF p_action = 'recover' THEN
    IF v_revision = 0 THEN
      RETURN jsonb_build_object('status', 'ok', 'found', false, 'revision', 0);
    END IF;
    RETURN jsonb_build_object(
      'status', 'ok',
      'found', true,
      'sourceVersion', h.source_version,
      'revision', h.revision,
      'confirmedHashes', h.confirmed_hashes,
      'optionalAnswers', h.optional_answers,
      'provenance', h.provenance
    );
  END IF;

  -- Validate save payload strictly (zero NULL bypasses, strict JSON string typing, closed enums, bounded lengths).
  IF p_expected_revision IS NULL OR p_expected_revision < 0 OR p_expected_revision >= 2147483646
     OR p_payload IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
     OR octet_length(p_payload::text) > 3072
     OR NOT (p_payload ?& ARRAY['confirmedHashes', 'optionalAnswers'])
     OR (SELECT count(*) FROM jsonb_object_keys(p_payload)) <> 2
  THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  v_confirmed := p_payload->'confirmedHashes';
  v_optional := p_payload->'optionalAnswers';

  IF v_confirmed IS NULL OR jsonb_typeof(v_confirmed) IS DISTINCT FROM 'object'
     OR octet_length(v_confirmed::text) > 2048
     OR v_optional IS NULL OR jsonb_typeof(v_optional) IS DISTINCT FROM 'object'
     OR octet_length(v_optional::text) > 512
  THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  SELECT count(*)::integer INTO v_confirmed_count FROM jsonb_object_keys(v_confirmed);
  SELECT count(*)::integer INTO v_optional_count FROM jsonb_object_keys(v_optional);

  IF v_confirmed_count > 7 OR v_optional_count > 3 THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  -- Before first saved draft (version 0, draft_id IS NULL), no captured fields exist to confirm.
  IF (p_source_version = 0 OR b.draft_id IS NULL) AND v_confirmed_count > 0 THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  -- Require JSON string type via jsonb_each + jsonb_typeof(...) IS DISTINCT FROM 'string' to prevent SQL NULL bypasses.
  FOR v_key, v_jval IN SELECT key, value FROM jsonb_each(v_confirmed) LOOP
    IF v_key IS NULL
       OR NOT (v_key = ANY(v_allowed_fields))
       OR jsonb_typeof(v_jval) IS DISTINCT FROM 'string'
    THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
    v_val := v_jval #>> '{}';
    IF v_val IS NULL OR length(v_val) <> 64 OR v_val !~ '^[0-9a-f]{64}$' THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
  END LOOP;

  -- Optional answers must be JSON strings matching the closed enum contract.
  FOR v_key, v_jval IN SELECT key, value FROM jsonb_each(v_optional) LOOP
    IF v_key IS NULL
       OR v_key NOT IN ('goal', 'obstacle', 'handling')
       OR jsonb_typeof(v_jval) IS DISTINCT FROM 'string'
    THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
    v_val := v_jval #>> '{}';
    IF v_val IS NULL
       OR length(v_val) > 32
       OR (v_key = 'goal' AND v_val NOT IN ('leads', 'sales', 'appointments', 'retention', 'mixed', 'unknown'))
       OR (v_key = 'obstacle' AND v_val NOT IN ('demand', 'followup', 'conversion', 'qualification', 'capacity', 'mixed_journey', 'other', 'unknown'))
       OR (v_key = 'handling' AND v_val NOT IN ('manual', 'automated', 'hybrid', 'unknown'))
    THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
  END LOOP;

  -- Idempotent immediate retry: identical payload at current or immediately preceding revision creates no duplicate event.
  IF v_revision > 0
     AND p_expected_revision IN (v_revision, v_revision - 1)
     AND h.source_version = p_source_version
     AND h.confirmed_hashes = v_confirmed
     AND h.optional_answers = v_optional
  THEN
    RETURN jsonb_build_object('status', 'ok', 'saved', true, 'revision', v_revision);
  END IF;

  IF p_expected_revision <> v_revision THEN
    RETURN jsonb_build_object('status', 'conflict');
  END IF;

  INSERT INTO growth_admission_private.hybrid_context (
    auth_user_id,
    draft_id,
    source_version,
    revision,
    confirmed_hashes,
    optional_answers,
    provenance
  )
  VALUES (
    b.auth_user_id,
    b.draft_id,
    p_source_version,
    v_revision + 1,
    v_confirmed,
    v_optional,
    jsonb_build_object(
      'confirmedSource', 'explicit_user_action',
      'digestAlgorithm', 'hmac-sha256-v1',
      'sourceVersion', p_source_version,
      'updatedAt', clock_timestamp()
    )
  )
  ON CONFLICT (auth_user_id) DO UPDATE SET
    draft_id = excluded.draft_id,
    source_version = excluded.source_version,
    revision = excluded.revision,
    confirmed_hashes = excluded.confirmed_hashes,
    optional_answers = excluded.optional_answers,
    provenance = excluded.provenance,
    updated_at = clock_timestamp();

  IF b.draft_id IS NOT NULL THEN
    INSERT INTO public.onboarding_events (session_id, event_key, event_type, actor_id, details)
    VALUES (
      b.draft_id,
      'growth_hybrid_context_' || p_source_version || '_' || (v_revision + 1),
      'commercial_hybrid_context_saved',
      'commercial:' || b.auth_user_id::text,
      jsonb_build_object(
        'sourceVersion', p_source_version,
        'revision', v_revision + 1,
        'confirmedCount', v_confirmed_count,
        'optionalKeys', (SELECT coalesce(jsonb_agg(k ORDER BY k), '[]'::jsonb) FROM jsonb_object_keys(v_optional) AS t(k))
      )
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'saved', true, 'revision', v_revision + 1);
END $$;

REVOKE ALL ON FUNCTION public.growth_admission_hybrid_context(text, text, integer, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.growth_admission_hybrid_context(text, text, integer, integer, jsonb) TO service_role;

COMMIT;
