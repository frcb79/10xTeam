// Local offline tests for isolated server-only AI LAB transports, preflight, and persistent guard.
// ZERO live network requests, ZERO real API keys, ZERO spend ($0).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  normalize,
  reserveFor,
  openSimulationLedger,
  openLabPilotLedger,
  mockBridgeProvider,
  ALLOWED_PILOT_MODELS,
  HISTORICAL_REFERENCE_MODELS,
} from '../src/lib/trial/ai-pilot-lab/budget-guard.mjs';
import { buildCandidate, checkAccess, offlineReport, adaptSchemaForProvider, validateOpenAIStrictSchema, OPENAI_ALLOWED_SCHEMA_KEYWORDS } from '../src/lib/trial/ai-pilot-lab/preflight.mjs';
import {
  resolveLabProviderConfig,
  assertCommercialReservationCapability,
  runLabDiagnosticWithFallback,
} from '../src/lib/trial/ai-pilot-lab/transports.mjs';
import {
  generateDiagnosticWithAIBridge,
  createSimulatedAIProvider,
} from '../src/lib/trial/hybrid-preview/motor/04-motor-y-ejemplos/engine/ai-provider-bridge-local.mjs';

const casesFile = JSON.parse(
  fs.readFileSync(
    new URL('../src/lib/trial/hybrid-preview/motor/05-tests-locales/test-cases-p1.1.json', import.meta.url),
    'utf8'
  )
);
const intakeOf = (id) =>
  [...casesFile.preservedP10Cases, ...casesFile.benchmarkP11Cases].find((c) => c.id === id).intake;

const CASE_R1 = 'coffee-maint-min-es';
const CASE_R2 = 'auto-mixed-enr-es';
const CASE_R3 = 'uncataloged-acoustic-min-es';

const canaryGptUsage = {
  prompt_tokens: 100,
  completion_tokens: 100,
  total_tokens: 200,
  completion_tokens_details: { reasoning_tokens: 40 },
};
const canaryGemUsage = {
  promptTokenCount: 100,
  candidatesTokenCount: 60,
  thoughtsTokenCount: 40,
  totalTokenCount: 200,
};
const gptUsage = {
  prompt_tokens: 1200,
  completion_tokens: 800,
  total_tokens: 2000,
  completion_tokens_details: { reasoning_tokens: 300 },
};
const gemUsage = {
  promptTokenCount: 1200,
  candidatesTokenCount: 500,
  thoughtsTokenCount: 300,
  totalTokenCount: 2000,
};

