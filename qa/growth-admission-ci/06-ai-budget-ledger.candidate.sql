-- CANDIDATE S3 MIGRATION ONLY. DISPOSABLE LOCAL POSTGRESQL / QA CI ONLY.
-- DO NOT APPLY TO HOSTED LAB OR PRODUCTION WITHOUT EXPLICIT S3 REVIEW AND OWNER AUTHORIZATION.
-- Transactional AI budget ledger providing:
--   1. Atomic pre-send reservations serialized via `SELECT ... FOR UPDATE` on policy row (real concurrency protection).
--   2. Mandatory stable business identity (`business_scope_hash NOT NULL`, derived server-side from `lead_id`,
--      completely independent of rotating OTP session tokens; zero raw PII).
--   3. Provider-independent idempotency per `idempotency_key` (never double-bills across provider/model switches).
--   4. Global hard cap, per-business hard cap, per-call cap, global max in-flight, and per-business max in-flight.
--   5. Explicit `at_risk` reserve retention, automatic `billed_overrun` policy halt, and audited invoice reconciliation.
--   6. Commercial AI execution DISABLED BY DEFAULT (`commercial_execution_enabled = false`).
--   7. Exact 6-model server allowlist (NO plan-to-model assignment).

BEGIN;

CREATE TABLE growth_admission_private.ai_budget_policies (
  policy_key text PRIMARY KEY CHECK (policy_key ~ '^[a-z0-9_-]{3,64}$'),
  commercial_execution_enabled boolean NOT NULL DEFAULT false,
  global_cap_micro_usd bigint NOT NULL CHECK (global_cap_micro_usd >= 0 AND global_cap_micro_usd <= 10000000000),
  per_business_cap_micro_usd bigint NOT NULL CHECK (per_business_cap_micro_usd >= 0 AND per_business_cap_micro_usd <= global_cap_micro_usd),
  per_call_cap_micro_usd bigint NOT NULL CHECK (per_call_cap_micro_usd >= 0 AND per_call_cap_micro_usd <= per_business_cap_micro_usd),
  max_in_flight integer NOT NULL DEFAULT 10 CHECK (max_in_flight >= 1 AND max_in_flight <= 500),
  per_business_max_in_flight integer NOT NULL DEFAULT 2 CHECK (per_business_max_in_flight >= 1 AND per_business_max_in_flight <= max_in_flight),
  halted boolean NOT NULL DEFAULT false,
  halt_reason text CHECK (halt_reason IS NULL OR length(halt_reason) <= 200),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE growth_admission_private.ai_budget_reservations (
  idempotency_key text PRIMARY KEY CHECK (idempotency_key ~ '^[a-zA-Z0-9:_-]{4,160}$'),
  policy_key text NOT NULL REFERENCES growth_admission_private.ai_budget_policies(policy_key) ON DELETE RESTRICT,
  execution_context text NOT NULL CHECK (execution_context IN ('lab_synthetic', 'commercial')),
  business_scope_hash text NOT NULL CHECK (business_scope_hash ~ '^[0-9a-f]{64}$'),
  provider text NOT NULL CHECK (provider IN ('openai', 'google')),
  model text NOT NULL CHECK (
    model IN (
      'gpt-6-luna',
      'gpt-6.1-terra',
      'gpt-6.2-sol',
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
      'gemini-4-neon'
    )
  ),
  kind text NOT NULL CHECK (kind IN ('canary', 'diagnostic')),
  case_ref text NOT NULL CHECK (case_ref ~ '^[a-zA-Z0-9_-]{4,80}$'),
  status text NOT NULL CHECK (
    status IN (
      'reserved',
      'billed_pending_validation',
      'accepted',
      'rejected_billed',
      'at_risk',
      'billed_overrun',
      'reconciled'
    )
  ),
  reserved_micro_usd bigint NOT NULL CHECK (reserved_micro_usd > 0),
  billed_micro_usd bigint CHECK (billed_micro_usd IS NULL OR billed_micro_usd >= 0),
  input_tokens integer CHECK (input_tokens IS NULL OR input_tokens >= 0),
  output_tokens integer CHECK (output_tokens IS NULL OR output_tokens >= 0),
  reconciled_invoice_micro_usd bigint CHECK (reconciled_invoice_micro_usd IS NULL OR reconciled_invoice_micro_usd >= 0),
  reconciled_note text CHECK (reconciled_note IS NULL OR length(reconciled_note) <= 300),
  reconciled_at timestamptz,
  error_code text CHECK (error_code IS NULL OR length(error_code) <= 160),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE growth_admission_private.ai_budget_audit_events (
  id bigserial PRIMARY KEY,
  policy_key text NOT NULL REFERENCES growth_admission_private.ai_budget_policies(policy_key) ON DELETE RESTRICT,
  business_scope_hash text NOT NULL CHECK (business_scope_hash ~ '^[0-9a-f]{64}$'),
  idempotency_key text NOT NULL,
  event_type text NOT NULL CHECK (
    event_type IN (
      'reserved',
      'settled',
      'finalized_accepted',
      'finalized_rejected_billed',
      'marked_at_risk',
      'overrun_halted',
      'reconciled'
    )
  ),
  delta_micro_usd bigint NOT NULL DEFAULT 0,
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(details) = 'object'
    AND octet_length(details::text) <= 1024
  ),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX ai_budget_res_policy_status_idx
  ON growth_admission_private.ai_budget_reservations (policy_key, status);
CREATE INDEX ai_budget_res_policy_biz_status_idx
  ON growth_admission_private.ai_budget_reservations (policy_key, business_scope_hash, status);
CREATE INDEX ai_budget_res_policy_created_idx
  ON growth_admission_private.ai_budget_reservations (policy_key, created_at);
CREATE INDEX ai_budget_audit_policy_created_idx
  ON growth_admission_private.ai_budget_audit_events (policy_key, created_at);

ALTER TABLE growth_admission_private.ai_budget_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE growth_admission_private.ai_budget_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE growth_admission_private.ai_budget_audit_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON growth_admission_private.ai_budget_policies FROM PUBLIC, anon, authenticated;
REVOKE ALL ON growth_admission_private.ai_budget_reservations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON growth_admission_private.ai_budget_audit_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE growth_admission_private.ai_budget_audit_events_id_seq FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON growth_admission_private.ai_budget_policies TO service_role;
GRANT SELECT, INSERT, UPDATE ON growth_admission_private.ai_budget_reservations TO service_role;
GRANT SELECT, INSERT ON growth_admission_private.ai_budget_audit_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE growth_admission_private.ai_budget_audit_events_id_seq TO service_role;

-- Default policy: commercial execution STRICTLY DISABLED by default.
INSERT INTO growth_admission_private.ai_budget_policies (
  policy_key,
  commercial_execution_enabled,
  global_cap_micro_usd,
  per_business_cap_micro_usd,
  per_call_cap_micro_usd,
  max_in_flight,
  per_business_max_in_flight,
  halted,
  halt_reason
)
VALUES ('default_commercial', false, 1500000, 350000, 350000, 10, 2, false, NULL)
ON CONFLICT (policy_key) DO NOTHING;

-- Helper: resolve stable server-side business scope hash from active session binding (independent of rotating session token).
CREATE FUNCTION public.growth_ai_resolve_business_scope(p_session_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  b growth_admission_private.binding%ROWTYPE;
  v_scope text;
BEGIN
  IF p_session_hash IS NULL OR p_session_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  SELECT * INTO b
  FROM growth_admission_private.binding
  WHERE session_hash = p_session_hash
    AND revoked_at IS NULL
    AND expires_at > clock_timestamp();

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'unauthorized');
  END IF;

  -- Derived strictly from immutable admission lead_id (survives OTP re-entry token rotation cleanly).
  v_scope := encode(sha256(convert_to('10xteam/ai-business-scope-v1:' || b.lead_id::text, 'UTF8')), 'hex');
  RETURN jsonb_build_object('status', 'ok', 'businessScopeHash', v_scope);
END $$;

-- 1) Atomic reservation with row-level lock (`FOR UPDATE`), mandatory business scope, provider-independent idempotency,
--    global + per-business hard caps, and global + per-business in-flight limits.
CREATE FUNCTION public.growth_ai_budget_reserve(
  p_policy_key text,
  p_idempotency_key text,
  p_execution_context text,
  p_business_scope_hash text,
  p_provider text,
  p_model text,
  p_kind text,
  p_case_ref text,
  p_reserved_micro_usd bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_policy growth_admission_private.ai_budget_policies%ROWTYPE;
  v_existing growth_admission_private.ai_budget_reservations%ROWTYPE;
  v_exposure bigint;
  v_business_exposure bigint;
  v_in_flight integer;
  v_business_in_flight integer;
BEGIN
  IF p_business_scope_hash IS NULL OR p_business_scope_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'business_scope_required');
  END IF;

  IF p_policy_key IS NULL OR p_policy_key !~ '^[a-z0-9_-]{3,64}$'
     OR p_idempotency_key IS NULL OR p_idempotency_key !~ '^[a-zA-Z0-9:_-]{4,160}$'
     OR p_execution_context IS NULL OR p_execution_context NOT IN ('lab_synthetic', 'commercial')
     OR p_provider IS NULL OR p_provider NOT IN ('openai', 'google')
     OR p_model IS NULL OR p_model NOT IN (
       'gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol',
       'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-4-neon'
     )
     OR (p_provider = 'openai' AND p_model NOT LIKE 'gpt-%')
     OR (p_provider = 'google' AND p_model NOT LIKE 'gemini-%')
     OR p_kind IS NULL OR p_kind NOT IN ('canary', 'diagnostic')
     OR p_case_ref IS NULL OR p_case_ref !~ '^[a-zA-Z0-9_-]{4,80}$'
     OR p_reserved_micro_usd IS NULL OR p_reserved_micro_usd <= 0
  THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_budget_input');
  END IF;

  -- Serialize all concurrent reservation requests under the same policy row lock.
  SELECT * INTO v_policy
  FROM growth_admission_private.ai_budget_policies
  WHERE policy_key = p_policy_key
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'denied', 'reason', 'policy_not_found');
  END IF;

  IF v_policy.halted IS TRUE THEN
    RETURN jsonb_build_object('status', 'denied', 'reason', 'policy_halted', 'haltReason', v_policy.halt_reason);
  END IF;

  IF p_execution_context = 'commercial' AND v_policy.commercial_execution_enabled IS DISTINCT FROM true THEN
    RETURN jsonb_build_object('status', 'denied', 'reason', 'commercial_ai_disabled_by_default');
  END IF;

  IF p_reserved_micro_usd > v_policy.per_call_cap_micro_usd THEN
    RETURN jsonb_build_object(
      'status', 'denied',
      'reason', 'per_call_cap_exceeded',
      'reservedMicroUsd', p_reserved_micro_usd,
      'perCallCapMicroUsd', v_policy.per_call_cap_micro_usd
    );
  END IF;

  -- Provider-independent idempotency check: never allow duplicate paid network execution for the same logical key.
  SELECT * INTO v_existing
  FROM growth_admission_private.ai_budget_reservations
  WHERE idempotency_key = p_idempotency_key
  FOR UPDATE;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'denied',
      'reason', 'duplicate_idempotency_key',
      'existingStatus', v_existing.status,
      'existingProvider', v_existing.provider,
      'existingModel', v_existing.model,
      'existingPolicyKey', v_existing.policy_key
    );
  END IF;

  SELECT
    count(*)::integer,
    count(*) FILTER (WHERE business_scope_hash = p_business_scope_hash)::integer
  INTO v_in_flight, v_business_in_flight
  FROM growth_admission_private.ai_budget_reservations
  WHERE policy_key = p_policy_key
    AND status IN ('reserved', 'billed_pending_validation');

  IF v_in_flight >= v_policy.max_in_flight THEN
    RETURN jsonb_build_object(
      'status', 'denied',
      'reason', 'in_flight_limit_exceeded',
      'inFlight', v_in_flight,
      'maxInFlight', v_policy.max_in_flight
    );
  END IF;

  IF v_business_in_flight >= v_policy.per_business_max_in_flight THEN
    RETURN jsonb_build_object(
      'status', 'denied',
      'reason', 'business_in_flight_limit_exceeded',
      'businessInFlight', v_business_in_flight,
      'perBusinessMaxInFlight', v_policy.per_business_max_in_flight
    );
  END IF;

  -- Conservative exposure calculation (global AND per-business):
  -- reserved and at_risk retain full pre-call reserve;
  -- reconciled rows use provider-confirmed invoice; settled/accepted/rejected/overrun use billed amount.
  SELECT
    COALESCE(SUM(
      CASE
        WHEN status IN ('reserved', 'at_risk') THEN reserved_micro_usd
        WHEN status = 'reconciled' THEN COALESCE(reconciled_invoice_micro_usd, billed_micro_usd, reserved_micro_usd)
        ELSE COALESCE(billed_micro_usd, reserved_micro_usd)
      END
    ), 0)::bigint,
    COALESCE(SUM(
      CASE
        WHEN status IN ('reserved', 'at_risk') THEN reserved_micro_usd
        WHEN status = 'reconciled' THEN COALESCE(reconciled_invoice_micro_usd, billed_micro_usd, reserved_micro_usd)
        ELSE COALESCE(billed_micro_usd, reserved_micro_usd)
      END
    ) FILTER (WHERE business_scope_hash = p_business_scope_hash), 0)::bigint
  INTO v_exposure, v_business_exposure
  FROM growth_admission_private.ai_budget_reservations
  WHERE policy_key = p_policy_key;

  IF v_business_exposure + p_reserved_micro_usd > v_policy.per_business_cap_micro_usd THEN
    RETURN jsonb_build_object(
      'status', 'denied',
      'reason', 'business_cap_exceeded',
      'businessExposureMicroUsd', v_business_exposure,
      'requestedMicroUsd', p_reserved_micro_usd,
      'perBusinessCapMicroUsd', v_policy.per_business_cap_micro_usd
    );
  END IF;

  IF v_exposure + p_reserved_micro_usd > v_policy.global_cap_micro_usd THEN
    RETURN jsonb_build_object(
      'status', 'denied',
      'reason', 'cap_exceeded',
      'exposureMicroUsd', v_exposure,
      'requestedMicroUsd', p_reserved_micro_usd,
      'globalCapMicroUsd', v_policy.global_cap_micro_usd
    );
  END IF;

  INSERT INTO growth_admission_private.ai_budget_reservations (
    idempotency_key,
    policy_key,
    execution_context,
    business_scope_hash,
    provider,
    model,
    kind,
    case_ref,
    status,
    reserved_micro_usd
  )
  VALUES (
    p_idempotency_key,
    p_policy_key,
    p_execution_context,
    p_business_scope_hash,
    p_provider,
    p_model,
    p_kind,
    p_case_ref,
    'reserved',
    p_reserved_micro_usd
  );

  INSERT INTO growth_admission_private.ai_budget_audit_events (
    policy_key, business_scope_hash, idempotency_key, event_type, delta_micro_usd, details
  )
  VALUES (
    p_policy_key,
    p_business_scope_hash,
    p_idempotency_key,
    'reserved',
    p_reserved_micro_usd,
    jsonb_build_object('provider', p_provider, 'model', p_model, 'kind', p_kind, 'context', p_execution_context)
  );

  RETURN jsonb_build_object(
    'status', 'ok',
    'idempotencyKey', p_idempotency_key,
    'reservedMicroUsd', p_reserved_micro_usd,
    'exposureMicroUsd', v_exposure + p_reserved_micro_usd,
    'businessExposureMicroUsd', v_business_exposure + p_reserved_micro_usd,
    'globalCapMicroUsd', v_policy.global_cap_micro_usd,
    'perBusinessCapMicroUsd', v_policy.per_business_cap_micro_usd
  );
