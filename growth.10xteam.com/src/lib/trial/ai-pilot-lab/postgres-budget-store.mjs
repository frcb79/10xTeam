// Transactional PostgreSQL AI Budget Ledger Store (RPC adapter + faithful async-mutex test double).
// - Wraps the 6 atomic PostgreSQL RPCs defined in `qa/growth-admission-ci/06-ai-budget-ledger.candidate.sql`.
// - Serializes concurrent reservations under PostgreSQL `SELECT ... FOR UPDATE` row locks.
// - Enforces mandatory stable business scope (`businessScopeHash`), provider-independent idempotency,
//   global + per-business hard caps, global + per-business in-flight limits, at_risk retention,
//   billed_overrun auto-halt, and audited invoice reconciliation.
// - Commercial execution stays DISABLED BY DEFAULT unless BOTH DB policy AND server env opt in.
import plan from './plan.json' with { type: 'json' };
import { ALLOWED_PILOT_MODELS, normalize, reserveFor } from './budget-guard.mjs';

const VALID_POLICY_KEY = /^[a-z0-9_-]{3,64}$/;
const VALID_IDEM_KEY = /^[a-zA-Z0-9:_-]{4,160}$/;
const VALID_CASE_REF = /^[a-zA-Z0-9_-]{4,80}$/;
const HEX_64 = /^[0-9a-f]{64}$/;

function billedMicroUsd(model, inputTokens, outputTokens) {
  if (!Object.hasOwn(plan.models, model)) throw new Error('model_denied');
  const [iRate, oRate] = plan.models[model].reserve;
  return Math.ceil(iRate * inputTokens + oRate * outputTokens);
}

/**
 * Production-grade distributed transactional budget store backed by PostgreSQL RPCs.
 * NOTE: `commercialExecutionAllowed` is FALSE by default and MUST only be set to true
 * once the candidate migration (`06-ai-budget-ledger.candidate.sql`) is reviewed, applied
 * with owner authorization, and `commercial_execution_enabled = true` on the policy row.
 * @param {{ rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: any; error: any }>; policyKey?: string; commercialExecutionAllowed?: boolean; haltOnRisk?: boolean }} opts
 */