function withLedger(t, opener, opts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-lab-'));
  const file = path.join(dir, 'ledger.json');
  const ledger = opener(file, opts);
  t.after(() => {
    ledger.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return { ledger, file };
}

function acceptCanary(ledger, model) {
  const id = `canary-${model.replaceAll('.', '-')}`;
  ledger.reserve({ id, model, kind: 'canary', caseId: 'canary' });
  ledger.settle(id, model.startsWith('gpt-') ? canaryGptUsage : canaryGemUsage);
  ledger.finalize(id, true);
}

test('allowlist preserves exact 6 pilot candidates, Claude Haiku/Sonnet as reference, and blocks Fable/Astra/Opus/Carbon', () => {
  assert.deepEqual(ALLOWED_PILOT_MODELS, [
    'gpt-6-luna',
    'gpt-6.1-terra',
    'gpt-6.2-sol',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-4-neon',
  ]);
  assert.deepEqual(HISTORICAL_REFERENCE_MODELS, ['claude-haiku-5-5', 'claude-sonnet-5-5']);
  for (const denied of ['claude-fable-5-2', 'claude-opus-5-5', 'gpt-6.2-astra', 'gemini-4-carbon', 'gemini-4-argon']) {
    assert.throws(() => reserveFor(denied, 'diagnostic'), /model_denied/);
    assert.throws(() => buildCandidate(denied, 'canary'), /model_denied/);
    const cfg = resolveLabProviderConfig({ GROWTH_AI_PILOT_LAB_ENABLED: 'true', GROWTH_AI_PILOT_MODEL: denied });
    assert.equal(cfg.valid, false);
    assert.equal(cfg.reason, 'model_denied');
  }
});

test('preflight builds 24 reproducible payloads, denies real cases, and GET metadata never leaks keys or sends prompts', async () => {
  const rep = offlineReport();
  assert.equal(rep.length, 24);
  assert.deepEqual(rep, offlineReport());
  assert.ok(rep.every((r) => !('body' in r) && r.requestSHA256.length === 64));
  assert.throws(() => buildCandidate('gpt-6-luna', 'real-prospect'), /case_denied/);

  // Absent LAB keys never call fetch (even if generic production env vars exist!)
  for (const m of ALLOWED_PILOT_MODELS) {
    const res = await checkAccess(m, {
      env: { OPENAI_API_KEY: 'prod-never-use', GOOGLE_AI_API_KEY: 'prod-never-use' },
      fetcher: () => assert.fail('must not call network without LAB keys'),
    });
    assert.equal(res.status, 'missing_lab_key');
  }

  // Mocked GET metadata for OpenAI and Gemini
  const gptMeta = await checkAccess('gpt-6-luna', {
    env: { GROWTH_LAB_OPENAI_API_KEY: 'synthetic-lab-secret-1' },
    fetcher: async (url, opts) => {
      assert.equal(url, 'https://api.openai.com/v1/models/gpt-6-luna');
      assert.equal(opts.method, 'GET');
      assert.equal(opts.body, undefined);
      assert.equal(opts.redirect, 'error');
      return { ok: true, json: async () => ({ id: 'gpt-6-luna' }) };
    },
  });
  assert.equal(gptMeta.status, 'metadata_access_confirmed');
  assert.equal(gptMeta.generationAccess, 'not_run');
  assert.equal(JSON.stringify(gptMeta).includes('synthetic-lab-secret-1'), false);

  const neonMeta = await checkAccess('gemini-4-neon', {
    env: { GROWTH_LAB_GEMINI_API_KEY: 'synthetic-lab-secret-2' },
    fetcher: async (url, opts) => {
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon');
      assert.equal(opts.method, 'GET');
      assert.equal(opts.body, undefined);
      assert.equal(opts.headers['x-goog-api-key'], 'synthetic-lab-secret-2');
      return {
        ok: true,
        json: async () => ({
          name: 'models/gemini-4-neon',
          inputTokenLimit: 1000000,
          outputTokenLimit: 32000,
          supportedGenerationMethods: ['generateContent'],
        }),
      };
    },
  });
  assert.equal(neonMeta.status, 'metadata_access_confirmed');
  assert.equal(neonMeta.generateContentListed, true);
  assert.equal(JSON.stringify(neonMeta).includes('synthetic-lab-secret-2'), false);
});

test('budget accounting handles OpenAI reasoning and Gemini thoughts conservatively, and local file guard blocks commercial execution', (t) => {
  assert.deepEqual(normalize('gpt-6-luna', gptUsage), { input: 1200, output: 800 });
  assert.deepEqual(normalize('gemini-4-neon', gemUsage), { input: 1200, output: 800 });
  assert.equal(normalize('gemini-4-neon', { ...gemUsage, totalTokenCount: 2150 }).output, 950);
  assert.equal(reserveFor('gemini-4-neon', 'canary'), 13680);
  assert.equal(reserveFor('gemini-4-neon', 'diagnostic'), 291000);

  const { ledger } = withLedger(t, openSimulationLedger);
  assert.equal(ledger.distributedTransactionalControl, false);
  assert.equal(ledger.commercialExecutionAllowed, false);
  const comm = assertCommercialReservationCapability(ledger);
  assert.equal(comm.commercialExecutionAllowed, false);
  assert.equal(comm.reason, 'distributed_transactional_reservation_missing');
});

test('transports fail closed by default, block production and commercial local-file mode, with zero live calls', async (t) => {
  const { ledger } = withLedger(t, openLabPilotLedger, { cap: 1_500_000, authorizedMicroUSD: 1_500_000 });
  acceptCanary(ledger, 'gpt-6-luna');

  // 1) Disabled by default
  const disabled = await runLabDiagnosticWithFallback({
    intake: intakeOf(CASE_R1),
    caseId: CASE_R1,
    ledger,
    env: { GROWTH_AI_PILOT_MODEL: 'gpt-6-luna', GROWTH_LAB_OPENAI_API_KEY: 'syn-key' },
    fetcher: () => assert.fail('network must not be called when disabled'),
  });
  assert.equal(disabled.meta.executionOutcome, 'disabled_deterministic_fallback');
  assert.equal(disabled.meta.configuredModel, 'gpt-6-luna');
  assert.equal(disabled.meta.generatedModel, null);
  assert.equal(disabled.meta.fallbackUsed, true);
  assert.equal(disabled.meta.liveCallsAttempted, 0);
  assert.equal(disabled.output.generationMode, 'rules_fallback');

  // 2) Commercial execution blocked when only local file guard exists
  const commercialBlocked = await runLabDiagnosticWithFallback({
    intake: intakeOf(CASE_R1),
    caseId: CASE_R1,
    ledger,
    executionContext: 'commercial',
    allowAuthorizedLiveProvider: true,
    ownerBudgetAuthorized: true,
    env: {
      GROWTH_AI_PILOT_LAB_ENABLED: 'true',
      GROWTH_AI_PILOT_MODEL: 'gpt-6-luna',
      GROWTH_LAB_OPENAI_API_KEY: 'syn-key',
    },
    fetcher: () => assert.fail('commercial must stay blocked without distributed store'),
  });
  assert.equal(commercialBlocked.meta.executionOutcome, 'commercial_blocked_no_distributed_reservation');
  assert.equal(commercialBlocked.meta.commercialExecutionAllowed, false);
  assert.equal(commercialBlocked.meta.liveCallsAttempted, 0);

  // 3) VERCEL_ENV=production always disabled
  const prodBlocked = await runLabDiagnosticWithFallback({
    intake: intakeOf(CASE_R1),
    caseId: CASE_R1,
    ledger,
    allowAuthorizedLiveProvider: true,
    ownerBudgetAuthorized: true,
    env: {
      VERCEL_ENV: 'production',
      GROWTH_AI_PILOT_LAB_ENABLED: 'true',
      GROWTH_AI_PILOT_MODEL: 'gpt-6-luna',
      GROWTH_LAB_OPENAI_API_KEY: 'syn-key',
    },
    fetcher: () => assert.fail('production must stay blocked'),
  });
  assert.equal(prodBlocked.meta.executionOutcome, 'disabled_deterministic_fallback');
  assert.equal(prodBlocked.meta.liveCallsAttempted, 0);
});

test('OpenAI and Gemini LAB transports pass full dv-output/1.1 + D1-D12 semantic validation + reinforced guardrails using mocked HTTP (1 call, 0 retries)', async (t) => {
  const simProvider = createSimulatedAIProvider('happy_path', 'anthropic:claude-haiku-5-5');
  const toGuardrailCompliantMockContent = (rawJson) => {
    const patch = JSON.parse(rawJson);
    if (patch.sections?.s06?.handoffContrast?.proposedContextual) {
      patch.sections.s06.handoffContrast.proposedContextual =
        '«Hola [Nombre], en la última visita revisamos tu equipo y anotamos el desgaste del filtro. Si deseas programar una revisión preventiva en tu zona, revisamos ventanas tentativas y te comparto el alcance por escrito antes de agendar.»';
    }
    if (patch.sections?.s12) {
      patch.sections.s12.waFollowDefault =
        'Gracias por los datos; con ese uso conviene revisar empaques, ducha y acumulación de sarro antes de que detenga tu barra. Si nos confirmas tu zona, revisamos disponibilidad y te comparto el alcance por escrito antes de agendar.';
      patch.sections.s12.tonesBase[0] = patch.sections.s12.waFollowDefault;
      patch.sections.s12.tonesBase[3] =
        'Tiene sentido cuidar el gasto cuando la barra opera bien. Justo por eso documentamos el estado real de empaques, presión y sarro antes de recomendar cualquier cambio: una revisión preventiva planeada fuera de horario pico ayuda a reducir el riesgo de paro en días fuertes.';
    }
    return JSON.stringify(patch);
  };

  // OpenAI transport (gpt-6-luna)
  {
    const { ledger } = withLedger(t, openLabPilotLedger, { cap: 1_500_000, authorizedMicroUSD: 1_500_000 });
    acceptCanary(ledger, 'gpt-6-luna');
    let calls = 0;
    const res = await runLabDiagnosticWithFallback({
      intake: intakeOf(CASE_R1),
      caseId: CASE_R1,
      ledger,
      allowAuthorizedLiveProvider: true,
      ownerBudgetAuthorized: true,
      env: {
        GROWTH_AI_PILOT_LAB_ENABLED: 'true',
        GROWTH_AI_PILOT_MODEL: 'gpt-6-luna',
        GROWTH_LAB_OPENAI_API_KEY: 'synthetic-openai-key',
      },
      fetcher: async (url, opts) => {
        calls += 1;
        assert.equal(url, 'https://api.openai.com/v1/chat/completions');
        assert.equal(opts.method, 'POST');
        assert.equal(opts.redirect, 'error');
        assert.equal(opts.headers.Authorization, 'Bearer synthetic-openai-key');
        const reqBody = JSON.parse(opts.body);
        assert.equal(reqBody.model, 'gpt-6-luna');
        assert.equal(reqBody.response_format.json_schema.strict, true);
        assert.equal(reqBody.store, false);
        const simRes = await simProvider.generateWithAI({
          systemPrompt: reqBody.messages[0].content,
          userPrompt: reqBody.messages[1].content,
          outputSchema: reqBody.response_format.json_schema.schema,
        });
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: toGuardrailCompliantMockContent(simRes.content) } }],
            usage: gptUsage,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      },
    });
    assert.equal(calls, 1);
    assert.equal(res.meta.executionOutcome, 'lab_ai_accepted');
    assert.equal(res.meta.configuredModel, 'gpt-6-luna');
    assert.equal(res.meta.generatedModel, 'gpt-6-luna');
    assert.equal(res.meta.fallbackUsed, false);
    assert.equal(res.output.sections.length, 14);
    assert.equal(ledger.summary().rows.at(-1).status, 'accepted');
  }

  // Gemini transport (gemini-4-neon)
  {
    const { ledger } = withLedger(t, openLabPilotLedger, { cap: 1_500_000, authorizedMicroUSD: 1_500_000 });
    acceptCanary(ledger, 'gemini-4-neon');
    let calls = 0;
    const res = await runLabDiagnosticWithFallback({
      intake: intakeOf(CASE_R1),
      caseId: CASE_R1,
      ledger,
      allowAuthorizedLiveProvider: true,
      ownerBudgetAuthorized: true,
      env: {
        GROWTH_AI_PILOT_LAB_ENABLED: 'true',
        GROWTH_AI_PILOT_MODEL: 'gemini-4-neon',
        GROWTH_LAB_GEMINI_API_KEY: 'synthetic-gemini-key',
      },
      fetcher: async (url, opts) => {
        calls += 1;
        assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent');
        assert.equal(opts.headers['x-goog-api-key'], 'synthetic-gemini-key');
        const reqBody = JSON.parse(opts.body);
        assert.equal(reqBody.generationConfig.thinkingConfig.thinkingLevel, 'MEDIUM');
        const simRes = await simProvider.generateWithAI({
          systemPrompt: reqBody.systemInstruction.parts[0].text,
          userPrompt: reqBody.contents[0].parts[0].text,
          outputSchema: reqBody.generationConfig.responseJsonSchema,
        });
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: toGuardrailCompliantMockContent(simRes.content) }] } }],
            usageMetadata: gemUsage,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      },
    });
    assert.equal(calls, 1);
    assert.equal(res.meta.executionOutcome, 'lab_ai_accepted');
    assert.equal(res.meta.configuredModel, 'gemini-4-neon');
    assert.equal(res.meta.generatedModel, 'gemini-4-neon');
    assert.equal(res.meta.fallbackUsed, false);
    assert.equal(ledger.summary().rows.at(-1).status, 'accepted');
  }
});