END $$;

-- 2) Settle usage after provider response; automatically halts policy on overrun.
CREATE FUNCTION public.growth_ai_budget_settle(
  p_policy_key text,
  p_idempotency_key text,
  p_billed_micro_usd bigint,
  p_input_tokens integer,
  p_output_tokens integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_policy growth_admission_private.ai_budget_policies%ROWTYPE;
  v_row growth_admission_private.ai_budget_reservations%ROWTYPE;
BEGIN
  IF p_policy_key IS NULL OR p_idempotency_key IS NULL
     OR p_billed_micro_usd IS NULL OR p_billed_micro_usd < 0
     OR p_input_tokens IS NULL OR p_input_tokens < 0
     OR p_output_tokens IS NULL OR p_output_tokens < 0
  THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_settle_input');
  END IF;

  SELECT * INTO v_policy
  FROM growth_admission_private.ai_budget_policies
  WHERE policy_key = p_policy_key
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'denied', 'reason', 'policy_not_found');
  END IF;

  SELECT * INTO v_row
  FROM growth_admission_private.ai_budget_reservations
  WHERE idempotency_key = p_idempotency_key
    AND policy_key = p_policy_key
  FOR UPDATE;

  IF NOT FOUND OR v_row.status IS DISTINCT FROM 'reserved' THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_transition');
  END IF;

  IF p_billed_micro_usd > v_row.reserved_micro_usd THEN
    UPDATE growth_admission_private.ai_budget_reservations
    SET status = 'billed_overrun',
        billed_micro_usd = p_billed_micro_usd,
        input_tokens = p_input_tokens,
        output_tokens = p_output_tokens,
        error_code = 'overrun',
        updated_at = clock_timestamp()
    WHERE idempotency_key = p_idempotency_key;

    UPDATE growth_admission_private.ai_budget_policies
    SET halted = true,
        halt_reason = left('billed_overrun:' || p_idempotency_key, 200),
        updated_at = clock_timestamp()
    WHERE policy_key = p_policy_key;

    INSERT INTO growth_admission_private.ai_budget_audit_events (
      policy_key, business_scope_hash, idempotency_key, event_type, delta_micro_usd, details
    )
    VALUES (
      p_policy_key,
      v_row.business_scope_hash,
      p_idempotency_key,
      'overrun_halted',
      p_billed_micro_usd - v_row.reserved_micro_usd,
      jsonb_build_object('reservedMicroUsd', v_row.reserved_micro_usd, 'billedMicroUsd', p_billed_micro_usd)
    );

    RETURN jsonb_build_object(
      'status', 'overrun',
      'halted', true,
      'reservedMicroUsd', v_row.reserved_micro_usd,
      'billedMicroUsd', p_billed_micro_usd
    );
  END IF;

  UPDATE growth_admission_private.ai_budget_reservations
  SET status = 'billed_pending_validation',
      billed_micro_usd = p_billed_micro_usd,
      input_tokens = p_input_tokens,
      output_tokens = p_output_tokens,
      updated_at = clock_timestamp()
  WHERE idempotency_key = p_idempotency_key;

  INSERT INTO growth_admission_private.ai_budget_audit_events (
    policy_key, business_scope_hash, idempotency_key, event_type, delta_micro_usd, details
  )
  VALUES (
    p_policy_key,
    v_row.business_scope_hash,
    p_idempotency_key,
    'settled',
    p_billed_micro_usd - v_row.reserved_micro_usd,
    jsonb_build_object('inputTokens', p_input_tokens, 'outputTokens', p_output_tokens, 'billedMicroUsd', p_billed_micro_usd)
  );

  RETURN jsonb_build_object(
    'status', 'ok',
    'billedMicroUsd', p_billed_micro_usd,
    'inputTokens', p_input_tokens,
    'outputTokens', p_output_tokens
  );