export function createPostgresBudgetStore({
  rpc,
  policyKey = 'default_commercial',
  commercialExecutionAllowed = false,
  haltOnRisk = false,
}) {
  if (typeof rpc !== 'function') throw new Error('postgres_rpc_required');
  if (!VALID_POLICY_KEY.test(policyKey)) throw new Error('invalid_policy_key');

  const metaById = new Map();

  async function callRpc(name, args) {
    const res = await rpc(name, args);
    if (res?.error) {
      throw Object.assign(new Error(`budget_rpc_error:${name}`), {
        rejectionStage: 'budget_rpc_error',
        cause: res.error,
      });
    }
    return res?.data ?? null;
  }

  return {
    guardScope: 'postgres_transactional_rpc',
    distributedTransactionalControl: true,
    commercialExecutionAllowed: commercialExecutionAllowed === true,
    policyKey,

    async resolveBusinessScope(sessionHash) {
      const data = await callRpc('growth_ai_resolve_business_scope', {
        p_session_hash: sessionHash,
      });
      if (!data || data.status !== 'ok' || !HEX_64.test(String(data.businessScopeHash || ''))) {
        throw Object.assign(new Error(data?.status || 'business_scope_unavailable'), {
          rejectionStage: 'business_scope_resolution',
        });
      }
      return data.businessScopeHash;
    },

    async reserve({
      id,
      model,
      kind = 'diagnostic',
      caseId,
      executionContext = 'lab_synthetic',
      businessScopeHash = null,
      tenantScopeHash = null,
    }) {
      if (!ALLOWED_PILOT_MODELS.includes(model)) throw new Error('model_denied');
      const scopeHash = businessScopeHash ?? tenantScopeHash;
      if (!HEX_64.test(String(scopeHash || ''))) {
        throw Object.assign(new Error('business_scope_required'), {
          rejectionStage: 'budget_reserve_denied',
        });
      }
      const provider = model.startsWith('gpt-') ? 'openai' : 'google';
      const reservedMicroUsd = reserveFor(model, kind);
      const data = await callRpc('growth_ai_budget_reserve', {
        p_policy_key: policyKey,
        p_idempotency_key: id,
        p_execution_context: executionContext,
        p_business_scope_hash: scopeHash,
        p_provider: provider,
        p_model: model,
        p_kind: kind,
        p_case_ref: caseId,
        p_reserved_micro_usd: reservedMicroUsd,
      });
      if (!data || data.status !== 'ok') {
        throw Object.assign(new Error(data?.reason || 'budget_reserve_denied'), {
          rejectionStage: 'budget_reserve_denied',
          budgetDetails: data,
        });
      }
      metaById.set(id, { model, kind, reservedMicroUsd, businessScopeHash: scopeHash });
      return reservedMicroUsd;
    },

    async settle(id, rawUsage) {
      const meta = metaById.get(id);
      if (!meta) throw new Error('invalid_transition');
      let normalized;
      try {
        normalized = normalize(meta.model, rawUsage);
      } catch (err) {
        await this.risk(id, err.message || 'invalid_usage');
        throw err;
      }
      const billed = billedMicroUsd(meta.model, normalized.input, normalized.output);
      const data = await callRpc('growth_ai_budget_settle', {
        p_policy_key: policyKey,
        p_idempotency_key: id,
        p_billed_micro_usd: billed,
        p_input_tokens: normalized.input,
        p_output_tokens: normalized.output,
      });
      if (data?.status === 'overrun') {
        throw Object.assign(new Error('overrun'), {
          rejectionStage: 'budget_overrun',
          budgetDetails: data,
        });
      }
      if (!data || data.status !== 'ok') {
        throw Object.assign(new Error(data?.reason || 'budget_settle_failed'), {
          rejectionStage: 'budget_settle_failed',
          budgetDetails: data,
        });
      }
      if (
        normalized.input > plan[meta.kind].input ||
        normalized.output > plan[meta.kind].billableOutput
      ) {
        throw Object.assign(new Error('overrun'), { rejectionStage: 'budget_token_ceiling_overrun' });
      }
      return { ...normalized, costUSD: billed / 1e6, billedMicroUsd: billed };
    },

    async finalize(id, accepted, reason = null) {
      const data = await callRpc('growth_ai_budget_finalize', {
        p_policy_key: policyKey,
        p_idempotency_key: id,
        p_accepted: accepted === true,
        p_reason: reason ? String(reason).slice(0, 160) : null,
      });
      if (!data || data.status !== 'ok') {
        throw Object.assign(new Error(data?.reason || 'budget_finalize_failed'), {
          rejectionStage: 'budget_finalize_failed',
          budgetDetails: data,
        });
      }
      return data;
    },

    async risk(id, errorCode = 'provider_error') {
      const data = await callRpc('growth_ai_budget_mark_risk', {
        p_policy_key: policyKey,
        p_idempotency_key: id,
        p_error_code: String(errorCode || 'provider_error').slice(0, 160),
        p_halt_policy: haltOnRisk === true,
      });
      if (!data || data.status !== 'ok') {
        throw Object.assign(new Error(data?.reason || 'budget_mark_risk_failed'), {
          rejectionStage: 'budget_mark_risk_failed',
          budgetDetails: data,
        });
      }
      return data;
    },

    async reconcile(id, reconciledInvoiceMicroUsd, reconciledNote) {
      const data = await callRpc('growth_ai_budget_reconcile', {
        p_policy_key: policyKey,
        p_idempotency_key: id,
        p_reconciled_invoice_micro_usd: reconciledInvoiceMicroUsd,
        p_reconciled_note: reconciledNote,
      });
      if (!data || data.status !== 'ok') {
        throw Object.assign(new Error(data?.reason || 'budget_reconcile_failed'), {
          rejectionStage: 'budget_reconcile_failed',
          budgetDetails: data,
        });
      }
      return data;
    },
  };
}