test('transport handles timeout, oversized body, HTTP error, semantic rejection, and duplicate idempotency with zero paid retries', async (t) => {
  // 1) Timeout -> at_risk, halted, fallback, 1 call only
  {
    const { ledger } = withLedger(t, openLabPilotLedger, { cap: 1_500_000, authorizedMicroUSD: 1_500_000 });
    acceptCanary(ledger, 'gpt-6-luna');
    let calls = 0;
    const res = await runLabDiagnosticWithFallback({
      intake: intakeOf(CASE_R1),
      caseId: CASE_R1,
      ledger,
      timeoutMs: 25,
      allowAuthorizedLiveProvider: true,
      ownerBudgetAuthorized: true,
      env: {
        GROWTH_AI_PILOT_LAB_ENABLED: 'true',
        GROWTH_AI_PILOT_MODEL: 'gpt-6-luna',
        GROWTH_LAB_OPENAI_API_KEY: 'syn-key',
      },
      fetcher: async (_url, opts) =>
        new Promise((_, reject) => {
          calls += 1;
          if (opts.signal?.aborted) {
            reject(new Error('timeout_aborted'));
            return;
          }
          const keepAlive = setTimeout(() => reject(new Error('mock_timeout_fallback')), 5_000);
          opts.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(keepAlive);
              reject(new Error('timeout_aborted'));
            },
            { once: true }
          );
        }),
    });
    assert.equal(calls, 1);
    assert.equal(res.meta.fallbackUsed, true);
    assert.equal(res.meta.generatedModel, null);
    assert.equal(res.output.generationMode, 'rules_fallback');
    assert.equal(ledger.summary().halted, true);
    assert.equal(ledger.summary().rows.at(-1).status, 'at_risk');
  }

  // 2) Oversized response body -> aborted + fallback + at_risk
  {
    const { ledger } = withLedger(t, openLabPilotLedger, { cap: 1_500_000, authorizedMicroUSD: 1_500_000 });
    acceptCanary(ledger, 'gpt-6-luna');
    const res = await runLabDiagnosticWithFallback({
      intake: intakeOf(CASE_R1),
      caseId: CASE_R1,
      ledger,
      maxResponseBytes: 128,
      allowAuthorizedLiveProvider: true,
      ownerBudgetAuthorized: true,
      env: {
        GROWTH_AI_PILOT_LAB_ENABLED: 'true',
        GROWTH_AI_PILOT_MODEL: 'gpt-6-luna',
        GROWTH_LAB_OPENAI_API_KEY: 'syn-key',
      },
      fetcher: async () => new Response('x'.repeat(512), { status: 200 }),
    });
    assert.equal(res.meta.fallbackUsed, true);
    assert.equal(res.meta.rejectionStage, 'response_size_limit');
    assert.equal(ledger.summary().rows.at(-1).status, 'at_risk');
  }

  // 3) Semantic D11 / schema failure -> rejected_billed, fallback, duplicate idempotency blocked before network!
  {
    const { ledger } = withLedger(t, openLabPilotLedger, { cap: 1_500_000, authorizedMicroUSD: 1_500_000 });
    acceptCanary(ledger, 'gpt-6-luna');
    let calls = 0;
    const first = await runLabDiagnosticWithFallback({
      intake: intakeOf(CASE_R1),
      caseId: CASE_R1,
      ledger,
      allowAuthorizedLiveProvider: true,
      ownerBudgetAuthorized: true,
      env: {
        GROWTH_AI_PILOT_LAB_ENABLED: 'true',
        GROWTH_AI_PILOT_MODEL: 'gpt-6-luna',
        GROWTH_LAB_OPENAI_API_KEY: 'syn-key',
      },
      fetcher: async () => {
        calls += 1;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"invalid_key": true}' } }],
            usage: gptUsage,
          }),
          { status: 200 }
        );
      },
    });
    assert.equal(calls, 1);
    assert.equal(first.meta.fallbackUsed, true);
    assert.equal(first.meta.generatedModel, null);
    assert.equal(ledger.summary().rows.at(-1).status, 'rejected_billed');

    // Second identical call hits idempotency/previous-failed BEFORE network!
    const second = await runLabDiagnosticWithFallback({
      intake: intakeOf(CASE_R1),
      caseId: CASE_R1,
      ledger,
      allowAuthorizedLiveProvider: true,
      ownerBudgetAuthorized: true,
      env: {
        GROWTH_AI_PILOT_LAB_ENABLED: 'true',
        GROWTH_AI_PILOT_MODEL: 'gpt-6-luna',
        GROWTH_LAB_OPENAI_API_KEY: 'syn-key',
      },
      fetcher: () => assert.fail('duplicate idempotent call must not invoke network'),
    });
    assert.equal(calls, 1);
    assert.equal(second.meta.fallbackUsed, true);
  }
});