END $$;

-- 3) Finalize validation outcome (`billed_pending_validation` -> `accepted` | `rejected_billed`).
CREATE FUNCTION public.growth_ai_budget_finalize(
  p_policy_key text,
  p_idempotency_key text,
  p_accepted boolean,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row growth_admission_private.ai_budget_reservations%ROWTYPE;
  v_next_status text;
BEGIN
  IF p_policy_key IS NULL OR p_idempotency_key IS NULL OR p_accepted IS NULL THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_finalize_input');
  END IF;

  SELECT * INTO v_row
  FROM growth_admission_private.ai_budget_reservations
  WHERE idempotency_key = p_idempotency_key
    AND policy_key = p_policy_key
  FOR UPDATE;

  IF NOT FOUND OR v_row.status IS DISTINCT FROM 'billed_pending_validation' THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_transition');
  END IF;

  v_next_status := CASE WHEN p_accepted THEN 'accepted' ELSE 'rejected_billed' END;

  UPDATE growth_admission_private.ai_budget_reservations
  SET status = v_next_status,
      error_code = CASE WHEN p_accepted THEN NULL ELSE left(COALESCE(p_reason, 'validation_rejected'), 160) END,
      updated_at = clock_timestamp()
  WHERE idempotency_key = p_idempotency_key;

  INSERT INTO growth_admission_private.ai_budget_audit_events (
    policy_key, business_scope_hash, idempotency_key, event_type, delta_micro_usd, details
  )
  VALUES (
    p_policy_key,
    v_row.business_scope_hash,
    p_idempotency_key,
    CASE WHEN p_accepted THEN 'finalized_accepted' ELSE 'finalized_rejected_billed' END,
    0,
    jsonb_build_object('reason', left(COALESCE(p_reason, ''), 160))
  );

  RETURN jsonb_build_object('status', 'ok', 'finalStatus', v_next_status);
END $$;

-- 4) Mark indeterminate network/HTTP/parse failure as `at_risk` (retains full reserve until reconciled).
CREATE FUNCTION public.growth_ai_budget_mark_risk(
  p_policy_key text,
  p_idempotency_key text,
  p_error_code text DEFAULT NULL,
  p_halt_policy boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_policy growth_admission_private.ai_budget_policies%ROWTYPE;
  v_row growth_admission_private.ai_budget_reservations%ROWTYPE;
BEGIN
  IF p_policy_key IS NULL OR p_idempotency_key IS NULL THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_risk_input');
  END IF;

  SELECT * INTO v_policy
  FROM growth_admission_private.ai_budget_policies
  WHERE policy_key = p_policy_key
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'denied', 'reason', 'policy_not_found');
  END IF;

  SELECT * INTO v_row
  FROM growth_admission_private.ai_budget_reservations
  WHERE idempotency_key = p_idempotency_key
    AND policy_key = p_policy_key
  FOR UPDATE;

  IF NOT FOUND OR v_row.status IS DISTINCT FROM 'reserved' THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_transition');
  END IF;

  UPDATE growth_admission_private.ai_budget_reservations
  SET status = 'at_risk',
      error_code = left(COALESCE(p_error_code, 'provider_error'), 160),
      updated_at = clock_timestamp()
  WHERE idempotency_key = p_idempotency_key;

  IF p_halt_policy IS TRUE THEN
    UPDATE growth_admission_private.ai_budget_policies
    SET halted = true,
        halt_reason = left('at_risk:' || COALESCE(p_error_code, p_idempotency_key), 200),
        updated_at = clock_timestamp()
    WHERE policy_key = p_policy_key;
  END IF;

  INSERT INTO growth_admission_private.ai_budget_audit_events (
    policy_key, business_scope_hash, idempotency_key, event_type, delta_micro_usd, details
  )
  VALUES (
    p_policy_key,
    v_row.business_scope_hash,
    p_idempotency_key,
    'marked_at_risk',
    0,
    jsonb_build_object('errorCode', left(COALESCE(p_error_code, 'provider_error'), 160), 'haltedPolicy', COALESCE(p_halt_policy, false))
  );

  RETURN jsonb_build_object('status', 'ok', 'finalStatus', 'at_risk', 'retainedReserveMicroUsd', v_row.reserved_micro_usd);
