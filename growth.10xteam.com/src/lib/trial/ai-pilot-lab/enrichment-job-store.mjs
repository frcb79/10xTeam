// Durable, recoverable, provider-independent AI enrichment job store (PostgreSQL RPC adapter + async-mutex test double).
// - Backed by `qa/growth-admission-ci/07-ai-enrichment-jobs.candidate.sql` (ZERO paid queue/Redis infra, ZERO abandoned promises).
// - Scoped strictly by mandatory stable `businessScopeHash` (derived from `lead_id`, independent of session token).
// - Supports atomic claim/deduplication, reload recovery, lease expiry, logical cancellation,
//   automatic superseding of stale context revisions, and fencing on commit.
import { createHash, randomBytes } from 'node:crypto';

const HEX_64 = /^[0-9a-f]{64}$/;
const VALID_JOB_ID = /^ai_diag:[a-z0-9:_-]{8,140}$/;
export const DEFAULT_ENRICHMENT_LEASE_SECONDS = 120;
export const MIN_ENRICHMENT_LEASE_SECONDS = 1;
export const MAX_ENRICHMENT_LEASE_SECONDS = 180;

/**
 * Computes a deterministic, provider-independent job/idempotency key bound strictly to
 * stable business identity + Wizard draft version + hybrid context revision + confirmed input fingerprint.
 * NEVER includes model name, provider name, or rotating session cookie token!
 */
export function buildProviderIndependentJobId({
  businessScopeHash,
  sourceVersion,
  contextRevision = 0,
  inputFingerprint,
}) {
  if (!HEX_64.test(String(businessScopeHash || ''))) throw new Error('business_scope_required');
  if (!HEX_64.test(String(inputFingerprint || ''))) throw new Error('input_fingerprint_required');
  if (!Number.isSafeInteger(sourceVersion) || sourceVersion < 0) throw new Error('invalid_source_version');
  if (!Number.isSafeInteger(contextRevision) || contextRevision < 0) throw new Error('invalid_context_revision');
  return `ai_diag:${businessScopeHash.slice(0, 24)}:v${sourceVersion}:r${contextRevision}:${inputFingerprint.slice(0, 24)}`;
}

export function deriveStableBusinessScopeHash(leadId) {
  const clean = typeof leadId === 'string' ? leadId.trim().toLowerCase() : '';
  if (!clean) throw new Error('business_scope_required');
  return createHash('sha256').update(`10xteam/ai-business-scope-v1:${clean}`).digest('hex');
}

/**
 * @param {{ rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: any; error: any }> }} opts
 */
export function createPostgresEnrichmentJobStore({ rpc }) {
  if (typeof rpc !== 'function') throw new Error('postgres_rpc_required');

  async function callRpc(name, args) {
    const res = await rpc(name, args);
    if (res?.error) {
      throw Object.assign(new Error(`enrichment_rpc_error:${name}`), {
        rejectionStage: 'enrichment_rpc_error',
        cause: res.error,
      });
    }
    return res?.data ?? null;
  }

  return {
    durableStoreType: 'postgres_transactional_rpc',
    distributedDurableControl: true,

    async claim({
      businessScopeHash,
      jobId,
      sourceVersion,
      contextRevision = 0,
      inputFingerprint,
      locale = 'es',
      leaseSeconds = DEFAULT_ENRICHMENT_LEASE_SECONDS,
    }) {
      const claimToken = randomBytes(16).toString('hex');
      const data = await callRpc('growth_ai_enrichment_claim', {
        p_business_scope_hash: businessScopeHash,
        p_job_id: jobId,
        p_source_version: sourceVersion,
        p_context_revision: contextRevision,
        p_input_fingerprint: inputFingerprint,
        p_locale: locale,
        p_claim_token: claimToken,
        p_lease_seconds: leaseSeconds,
      });
      if (!data) throw new Error('enrichment_claim_unavailable');
      return data;
    },

    async complete({
      businessScopeHash,
      jobId,
      claimToken,
      currentSourceVersion,
      currentContextRevision = 0,
      outcome,
      resultPayload = null,
      fallbackReason = null,
      sessionHash = null,
      requireDbRevisionCheck = false,
    }) {
      const data = await callRpc('growth_ai_enrichment_complete', {
        p_business_scope_hash: businessScopeHash,
        p_job_id: jobId,
        p_claim_token: claimToken,
        p_current_source_version: currentSourceVersion,
        p_current_context_revision: currentContextRevision,
        p_outcome: outcome,
        p_result_payload: outcome === 'completed' ? resultPayload : null,
        p_fallback_reason: fallbackReason ? String(fallbackReason).slice(0, 160) : null,
        p_session_hash: sessionHash ?? null,
        p_require_db_revision_check: requireDbRevisionCheck === true,
      });
      if (!data) throw new Error('enrichment_complete_unavailable');
      return data;
    },

    async status({ businessScopeHash, sourceVersion, contextRevision = 0, inputFingerprint }) {
      const data = await callRpc('growth_ai_enrichment_status', {
        p_business_scope_hash: businessScopeHash,
        p_source_version: sourceVersion,
        p_context_revision: contextRevision,
        p_input_fingerprint: inputFingerprint,
      });
      if (!data) throw new Error('enrichment_status_unavailable');
      return data;
    },

    async cancel({ businessScopeHash, jobId }) {
      const data = await callRpc('growth_ai_enrichment_cancel', {
        p_business_scope_hash: businessScopeHash,
        p_job_id: jobId,
      });
      if (!data) throw new Error('enrichment_cancel_unavailable');
      return data;
    },
  };
}