test('six-model pilot simulation cap math matches PLAN.json ($1.414274 worst-case Round 1+2 <= $1.50 cap)', (t) => {
  const { ledger } = withLedger(t, openSimulationLedger);
  const fullBill = (m, kind) => {
    const i = kind === 'canary' ? 2000 : 32000;
    const o = kind === 'canary' ? 512 : 13000;
    return m.startsWith('gpt-')
      ? { prompt_tokens: i, completion_tokens: o, total_tokens: i + o }
      : { promptTokenCount: i, candidatesTokenCount: o - 50, thoughtsTokenCount: 50, totalTokenCount: i + o };
  };
  const finish = (m, c) => {
    const kind = c === 'canary' ? 'canary' : 'diagnostic';
    const id = `${m.replaceAll('.', '-')}-${c}`;
    ledger.reserve({ id, model: m, kind, caseId: c });
    ledger.settle(id, fullBill(m, kind));
    ledger.finalize(id, true);
  };
  for (const m of ALLOWED_PILOT_MODELS) {
    finish(m, 'canary');
    finish(m, CASE_R1);
  }
  assert.equal(ledger.summary().simulatedExposure, 929274);
  ledger.selectFinalists(['gemini-4-neon', 'gpt-6.2-sol'], 'blind-review-ref');
  finish('gemini-4-neon', CASE_R2);
  finish('gpt-6.2-sol', CASE_R2);
  assert.equal(ledger.summary().simulatedExposure, 1414274);
  assert.throws(() => finish('gemini-4-neon', CASE_R3), /cap_exceeded|pair_cap_exceeded/);
  assert.equal(ledger.summary().realAuthorizedMicroUSD, 0);

  // Also verify mockBridgeProvider still integrates cleanly
  const { ledger: simLedger } = withLedger(t, openSimulationLedger);
  acceptCanary(simLedger, 'gemini-4-neon');
  const mock = createSimulatedAIProvider('happy_path', 'anthropic:claude-haiku-5-5');
  return generateDiagnosticWithAIBridge(intakeOf(CASE_R1), {
    aiProvider: mockBridgeProvider({
      model: 'gemini-4-neon',
      caseId: CASE_R1,
      ledger: simLedger,
      simulate: async (req) => ({ content: (await mock.generateWithAI(req)).content, usage: gemUsage }),
    }),
  }).then((r) => {
    assert.equal(r.bridgeTelemetry.aiExecutionStatus, 'ai_success_full_active_coverage');
    assert.equal(r.bridgeTelemetry.liveNetworkCalls, 0);
  });
});

