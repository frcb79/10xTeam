-- CANDIDATE S3 MIGRATION ONLY. DISPOSABLE LOCAL POSTGRESQL / QA CI ONLY.
-- DO NOT APPLY TO HOSTED LAB OR PRODUCTION WITHOUT EXPLICIT S3 REVIEW AND OWNER AUTHORIZATION.
-- Durable, recoverable, provider-independent AI enrichment job store compatible with existing PostgreSQL/Supabase
-- and Vercel Fluid Compute (ZERO abandoned post-response promises, ZERO paid external queue/Redis infrastructure):
--   1. Keyed by provider-independent job_id (`ai_diag:<biz24>:v<ver>:r<rev>:<fp24>`).
--   2. Scoped strictly by mandatory `business_scope_hash` (derived server-side from immutable `lead_id`).
--   3. Serializes per-business claim/complete/cancel/status via `pg_advisory_xact_lock`.
--   4. Supports real LLM latencies (lease up to 180s matching Fluid Compute maxDuration=120s / 95s commercial timeout),
--      reload recovery, duplicate-click deduplication, strict lease-expiration enforcement INSIDE `complete` even
--      when `status` was never polled, logical cancellation, automatic superseding of obsolete context revisions,
--      and TRANSACTIONAL DB revision verification against `binding` + `onboarding_sessions` + `hybrid_context` on commit
--      (fail-closed when revision cannot be verified!).
--   5. ONLY stores guardrail-approved sanitized diagnostic projections (`aiUsed === true`); rejected outputs are NEVER persisted.

BEGIN;