/**
 * Faithful offline async-mutex simulator mirroring `07-ai-enrichment-jobs.candidate.sql`
 * wrapped directly through `createPostgresEnrichmentJobStore({ rpc })`.
 */
export function createInMemoryEnrichmentJobStore({
  now = () => Date.now(),
  simulateLockLatencyMs = 0,
  getLiveRevision = null,
} = {}) {
  const jobs = new Map();
  const lockQueues = new Map();

  async function withBizLock(bizHash, fn) {
    const prev = lockQueues.get(bizHash) || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => next);
    lockQueues.set(bizHash, tail);
    await prev;
    try {
      if (simulateLockLatencyMs > 0) await new Promise((r) => setTimeout(r, simulateLockLatencyMs));
      return await fn();
    } finally {
      release();
      if (lockQueues.get(bizHash) === tail) lockQueues.delete(bizHash);
    }
  }

  function expireDeadLeases(bizHash, nowMs) {
    for (const row of jobs.values()) {
      if (row.business_scope_hash === bizHash && row.status === 'running' && row.lease_expires_at <= nowMs) {
        row.status = 'failed_timeout';
        row.fallback_reason = row.fallback_reason || 'lease_expired';
        row.updated_at = nowMs;
      }
    }
  }

  async function rpc(name, args = {}) {
    if (name === 'growth_ai_enrichment_claim') {
      const {
        p_business_scope_hash,
        p_job_id,
        p_source_version,
        p_context_revision,
        p_input_fingerprint,
        p_locale,
        p_claim_token,
        p_lease_seconds = DEFAULT_ENRICHMENT_LEASE_SECONDS,
      } = args;
      if (
        !HEX_64.test(String(p_business_scope_hash || '')) ||
        !VALID_JOB_ID.test(String(p_job_id || '')) ||
        !Number.isSafeInteger(p_source_version) ||
        p_source_version < 0 ||
        !Number.isSafeInteger(p_context_revision) ||
        p_context_revision < 0 ||
        !HEX_64.test(String(p_input_fingerprint || '')) ||
        !['es', 'en'].includes(p_locale) ||
        !/^[0-9a-f]{32,64}$/.test(String(p_claim_token || '')) ||
        !Number.isSafeInteger(p_lease_seconds) ||
        p_lease_seconds < MIN_ENRICHMENT_LEASE_SECONDS ||
        p_lease_seconds > MAX_ENRICHMENT_LEASE_SECONDS
      ) {
        return { data: { status: 'invalid', reason: 'invalid_enrichment_claim' }, error: null };
      }

      return withBizLock(p_business_scope_hash, async () => {
        const nowMs = now();
        expireDeadLeases(p_business_scope_hash, nowMs);

        for (const row of jobs.values()) {
          if (row.business_scope_hash === p_business_scope_hash && row.job_id !== p_job_id && row.status === 'running') {
            row.status = 'superseded';
            row.fallback_reason = row.fallback_reason || 'context_revision_changed';
            row.updated_at = nowMs;
          }
        }

        const existing = jobs.get(p_job_id);
        if (existing) {
          if (existing.business_scope_hash !== p_business_scope_hash) {
            return { data: { status: 'denied', reason: 'scope_mismatch' }, error: null };
          }
          if (existing.status === 'completed') {
            return {
              data: { status: 'already_completed', jobId: existing.job_id, resultPayload: structuredClone(existing.result_payload) },
              error: null,
            };
          }
          if (existing.status === 'running') {
            return {
              data: { status: 'already_running', jobId: existing.job_id, leaseExpiresAt: new Date(existing.lease_expires_at).toISOString() },
              error: null,
            };
          }
          return {
            data: { status: 'terminal', jobId: existing.job_id, finalStatus: existing.status, fallbackReason: existing.fallback_reason },
            error: null,
          };
        }

        const leaseMs = nowMs + p_lease_seconds * 1000;
        jobs.set(p_job_id, {
          job_id: p_job_id,
          business_scope_hash: p_business_scope_hash,
          source_version: p_source_version,
          context_revision: p_context_revision,
          input_fingerprint: p_input_fingerprint,
          locale: p_locale,
          status: 'running',
          claim_token: p_claim_token,
          lease_expires_at: leaseMs,
          result_payload: null,
          fallback_reason: null,
          created_at: nowMs,
          updated_at: nowMs,
        });
        return {
          data: { status: 'claimed', jobId: p_job_id, claimToken: p_claim_token, leaseExpiresAt: new Date(leaseMs).toISOString() },
          error: null,
        };
      });
    }

    if (name === 'growth_ai_enrichment_complete') {
      const {
        p_business_scope_hash,
        p_job_id,
        p_claim_token,
        p_current_source_version,
        p_current_context_revision,
        p_outcome,
        p_result_payload,
        p_fallback_reason,
        p_session_hash = null,
        p_require_db_revision_check = false,
      } = args;
      if (
        !HEX_64.test(String(p_business_scope_hash || '')) ||
        !p_job_id ||
        !p_claim_token ||
        !['completed', 'fallback', 'failed_timeout'].includes(p_outcome) ||
        !Number.isSafeInteger(p_current_source_version) ||
        !Number.isSafeInteger(p_current_context_revision) ||
        (p_session_hash !== null && !HEX_64.test(String(p_session_hash)))
      ) {
        return { data: { status: 'invalid', reason: 'invalid_complete_input', applied: false }, error: null };
      }
      if (p_require_db_revision_check === true && !p_session_hash) {
        return { data: { status: 'stale_rejected', reason: 'revision_verification_unavailable', applied: false }, error: null };
      }
      return withBizLock(p_business_scope_hash, async () => {
        const nowMs = now();
        let liveSourceVersion = p_current_source_version;
        let liveContextRevision = p_current_context_revision;

        // P0-3: Mirror transactional DB revision check inside the lock (fail-closed when unverifiable!).
        if (p_session_hash !== null || p_require_db_revision_check === true) {
          if (typeof getLiveRevision !== 'function') {
            if (p_require_db_revision_check === true) {
              return { data: { status: 'stale_rejected', reason: 'revision_verification_unavailable', applied: false }, error: null };
            }
          } else {
            let live;
            try {
              live = await getLiveRevision(p_session_hash, p_business_scope_hash);
            } catch {
              return { data: { status: 'stale_rejected', reason: 'revision_verification_unavailable', applied: false }, error: null };
            }
            if (!live || live.revoked === true || live.expired === true) {
              return { data: { status: 'stale_rejected', reason: 'revision_verification_unavailable', applied: false }, error: null };
            }
            if (live.businessScopeHash && live.businessScopeHash !== p_business_scope_hash) {
              return { data: { status: 'stale_rejected', reason: 'scope_mismatch', applied: false }, error: null };
            }
            if (!Number.isSafeInteger(live.sourceVersion) || !Number.isSafeInteger(live.contextRevision)) {
              return { data: { status: 'stale_rejected', reason: 'revision_verification_unavailable', applied: false }, error: null };
            }
            liveSourceVersion = live.sourceVersion;
            liveContextRevision = live.contextRevision;
          }
        }

        const row = jobs.get(p_job_id);
        if (!row || row.business_scope_hash !== p_business_scope_hash || row.claim_token !== p_claim_token) {
          return { data: { status: 'stale_rejected', reason: 'claim_token_mismatch', applied: false }, error: null };
        }
        if (row.status === 'cancelled' || row.status === 'superseded' || row.status === 'failed_timeout') {
          return { data: { status: 'stale_rejected', finalStatus: row.status, applied: false }, error: null };
        }
        if (row.status !== 'running') {
          return { data: { status: 'invalid', reason: 'invalid_transition', currentStatus: row.status, applied: false }, error: null };
        }
        // P0-4: Enforce lease expiration directly INSIDE complete even if `status` was never polled!
        if (row.lease_expires_at <= nowMs) {
          row.status = 'failed_timeout';
          row.result_payload = null;
          row.fallback_reason = row.fallback_reason || 'lease_expired';
          row.updated_at = nowMs;
          return {
            data: { status: 'stale_rejected', reason: 'lease_expired', finalStatus: 'failed_timeout', applied: false },
            error: null,
          };
        }
        if (
          liveSourceVersion !== row.source_version ||
          liveContextRevision !== row.context_revision ||
          p_current_source_version !== row.source_version ||
          p_current_context_revision !== row.context_revision
        ) {
          row.status = 'superseded';
          row.result_payload = null;
          row.fallback_reason = 'stale_context_superseded';
          row.updated_at = nowMs;
          return { data: { status: 'stale_rejected', finalStatus: 'superseded', applied: false }, error: null };
        }
        if (p_outcome === 'completed') {
          if (!p_result_payload || typeof p_result_payload !== 'object' || p_result_payload.aiUsed !== true) {
            return { data: { status: 'invalid', reason: 'invalid_completed_payload', applied: false }, error: null };
          }
          row.status = 'completed';
          row.result_payload = structuredClone(p_result_payload);
          row.fallback_reason = null;
          row.updated_at = nowMs;
          return { data: { status: 'ok', finalStatus: 'completed', applied: true }, error: null };
        }
        row.status = p_outcome;
        row.result_payload = null;
        row.fallback_reason = String(p_fallback_reason || p_outcome).slice(0, 160);
        row.updated_at = nowMs;
        return { data: { status: 'ok', finalStatus: p_outcome, applied: true }, error: null };
      });
    }

    if (name === 'growth_ai_enrichment_status') {
      const { p_business_scope_hash, p_source_version, p_context_revision, p_input_fingerprint } = args;
      return withBizLock(p_business_scope_hash, async () => {
        const nowMs = now();
        expireDeadLeases(p_business_scope_hash, nowMs);
        for (const row of jobs.values()) {
          if (
            row.business_scope_hash === p_business_scope_hash &&
            row.status === 'running' &&
            (row.source_version !== p_source_version ||
              row.context_revision !== p_context_revision ||
              row.input_fingerprint !== p_input_fingerprint)
          ) {
            row.status = 'superseded';
            row.fallback_reason = row.fallback_reason || 'context_revision_changed';
            row.updated_at = nowMs;
          }
        }
        let found = null;
        for (const row of jobs.values()) {
          if (
            row.business_scope_hash === p_business_scope_hash &&
            row.source_version === p_source_version &&
            row.context_revision === p_context_revision &&
            row.input_fingerprint === p_input_fingerprint
          ) {
            if (!found || row.updated_at >= found.updated_at) found = row;
          }
        }
        if (!found) return { data: { status: 'idle', jobId: null }, error: null };
        return {
          data: {
            status: found.status,
            jobId: found.job_id,
            sourceVersion: found.source_version,
            contextRevision: found.context_revision,
            leaseExpiresAt: new Date(found.lease_expires_at).toISOString(),
            fallbackReason: found.fallback_reason,
            resultPayload: found.status === 'completed' ? structuredClone(found.result_payload) : null,
          },
          error: null,
        };
      });
    }

    if (name === 'growth_ai_enrichment_cancel') {
      const { p_business_scope_hash, p_job_id } = args;
      return withBizLock(p_business_scope_hash, async () => {
        const row = jobs.get(p_job_id);
        if (!row || row.business_scope_hash !== p_business_scope_hash) {
          return { data: { status: 'not_found', cancelled: false }, error: null };
        }
        if (row.status !== 'running') {
          return { data: { status: 'ok', cancelled: false, currentStatus: row.status }, error: null };
        }
        row.status = 'cancelled';
        row.result_payload = null;
        row.fallback_reason = 'cancelled_by_user';
        row.updated_at = now();
        return { data: { status: 'ok', cancelled: true, currentStatus: 'cancelled' }, error: null };
      });
    }

    return { data: null, error: { message: `unknown_rpc:${name}` } };
  }

  return {
    store: createPostgresEnrichmentJobStore({ rpc }),
    rpc,
    inspect: () => [...jobs.values()].map((r) => structuredClone(r)),
  };
}
