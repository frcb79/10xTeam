// Adaptive, bounded client polling & recovery policy for non-blocking AI diagnostic enrichment (`enrichment_status`).
// - Designed for real 35s / 65s / 95s / 120s provider latencies WITHOUT exhausting SQL 01's `recover` bucket (15 / 600s),
//   leaving ample headroom for Wizard navigation, full_candidate, enrichment_run, preparation, and reloads.
// - Strictly respects HTTP 429 + `Retry-After` (delta-seconds or HTTP-date), handles transient 5xx & network drops
//   with bounded exponential backoff, stops cleanly on 401/409 session/context mismatch, and never waits indefinitely.
// - Read-only status checks ONLY: never triggers `enrichment_run`, duplicate AI jobs, or duplicate budget reservations.

/**
 * @typedef {'idle' | 'polling' | 'backoff_429' | 'backoff_transient' | 'paused_manual' | 'session_required' | 'resync_required' | 'completed' | 'terminal'} EnrichmentPollUiState
 */

export const DEFAULT_ENRICHMENT_POLL_POLICY = Object.freeze({
  // Cumulative wall clock across 7 polls: 5s, 15s, 30s, 50s, 72s, 97s, 122s (covers 35s/65s/95s/120s lease in <= 7 calls).
  // First poll at 5s keeps fast/reloaded recovery responsive while avoiding burst consumption of SQL 01 `recover`.
  scheduleMs: Object.freeze([5000, 10000, 15000, 20000, 22000, 25000, 25000]),
  maxPolls: 7,
  maxWallClockMs: 145_000,
  maxTransientRetries: 4,
  minRetryAfterHeaderMs: 1000,
  base429DelayMs: 15_000,
  max429DelayMs: 60_000,
  baseTransientDelayMs: 8000,
  maxTransientDelayMs: 45_000,
  onlineReconnectDelayMs: 1500,
});

/**
 * Parses RFC 9110 `Retry-After` header (delta-seconds or HTTP-date) into non-negative milliseconds.
 * @param {string | null | undefined} headerValue
 * @param {number} [nowMs]
 * @returns {number | null}
 */
export function parseRetryAfterMs(headerValue, nowMs = Date.now()) {
  if (typeof headerValue !== 'string') return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const secs = Number(trimmed);
    if (!Number.isFinite(secs) || secs < 0) return null;
    return Math.min(secs * 1000, 3_600_000);
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isFinite(parsedDate)) return null;
  return Math.max(0, Math.min(parsedDate - nowMs, 3_600_000));
}

/**
 * Returns the next adaptive polling delay (ms) for a running job based on completed `running` polls so far.
 * @param {number} runningPollsCompleted
 * @param {typeof DEFAULT_ENRICHMENT_POLL_POLICY} [policy]
 * @returns {number}
 */
export function computeAdaptivePollDelayMs(runningPollsCompleted, policy = DEFAULT_ENRICHMENT_POLL_POLICY) {
  const sched = Array.isArray(policy.scheduleMs) && policy.scheduleMs.length > 0
    ? policy.scheduleMs
    : DEFAULT_ENRICHMENT_POLL_POLICY.scheduleMs;
  const idx = Math.max(0, Math.min(runningPollsCompleted, sched.length - 1));
  return sched[idx];
}

/**
 * Computes conservative delay after HTTP 429, strictly honoring `Retry-After` when available.
 * @param {number} transientErrorsCount
 * @param {string | null | undefined} retryAfterHeader
 * @param {number} [nowMs]
 * @param {typeof DEFAULT_ENRICHMENT_POLL_POLICY} [policy]
 * @returns {number}
 */
export function computeRateLimitBackoffMs(
  transientErrorsCount,
  retryAfterHeader,
  nowMs = Date.now(),
  policy = DEFAULT_ENRICHMENT_POLL_POLICY
) {
  const parsed = parseRetryAfterMs(retryAfterHeader, nowMs);
  if (parsed !== null) {
    return Math.max(policy.minRetryAfterHeaderMs, Math.min(parsed, policy.max429DelayMs));
  }
  const exponent = Math.max(0, transientErrorsCount - 1);
  return Math.min(policy.max429DelayMs, policy.base429DelayMs * 2 ** exponent);
}

/**
 * Computes bounded exponential backoff after transient 5xx or network error.
 * @param {number} transientErrorsCount
 * @param {typeof DEFAULT_ENRICHMENT_POLL_POLICY} [policy]
 * @returns {number}
 */
