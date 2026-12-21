// Isolated server-only AI dual-transport module (OpenAI Chat Completions + Google Gemini generateContent).
// - Commercial execution is DISABLED BY DEFAULT (`GROWTH_AI_COMMERCIAL_ENABLED !== 'true'`).
// - LAB execution is DISABLED BY DEFAULT (`GROWTH_AI_PILOT_LAB_ENABLED !== 'true'` or `VERCEL_ENV === 'production'`).
// - Single structured contract via existing `generateDiagnosticWithAIBridge` (zero motor rewrite/duplication).
// - All 6 candidate models remain available via server configuration — NEVER assigned by commercial plan.
// - Primary candidate: `gpt-6.2-sol`; configurable alternative: `gemini-4-neon` (both subject to final owner approval).
// - Strict timeout, bounded response body size, persistent/transactional pre-send reservation + idempotency, ZERO paid retries.
// - Reinforced post-AI guardrails (availability, schedules/durations, unconfirmed figures, text artifacts, objection coherence).
// - NEVER silently repairs invalid responses — rejects cleanly to deterministic `rules_fallback`.
// - Commercial execution stays BLOCKED unless BOTH `GROWTH_AI_COMMERCIAL_ENABLED === 'true'` AND a verified
//   distributed transactional PostgreSQL reservation store exists.
import plan from './plan.json' with { type: 'json' };
import { ALLOWED_PILOT_MODELS, HISTORICAL_REFERENCE_MODELS } from './budget-guard.mjs';
import { buildCandidateFromRequest } from './preflight.mjs';
import { auditAiDiagnosticResponse } from './response-guardrails.mjs';
import {
  DEFAULT_SYNTHETIC_POLICY_KEY,
  resolveSyntheticHostedHarnessConfig,
  signSyntheticRequest,
} from './synthetic-hosted-harness.mjs';
import { generateDiagnosticV11 } from '../hybrid-preview/motor/04-motor-y-ejemplos/engine/prototype-engine-v1.1.mjs';
import { generateDiagnosticWithAIBridge } from '../hybrid-preview/motor/04-motor-y-ejemplos/engine/ai-provider-bridge-local.mjs';

export const PRIMARY_CANDIDATE_MODEL = 'gpt-6.2-sol';
export const ALTERNATIVE_CANDIDATE_MODEL = 'gemini-4-neon';
export const CANDIDATE_APPROVAL_STATUS = 'pending_final_owner_approval';
export const AVAILABLE_SERVER_MODELS = ALLOWED_PILOT_MODELS;

const SYNTHETIC_CASE_ALLOWLIST = new Set([
  'canary',
  plan.round1,
  ...plan.round2,
  plan.round3Optional,
]);

const DEFAULT_TIMEOUT_MS = 180_000;
export const DEFAULT_COMMERCIAL_TIMEOUT_MS = 95_000;
export const MIN_COMMERCIAL_TIMEOUT_MS = 5_000;
export const MAX_COMMERCIAL_TIMEOUT_MS = 105_000;
export const COMMERCIAL_ROUTE_MAX_DURATION_SECONDS = 120;
const DEFAULT_MAX_RESPONSE_BYTES = 524_288; // 512 KB strict upper bound

/**
 * Resolves bounded commercial LLM timeout compatible with real GPT Sol (34-64s) and
 * Gemini Neon (36-62s) latencies under Vercel Fluid Compute (`maxDuration = 120s`),
 * reserving >= 15s headroom for settlement, guardrails, transactional revision fencing, and commit.
 */
export function resolveCommercialTimeoutMs(env = process.env) {
  const raw = env?.GROWTH_AI_COMMERCIAL_TIMEOUT_MS;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DEFAULT_COMMERCIAL_TIMEOUT_MS;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_COMMERCIAL_TIMEOUT_MS;
  }
  return Math.max(MIN_COMMERCIAL_TIMEOUT_MS, Math.min(MAX_COMMERCIAL_TIMEOUT_MS, Math.round(parsed)));
}

