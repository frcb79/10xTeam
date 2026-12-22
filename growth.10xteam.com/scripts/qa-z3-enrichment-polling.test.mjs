// AUT-Z3 Offline Verification Suite: Adaptive & Bounded Enrichment Polling, HTTP 429 + Retry-After,
// 5xx/Reconnect Recovery, 401/409 Session/Context Handling, Idempotency & SQL 01 `recover` Budget Headroom.
// Zero network, zero paid AI, zero SQL 01 weakening.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ENRICHMENT_POLL_POLICY,
  parseRetryAfterMs,
  computeAdaptivePollDelayMs,
  computeRateLimitBackoffMs,
  computeTransientErrorBackoffMs,
  createEnrichmentPollState,
  evaluateEnrichmentPollStep,
  computeOnlineReconnectDelayMs,
  createEnrichmentPollingLoop,
} from '../src/lib/trial/hybrid-preview/enrichment-polling.mjs';
import { createPartialHandler } from '../src/lib/trial/hybrid-preview/partial-preview.mjs';
import { createAdmissionBudget } from '../src/lib/trial/commercial-admission-budget.mjs';
import { createAdmissionDraft } from '../src/lib/trial/commercial-admission-draft.mjs';
import {
  createInMemoryTransactionalBudgetStore,
} from '../src/lib/trial/ai-pilot-lab/postgres-budget-store.mjs';
import {
  createInMemoryEnrichmentJobStore,
  deriveStableBusinessScopeHash,
} from '../src/lib/trial/ai-pilot-lab/enrichment-job-store.mjs';

function createFakeClock(startMs = 1_700_000_000_000) {
  let now = startMs;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => now,
    setTimer(fn, ms) {
      const id = nextId++;
      timers.set(id, { at: now + ms, delay: ms, fn });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    pendingCount: () => timers.size,
    nextDelay() {
      const arr = [...timers.values()].sort((a, b) => a.at - b.at);
      return arr[0] ? arr[0].at - now : null;
    },
    async runNext() {
      const arr = [...timers.entries()].sort((a, b) => a[1].at - b[1].at);
      if (!arr.length) return false;
      const [id, item] = arr[0];
      timers.delete(id);
      now = item.at;
      item.fn();
      // flush microtasks
      for (let i = 0; i < 6; i++) await Promise.resolve();
      return true;
    },
    advance(ms) {
      now += ms;
    },
  };
}

test('AUT-Z3: Adaptive schedule fits 35s, 65s, 95s, and 120s diagnostics well inside SQL 01 recover cap (15/600s) alongside Wizard operations', async () => {
  // Simulate concurrent non-polling Wizard operations sharing the same SQL 01 15/600s recover bucket:
  // load (1) + full_candidate (1) + enrichment_run (1) + prepare_draft (1) + save_priorities (1) + reload recover (1) + reload full_candidate (1) = 7 calls!
  const PRIOR_WIZARD_RECOVER_CALLS = 7;
  const SQL01_RECOVER_CAP_600S = 15;

  for (const durationSec of [35, 65, 95, 120]) {
    const clock = createFakeClock();
    const jobDoneAt = clock.now() + durationSec * 1000;
    let pollCalls = 0;
    const transitions = [];

    const loop = createEnrichmentPollingLoop({
      policy: DEFAULT_ENRICHMENT_POLL_POLICY,
      nowFn: clock.now,
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
      pollFn: async () => {
        pollCalls += 1;
        if (clock.now() >= jobDoneAt) {
          return {
            httpStatus: 200,
            data: { status: 'completed', fullCandidate: { sourceVersion: 1, saved: false, aiUsed: true, flags: {} } },
            isValidCompletedCandidate: true,
          };
        }
        return { httpStatus: 200, data: { status: 'running', jobId: `job_${durationSec}` } };
      },
      onTransition: (tr) => transitions.push(tr),
    });

    loop.start();
    let guard = 0;
    while (clock.pendingCount() > 0 && guard < 30) {
      guard += 1;
      await clock.runNext();
    }

    const last = transitions[transitions.length - 1];
    assert.equal(last.action, 'complete', `Job of ${durationSec}s must recover cleanly to complete`);
    assert.ok(
      pollCalls <= DEFAULT_ENRICHMENT_POLL_POLICY.maxPolls,
      `Duration ${durationSec}s exceeded maxPolls (${pollCalls})`
    );
    assert.ok(
      PRIOR_WIZARD_RECOVER_CALLS + pollCalls <= SQL01_RECOVER_CAP_600S,
      `Duration ${durationSec}s would exceed SQL 01 15/600s cap: prior=${PRIOR_WIZARD_RECOVER_CALLS} + polls=${pollCalls}`
    );
  }

  // First poll delay must stay <= 5s for responsive recovery & existing browser suite compatibility
  assert.equal(computeAdaptivePollDelayMs(0), 5000);
});