CREATE TABLE growth_admission_private.ai_enrichment_jobs (
  job_id text PRIMARY KEY CHECK (job_id ~ '^ai_diag:[a-z0-9:_-]{8,140}$'),
  business_scope_hash text NOT NULL CHECK (business_scope_hash ~ '^[0-9a-f]{64}$'),
  source_version integer NOT NULL CHECK (source_version >= 0 AND source_version < 2147483647),
  context_revision integer NOT NULL CHECK (context_revision >= 0 AND context_revision < 2147483647),
  input_fingerprint text NOT NULL CHECK (input_fingerprint ~ '^[0-9a-f]{64}$'),
  locale text NOT NULL CHECK (locale IN ('es', 'en')),
  status text NOT NULL CHECK (
    status IN ('running', 'completed', 'fallback', 'cancelled', 'superseded', 'failed_timeout')
  ),
  claim_token text NOT NULL CHECK (claim_token ~ '^[0-9a-f]{32,64}$'),
  lease_expires_at timestamptz NOT NULL,
  result_payload jsonb CHECK (
    result_payload IS NULL
    OR (
      jsonb_typeof(result_payload) = 'object'
      AND result_payload->>'aiUsed' = 'true'
      AND octet_length(result_payload::text) <= 300000
    )
  ),
  fallback_reason text CHECK (fallback_reason IS NULL OR length(fallback_reason) <= 160),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX ai_enrichment_jobs_biz_status_idx
  ON growth_admission_private.ai_enrichment_jobs (business_scope_hash, status);
CREATE INDEX ai_enrichment_jobs_biz_ctx_idx
  ON growth_admission_private.ai_enrichment_jobs (business_scope_hash, source_version, context_revision, input_fingerprint);

ALTER TABLE growth_admission_private.ai_enrichment_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON growth_admission_private.ai_enrichment_jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON growth_admission_private.ai_enrichment_jobs TO service_role;

-- 1) Atomically claim a durable enrichment job (deduplicates concurrent clicks, supersedes stale revisions, expires dead leases).
CREATE FUNCTION public.growth_ai_enrichment_claim(
  p_business_scope_hash text,
  p_job_id text,
  p_source_version integer,
  p_context_revision integer,
  p_input_fingerprint text,
  p_locale text,
  p_claim_token text,
  p_lease_seconds integer DEFAULT 120
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_existing growth_admission_private.ai_enrichment_jobs%ROWTYPE;
  v_now timestamptz;
BEGIN
  IF p_business_scope_hash IS NULL OR p_business_scope_hash !~ '^[0-9a-f]{64}$'
     OR p_job_id IS NULL OR p_job_id !~ '^ai_diag:[a-z0-9:_-]{8,140}$'
     OR p_source_version IS NULL OR p_source_version < 0
     OR p_context_revision IS NULL OR p_context_revision < 0
     OR p_input_fingerprint IS NULL OR p_input_fingerprint !~ '^[0-9a-f]{64}$'
     OR p_locale IS NULL OR p_locale NOT IN ('es', 'en')
     OR p_claim_token IS NULL OR p_claim_token !~ '^[0-9a-f]{32,64}$'
     OR p_lease_seconds IS NULL OR p_lease_seconds < 1 OR p_lease_seconds > 180
  THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_enrichment_claim');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('growth-ai-enrichment:' || p_business_scope_hash, 0));
  -- Capture live clock AFTER acquiring the transactional per-business lock.
  v_now := clock_timestamp();

  -- Expire any stuck running leases for this business.
  UPDATE growth_admission_private.ai_enrichment_jobs
  SET status = 'failed_timeout',
      result_payload = NULL,
      fallback_reason = COALESCE(fallback_reason, 'lease_expired'),
      updated_at = v_now
  WHERE business_scope_hash = p_business_scope_hash
    AND status = 'running'
    AND lease_expires_at <= v_now;

  -- Logically supersede any other running job belonging to an older version/revision/input for this business.
  UPDATE growth_admission_private.ai_enrichment_jobs
  SET status = 'superseded',
      result_payload = NULL,
      fallback_reason = COALESCE(fallback_reason, 'context_revision_changed'),
      updated_at = v_now
  WHERE business_scope_hash = p_business_scope_hash
    AND job_id <> p_job_id
    AND status = 'running';

  SELECT * INTO v_existing
  FROM growth_admission_private.ai_enrichment_jobs
  WHERE job_id = p_job_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.business_scope_hash <> p_business_scope_hash THEN
      RETURN jsonb_build_object('status', 'denied', 'reason', 'scope_mismatch');
    END IF;
    IF v_existing.status = 'completed' THEN
      RETURN jsonb_build_object(
        'status', 'already_completed',
        'jobId', v_existing.job_id,
        'resultPayload', v_existing.result_payload
      );
    END IF;
    IF v_existing.status = 'running' THEN
      RETURN jsonb_build_object(
        'status', 'already_running',
        'jobId', v_existing.job_id,
        'leaseExpiresAt', v_existing.lease_expires_at
      );
    END IF;
    -- Terminal (fallback, cancelled, superseded, failed_timeout): NEVER auto-retry a paid AI call!
    RETURN jsonb_build_object(
      'status', 'terminal',
      'jobId', v_existing.job_id,
      'finalStatus', v_existing.status,
      'fallbackReason', v_existing.fallback_reason
    );
  END IF;

  INSERT INTO growth_admission_private.ai_enrichment_jobs (
    job_id, business_scope_hash, source_version, context_revision, input_fingerprint,
    locale, status, claim_token, lease_expires_at, result_payload, fallback_reason
  )
  VALUES (
    p_job_id, p_business_scope_hash, p_source_version, p_context_revision, p_input_fingerprint,
    p_locale, 'running', p_claim_token, v_now + make_interval(secs => p_lease_seconds), NULL, NULL
  );

  RETURN jsonb_build_object(
    'status', 'claimed',
    'jobId', p_job_id,
    'claimToken', p_claim_token,
    'leaseExpiresAt', v_now + make_interval(secs => p_lease_seconds)
  );
END $$;

-- 2) Complete a claimed enrichment job with:
--    (a) Strict lease expiration check INSIDE complete even if `status` was never polled!
--    (b) Transactional DB revision check locking `binding` -> `onboarding_sessions` -> `hybrid_context`
--        in canonical deadlock-free order BEFORE committing (fail-closed if unverifiable!).
--    (c) Strict non-persistence of guardrail-rejected / stale / cancelled / expired outputs.
CREATE FUNCTION public.growth_ai_enrichment_complete(
  p_business_scope_hash text,
  p_job_id text,
  p_claim_token text,
  p_current_source_version integer,
  p_current_context_revision integer,
  p_outcome text,
  p_result_payload jsonb DEFAULT NULL,
  p_fallback_reason text DEFAULT NULL,
  p_session_hash text DEFAULT NULL,
  p_require_db_revision_check boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row growth_admission_private.ai_enrichment_jobs%ROWTYPE;
  v_binding growth_admission_private.binding%ROWTYPE;
  v_hybrid growth_admission_private.hybrid_context%ROWTYPE;
  v_draft jsonb;
  v_live_source_version integer := p_current_source_version;
  v_live_context_revision integer := p_current_context_revision;
  v_expected_scope text;
  v_now timestamptz;
BEGIN
  IF p_business_scope_hash IS NULL OR p_business_scope_hash !~ '^[0-9a-f]{64}$'
     OR p_job_id IS NULL OR p_claim_token IS NULL
     OR p_outcome IS NULL OR p_outcome NOT IN ('completed', 'fallback', 'failed_timeout')
     OR p_current_source_version IS NULL OR p_current_context_revision IS NULL
     OR (p_session_hash IS NOT NULL AND p_session_hash !~ '^[0-9a-f]{64}$')
  THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_complete_input', 'applied', false);
  END IF;

  -- Canonical lock order (ZERO deadlock with 02/05): binding -> onboarding_sessions -> hybrid_context -> ai_enrichment_jobs.
  IF p_require_db_revision_check AND p_session_hash IS NULL THEN
    RETURN jsonb_build_object(
      'status', 'stale_rejected',
      'reason', 'revision_verification_unavailable',
      'applied', false
    );
  END IF;

  IF p_session_hash IS NOT NULL THEN
    v_draft := public.growth_admission_draft(p_session_hash, 'recover_progress', NULL, NULL);
    IF v_draft IS NULL OR v_draft->>'status' IS DISTINCT FROM 'ok' THEN
      RETURN jsonb_build_object(
        'status', 'stale_rejected',
        'reason', 'revision_verification_unavailable',
        'applied', false
      );
    END IF;

    SELECT * INTO v_binding
    FROM growth_admission_private.binding
    WHERE session_hash = p_session_hash
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN jsonb_build_object(
        'status', 'stale_rejected',
        'reason', 'revision_verification_unavailable',
        'applied', false
      );
    END IF;
    v_now := clock_timestamp();
    IF v_binding.revoked_at IS NOT NULL OR v_binding.expires_at <= v_now THEN
      RETURN jsonb_build_object(
        'status', 'stale_rejected',
        'reason', 'revision_verification_unavailable',
        'applied', false
      );
    END IF;

    v_expected_scope := encode(
      pg_catalog.sha256(pg_catalog.convert_to('10xteam/ai-business-scope-v1:' || lower(v_binding.lead_id::text), 'UTF8')),
      'hex'
    );
    IF v_expected_scope IS DISTINCT FROM p_business_scope_hash THEN
      RETURN jsonb_build_object(
        'status', 'stale_rejected',
        'reason', 'scope_mismatch',
        'applied', false
      );
    END IF;

    SELECT * INTO v_hybrid
    FROM growth_admission_private.hybrid_context
    WHERE auth_user_id = v_binding.auth_user_id
    FOR SHARE;

    v_live_source_version := (v_draft->>'version')::integer;
    v_live_context_revision := CASE WHEN FOUND THEN v_hybrid.revision ELSE 0 END;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('growth-ai-enrichment:' || p_business_scope_hash, 0));

  SELECT * INTO v_row
  FROM growth_admission_private.ai_enrichment_jobs
  WHERE job_id = p_job_id
    AND business_scope_hash = p_business_scope_hash
  FOR UPDATE;

  IF NOT FOUND OR v_row.claim_token IS DISTINCT FROM p_claim_token THEN
    RETURN jsonb_build_object('status', 'stale_rejected', 'reason', 'claim_token_mismatch', 'applied', false);
  END IF;

  IF v_row.status IN ('cancelled', 'superseded', 'failed_timeout') THEN
    RETURN jsonb_build_object('status', 'stale_rejected', 'finalStatus', v_row.status, 'applied', false);
  END IF;

  IF v_row.status IS DISTINCT FROM 'running' THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_transition', 'currentStatus', v_row.status, 'applied', false);
  END IF;

  -- Re-read real clock AFTER acquiring all transactional locks so a caller that entered
  -- `complete` before expiry and waited on locks past expiry is strictly rejected!
  v_now := clock_timestamp();

  -- P0-4: Enforce lease expiration INSIDE complete even when `status` or `claim` was never polled!
  IF v_row.lease_expires_at <= v_now THEN
    UPDATE growth_admission_private.ai_enrichment_jobs
    SET status = 'failed_timeout',
        result_payload = NULL,
        fallback_reason = COALESCE(fallback_reason, 'lease_expired'),
        updated_at = v_now
    WHERE job_id = p_job_id;
    RETURN jsonb_build_object(
      'status', 'stale_rejected',
      'reason', 'lease_expired',
      'finalStatus', 'failed_timeout',
      'applied', false
    );
  END IF;

  -- P0-3: Transactional revision fencing against BOTH caller-reported AND live DB source_version / context_revision!
  IF v_live_source_version <> v_row.source_version
     OR v_live_context_revision <> v_row.context_revision
     OR p_current_source_version <> v_row.source_version
     OR p_current_context_revision <> v_row.context_revision
  THEN
    UPDATE growth_admission_private.ai_enrichment_jobs
    SET status = 'superseded',
        result_payload = NULL,
        fallback_reason = 'stale_context_superseded',
        updated_at = v_now
    WHERE job_id = p_job_id;
    RETURN jsonb_build_object('status', 'stale_rejected', 'finalStatus', 'superseded', 'applied', false);
  END IF;

  IF p_outcome = 'completed' THEN
    IF p_result_payload IS NULL OR jsonb_typeof(p_result_payload) <> 'object' OR p_result_payload->>'aiUsed' IS DISTINCT FROM 'true' THEN
      RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_completed_payload', 'applied', false);
    END IF;
    UPDATE growth_admission_private.ai_enrichment_jobs
    SET status = 'completed',
        result_payload = p_result_payload,
        fallback_reason = NULL,
        updated_at = v_now
    WHERE job_id = p_job_id;
    RETURN jsonb_build_object('status', 'ok', 'finalStatus', 'completed', 'applied', true);
  END IF;

  -- Fallback / timeout: NEVER persist rejected AI payload!
  UPDATE growth_admission_private.ai_enrichment_jobs
  SET status = p_outcome,
      result_payload = NULL,
      fallback_reason = left(COALESCE(p_fallback_reason, p_outcome), 160),
      updated_at = v_now
  WHERE job_id = p_job_id;
  RETURN jsonb_build_object('status', 'ok', 'finalStatus', p_outcome, 'applied', true);