export function resolveLabProviderConfig(env = process.env) {
  const labEnabled =
    env.GROWTH_AI_PILOT_LAB_ENABLED === 'true' &&
    env.VERCEL_ENV !== 'production';
  const configuredModel =
    typeof env.GROWTH_AI_PILOT_MODEL === 'string' && env.GROWTH_AI_PILOT_MODEL.trim()
      ? env.GROWTH_AI_PILOT_MODEL.trim()
      : null;

  const candidateMeta = {
    availableModels: AVAILABLE_SERVER_MODELS,
    primaryCandidateModel: PRIMARY_CANDIDATE_MODEL,
    alternativeCandidateModel: ALTERNATIVE_CANDIDATE_MODEL,
    candidateApprovalStatus: CANDIDATE_APPROVAL_STATUS,
    modelAssignedByPlan: false,
    historicalReferenceModels: HISTORICAL_REFERENCE_MODELS,
  };

  if (!configuredModel) {
    return {
      labEnabled,
      valid: false,
      reason: 'model_not_configured',
      configuredProvider: null,
      configuredModel: null,
      ...candidateMeta,
    };
  }
  if (!ALLOWED_PILOT_MODELS.includes(configuredModel)) {
    return {
      labEnabled: false,
      valid: false,
      reason: 'model_denied',
      configuredProvider: null,
      configuredModel,
      ...candidateMeta,
    };
  }
  const configuredProvider = configuredModel.startsWith('gpt-') ? 'openai' : 'google';
  const hasLabKey =
    configuredProvider === 'openai'
      ? Boolean(env.GROWTH_LAB_OPENAI_API_KEY)
      : Boolean(env.GROWTH_LAB_GEMINI_API_KEY);

  return {
    labEnabled,
    valid: true,
    reason: hasLabKey ? 'configured' : 'missing_lab_key',
    configuredProvider,
    configuredModel,
    hasLabKey,
    ...candidateMeta,
  };
}

/**
 * Server-only configuration resolver for consolidated AI diagnostic integration.
 * - Keeps all 6 allowlisted models configurable via `GROWTH_AI_MODEL` (or `GROWTH_AI_PILOT_MODEL`).
 * - Defaults candidate recommendation to `gpt-6.2-sol` (primary) with `gemini-4-neon` as configurable alternative.
 * - NEVER accepts or reads any commercial plan parameter (`modelAssignedByPlan: false`).
 * - Commercial execution is strictly OFF by default (`GROWTH_AI_COMMERCIAL_ENABLED === 'true'` required).
 */
export function resolveServerAiConfig(env = process.env) {
  const commercialFlagEnabled = env.GROWTH_AI_COMMERCIAL_ENABLED === 'true';
  const explicitRaw =
    (typeof env.GROWTH_AI_MODEL === 'string' && env.GROWTH_AI_MODEL.trim()) ||
    (typeof env.GROWTH_AI_PILOT_MODEL === 'string' && env.GROWTH_AI_PILOT_MODEL.trim()) ||
    null;

  const selectedModel = explicitRaw || PRIMARY_CANDIDATE_MODEL;
  const candidateMeta = {
    availableModels: AVAILABLE_SERVER_MODELS,
    primaryCandidateModel: PRIMARY_CANDIDATE_MODEL,
    alternativeCandidateModel: ALTERNATIVE_CANDIDATE_MODEL,
    candidateApprovalStatus: CANDIDATE_APPROVAL_STATUS,
    modelAssignedByPlan: false,
    historicalReferenceModels: HISTORICAL_REFERENCE_MODELS,
  };

  if (!ALLOWED_PILOT_MODELS.includes(selectedModel)) {
    return {
      commercialExecutionEnabled: false,
      valid: false,
      reason: 'model_denied',
      explicitlyConfigured: Boolean(explicitRaw),
      configuredProvider: null,
      configuredModel: selectedModel,
      hasProviderKey: false,
      ...candidateMeta,
    };
  }

  const configuredProvider = selectedModel.startsWith('gpt-') ? 'openai' : 'google';
  const hasProviderKey =
    configuredProvider === 'openai'
      ? Boolean(env.GROWTH_AI_OPENAI_API_KEY || env.GROWTH_LAB_OPENAI_API_KEY)
      : Boolean(env.GROWTH_AI_GEMINI_API_KEY || env.GROWTH_LAB_GEMINI_API_KEY);

  return {
    commercialExecutionEnabled: commercialFlagEnabled,
    valid: true,
    reason: !commercialFlagEnabled
      ? 'commercial_ai_disabled_by_default'
      : hasProviderKey
        ? 'configured_pending_transactional_store'
        : 'missing_provider_key',
    explicitlyConfigured: Boolean(explicitRaw),
    configuredProvider,
    configuredModel: selectedModel,
    hasProviderKey,
    ...candidateMeta,
  };
}