/**
 * Faithful offline transactional simulator mirroring `06-ai-budget-ledger.candidate.sql`
 * with async row-lock serialization (`FOR UPDATE`), mandatory stable business scope,
 * global + per-business hard caps, and provider-independent idempotency.
 * NOTE: Unit test double only — real SQL verification runs on disposable PostgreSQL (PGlite + PG16 CI).
 */
export function createInMemoryTransactionalBudgetStore({
  policyKey = 'default_commercial',
  commercialExecutionEnabled = false,
  capMicroUSD = plan.proposedAdditionalCapMicroUSD,
  perBusinessCapMicroUSD = plan.proposedAdditionalCapMicroUSD,
  perCallCapMicroUSD = 350_000,
  maxInFlight = 10,
  perBusinessMaxInFlight = 10,
  haltOnRisk = false,
  simulateLockLatencyMs = 0,
} = {}) {
  const effectiveBizCap = Math.min(perBusinessCapMicroUSD, capMicroUSD);
  const policies = new Map([
    [
      policyKey,
      {
        policy_key: policyKey,
        commercial_execution_enabled: commercialExecutionEnabled === true,
        global_cap_micro_usd: capMicroUSD,
        per_business_cap_micro_usd: effectiveBizCap,
        per_call_cap_micro_usd: Math.min(perCallCapMicroUSD, effectiveBizCap),
        max_in_flight: maxInFlight,
        per_business_max_in_flight: Math.min(perBusinessMaxInFlight, maxInFlight),
        halted: false,
        halt_reason: null,
      },
    ],
  ]);
  const reservations = new Map();
  const auditEvents = [];
  const lockQueues = new Map();

  async function withPolicyLock(key, fn) {
    const prev = lockQueues.get(key) || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => next);
    lockQueues.set(key, tail);
    await prev;
    try {
      if (simulateLockLatencyMs > 0) {
        await new Promise((r) => setTimeout(r, simulateLockLatencyMs));
      }
      return await fn();
    } finally {
      release();
      if (lockQueues.get(key) === tail) lockQueues.delete(key);
    }
  }

  function computeExposure(key, businessScopeHash = null) {
    let sum = 0;
    for (const r of reservations.values()) {
      if (r.policy_key !== key) continue;
      if (businessScopeHash !== null && r.business_scope_hash !== businessScopeHash) continue;
      if (r.status === 'reserved' || r.status === 'at_risk') sum += r.reserved_micro_usd;
      else if (r.status === 'reconciled') sum += r.reconciled_invoice_micro_usd ?? r.billed_micro_usd ?? r.reserved_micro_usd;
      else sum += r.billed_micro_usd ?? r.reserved_micro_usd;
    }
    return sum;
  }

  function countInFlight(key, businessScopeHash = null) {
    let n = 0;
    for (const r of reservations.values()) {
      if (r.policy_key !== key) continue;
      if (businessScopeHash !== null && r.business_scope_hash !== businessScopeHash) continue;
      if (r.status === 'reserved' || r.status === 'billed_pending_validation') n += 1;
    }
    return n;
  }

  async function rpc(name, args = {}) {
    if (name === 'growth_ai_budget_reserve') {
      const {
        p_policy_key,
        p_idempotency_key,
        p_execution_context,
        p_business_scope_hash,
        p_provider,
        p_model,
        p_kind,
        p_case_ref,
        p_reserved_micro_usd,
      } = args;

      if (!HEX_64.test(String(p_business_scope_hash || ''))) {
        return { data: { status: 'invalid', reason: 'business_scope_required' }, error: null };
      }

      if (
        !VALID_POLICY_KEY.test(String(p_policy_key || '')) ||
        !VALID_IDEM_KEY.test(String(p_idempotency_key || '')) ||
        !['lab_synthetic', 'commercial'].includes(p_execution_context) ||
        !['openai', 'google'].includes(p_provider) ||
        !ALLOWED_PILOT_MODELS.includes(p_model) ||
        (p_provider === 'openai' && !p_model.startsWith('gpt-')) ||
        (p_provider === 'google' && !p_model.startsWith('gemini-')) ||
        !['canary', 'diagnostic'].includes(p_kind) ||
        !VALID_CASE_REF.test(String(p_case_ref || '')) ||
        !Number.isSafeInteger(p_reserved_micro_usd) ||
        p_reserved_micro_usd <= 0
      ) {
        return { data: { status: 'invalid', reason: 'invalid_budget_input' }, error: null };
      }

      return withPolicyLock(p_policy_key, async () => {
        const policy = policies.get(p_policy_key);
        if (!policy) return { data: { status: 'denied', reason: 'policy_not_found' }, error: null };
        if (policy.halted) {
          return { data: { status: 'denied', reason: 'policy_halted', haltReason: policy.halt_reason }, error: null };
        }
        if (p_execution_context === 'commercial' && policy.commercial_execution_enabled !== true) {
          return { data: { status: 'denied', reason: 'commercial_ai_disabled_by_default' }, error: null };
        }
        if (p_reserved_micro_usd > policy.per_call_cap_micro_usd) {
          return {
            data: {
              status: 'denied',
              reason: 'per_call_cap_exceeded',
              reservedMicroUsd: p_reserved_micro_usd,
              perCallCapMicroUsd: policy.per_call_cap_micro_usd,
            },
            error: null,
          };
        }
        const existing = reservations.get(p_idempotency_key);
        if (existing) {
          return {
            data: {
              status: 'denied',
              reason: 'duplicate_idempotency_key',
              existingStatus: existing.status,
              existingProvider: existing.provider,
              existingModel: existing.model,
              existingPolicyKey: existing.policy_key,
            },
            error: null,
          };
        }
        const inFlight = countInFlight(p_policy_key);
        if (inFlight >= policy.max_in_flight) {
          return {
            data: { status: 'denied', reason: 'in_flight_limit_exceeded', inFlight, maxInFlight: policy.max_in_flight },
            error: null,
          };
        }
        const bizInFlight = countInFlight(p_policy_key, p_business_scope_hash);
        if (bizInFlight >= policy.per_business_max_in_flight) {
          return {
            data: {
              status: 'denied',
              reason: 'business_in_flight_limit_exceeded',
              businessInFlight: bizInFlight,
              perBusinessMaxInFlight: policy.per_business_max_in_flight,
            },
            error: null,
          };
        }
        const bizExposure = computeExposure(p_policy_key, p_business_scope_hash);
        if (bizExposure + p_reserved_micro_usd > policy.per_business_cap_micro_usd) {
          return {
            data: {
              status: 'denied',
              reason: 'business_cap_exceeded',
              businessExposureMicroUsd: bizExposure,
              requestedMicroUsd: p_reserved_micro_usd,
              perBusinessCapMicroUsd: policy.per_business_cap_micro_usd,
            },
            error: null,
          };
        }
        const exposure = computeExposure(p_policy_key);
        if (exposure + p_reserved_micro_usd > policy.global_cap_micro_usd) {
          return {
            data: {
              status: 'denied',
              reason: 'cap_exceeded',
              exposureMicroUsd: exposure,
              requestedMicroUsd: p_reserved_micro_usd,
              globalCapMicroUsd: policy.global_cap_micro_usd,
            },
            error: null,
          };
        }
        reservations.set(p_idempotency_key, {
          idempotency_key: p_idempotency_key,
          policy_key: p_policy_key,
          execution_context: p_execution_context,
          business_scope_hash: p_business_scope_hash,
          provider: p_provider,
          model: p_model,
          kind: p_kind,
          case_ref: p_case_ref,
          status: 'reserved',
          reserved_micro_usd: p_reserved_micro_usd,
          billed_micro_usd: null,
          input_tokens: null,
          output_tokens: null,
          reconciled_invoice_micro_usd: null,
          reconciled_note: null,
          error_code: null,
        });
        auditEvents.push({
          policy_key: p_policy_key,
          business_scope_hash: p_business_scope_hash,
          idempotency_key: p_idempotency_key,
          event_type: 'reserved',
          delta_micro_usd: p_reserved_micro_usd,
        });
        return {
          data: {
            status: 'ok',
            idempotencyKey: p_idempotency_key,
            reservedMicroUsd: p_reserved_micro_usd,
            exposureMicroUsd: exposure + p_reserved_micro_usd,
            businessExposureMicroUsd: bizExposure + p_reserved_micro_usd,
            globalCapMicroUsd: policy.global_cap_micro_usd,
            perBusinessCapMicroUsd: policy.per_business_cap_micro_usd,
          },
          error: null,
        };
      });
    }

    if (name === 'growth_ai_budget_settle') {
      const { p_policy_key, p_idempotency_key, p_billed_micro_usd, p_input_tokens, p_output_tokens } = args;
      return withPolicyLock(p_policy_key, async () => {
        const policy = policies.get(p_policy_key);
        if (!policy) return { data: { status: 'denied', reason: 'policy_not_found' }, error: null };
        const row = reservations.get(p_idempotency_key);
        if (!row || row.policy_key !== p_policy_key || row.status !== 'reserved') {
          return { data: { status: 'invalid', reason: 'invalid_transition' }, error: null };
        }
        if (p_billed_micro_usd > row.reserved_micro_usd) {
          row.status = 'billed_overrun';
          row.billed_micro_usd = p_billed_micro_usd;
          row.input_tokens = p_input_tokens;
          row.output_tokens = p_output_tokens;
          row.error_code = 'overrun';
          policy.halted = true;
          policy.halt_reason = `billed_overrun:${p_idempotency_key}`.slice(0, 200);
          auditEvents.push({
            policy_key: p_policy_key,
            business_scope_hash: row.business_scope_hash,
            idempotency_key: p_idempotency_key,
            event_type: 'overrun_halted',
            delta_micro_usd: p_billed_micro_usd - row.reserved_micro_usd,
          });
          return {
            data: {
              status: 'overrun',
              halted: true,
              reservedMicroUsd: row.reserved_micro_usd,
              billedMicroUsd: p_billed_micro_usd,
            },
            error: null,
          };
        }
        row.status = 'billed_pending_validation';
        row.billed_micro_usd = p_billed_micro_usd;
        row.input_tokens = p_input_tokens;
        row.output_tokens = p_output_tokens;
        auditEvents.push({
          policy_key: p_policy_key,
          business_scope_hash: row.business_scope_hash,
          idempotency_key: p_idempotency_key,
          event_type: 'settled',
          delta_micro_usd: p_billed_micro_usd - row.reserved_micro_usd,
        });
        return {
          data: { status: 'ok', billedMicroUsd: p_billed_micro_usd, inputTokens: p_input_tokens, outputTokens: p_output_tokens },
          error: null,
        };
      });
    }

    if (name === 'growth_ai_budget_finalize') {
      const { p_policy_key, p_idempotency_key, p_accepted, p_reason } = args;
      return withPolicyLock(p_policy_key, async () => {
        const row = reservations.get(p_idempotency_key);
        if (!row || row.policy_key !== p_policy_key || row.status !== 'billed_pending_validation') {
          return { data: { status: 'invalid', reason: 'invalid_transition' }, error: null };
        }
        row.status = p_accepted === true ? 'accepted' : 'rejected_billed';
        row.error_code = p_accepted === true ? null : String(p_reason || 'validation_rejected').slice(0, 160);
        auditEvents.push({
          policy_key: p_policy_key,
          business_scope_hash: row.business_scope_hash,
          idempotency_key: p_idempotency_key,
          event_type: p_accepted === true ? 'finalized_accepted' : 'finalized_rejected_billed',
          delta_micro_usd: 0,
        });
        return { data: { status: 'ok', finalStatus: row.status }, error: null };
      });
    }

    if (name === 'growth_ai_budget_mark_risk') {
      const { p_policy_key, p_idempotency_key, p_error_code, p_halt_policy } = args;
      return withPolicyLock(p_policy_key, async () => {
        const policy = policies.get(p_policy_key);
        if (!policy) return { data: { status: 'denied', reason: 'policy_not_found' }, error: null };
        const row = reservations.get(p_idempotency_key);
        if (!row || row.policy_key !== p_policy_key || row.status !== 'reserved') {
          return { data: { status: 'invalid', reason: 'invalid_transition' }, error: null };
        }
        row.status = 'at_risk';
        row.error_code = String(p_error_code || 'provider_error').slice(0, 160);
        if (p_halt_policy === true) {
          policy.halted = true;
          policy.halt_reason = `at_risk:${row.error_code}`.slice(0, 200);
        }
        auditEvents.push({
          policy_key: p_policy_key,
          business_scope_hash: row.business_scope_hash,
          idempotency_key: p_idempotency_key,
          event_type: 'marked_at_risk',
          delta_micro_usd: 0,
        });
        return { data: { status: 'ok', finalStatus: 'at_risk', retainedReserveMicroUsd: row.reserved_micro_usd }, error: null };
      });
    }

    if (name === 'growth_ai_budget_reconcile') {
      const { p_policy_key, p_idempotency_key, p_reconciled_invoice_micro_usd, p_reconciled_note } = args;
      return withPolicyLock(p_policy_key, async () => {
        const policy = policies.get(p_policy_key);
        if (!policy) return { data: { status: 'denied', reason: 'policy_not_found' }, error: null };
        if (
          !Number.isSafeInteger(p_reconciled_invoice_micro_usd) ||
          p_reconciled_invoice_micro_usd < 0 ||
          typeof p_reconciled_note !== 'string' ||
          !p_reconciled_note.trim() ||
          p_reconciled_note.length > 300
        ) {
          return { data: { status: 'invalid', reason: 'invalid_reconcile_input' }, error: null };
        }
        const row = reservations.get(p_idempotency_key);
        if (!row || row.policy_key !== p_policy_key || !['at_risk', 'accepted', 'rejected_billed', 'billed_overrun'].includes(row.status)) {
          return { data: { status: 'invalid', reason: 'invalid_transition' }, error: null };
        }
        const prevEffective = row.status === 'at_risk' ? row.reserved_micro_usd : row.billed_micro_usd ?? row.reserved_micro_usd;
        row.status = 'reconciled';
        row.reconciled_invoice_micro_usd = p_reconciled_invoice_micro_usd;
        row.reconciled_note = p_reconciled_note.trim();
        auditEvents.push({
          policy_key: p_policy_key,
          business_scope_hash: row.business_scope_hash,
          idempotency_key: p_idempotency_key,
          event_type: 'reconciled',
          delta_micro_usd: p_reconciled_invoice_micro_usd - prevEffective,
        });
        return {
          data: {
            status: 'ok',
            finalStatus: 'reconciled',
            reconciledInvoiceMicroUsd: p_reconciled_invoice_micro_usd,
            exposureMicroUsd: computeExposure(p_policy_key),
            businessExposureMicroUsd: computeExposure(p_policy_key, row.business_scope_hash),
            globalCapMicroUsd: policy.global_cap_micro_usd,
            perBusinessCapMicroUsd: policy.per_business_cap_micro_usd,
          },
          error: null,
        };
      });
    }

    return { data: null, error: { message: `unknown_rpc:${name}` } };
  }

  const store = createPostgresBudgetStore({
    rpc,
    policyKey,
    commercialExecutionAllowed: commercialExecutionEnabled === true,
    haltOnRisk,
  });

  return {
    store,
    rpc,
    inspect: (businessScopeHash = null) => ({
      policy: structuredClone(policies.get(policyKey)),
      exposureMicroUsd: computeExposure(policyKey),
      businessExposureMicroUsd: businessScopeHash ? computeExposure(policyKey, businessScopeHash) : null,
      inFlight: countInFlight(policyKey),
      reservations: [...reservations.values()].map((r) => structuredClone(r)),
      auditEvents: structuredClone(auditEvents),
    }),
  };
}
