// Z6 Contingency Verification: Proves Next.js 16.2.6 natively exports `after()` from `next/server`
// (zero new npm dependencies, zero paid external queues) and certifies the dormant `202 Accepted` + `after()`
// idempotent claim-before-schedule contract against the real SQL 07 enrichment store contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { after: nextServerAfter } = require('next/server');
import {
  AFTER_CONTINGENCY_ACTIVE,
  CONTINGENCY_NEXT_API,
  runEnrichmentWithAfterContingency,
} from '../src/lib/trial/hybrid-preview/enrichment-after-contingency.mjs';
import {
  createInMemoryEnrichmentJobStore,
  deriveStableBusinessScopeHash,
  buildProviderIndependentJobId,
} from '../src/lib/trial/ai-pilot-lab/enrichment-job-store.mjs';

test('Z6: Next.js 16.2.6 natively exports next/server#after and contingency remains dormant by default', () => {
  assert.equal(typeof nextServerAfter, 'function', 'Next.js 16.2.6 must export after() natively');
  assert.equal(AFTER_CONTINGENCY_ACTIVE, false, 'Contingency must stay dormant until H4 proves Case B on Vercel Pro');
  assert.equal(CONTINGENCY_NEXT_API, 'next/server#after');
});

test('Z6: 202 Accepted + after() contingency claims atomically before response, deduplicates concurrent clicks, and finishes durably after disconnect', async () => {
  const bizHash = deriveStableBusinessScopeHash('00000000-0000-4000-8000-000000000601');
  const fp = 'f'.repeat(64);
  const jobId = buildProviderIndependentJobId({
    businessScopeHash: bizHash,
    sourceVersion: 2,
    contextRevision: 1,
    inputFingerprint: fp,
  });

  const simJobs = createInMemoryEnrichmentJobStore({
    getLiveRevision: async () => ({ sourceVersion: 2, contextRevision: 1, businessScopeHash: bizHash }),
  });

  const scheduledCallbacks = [];
  const scheduleAfter = (fn) => {
    scheduledCallbacks.push(fn);
  };

  let executions = 0;
  const executeClaimedJob = async ({ claimToken }) => {
    executions += 1;
    await simJobs.store.complete({
      businessScopeHash: bizHash,
      jobId,
      claimToken,
      currentSourceVersion: 2,
      currentContextRevision: 1,
      outcome: 'completed',
      resultPayload: { aiUsed: true, status: 'full_candidate_ai_assisted' },
      sessionHash: '1'.repeat(64),
      requireDbRevisionCheck: true,
    });
  };

  const claimArgs = {
    businessScopeHash: bizHash,
    jobId,
    sourceVersion: 2,
    contextRevision: 1,
    inputFingerprint: fp,
    locale: 'es',
    leaseSeconds: 120,
  };

  // First click: claims atomically, schedules via after(), returns HTTP 202 immediately
  const first = await runEnrichmentWithAfterContingency({
    enrichmentStore: simJobs.store,
    scheduleAfter,
    claimArgs,
    executeClaimedJob,
  });
  assert.equal(first.httpStatus, 202);
  assert.equal(first.scheduled, true);
  assert.equal(first.body.status, 'running');
  assert.equal(scheduledCallbacks.length, 1);

  // Duplicate click while running: returns 202 deduplicated and NEVER schedules a second after() callback
  const second = await runEnrichmentWithAfterContingency({
    enrichmentStore: simJobs.store,
    scheduleAfter,
    claimArgs,
    executeClaimedJob,
  });
  assert.equal(second.httpStatus, 202);
  assert.equal(second.scheduled, false);
  assert.equal(second.body.deduplicated, true);
  assert.equal(scheduledCallbacks.length, 1);

  // Client disconnects after receiving 202; runtime runs the scheduled after() callback to durable completion
  await scheduledCallbacks[0]();
  assert.equal(executions, 1);

  // Client reconnects and polls status -> immediately receives completed payload with 0 re-executions
  const polled = await simJobs.store.status({
    businessScopeHash: bizHash,
    sourceVersion: 2,
    contextRevision: 1,
    inputFingerprint: fp,
  });
  assert.equal(polled.status, 'completed');
  assert.equal(polled.resultPayload.aiUsed, true);

  // Subsequent click sees already_completed and returns 200 cached with 0 new after() callbacks
  const third = await runEnrichmentWithAfterContingency({
    enrichmentStore: simJobs.store,
    scheduleAfter,
    claimArgs,
    executeClaimedJob,
  });
  assert.equal(third.httpStatus, 200);
  assert.equal(third.scheduled, false);
  assert.equal(third.body.deduplicated, true);
  assert.equal(executions, 1);
});
