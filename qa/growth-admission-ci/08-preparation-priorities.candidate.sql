-- CANDIDATE S3 MIGRATION ONLY. DISPOSABLE LOCAL POSTGRESQL / QA CI ONLY.
-- DO NOT APPLY TO HOSTED LAB OR PRODUCTION WITHOUT EXPLICIT S3 REVIEW AND OWNER AUTHORIZATION.
-- Reuses existing admission binding (02-persistence.candidate.sql) and hybrid_context revision semantics (05-hybrid-context.candidate.sql).
-- Purpose (P0-5): Persist customer-selected commercial preparation priorities (`selected_keys`, `deferred_modules`,
-- deduplicated `capability_ids`, commercial reference `requested_plan`) so assisted Growth OS / HighLevel account
-- setup can reuse explicit customer preferences across reloads and OTP re-entry.
-- Privacy & Governance:
--   - Strict closed vocabulary ONLY (26 allowlisted priority keys, 11 optional module IDs, V11-F### capability IDs, plan ref).
--   - ZERO PII, ZERO free text, ZERO credentials/OAuth/OTP/card/DNS fields.
--   - NEVER mutates `onboarding_sessions.plan`, `diagnostic`, `provision`, `commercial_trial_started_at`, or `onboarding_form_outbox`.
--   - `executionAllowed` and `ghlProvisioned` are ALWAYS `false` (preparation preference capture only, never activation).

BEGIN;

CREATE TABLE growth_admission_private.preparation_priorities (
  auth_user_id uuid PRIMARY KEY REFERENCES growth_admission_private.binding(auth_user_id) ON DELETE RESTRICT,
  draft_id uuid UNIQUE REFERENCES public.onboarding_sessions(id) ON DELETE RESTRICT,
  source_version integer NOT NULL CHECK (source_version >= 0 AND source_version < 2147483647),
  context_revision integer NOT NULL CHECK (context_revision >= 0 AND context_revision < 2147483647),
  priority_revision integer NOT NULL CHECK (priority_revision > 0 AND priority_revision < 2147483647),
  selected_keys jsonb NOT NULL CHECK (
    jsonb_typeof(selected_keys) = 'array'
    AND jsonb_array_length(selected_keys) <= 3
    AND octet_length(selected_keys::text) <= 256
  ),
  deferred_modules jsonb NOT NULL CHECK (
    jsonb_typeof(deferred_modules) = 'array'
    AND jsonb_array_length(deferred_modules) <= 11
    AND octet_length(deferred_modules::text) <= 512
  ),
  capability_ids jsonb NOT NULL CHECK (
    jsonb_typeof(capability_ids) = 'array'
    AND jsonb_array_length(capability_ids) <= 47
    AND octet_length(capability_ids::text) <= 1024
  ),
  requested_plan text NOT NULL DEFAULT '' CHECK (requested_plan IN ('', 'growth', 'scale')),
  provenance jsonb NOT NULL CHECK (
    jsonb_typeof(provenance) = 'object'
    AND provenance->>'selectionSource' = 'explicit_user_action'
    AND provenance->>'executionAllowed' = 'false'
    AND provenance->>'ghlProvisioned' = 'false'
    AND octet_length(provenance::text) <= 1024
  ),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE growth_admission_private.preparation_priorities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON growth_admission_private.preparation_priorities FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON growth_admission_private.preparation_priorities TO service_role;

CREATE FUNCTION public.growth_admission_preparation_priorities(
  p_session_hash text,
  p_action text,
  p_source_version integer,
  p_context_revision integer,
  p_expected_priority_revision integer,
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
  p growth_admission_private.preparation_priorities%ROWTYPE;
  current_draft jsonb;
  v_live_context_revision integer := 0;
  v_priority_revision integer := 0;
  v_selected jsonb;
  v_deferred jsonb;
  v_caps jsonb;
  v_plan_jval jsonb;
  v_plan text;
  v_elem jsonb;
  v_str text;
  v_seen text[];
  v_allowed_keys text[] := ARRAY[
    'pilot_preventive_retention',
    'pilot_b2b_acquisition',
    'pilot_service_productivity',
    'pilot_consumer_sales',
    'pilot_fleet_sales',
    'pilot_after_sales',
    'pilot_segmented_acquisition',
    'pilot_referral_partners',
    'pilot_quotes_followup',
    'generic_followup',
    'qualification',
    'followup',
    'renewal',
    'discovery',
    'proposal',
    'expansion',
    'appointment',
    'corporate',
    'service',
    'orders',
    'lifecycle',
    'checkout',
    'rfq',
    'reorder',
    'enrollment',
    'continuity'
  ];
  v_allowed_deferred text[] := ARRAY[
    'calendar',
    'web_landing',
    'email_marketing',
    'personal_inbox',
    'whatsapp',
    'social',
    'google_business',
    'conversation_ai',
    'automations',
    'ecommerce_payments',
    'team_reports'
  ];
BEGIN
  IF p_session_hash IS NULL OR p_session_hash !~ '^[0-9a-f]{64}$'
     OR p_action IS NULL OR p_action NOT IN ('recover', 'save')
     OR p_source_version IS NULL OR p_source_version < 0 OR p_source_version >= 2147483647
     OR p_context_revision IS NULL OR p_context_revision < 0 OR p_context_revision >= 2147483647
  THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  -- Canonical lock order: binding -> onboarding_sessions -> hybrid_context -> preparation_priorities.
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
  FOR SHARE;

  IF FOUND THEN
    v_live_context_revision := h.revision;
  ELSE
    v_live_context_revision := 0;
  END IF;

  SELECT * INTO p
  FROM growth_admission_private.preparation_priorities
  WHERE auth_user_id = b.auth_user_id
  FOR UPDATE;

  IF FOUND THEN
    IF p.draft_id IS NOT NULL AND (b.draft_id IS NULL OR p.draft_id <> b.draft_id) THEN
      RETURN jsonb_build_object('status', 'conflict');
    END IF;
    v_priority_revision := p.priority_revision;
  ELSE
    v_priority_revision := 0;
  END IF;

  IF p_action = 'recover' THEN
    IF v_priority_revision = 0 THEN
      RETURN jsonb_build_object(
        'status', 'ok',
        'found', false,
        'priorityRevision', 0,
        'executionAllowed', false,
        'ghlProvisioned', false
      );
    END IF;
    RETURN jsonb_build_object(
      'status', 'ok',
      'found', true,
      'sourceVersion', p.source_version,
      'contextRevision', p.context_revision,
      'priorityRevision', p.priority_revision,
      'selectedKeys', p.selected_keys,
      'deferredModules', p.deferred_modules,
      'capabilityIds', p.capability_ids,
      'requestedPlan', p.requested_plan,
      'stale', (p.source_version <> p_source_version OR p.context_revision <> v_live_context_revision),
      'provenance', p.provenance,
      'executionAllowed', false,
      'ghlProvisioned', false
    );
  END IF;

  -- Save MUST match live hybrid_context revision to prevent persisting priorities against stale context.
  IF p_context_revision <> v_live_context_revision THEN
    RETURN jsonb_build_object('status', 'conflict', 'reason', 'context_revision_mismatch');
  END IF;

  IF p_expected_priority_revision IS NULL OR p_expected_priority_revision < 0 OR p_expected_priority_revision >= 2147483646
     OR p_payload IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
     OR octet_length(p_payload::text) > 2048
     OR NOT (p_payload ?& ARRAY['selectedKeys', 'deferredModules', 'capabilityIds', 'requestedPlan'])
     OR (SELECT count(*) FROM jsonb_object_keys(p_payload)) <> 4
  THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  v_selected := p_payload->'selectedKeys';
  v_deferred := p_payload->'deferredModules';
  v_caps := p_payload->'capabilityIds';
  v_plan_jval := p_payload->'requestedPlan';

  IF v_selected IS NULL OR jsonb_typeof(v_selected) IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_selected) > 3
     OR octet_length(v_selected::text) > 256
     OR v_deferred IS NULL OR jsonb_typeof(v_deferred) IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_deferred) > 11
     OR octet_length(v_deferred::text) > 512
     OR v_caps IS NULL OR jsonb_typeof(v_caps) IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_caps) > 47
     OR octet_length(v_caps::text) > 1024
     OR v_plan_jval IS NULL OR jsonb_typeof(v_plan_jval) IS DISTINCT FROM 'string'
  THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  v_plan := v_plan_jval #>> '{}';
  IF v_plan IS NULL OR v_plan NOT IN ('', 'growth', 'scale') THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  -- Before first saved draft (version 0 / draft_id IS NULL), cannot persist offer-specific priority keys.
  IF (p_source_version = 0 OR b.draft_id IS NULL) AND jsonb_array_length(v_selected) > 0 THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  -- Validate selectedKeys: unique JSON strings from strict 26-key allowlist.
  v_seen := ARRAY[]::text[];
  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_selected) LOOP
    IF jsonb_typeof(v_elem) IS DISTINCT FROM 'string' THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
    v_str := v_elem #>> '{}';
    IF v_str IS NULL OR NOT (v_str = ANY(v_allowed_keys)) OR v_str = ANY(v_seen) THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
    v_seen := array_append(v_seen, v_str);
  END LOOP;

  -- Validate deferredModules: unique JSON strings from strict 11-module optional allowlist.
  v_seen := ARRAY[]::text[];
  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_deferred) LOOP
    IF jsonb_typeof(v_elem) IS DISTINCT FROM 'string' THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
    v_str := v_elem #>> '{}';
    IF v_str IS NULL OR NOT (v_str = ANY(v_allowed_deferred)) OR v_str = ANY(v_seen) THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
    v_seen := array_append(v_seen, v_str);
  END LOOP;

  -- Validate capabilityIds: unique JSON strings matching V11-F### (candidate catalog IDs only).
  v_seen := ARRAY[]::text[];
  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_caps) LOOP
    IF jsonb_typeof(v_elem) IS DISTINCT FROM 'string' THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
    v_str := v_elem #>> '{}';
    IF v_str IS NULL OR v_str !~ '^V11-F[0-9]{3}$' OR v_str = ANY(v_seen) THEN
      RETURN jsonb_build_object('status', 'invalid');
    END IF;
    v_seen := array_append(v_seen, v_str);
  END LOOP;

  -- Idempotent immediate retry: identical payload at current or immediately preceding revision -> no duplicate event.
  IF v_priority_revision > 0
     AND p_expected_priority_revision IN (v_priority_revision, v_priority_revision - 1)
     AND p.source_version = p_source_version
     AND p.context_revision = p_context_revision
     AND p.selected_keys = v_selected
     AND p.deferred_modules = v_deferred
     AND p.capability_ids = v_caps
     AND p.requested_plan = v_plan
  THEN
    RETURN jsonb_build_object(
      'status', 'ok',
      'saved', true,
      'sourceVersion', p_source_version,
      'contextRevision', p_context_revision,
      'priorityRevision', v_priority_revision,
      'executionAllowed', false,
      'ghlProvisioned', false
    );
  END IF;

  IF p_expected_priority_revision <> v_priority_revision THEN
    RETURN jsonb_build_object('status', 'conflict');
  END IF;

  INSERT INTO growth_admission_private.preparation_priorities (
    auth_user_id,
    draft_id,
    source_version,
    context_revision,
    priority_revision,
    selected_keys,
    deferred_modules,
    capability_ids,
    requested_plan,
    provenance
  )
  VALUES (
    b.auth_user_id,
    b.draft_id,
    p_source_version,
    p_context_revision,
    v_priority_revision + 1,
    v_selected,
    v_deferred,
    v_caps,
    v_plan,
    jsonb_build_object(
      'selectionSource', 'explicit_user_action',
      'executionAllowed', 'false',
      'ghlProvisioned', 'false',
      'sourceVersion', p_source_version,
      'contextRevision', p_context_revision,
      'updatedAt', clock_timestamp()
    )
  )
  ON CONFLICT (auth_user_id) DO UPDATE SET
    draft_id = excluded.draft_id,
    source_version = excluded.source_version,
    context_revision = excluded.context_revision,
    priority_revision = excluded.priority_revision,
    selected_keys = excluded.selected_keys,
    deferred_modules = excluded.deferred_modules,
    capability_ids = excluded.capability_ids,
    requested_plan = excluded.requested_plan,
    provenance = excluded.provenance,
    updated_at = clock_timestamp();

  IF b.draft_id IS NOT NULL THEN
    INSERT INTO public.onboarding_events (session_id, event_key, event_type, actor_id, details)
    VALUES (
      b.draft_id,
      'growth_prep_priorities_' || p_source_version || '_' || p_context_revision || '_' || (v_priority_revision + 1),
      'commercial_preparation_priorities_saved',
      'commercial:' || b.auth_user_id::text,
      jsonb_build_object(
        'sourceVersion', p_source_version,
        'contextRevision', p_context_revision,
        'priorityRevision', v_priority_revision + 1,
        'selectedCount', jsonb_array_length(v_selected),
        'deferredCount', jsonb_array_length(v_deferred),
        'capabilityCount', jsonb_array_length(v_caps),
        'executionAllowed', false,
        'ghlProvisioned', false
      )
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok',
    'saved', true,
    'sourceVersion', p_source_version,
    'contextRevision', p_context_revision,
    'priorityRevision', v_priority_revision + 1,
    'executionAllowed', false,
    'ghlProvisioned', false
  );
END $$;

REVOKE ALL ON FUNCTION public.growth_admission_preparation_priorities(text, text, integer, integer, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.growth_admission_preparation_priorities(text, text, integer, integer, integer, jsonb) TO service_role;

COMMIT;