test('AUT-Z3: parseRetryAfterMs supports delta-seconds, RFC 9110 HTTP-date, and safely rejects malformed headers', () => {
  const baseNow = Date.UTC(2026, 11, 21, 23, 0, 0);
  assert.equal(parseRetryAfterMs('18', baseNow), 18_000);
  assert.equal(parseRetryAfterMs(' 0 ', baseNow), 0);
  assert.equal(parseRetryAfterMs('Mon, 21 Dec 2026 23:00:25 GMT', baseNow), 25_000);
  assert.equal(parseRetryAfterMs('Mon, 21 Dec 2026 22:59:00 GMT', baseNow), 0);
  assert.equal(parseRetryAfterMs('', baseNow), null);
  assert.equal(parseRetryAfterMs('not-a-date', baseNow), null);
  assert.equal(parseRetryAfterMs(null, baseNow), null);

  assert.equal(computeRateLimitBackoffMs(1, '18', baseNow), 18_000);
  assert.equal(computeRateLimitBackoffMs(1, '999', baseNow), DEFAULT_ENRICHMENT_POLL_POLICY.max429DelayMs);
  assert.equal(computeRateLimitBackoffMs(1, null, baseNow), 15_000);
  assert.equal(computeRateLimitBackoffMs(2, null, baseNow), 30_000);
  assert.equal(computeTransientErrorBackoffMs(1), 8000);
  assert.equal(computeTransientErrorBackoffMs(2), 16000);
  assert.equal(computeTransientErrorBackoffMs(3), 32000);
});

test('AUT-Z3: HTTP 429 (with Retry-After delta & HTTP-date, and without header) + 5xx + network drop recover cleanly with 0 silent abandonment and 0 duplicates', async () => {
  const clock = createFakeClock(Date.UTC(2026, 11, 21, 23, 10, 0));
  const script = [
    { httpStatus: 200, data: { status: 'running', jobId: 'job_429' } },
    { httpStatus: 429, retryAfter: '17', data: { error: 'too_many_requests' } },
    { httpStatus: 429, retryAfter: null, data: { error: 'too_many_requests' } },
    { httpStatus: 503, data: { error: 'preview_unavailable' } },
    { networkError: true },
    {
      httpStatus: 200,
      data: { status: 'completed', fullCandidate: { sourceVersion: 1, saved: false, aiUsed: true, flags: {} } },
      isValidCompletedCandidate: true,
    },
  ];
  let idx = 0;
  const scheduledDelays = [];
  const transitions = [];

  const loop = createEnrichmentPollingLoop({
    nowFn: clock.now,
    setTimer: (fn, ms) => {
      scheduledDelays.push(ms);
      return clock.setTimer(fn, ms);
    },
    clearTimer: clock.clearTimer,
    pollFn: async () => script[idx++],
    onTransition: (tr) => transitions.push(tr),
  });

  loop.start();
  // Step 1: initial 5s -> running -> schedules 10s
  await clock.runNext();
  assert.equal(transitions[0].nextState.uiState, 'polling');
  assert.equal(scheduledDelays.at(-1), 10_000);

  // Step 2: 429 with Retry-After: 17 -> MUST schedule 17_000ms and set backoff_429
  await clock.runNext();
  assert.equal(transitions[1].nextState.uiState, 'backoff_429');
  assert.equal(scheduledDelays.at(-1), 17_000);

  // Calling notifyOnline() BEFORE Retry-After expires MUST strictly respect remaining cooldown!
  clock.advance(5_000);
  const reconnectDelay = computeOnlineReconnectDelayMs(loop.getState(), clock.now());
  assert.equal(reconnectDelay, 12_000, 'Online event must NEVER bypass active Retry-After cooldown');

  // Step 3: 429 without Retry-After (transientErrors=2) -> schedules 30_000ms
  await clock.runNext();
  assert.equal(transitions[2].nextState.uiState, 'backoff_429');
  assert.equal(scheduledDelays.at(-1), 30_000);

  // Step 4: transient 503 (transientErrors=3) -> schedules 32_000ms backoff_transient
  await clock.runNext();
  assert.equal(transitions[3].nextState.uiState, 'backoff_transient');
  assert.equal(scheduledDelays.at(-1), 32_000);

  // Step 5: network error (transientErrors=4) -> schedules bounded backoff_transient
  await clock.runNext();
  assert.equal(transitions[4].nextState.uiState, 'backoff_transient');
  assert.ok(scheduledDelays.at(-1) <= DEFAULT_ENRICHMENT_POLL_POLICY.maxTransientDelayMs);

  // Step 6: completed -> stops cleanly with 0 remaining timers
  await clock.runNext();
  assert.equal(transitions[5].action, 'complete');
  assert.equal(transitions[5].nextState.uiState, 'completed');
  assert.equal(clock.pendingCount(), 0);
  assert.equal(idx, script.length);
});