// Commercial execution guardrail: local file ledger NEVER satisfies distributed transactional reservation!
export function assertCommercialReservationCapability(reservationStore) {
  if (
    !reservationStore ||
    reservationStore.distributedTransactionalControl !== true ||
    reservationStore.commercialExecutionAllowed !== true
  ) {
    return {
      commercialExecutionAllowed: false,
      reason: 'distributed_transactional_reservation_missing',
    };
  }
  return {
    commercialExecutionAllowed: true,
    reason: 'distributed_transactional_reservation_verified',
  };
}

async function readBoundedText(response, maxBytes) {
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw Object.assign(new Error('response_too_large'), { rejectionStage: 'response_size_limit' });
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  }
  const txt = await response.text();
  if (Buffer.byteLength(txt, 'utf8') > maxBytes) {
    throw Object.assign(new Error('response_too_large'), { rejectionStage: 'response_size_limit' });
  }
  return txt;
}

function extractOpenAIContentAndUsage(payload) {
  if (!payload || typeof payload !== 'object') {
    throw Object.assign(new Error('invalid_provider_payload'), { rejectionStage: 'provider_payload' });
  }
  const choice = Array.isArray(payload.choices) ? payload.choices[0] : null;
  const content = choice?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw Object.assign(new Error('empty_provider_content'), { rejectionStage: 'provider_payload' });
  }
  return { content, rawUsage: payload.usage };
}

function extractGeminiContentAndUsage(payload) {
  if (!payload || typeof payload !== 'object') {
    throw Object.assign(new Error('invalid_provider_payload'), { rejectionStage: 'provider_payload' });
  }
  const cand = Array.isArray(payload.candidates) ? payload.candidates[0] : null;
  const parts = cand?.content?.parts;
  const content = Array.isArray(parts)
    ? parts
        .filter((p) => typeof p?.text === 'string')
        .map((p) => p.text)
        .join('')
    : '';
  if (!content.trim()) {
    throw Object.assign(new Error('empty_provider_content'), { rejectionStage: 'provider_payload' });
  }
  return { content, rawUsage: payload.usageMetadata };
}

/**
 * Creates a single-provider AI transport adapter compatible with `generateDiagnosticWithAIBridge`.
 * - NEVER retries paid requests.
 * - Reserves persistently/transactionally with deterministic idempotency key BEFORE sending any network request.
 * - Supports both synchronous LAB file ledger and asynchronous PostgreSQL transactional budget store.
 * - Enforces strict timeout and bounded response bytes.
 * - In `lab_synthetic` mode: refuses non-synthetic case IDs and production environments.
 * - In `commercial` mode: requires `GROWTH_AI_COMMERCIAL_ENABLED === 'true'` and verified distributed store.
 */