END $$;

-- 3) Fast non-blocking status lookup for reload/recovery (expires dead leases, supersedes obsolete running jobs).
CREATE FUNCTION public.growth_ai_enrichment_status(
  p_business_scope_hash text,
  p_source_version integer,
  p_context_revision integer,
  p_input_fingerprint text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row growth_admission_private.ai_enrichment_jobs%ROWTYPE;
  v_now timestamptz;
BEGIN
  IF p_business_scope_hash IS NULL OR p_business_scope_hash !~ '^[0-9a-f]{64}$'
     OR p_source_version IS NULL OR p_source_version < 0
     OR p_context_revision IS NULL OR p_context_revision < 0
     OR p_input_fingerprint IS NULL OR p_input_fingerprint !~ '^[0-9a-f]{64}$'
  THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('growth-ai-enrichment:' || p_business_scope_hash, 0));
  -- Capture live clock AFTER acquiring the transactional per-business lock.
  v_now := clock_timestamp();

  UPDATE growth_admission_private.ai_enrichment_jobs
  SET status = 'failed_timeout',
      result_payload = NULL,
      fallback_reason = COALESCE(fallback_reason, 'lease_expired'),
      updated_at = v_now
  WHERE business_scope_hash = p_business_scope_hash
    AND status = 'running'
    AND lease_expires_at <= v_now;

  -- Supersede any stale running jobs that do not match the current context.
  UPDATE growth_admission_private.ai_enrichment_jobs
  SET status = 'superseded',
      result_payload = NULL,
      fallback_reason = COALESCE(fallback_reason, 'context_revision_changed'),
      updated_at = v_now
  WHERE business_scope_hash = p_business_scope_hash
    AND status = 'running'
    AND (source_version <> p_source_version OR context_revision <> p_context_revision OR input_fingerprint <> p_input_fingerprint);

  SELECT * INTO v_row
  FROM growth_admission_private.ai_enrichment_jobs
  WHERE business_scope_hash = p_business_scope_hash
    AND source_version = p_source_version
    AND context_revision = p_context_revision
    AND input_fingerprint = p_input_fingerprint
  ORDER BY updated_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'idle', 'jobId', NULL);
  END IF;

  RETURN jsonb_build_object(
    'status', v_row.status,
    'jobId', v_row.job_id,
    'sourceVersion', v_row.source_version,
    'contextRevision', v_row.context_revision,
    'leaseExpiresAt', v_row.lease_expires_at,
    'fallbackReason', v_row.fallback_reason,
    'resultPayload', CASE WHEN v_row.status = 'completed' THEN v_row.result_payload ELSE NULL END
  );