export function computeTransientErrorBackoffMs(transientErrorsCount, policy = DEFAULT_ENRICHMENT_POLL_POLICY) {
  const exponent = Math.max(0, transientErrorsCount - 1);
  return Math.min(policy.maxTransientDelayMs, policy.baseTransientDelayMs * 2 ** exponent);
}

/**
 * Creates initial state for one enrichment polling session.
 * @param {number} [startedAtMs]
 */
export function createEnrichmentPollState(startedAtMs = Date.now()) {
  return {
    startedAtMs,
    runningPolls: 0,
    transientErrors: 0,
    rateLimitHits: 0,
    retryAfterUntilMs: 0,
    uiState: /** @type {EnrichmentPollUiState} */ ('polling'),
    lastReason: /** @type {string | null} */ (null),
  };
}

/**
 * Pure transition function for a single `enrichment_status` poll result.
 * @param {ReturnType<typeof createEnrichmentPollState>} state
 * @param {{
 *   networkError?: boolean,
 *   httpStatus?: number,
 *   retryAfter?: string | null,
 *   data?: Record<string, any> | null,
 *   isValidCompletedCandidate?: boolean,
 * }} outcome
 * @param {number} [nowMs]
 * @param {typeof DEFAULT_ENRICHMENT_POLL_POLICY} [policy]
 */