END $$;

-- 5) Operator invoice reconciliation (replaces indeterminate `at_risk` or settled reserve with audited provider invoice).
CREATE FUNCTION public.growth_ai_budget_reconcile(
  p_policy_key text,
  p_idempotency_key text,
  p_reconciled_invoice_micro_usd bigint,
  p_reconciled_note text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_policy growth_admission_private.ai_budget_policies%ROWTYPE;
  v_row growth_admission_private.ai_budget_reservations%ROWTYPE;
  v_exposure bigint;
  v_business_exposure bigint;
  v_prev_effective bigint;
BEGIN
  IF p_policy_key IS NULL OR p_idempotency_key IS NULL
     OR p_reconciled_invoice_micro_usd IS NULL OR p_reconciled_invoice_micro_usd < 0
     OR p_reconciled_note IS NULL OR length(trim(p_reconciled_note)) = 0 OR length(p_reconciled_note) > 300
  THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_reconcile_input');
  END IF;

  SELECT * INTO v_policy
  FROM growth_admission_private.ai_budget_policies
  WHERE policy_key = p_policy_key
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'denied', 'reason', 'policy_not_found');
  END IF;

  SELECT * INTO v_row
  FROM growth_admission_private.ai_budget_reservations
  WHERE idempotency_key = p_idempotency_key
    AND policy_key = p_policy_key
  FOR UPDATE;

  IF NOT FOUND OR v_row.status NOT IN ('at_risk', 'accepted', 'rejected_billed', 'billed_overrun') THEN
    RETURN jsonb_build_object('status', 'invalid', 'reason', 'invalid_transition');
  END IF;

  v_prev_effective := CASE
    WHEN v_row.status = 'at_risk' THEN v_row.reserved_micro_usd
    ELSE COALESCE(v_row.billed_micro_usd, v_row.reserved_micro_usd)
  END;

  UPDATE growth_admission_private.ai_budget_reservations
  SET status = 'reconciled',
      reconciled_invoice_micro_usd = p_reconciled_invoice_micro_usd,
      reconciled_note = trim(p_reconciled_note),
      reconciled_at = clock_timestamp(),
      updated_at = clock_timestamp()
  WHERE idempotency_key = p_idempotency_key;

  INSERT INTO growth_admission_private.ai_budget_audit_events (
    policy_key, business_scope_hash, idempotency_key, event_type, delta_micro_usd, details
  )
  VALUES (
    p_policy_key,
    v_row.business_scope_hash,
    p_idempotency_key,
    'reconciled',
    p_reconciled_invoice_micro_usd - v_prev_effective,
    jsonb_build_object('previousStatus', v_row.status, 'invoiceMicroUsd', p_reconciled_invoice_micro_usd)
  );

  SELECT
    COALESCE(SUM(
      CASE
        WHEN status IN ('reserved', 'at_risk') THEN reserved_micro_usd
        WHEN status = 'reconciled' THEN COALESCE(reconciled_invoice_micro_usd, billed_micro_usd, reserved_micro_usd)
        ELSE COALESCE(billed_micro_usd, reserved_micro_usd)
      END
    ), 0)::bigint,
    COALESCE(SUM(
      CASE
        WHEN status IN ('reserved', 'at_risk') THEN reserved_micro_usd
        WHEN status = 'reconciled' THEN COALESCE(reconciled_invoice_micro_usd, billed_micro_usd, reserved_micro_usd)
        ELSE COALESCE(billed_micro_usd, reserved_micro_usd)
      END
    ) FILTER (WHERE business_scope_hash = v_row.business_scope_hash), 0)::bigint
  INTO v_exposure, v_business_exposure
  FROM growth_admission_private.ai_budget_reservations
  WHERE policy_key = p_policy_key;

  RETURN jsonb_build_object(
    'status', 'ok',
    'finalStatus', 'reconciled',
    'reconciledInvoiceMicroUsd', p_reconciled_invoice_micro_usd,
    'exposureMicroUsd', v_exposure,
    'businessExposureMicroUsd', v_business_exposure,
    'globalCapMicroUsd', v_policy.global_cap_micro_usd,
    'perBusinessCapMicroUsd', v_policy.per_business_cap_micro_usd
  );
END $$;

REVOKE ALL ON FUNCTION public.growth_ai_resolve_business_scope(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.growth_ai_budget_reserve(text, text, text, text, text, text, text, text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.growth_ai_budget_settle(text, text, bigint, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.growth_ai_budget_finalize(text, text, boolean, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.growth_ai_budget_mark_risk(text, text, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.growth_ai_budget_reconcile(text, text, bigint, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.growth_ai_resolve_business_scope(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_reserve(text, text, text, text, text, text, text, text, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_settle(text, text, bigint, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_finalize(text, text, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_mark_risk(text, text, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.growth_ai_budget_reconcile(text, text, bigint, text) TO service_role;

COMMIT;