test('wire adapter satisfies OpenAI strict:true allowlist, omits n, preserves withheld sections, and rejects invalid schemas/outputs without silent repair', async () => {
  const allowedSet = new Set(OPENAI_ALLOWED_SCHEMA_KEYWORDS);
  for (const model of ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol']) {
    for (const caseId of ['canary', CASE_R1, CASE_R2, CASE_R3]) {
      const c = buildCandidate(model, caseId);
      assert.equal('n' in c.body, false, `${model} ${caseId} must omit n`);
      const wireSchema = c.body.response_format.json_schema.schema;
      const audit = validateOpenAIStrictSchema(wireSchema);
      assert.equal(audit.ok, true, `${model} ${caseId}: ${audit.errors.join('; ')}`);
      const raw = JSON.stringify(wireSchema);
      for (const bad of ['"minProperties"', '"maxProperties"', '"minItems"', '"maxItems"', '"minLength"', '"maxLength"', '"const"']) {
        assert.equal(raw.includes(bad), false, `${model} ${caseId} leaked ${bad}`);
      }
      (function checkAllow(n) {
        if (!n || typeof n !== 'object') return;
        for (const [k, v] of Object.entries(n)) {
          if (k === 'properties') Object.values(v).forEach(checkAllow);
          else {
            assert.ok(allowedSet.has(k), `disallowed keyword ${k}`);
            if (k === 'items') checkAllow(v);
          }
        }
      })(wireSchema);
    }
  }

  // Withheld sections excluded in Senda (only s01, s06, s11, s13 active)
  const sendaSol = buildCandidate('gpt-6.2-sol', CASE_R3);
  assert.deepEqual(
    Object.keys(sendaSol.body.response_format.json_schema.schema.properties.sections.properties),
    ['s01', 's06', 's11', 's13']
  );

  // Gemini translates const -> type:string + enum
  const brumaNeon = buildCandidate('gemini-4-neon', CASE_R1);
  assert.deepEqual(
    brumaNeon.body.generationConfig.responseJsonSchema.properties.patchVersion,
    { type: 'string', enum: ['dv-narrative-patch/1.1'] }
  );

  // Negative adapter checks (object without additionalProperties:false, missing required key)
  assert.throws(
    () => adaptSchemaForProvider({ type: 'object', required: ['a'], properties: { a: { type: 'string' } } }, 'openai'),
    /additionalProperties_false/
  );
  assert.throws(
    () => adaptSchemaForProvider({ type: 'object', additionalProperties: false, required: ['a'], properties: { a: { type: 'string' }, b: { type: 'string' } } }, 'openai'),
    /all_properties_in_required/
  );
});