export function createIsolatedLabTransport({
  model,
  caseId,
  kind = 'diagnostic',
  ledger,
  env = process.env,
  fetcher = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES,
  ownerBudgetAuthorized = false,
  idempotencyKey = null,
  executionContext = 'lab_synthetic',
  businessScopeHash = null,
  tenantScopeHash = null,
  deferredFinalize = false,
  syntheticHarness = null,
}) {
  if (!ALLOWED_PILOT_MODELS.includes(model)) throw new Error('model_denied');
  if (!['canary', 'diagnostic'].includes(kind)) throw new Error('kind_denied');
  if (!['lab_synthetic', 'commercial'].includes(executionContext)) throw new Error('execution_context_denied');
  const resolvedScopeHash = businessScopeHash ?? tenantScopeHash;
  const activeSynthetic =
    syntheticHarness?.enabled === true
      ? resolveSyntheticHostedHarnessConfig(env)
      : { enabled: false };
  if (syntheticHarness?.enabled === true && (!activeSynthetic.enabled || executionContext !== 'lab_synthetic')) {
    throw new Error('synthetic_harness_denied');
  }
  if (executionContext === 'lab_synthetic') {
    if (activeSynthetic.enabled) {
      if (typeof caseId !== 'string' || !/^[a-z0-9_-]{4,80}$/i.test(caseId)) {
        throw new Error('sanitized_case_ref_required');
      }
      if (typeof resolvedScopeHash !== 'string' || !/^[0-9a-f]{64}$/.test(resolvedScopeHash)) {
        throw new Error('business_scope_required');
      }
      if (!ledger || ledger.distributedTransactionalControl !== true) {
        throw new Error('distributed_transactional_reservation_missing');
      }
      if (ledger.policyKey !== DEFAULT_SYNTHETIC_POLICY_KEY) {
        throw new Error('synthetic_policy_key_mismatch');
      }
    } else {
      if (!SYNTHETIC_CASE_ALLOWLIST.has(caseId)) throw new Error('synthetic_case_required');
      if (env.VERCEL_ENV === 'production') throw new Error('production_blocked');
    }
  } else {
    if (typeof caseId !== 'string' || !/^[a-z0-9_-]{4,80}$/i.test(caseId)) {
      throw new Error('sanitized_case_ref_required');
    }
    if (typeof resolvedScopeHash !== 'string' || !/^[0-9a-f]{64}$/.test(resolvedScopeHash)) {
      throw new Error('business_scope_required');
    }
    if (!assertCommercialReservationCapability(ledger).commercialExecutionAllowed) {
      throw new Error('distributed_transactional_reservation_missing');
    }
  }
  if (!ledger || typeof ledger.reserve !== 'function' || typeof ledger.settle !== 'function') {
    throw new Error('persistent_ledger_required');
  }

  const provider = model.startsWith('gpt-') ? 'openai' : 'google';
  const callId = idempotencyKey || `${model.replaceAll('.', '-')}-${caseId}`;
  let lastRawContent = null;
  let pendingFinalize = null;
  let finalized = false;
  let liveNetworkAttempts = 0;

  return {
    simulatedOnly: false,
    isLiveNetwork: true,
    ownerBudgetAuthorized: ownerBudgetAuthorized === true,
    modelKey: `${provider}:${model}`,
    provider,
    model,
    idempotencyKey: callId,
    getLastRawContent: () => lastRawContent,
    getAttemptedNetworkCalls: () => liveNetworkAttempts,
    async generateWithAI(request) {
      const liveSynthetic = activeSynthetic.enabled ? resolveSyntheticHostedHarnessConfig(env) : { enabled: false };
      if (executionContext === 'lab_synthetic') {
        if (activeSynthetic.enabled) {
          if (!liveSynthetic.enabled) {
            throw Object.assign(new Error('synthetic_harness_denied'), { rejectionStage: 'disabled_by_default' });
          }
        } else {
          if (env.GROWTH_AI_PILOT_LAB_ENABLED !== 'true') {
            throw Object.assign(new Error('lab_transport_disabled'), { rejectionStage: 'disabled_by_default' });
          }
          if (ownerBudgetAuthorized !== true) {
            throw Object.assign(new Error('owner_budget_authorization_required'), {
              rejectionStage: 'budget_authorization_missing',
            });
          }
        }
      } else {
        if (env.GROWTH_AI_COMMERCIAL_ENABLED !== 'true') {
          throw Object.assign(new Error('commercial_ai_disabled_by_default'), {
            rejectionStage: 'commercial_disabled_by_default',
          });
        }
        if (!assertCommercialReservationCapability(ledger).commercialExecutionAllowed) {
          throw Object.assign(new Error('distributed_transactional_reservation_missing'), {
            rejectionStage: 'distributed_reservation_missing',
          });
        }
      }

      const apiKey = liveSynthetic.enabled
        ? null
        : executionContext === 'commercial'
          ? provider === 'openai'
            ? env.GROWTH_AI_OPENAI_API_KEY || env.GROWTH_LAB_OPENAI_API_KEY
            : env.GROWTH_AI_GEMINI_API_KEY || env.GROWTH_LAB_GEMINI_API_KEY
          : provider === 'openai'
            ? env.GROWTH_LAB_OPENAI_API_KEY
            : env.GROWTH_LAB_GEMINI_API_KEY;
      if (!liveSynthetic.enabled && !apiKey) {
        throw Object.assign(new Error(executionContext === 'commercial' ? 'missing_provider_key' : 'missing_lab_key'), {
          rejectionStage: executionContext === 'commercial' ? 'missing_provider_key' : 'missing_lab_key',
        });
      }

      const candidate = buildCandidateFromRequest(model, kind, {
        systemPrompt: request.systemPrompt,
        userPrompt: request.userPrompt,
        outputSchema: request.outputSchema,
        activeSectionIds: request.metadata?.activeSectionIds,
      });

      // Persistent / transactional pre-send reservation + idempotency check BEFORE network I/O!
      await Promise.resolve(
        ledger.reserve({
          id: callId,
          model,
          kind,
          caseId,
          executionContext,
          businessScopeHash: resolvedScopeHash,
          tenantScopeHash: resolvedScopeHash,
        })
      );

      const targetEndpoint = liveSynthetic.enabled ? liveSynthetic.endpointUrl : candidate.endpoint;
      const headers = liveSynthetic.enabled
        ? {
            'Content-Type': 'application/json',
            'X-10x-Synthetic-Model': model,
            'X-10x-Synthetic-Provider': provider,
            'X-10x-Synthetic-Idempotency': callId,
            'X-10x-Synthetic-Auth': signSyntheticRequest({
              authKey: liveSynthetic.authKey,
              model,
              idempotencyKey: callId,
            }),
          }
        : provider === 'openai'
          ? {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            }
          : {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            };

      let rawBodyText;
      liveNetworkAttempts += 1;
      try {
        const res = await fetcher(targetEndpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(candidate.body),
          redirect: 'error',
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) {
          await Promise.resolve(ledger.risk(callId, `provider_http_${res.status}`));
          throw Object.assign(new Error(`provider_http_${res.status}`), {
            rejectionStage: 'provider_http_error',
          });
        }
        rawBodyText = await readBoundedText(res, maxResponseBytes);
      } catch (err) {
        if (err?.rejectionStage !== 'provider_http_error') {
          try {
            await Promise.resolve(ledger.risk(callId, err?.rejectionStage || 'transport_error'));
          } catch {
            // already transitioned to at_risk
          }
        }
        throw err;
      }

      let parsedEnvelope;
      try {
        parsedEnvelope = JSON.parse(rawBodyText);
      } catch {
        await Promise.resolve(ledger.risk(callId, 'provider_envelope_parse'));
        throw Object.assign(new Error('provider_envelope_json_error'), {
          rejectionStage: 'provider_envelope_parse',
        });
      }

      const { content, rawUsage } =
        provider === 'openai'
          ? extractOpenAIContentAndUsage(parsedEnvelope)
          : extractGeminiContentAndUsage(parsedEnvelope);

      // Strict usage normalization + overrun check (fails closed to at_risk/halted on invalid/missing usage).
      const settled = await Promise.resolve(ledger.settle(callId, rawUsage));
      lastRawContent = content;
      return {
        content,
        usage: {
          inputTokens: settled.input,
          outputTokens: settled.output,
          costUSD: settled.costUSD,
        },
        provider,
        model,
        _budgetCallId: callId,
      };
    },
    finalizeValidationOutcome(id, status, rejectionStage = null) {
      if (deferredFinalize) {
        pendingFinalize = { id, status, rejectionStage };
        return;
      }
      if (!finalized) {
        finalized = true;
        ledger.finalize(id, status === 'accepted', rejectionStage);
      }
    },
    async commitFinalOutcome(accepted, reason = null) {
      if (finalized || !pendingFinalize) return;
      finalized = true;
      await Promise.resolve(ledger.finalize(pendingFinalize.id, accepted === true, reason));
    },
  };
}