export function evaluateEnrichmentPollStep(
  state,
  outcome,
  nowMs = Date.now(),
  policy = DEFAULT_ENRICHMENT_POLL_POLICY
) {
  const elapsedMs = Math.max(0, nowMs - state.startedAtMs);
  const remainingWallMs = Math.max(0, policy.maxWallClockMs - elapsedMs);

  // 1. Network disconnect / transport failure
  if (outcome.networkError) {
    const nextTransient = state.transientErrors + 1;
    if (nextTransient > policy.maxTransientRetries || remainingWallMs <= 0) {
      const nextState = {
        ...state,
        transientErrors: nextTransient,
        uiState: /** @type {EnrichmentPollUiState} */ ('paused_manual'),
        lastReason: 'network_error_paused',
      };
      return { action: 'pause_manual', delayMs: 0, nextState, reason: nextState.lastReason };
    }
    const rawDelay = computeTransientErrorBackoffMs(nextTransient, policy);
    const delayMs = Math.max(1000, Math.min(rawDelay, remainingWallMs));
    const nextState = {
      ...state,
      transientErrors: nextTransient,
      uiState: /** @type {EnrichmentPollUiState} */ ('backoff_transient'),
      lastReason: 'network_error',
    };
    return { action: 'schedule', delayMs, nextState, reason: 'network_error' };
  }

  const httpStatus = Number(outcome.httpStatus ?? 0);
  const data = outcome.data && typeof outcome.data === 'object' ? outcome.data : null;
  const errCode = typeof data?.error === 'string' ? data.error : null;

  // 2. Session expired / rotated -> stop polling cleanly & signal session recovery
  if (httpStatus === 401) {
    const nextState = {
      ...state,
      uiState: /** @type {EnrichmentPollUiState} */ ('session_required'),
      lastReason: errCode || 'registration_required',
    };
    return { action: 'stop_session_required', delayMs: 0, nextState, reason: nextState.lastReason };
  }

  // 3. Version / context mismatch -> stop polling cleanly & signal resync
  if (httpStatus === 409) {
    const nextState = {
      ...state,
      uiState: /** @type {EnrichmentPollUiState} */ ('resync_required'),
      lastReason: errCode || 'context_mismatch',
    };
    return { action: 'stop_resync_required', delayMs: 0, nextState, reason: nextState.lastReason };
  }

  // 4. Rate limited (HTTP 429) -> strictly honor Retry-After / backoff without abandoning silently
  if (httpStatus === 429) {
    const nextTransient = state.transientErrors + 1;
    const nextRateLimits = state.rateLimitHits + 1;
    const rawDelay = computeRateLimitBackoffMs(nextTransient, outcome.retryAfter, nowMs, policy);
    const retryAfterUntilMs = nowMs + rawDelay;
    if (nextTransient > policy.maxTransientRetries || remainingWallMs <= 0) {
      const nextState = {
        ...state,
        transientErrors: nextTransient,
        rateLimitHits: nextRateLimits,
        retryAfterUntilMs,
        uiState: /** @type {EnrichmentPollUiState} */ ('paused_manual'),
        lastReason: 'rate_limited_paused',
      };
      return { action: 'pause_manual', delayMs: 0, nextState, reason: 'rate_limited_paused' };
    }
    const delayMs = Math.max(policy.minRetryAfterHeaderMs, Math.min(rawDelay, remainingWallMs));
    const nextState = {
      ...state,
      transientErrors: nextTransient,
      rateLimitHits: nextRateLimits,
      retryAfterUntilMs: nowMs + delayMs,
      uiState: /** @type {EnrichmentPollUiState} */ ('backoff_429'),
      lastReason: 'too_many_requests',
    };
    return { action: 'schedule', delayMs, nextState, reason: 'too_many_requests' };
  }

  // 5. Transient 5xx server / gateway error -> bounded exponential backoff
  if (httpStatus >= 500 || (httpStatus === 200 && !data)) {
    const nextTransient = state.transientErrors + 1;
    if (nextTransient > policy.maxTransientRetries || remainingWallMs <= 0) {
      const nextState = {
        ...state,
        transientErrors: nextTransient,
        uiState: /** @type {EnrichmentPollUiState} */ ('paused_manual'),
        lastReason: 'server_error_paused',
      };
      return { action: 'pause_manual', delayMs: 0, nextState, reason: 'server_error_paused' };
    }
    const rawDelay = computeTransientErrorBackoffMs(nextTransient, policy);
    const delayMs = Math.max(1000, Math.min(rawDelay, remainingWallMs));
    const nextState = {
      ...state,
      transientErrors: nextTransient,
      uiState: /** @type {EnrichmentPollUiState} */ ('backoff_transient'),
      lastReason: errCode || `http_${httpStatus || 'parse'}`,
    };
    return { action: 'schedule', delayMs, nextState, reason: nextState.lastReason };
  }

  // 6. Other non-OK 4xx (e.g. 400/403) -> pause cleanly without spinning
  if (httpStatus < 200 || httpStatus >= 300 || !data) {
    const nextState = {
      ...state,
      uiState: /** @type {EnrichmentPollUiState} */ ('paused_manual'),
      lastReason: errCode || `http_${httpStatus}`,
    };
    return { action: 'pause_manual', delayMs: 0, nextState, reason: nextState.lastReason };
  }

  // 7. Completed with validated AI candidate -> done!
  if (data.status === 'completed' && outcome.isValidCompletedCandidate === true) {
    const nextState = {
      ...state,
      transientErrors: 0,
      uiState: /** @type {EnrichmentPollUiState} */ ('completed'),
      lastReason: null,
    };
    return { action: 'complete', delayMs: 0, nextState, fullCandidate: data.fullCandidate, reason: null };
  }

  // 8. Still running -> schedule next adaptive poll within bounded poll/wall-clock caps
  if (data.status === 'running') {
    const nextRunningPolls = state.runningPolls + 1;
    if (nextRunningPolls >= policy.maxPolls || remainingWallMs <= 0) {
      const nextState = {
        ...state,
        runningPolls: nextRunningPolls,
        transientErrors: 0,
        uiState: /** @type {EnrichmentPollUiState} */ ('paused_manual'),
        lastReason: 'poll_budget_reached',
      };
      return { action: 'pause_manual', delayMs: 0, nextState, reason: 'poll_budget_reached' };
    }
    const nextDelay = computeAdaptivePollDelayMs(nextRunningPolls, policy);
    const delayMs = Math.max(1000, Math.min(nextDelay, remainingWallMs));
    const nextState = {
      ...state,
      runningPolls: nextRunningPolls,
      transientErrors: 0,
      uiState: /** @type {EnrichmentPollUiState} */ ('polling'),
      lastReason: null,
    };
    return { action: 'schedule', delayMs, nextState, reason: null };
  }

  // 9. Server terminal state (fallback, failed_timeout, cancelled, superseded, disabled)
  const terminalStatus = ['fallback', 'failed_timeout', 'cancelled', 'superseded', 'disabled'].includes(data.status)
    ? data.status
    : 'fallback';
  const nextState = {
    ...state,
    transientErrors: 0,
    uiState: /** @type {EnrichmentPollUiState} */ ('terminal'),
    lastReason: typeof data.fallbackReason === 'string' ? data.fallbackReason : null,
  };
  return {
    action: 'terminal',
    delayMs: 0,
    nextState,
    terminalStatus,
    jobId: typeof data.jobId === 'string' ? data.jobId : null,
    fallbackReason: nextState.lastReason,
    reason: nextState.lastReason,
  };
}

