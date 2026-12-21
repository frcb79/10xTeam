// Z6 Contingency Helper: Native Next.js 16.2.6 `after()` (`next/server`) durable post-response pattern
// for Vercel Fluid Compute (ZERO new npm packages, ZERO paid external queue/Redis infrastructure).
//
// STATUS: DORMANT CONTINGENCY ONLY (`AFTER_CONTINGENCY_ACTIVE = false`).
// Do NOT wire into production routes unless H4 on Vercel Pro Fluid Compute empirically proves
// Case B (client TCP disconnect cancels an active synchronous `enrichment_run` invocation before completion).
//
// Pattern when activated by explicit owner authorization:
//   1. `enrichment_run` atomically calls `enrichmentStore.claim(...)` BEFORE responding.
//   2. If claimed, schedules `after(() => executeClaimedWork())` within Fluid Compute `maxDuration = 120`
//      and immediately returns HTTP 202 `{ status: 'running', accepted: true, jobId, leaseExpiresAt }`.
//   3. Browser polls `enrichment_status` as already implemented in `HybridPreviewPanel.tsx` (zero UI rewrite).
//   4. Duplicate clicks see `already_running` / `already_completed` / `terminal` and never invoke `after()` twice.

export const AFTER_CONTINGENCY_ACTIVE = false;
export const CONTINGENCY_NEXT_API = 'next/server#after';

/**
 * Pure orchestration helper testing the exact `202 Accepted` + `after()` contract without touching
 * live production routes. Accepts an injected `scheduleAfter` function (in Next.js 16.2.6 routes: `after`
 * from `next/server`) and a durable `enrichmentStore` (SQL 07).
 */
export async function runEnrichmentWithAfterContingency({
  enrichmentStore,
  scheduleAfter,
  claimArgs,
  executeClaimedJob,
}) {
  if (typeof scheduleAfter !== 'function') {
    throw new Error('after_scheduler_required');
  }
  if (!enrichmentStore || typeof enrichmentStore.claim !== 'function') {
    throw new Error('durable_enrichment_store_required');
  }
  if (typeof executeClaimedJob !== 'function') {
    throw new Error('enrichment_executor_required');
  }

  const claim = await enrichmentStore.claim(claimArgs);

  if (claim.status === 'already_completed') {
    return {
      httpStatus: 200,
      scheduled: false,
      body: {
        status: 'completed',
        applied: true,
        deduplicated: true,
        jobId: claim.jobId,
        fullCandidate: claim.resultPayload,
      },
    };
  }

  if (claim.status === 'already_running') {
    return {
      httpStatus: 202,
      scheduled: false,
      body: {
        status: 'running',
        applied: false,
        deduplicated: true,
        jobId: claim.jobId,
        leaseExpiresAt: claim.leaseExpiresAt,
      },
    };
  }

  if (claim.status === 'terminal') {
    return {
      httpStatus: 200,
      scheduled: false,
      body: {
        status: claim.finalStatus || 'fallback',
        applied: false,
        deduplicated: true,
        jobId: claim.jobId,
        fallbackReason: claim.fallbackReason ?? null,
      },
    };
  }

  if (claim.status !== 'claimed') {
    return {
      httpStatus: 200,
      scheduled: false,
      body: {
        status: 'fallback',
        applied: false,
        fallbackUsed: true,
        jobId: claimArgs.jobId,
        fallbackReason: claim.reason || 'enrichment_claim_denied',
      },
    };
  }

  // Schedule durable completion via Next.js `after()` strictly AFTER atomic DB claim succeeds.
  scheduleAfter(async () => {
    await executeClaimedJob({
      jobId: claim.jobId,
      claimToken: claim.claimToken,
      leaseExpiresAt: claim.leaseExpiresAt,
    });
  });

  return {
    httpStatus: 202,
    scheduled: true,
    body: {
      status: 'running',
      accepted: true,
      applied: false,
      jobId: claim.jobId,
      leaseExpiresAt: claim.leaseExpiresAt,
      executionStrategy: 'nextjs_after_contingency',
    },
  };
}