/**
 * Orchestrates single-provider diagnostic AI execution with explicit deterministic fallback,
 * full `dv-output/1.1` + D1-D12 semantic validation + reinforced post-AI guardrails,
 * and transparent configured vs generated vs fallback status.
 * NEVER invokes two providers. NEVER assigns model by plan. NEVER blocks the Wizard.
 */
export async function runLabDiagnosticWithFallback({
  intake,
  caseId,
  ledger = null,
  env = process.env,
  fetcher = fetch,
  timeoutMs = undefined,
  maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES,
  allowAuthorizedLiveProvider = false,
  ownerBudgetAuthorized = false,
  executionContext = 'lab_synthetic',
  idempotencyKey = null,
  businessScopeHash = null,
  tenantScopeHash = null,
  syntheticHarness = null,
}) {
  const isCommercial = executionContext === 'commercial';
  const activeSynthetic =
    !isCommercial && syntheticHarness?.enabled === true
      ? resolveSyntheticHostedHarnessConfig(env)
      : { enabled: false };
  const effectiveTimeoutMs =
    typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? isCommercial || activeSynthetic.enabled
        ? Math.min(timeoutMs, MAX_COMMERCIAL_TIMEOUT_MS)
        : timeoutMs
      : isCommercial || activeSynthetic.enabled
        ? resolveCommercialTimeoutMs(env)
        : DEFAULT_TIMEOUT_MS;
  const resolvedScopeHash = businessScopeHash ?? tenantScopeHash;
  const cfg = isCommercial || activeSynthetic.enabled ? resolveServerAiConfig(env) : resolveLabProviderConfig(env);
  const commercialCheck = assertCommercialReservationCapability(ledger);

  const deterministicFallback = (executionOutcome, fallbackReason, extraMeta = {}) => {
    const det = generateDiagnosticV11(intake);
    det.generationMode = 'rules_fallback';
    det.versions.modelVersion = null;
    return {
      output: det,
      meta: {
        executionOutcome,
        configuredProvider: cfg.configuredProvider,
        configuredModel: cfg.configuredModel,
        primaryCandidateModel: PRIMARY_CANDIDATE_MODEL,
        alternativeCandidateModel: ALTERNATIVE_CANDIDATE_MODEL,
        candidateApprovalStatus: CANDIDATE_APPROVAL_STATUS,
        modelAssignedByPlan: false,
        generatedProvider: null,
        generatedModel: null,
        fallbackUsed: true,
        fallbackReason,
        rejectionStage: extraMeta.rejectionStage ?? null,
        guardrailFailures: extraMeta.guardrailFailures ?? [],
        guardrailFailureCodes: extraMeta.guardrailFailureCodes ?? [],
        guardrailWarnings: extraMeta.guardrailWarnings ?? [],
        distributedTransactionalControl: Boolean(ledger?.distributedTransactionalControl),
        commercialExecutionAllowed: isCommercial
          ? Boolean(cfg.commercialExecutionEnabled && commercialCheck.commercialExecutionAllowed)
          : false,
        liveCallsAttempted: extraMeta.liveCallsAttempted ?? 0,
      },
    };
  };

  if (isCommercial) {
    if (!commercialCheck.commercialExecutionAllowed) {
      return deterministicFallback(
        'commercial_blocked_no_distributed_reservation',
        commercialCheck.reason
      );
    }
    if (!cfg.commercialExecutionEnabled) {
      return deterministicFallback(
        'commercial_ai_disabled_by_default',
        'commercial_ai_disabled_by_default'
      );
    }
    if (!cfg.valid) {
      return deterministicFallback('disabled_deterministic_fallback', cfg.reason);
    }
    if (!cfg.hasProviderKey) {
      return deterministicFallback('disabled_deterministic_fallback', 'missing_provider_key');
    }
  } else if (activeSynthetic.enabled) {
    if (!cfg.valid) {
      return deterministicFallback('disabled_deterministic_fallback', cfg.reason);
    }
    if (!ledger || ledger.distributedTransactionalControl !== true) {
      return deterministicFallback('disabled_deterministic_fallback', 'distributed_transactional_reservation_missing');
    }
    if (ledger.policyKey !== DEFAULT_SYNTHETIC_POLICY_KEY) {
      return deterministicFallback('disabled_deterministic_fallback', 'synthetic_policy_key_mismatch');
    }
  } else {
    // LAB synthetic mode: disabled by default, invalid/unconfigured model, missing LAB key, or non-authorized -> $0 fallback!
    if (
      !cfg.labEnabled ||
      !cfg.valid ||
      !cfg.hasLabKey ||
      !allowAuthorizedLiveProvider ||
      !ownerBudgetAuthorized ||
      !ledger
    ) {
      const reason = !cfg.labEnabled
        ? 'lab_disabled_by_default'
        : !cfg.valid
          ? cfg.reason
          : !cfg.hasLabKey
            ? 'missing_lab_key'
            : !allowAuthorizedLiveProvider || !ownerBudgetAuthorized
              ? 'owner_budget_authorization_required'
              : 'persistent_ledger_required';
      return deterministicFallback('disabled_deterministic_fallback', reason);
    }
  }

  let transport;
  try {
    transport = createIsolatedLabTransport({
      model: cfg.configuredModel,
      caseId,
      kind: 'diagnostic',
      ledger,
      env,
      fetcher,
      timeoutMs: effectiveTimeoutMs,
      maxResponseBytes,
      ownerBudgetAuthorized: isCommercial || activeSynthetic.enabled ? true : ownerBudgetAuthorized,
      idempotencyKey,
      executionContext,
      businessScopeHash: resolvedScopeHash,
      tenantScopeHash: resolvedScopeHash,
      deferredFinalize: true,
      syntheticHarness: activeSynthetic.enabled ? activeSynthetic : null,
    });
  } catch (err) {
    return deterministicFallback('fallback_before_network', String(err?.message || err), {
      rejectionStage: 'transport_init',
      liveCallsAttempted: 0,
    });
  }

  const bridged = await generateDiagnosticWithAIBridge(intake, {
    aiProvider: transport,
    businessId: `${isCommercial ? 'comm' : 'lab'}-${caseId}`,
    allowAuthorizedLiveProvider: true,
  });

  const bridgeSucceeded = bridged.bridgeTelemetry.aiExecutionStatus === 'ai_success_full_active_coverage';
  const bypassed = bridged.bridgeTelemetry.bypassedLLM === true;

  if (bridgeSucceeded) {
    let rawPatch = null;
    try {
      const rawText = transport.getLastRawContent();
      if (typeof rawText === 'string' && rawText.trim()) {
        rawPatch = JSON.parse(rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, ''));
      }
    } catch {
      rawPatch = null;
    }

    const guardAudit = auditAiDiagnosticResponse(bridged.output, { intake, rawPatch });
    if (!guardAudit.passed) {
      // NEVER repair invalid responses silently — mark billed call rejected and return clean deterministic fallback!
      await transport.commitFinalOutcome(false, `post_ai_guardrails:${guardAudit.failureCodes.join(',')}`);
      const fb = deterministicFallback(
        'fallback_after_guardrail_rejection',
        `POST_AI_GUARDRAIL_FAILURE: ${guardAudit.failureCodes.join(', ')}`,
        {
          rejectionStage: 'post_ai_response_guardrails',
          guardrailFailures: guardAudit.failures,
          guardrailFailureCodes: guardAudit.failureCodes,
          guardrailWarnings: guardAudit.warnings,
          liveCallsAttempted: transport.getAttemptedNetworkCalls(),
        }
      );
      return {
        ...fb,
        bridgeTelemetry: {
          ...bridged.bridgeTelemetry,
          aiExecutionStatus: 'fallback_after_guardrail_rejection',
          fallbackTriggered: true,
          rejectionStage: 'post_ai_response_guardrails',
          fallbackReason: fb.meta.fallbackReason,
          guardrailFailureCodes: guardAudit.failureCodes,
          generationMode: 'rules_fallback',
        },
      };
    }

    await transport.commitFinalOutcome(true, null);
    return {
      output: bridged.output,
      bridgeTelemetry: bridged.bridgeTelemetry,
      meta: {
        executionOutcome: isCommercial
          ? 'commercial_ai_accepted'
          : activeSynthetic.enabled
            ? 'lab_synthetic_accepted'
            : 'lab_ai_accepted',
        configuredProvider: cfg.configuredProvider,
        configuredModel: cfg.configuredModel,
        primaryCandidateModel: PRIMARY_CANDIDATE_MODEL,
        alternativeCandidateModel: ALTERNATIVE_CANDIDATE_MODEL,
        candidateApprovalStatus: CANDIDATE_APPROVAL_STATUS,
        modelAssignedByPlan: false,
        generatedProvider: cfg.configuredProvider,
        generatedModel: cfg.configuredModel,
        fallbackUsed: false,
        fallbackReason: null,
        rejectionStage: null,
        guardrailFailures: [],
        guardrailFailureCodes: [],
        guardrailWarnings: guardAudit.warnings,
        distributedTransactionalControl: Boolean(ledger.distributedTransactionalControl),
        commercialExecutionAllowed: isCommercial,
        liveCallsAttempted: transport.getAttemptedNetworkCalls(),
      },
    };
  }

  // Bridge rejected (parse / schema / D1-D12 / transport / budget cap / idempotency) -> finalize rejected if billed.
  await transport.commitFinalOutcome(false, bridged.bridgeTelemetry.rejectionStage || 'bridge_validation_failed');

  return {
    output: bridged.output,
    bridgeTelemetry: bridged.bridgeTelemetry,
    meta: {
      executionOutcome: bypassed
        ? 'bypassed_pre_llm_gate'
        : 'fallback_after_transport_or_validation_error',
      configuredProvider: cfg.configuredProvider,
      configuredModel: cfg.configuredModel,
      primaryCandidateModel: PRIMARY_CANDIDATE_MODEL,
      alternativeCandidateModel: ALTERNATIVE_CANDIDATE_MODEL,
      candidateApprovalStatus: CANDIDATE_APPROVAL_STATUS,
      modelAssignedByPlan: false,
      generatedProvider: null,
      generatedModel: null,
      fallbackUsed: !bypassed,
      fallbackReason: bridged.bridgeTelemetry.fallbackReason,
      rejectionStage: bridged.bridgeTelemetry.rejectionStage ?? null,
      guardrailFailures: [],
      guardrailFailureCodes: [],
      guardrailWarnings: [],
      distributedTransactionalControl: Boolean(ledger.distributedTransactionalControl),
      commercialExecutionAllowed: isCommercial,
      liveCallsAttempted: transport.getAttemptedNetworkCalls(),
    },
  };
}

export const runDiagnosticWithAIFallback = runLabDiagnosticWithFallback;