/**
 * Computes safe reconnect poll delay when browser regains connectivity, strictly respecting any active 429 cooldown.
 * @param {ReturnType<typeof createEnrichmentPollState>} state
 * @param {number} [nowMs]
 * @param {typeof DEFAULT_ENRICHMENT_POLL_POLICY} [policy]
 * @returns {number | null}
 */
export function computeOnlineReconnectDelayMs(
  state,
  nowMs = Date.now(),
  policy = DEFAULT_ENRICHMENT_POLL_POLICY
) {
  if (!['polling', 'backoff_transient', 'backoff_429'].includes(state.uiState)) return null;
  const cooldownMs = Math.max(0, state.retryAfterUntilMs - nowMs);
  return Math.max(policy.onlineReconnectDelayMs, cooldownMs);
}

/**
 * Stateful, single-flight enrichment status polling loop usable in both React and offline tests.
 * @param {{
 *   pollFn: () => Promise<{ networkError?: boolean, httpStatus?: number, retryAfter?: string | null, data?: Record<string, any> | null, isValidCompletedCandidate?: boolean }>,
 *   onTransition: (transition: any) => void,
 *   policy?: typeof DEFAULT_ENRICHMENT_POLL_POLICY,
 *   initialDelayMs?: number,
 *   nowFn?: () => number,
 *   setTimer?: (fn: () => void, ms: number) => any,
 *   clearTimer?: (id: any) => void,
 * }} opts
 */
export function createEnrichmentPollingLoop({
  pollFn,
  onTransition,
  policy = DEFAULT_ENRICHMENT_POLL_POLICY,
  initialDelayMs = undefined,
  nowFn = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
}) {
  let stopped = false;
  let inFlight = false;
  let timerId = null;
  let state = createEnrichmentPollState(nowFn());

  function clearPendingTimer() {
    if (timerId !== null) {
      clearTimer(timerId);
      timerId = null;
    }
  }

  function scheduleIn(ms) {
    if (stopped) return;
    clearPendingTimer();
    timerId = setTimer(() => {
      timerId = null;
      void runPoll();
    }, ms);
  }

  async function runPoll() {
    if (stopped || inFlight) return;
    inFlight = true;
    clearPendingTimer();
    let outcome;
    try {
      outcome = await pollFn();
    } catch {
      outcome = { networkError: true };
    } finally {
      inFlight = false;
    }
    if (stopped) return;

    const transition = evaluateEnrichmentPollStep(state, outcome, nowFn(), policy);
    state = transition.nextState;
    onTransition(transition);

    if (transition.action === 'schedule') {
      scheduleIn(transition.delayMs);
    } else if (
      transition.action === 'complete' ||
      transition.action === 'terminal' ||
      transition.action === 'stop_session_required' ||
      transition.action === 'stop_resync_required'
    ) {
      stopped = true;
      clearPendingTimer();
    }
  }

  function start() {
    if (stopped) return;
    const firstDelay =
      typeof initialDelayMs === 'number' && Number.isFinite(initialDelayMs) && initialDelayMs >= 0
        ? initialDelayMs
        : computeAdaptivePollDelayMs(0, policy);
    scheduleIn(firstDelay);
  }

  function notifyOnline() {
    if (stopped || inFlight) return;
    const delay = computeOnlineReconnectDelayMs(state, nowFn(), policy);
    if (delay !== null) scheduleIn(delay);
  }

  function triggerManualCheck() {
    if (stopped || inFlight) return false;
    const now = nowFn();
    if (state.retryAfterUntilMs > now) {
      scheduleIn(state.retryAfterUntilMs - now);
      return false;
    }
    // Reset bounded window for an explicit user-initiated status check (read-only enrichment_status ONLY).
    state = {
      ...state,
      startedAtMs: now,
      runningPolls: 0,
      transientErrors: 0,
      uiState: 'polling',
      lastReason: null,
    };
    void runPoll();
    return true;
  }

  function stop() {
    stopped = true;
    clearPendingTimer();
  }

  return {
    start,
    stop,
    notifyOnline,
    triggerManualCheck,
    getState: () => state,
    isInFlight: () => inFlight,
  };
}