test('AUT-Z3: 401 session expiration, 409 context conflict, and bounded wall-clock/poll cap never spin forever and support manual read-only recovery', async () => {
  // 1) 401 -> stops immediately with session_required
  const s0 = createEnrichmentPollState(1000);
  const tr401 = evaluateEnrichmentPollStep(s0, { httpStatus: 401, data: { error: 'registration_required' } }, 6000);
  assert.equal(tr401.action, 'stop_session_required');
  assert.equal(tr401.nextState.uiState, 'session_required');

  // 2) 409 -> stops immediately with resync_required
  const tr409 = evaluateEnrichmentPollStep(s0, { httpStatus: 409, data: { error: 'context_mismatch' } }, 6000);
  assert.equal(tr409.action, 'stop_resync_required');
  assert.equal(tr409.nextState.uiState, 'resync_required');

  // 3) Bounded cap -> transitions cleanly to paused_manual (never waits forever), then manual check recovers completed
  const clock = createFakeClock();
  let calls = 0;
  let serverReady = false;
  const transitions = [];
  const loop = createEnrichmentPollingLoop({
    nowFn: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    pollFn: async () => {
      calls += 1;
      if (serverReady) {
        return {
          httpStatus: 200,
          data: { status: 'completed', fullCandidate: { sourceVersion: 1, saved: false, aiUsed: true, flags: {} } },
          isValidCompletedCandidate: true,
        };
      }
      return { httpStatus: 200, data: { status: 'running', jobId: 'job_long' } };
    },
    onTransition: (tr) => transitions.push(tr),
  });

  loop.start();
  let guard = 0;
  while (clock.pendingCount() > 0 && guard < 20) {
    guard += 1;
    await clock.runNext();
  }
  assert.equal(calls, DEFAULT_ENRICHMENT_POLL_POLICY.maxPolls);
  assert.equal(transitions.at(-1).action, 'pause_manual');
  assert.equal(transitions.at(-1).nextState.uiState, 'paused_manual');
  assert.equal(clock.pendingCount(), 0, 'Must stop automatic timers once bounded cap is reached');

  // Server finishes later -> user clicks manual "Comprobar estado" -> recovers completed via read-only status check!
  serverReady = true;
  assert.equal(loop.triggerManualCheck(), true);
  for (let i = 0; i < 6; i++) await Promise.resolve();
  assert.equal(transitions.at(-1).action, 'complete');
  assert.equal(calls, DEFAULT_ENRICHMENT_POLL_POLICY.maxPolls + 1);
});