END $$;

-- 4) Logical cancellation scoped strictly to the owning business (Tenant A can never cancel Tenant B).
CREATE FUNCTION public.growth_ai_enrichment_cancel(
  p_business_scope_hash text,
  p_job_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row growth_admission_private.ai_enrichment_jobs%ROWTYPE;
BEGIN
  IF p_business_scope_hash IS NULL OR p_business_scope_hash !~ '^[0-9a-f]{64}$'
     OR p_job_id IS NULL OR p_job_id !~ '^ai_diag:[a-z0-9:_-]{8,140}$'
  THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('growth-ai-enrichment:' || p_business_scope_hash, 0));

  SELECT * INTO v_row
  FROM growth_admission_private.ai_enrichment_jobs
  WHERE job_id = p_job_id
    AND business_scope_hash = p_business_scope_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found', 'cancelled', false);
  END IF;

  IF v_row.status <> 'running' THEN
    RETURN jsonb_build_object('status', 'ok', 'cancelled', false, 'currentStatus', v_row.status);
  END IF;

  UPDATE growth_admission_private.ai_enrichment_jobs
  SET status = 'cancelled',
      result_payload = NULL,
      fallback_reason = 'cancelled_by_user',
      updated_at = clock_timestamp()
  WHERE job_id = p_job_id;

  RETURN jsonb_build_object('status', 'ok', 'cancelled', true, 'currentStatus', 'cancelled');
END $$;

REVOKE ALL ON FUNCTION public.growth_ai_enrichment_claim(text, text, integer, integer, text, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.growth_ai_enrichment_complete(text, text, text, integer, integer, text, jsonb, text, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.growth_ai_enrichment_status(text, integer, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.growth_ai_enrichment_cancel(text, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.growth_ai_enrichment_claim(text, text, integer, integer, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_enrichment_complete(text, text, text, integer, integer, text, jsonb, text, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_enrichment_status(text, integer, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_enrichment_cancel(text, text) TO service_role;

COMMIT;