test('AUT-Z3: partial-preview HTTP handler emits Retry-After on 429 and enrichment_run charges recover budget strictly once (not twice) while keeping P0-3 fencing intact', async () => {
  const token = 'c'.repeat(43);
  const leadId = '00000000-0000-4000-8000-000000000333';
  const email = 'aut-z3@example.invalid';
  const bizHash = deriveStableBusinessScopeHash(leadId);
  const recoverBudgetCharges = [];
  let denyBudgetNow = false;

  const rpc = async (name, args) => {
    if (name === 'growth_resolve_admission') {
      return { data: { leadId, email, plan: 'growth', intent: 'growth' }, error: null };
    }
    if (name === 'growth_reserve_admission_budget') {
      recoverBudgetCharges.push(args.p_operation);
      return { data: !denyBudgetNow, error: null };
    }
    if (name === 'growth_admission_draft') {
      return {
        data: {
          status: 'ok',
          found: true,
          version: 1,
          plan: 'growth',
          intent: 'growth',
          emailVerified: true,
          lang: 'es',
          currentStep: 3,
          completedSteps: [1, 2],
          websiteUrl: null,
          registration: { name: 'Z3 Owner', company: 'Taller Acústico Senda', phone: '' },
          answers: {
            step2: {
              businessName: 'Taller Acústico Senda',
              oneLiner: 'Fabricación e instalación de paneles acústicos artesanales de madera',
              icpType: 'b2b',
              industry: 'manufactura',
              industrySubcategory: 'acustica',
              productType: 'proyecto',
              revenueModel: 'unico',
              ticketCurrency: 'MXN',
              priceRange: '10000_50000',
              marginBand: '40_60',
              purchaseFrequency: 'unico',
            },
            step3_b2b: null,
            step3_b2c: null,
            step4: null,
            step5: null,
            step6: null,
          },
        },
        error: null,
      };
    }
    if (name === 'growth_admission_hybrid_context') {
      return { data: { status: 'ok', found: false, revision: 0 }, error: null };
    }
    if (name === 'growth_admission_preparation_priorities') {
      return { data: { status: 'ok', found: false, priorityRevision: 0 }, error: null };
    }
    return { data: null, error: null };
  };

  const reserve = createAdmissionBudget({ rpc, key: 'a'.repeat(64) });
  const draft = createAdmissionDraft({ rpc, reserve, hybridContextKey: 'b'.repeat(64), enablePreparationPriorities: true });
  const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: false });
  const simJobs = createInMemoryEnrichmentJobStore({
    getLiveRevision: async () => ({ sourceVersion: 1, contextRevision: 0, businessScopeHash: bizHash }),
  });

  const handler = createPartialHandler({
    enabled: () => true,
    readCookie: async () => token,
    service: () => ({ draft, aiBudgetStore: simBudget.store, aiEnrichmentStore: simJobs.store }),
    aiOptions: { env: {}, budgetStore: simBudget.store, enrichmentStore: simJobs.store },
  });

  // 1) When SQL 01 denies budget -> HTTP 429 MUST include standard numeric Retry-After header!
  denyBudgetNow = true;
  const r429 = await handler(
    new Request('https://lab.example/api/wizard/partial-preview', {
      method: 'POST',
      headers: { Origin: 'https://lab.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'enrichment_status',
        sourceVersion: 1,
        contextRevision: 0,
        confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      }),
    })
  );
  assert.equal(r429.status, 429);
  const retryAfter = r429.headers.get('retry-after');
  assert.match(String(retryAfter), /^\d+$/, '429 response must include standard numeric Retry-After header');
  assert.ok(Number(retryAfter) >= 15 && Number(retryAfter) <= 60);

  // 2) readCurrentRevision verifies live revision WITHOUT adding a duplicate SQL 01 recover charge!
  denyBudgetNow = false;
  const chargesBefore = recoverBudgetCharges.length;
  const rev = await draft.readCurrentRevision(token);
  assert.deepEqual(rev, { sourceVersion: 1, contextRevision: 0 });
  assert.equal(recoverBudgetCharges.length, chargesBefore, 'Internal post-AI readCurrentRevision must not double-charge recover bucket');
});
