// Comprehensive offline test suite for consolidated AI integration & P0 closure (16 dic 2026).
// - ZERO live network calls, ZERO paid generations ($0.00), ZERO real credentials.
// - Reuses all 14 untouched accepted pilot diagnostics (7 Gemini + 7 OpenAI) as offline fixtures.
// - Covers B1 (non-blocking latency, decoupled durable enrichment, reload recovery, concurrency,
//   logical cancellation, stale revision fencing, zero abandoned promises), B2 (PostgreSQL budget
//   global + per-business limits, mandatory stable business scope independent of session token,
//   provider-independent idempotency, concurrency, at_risk, overrun, reconciliation, double OFF lock),
//   and B3 (ES/EN guardrails, strategic proposal vs operational claim distinction, semantic figure
//   validation by meaning/unit/currency/value/source, strict non-delivery of rejected responses).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  PRIMARY_CANDIDATE_MODEL,
  ALTERNATIVE_CANDIDATE_MODEL,
  CANDIDATE_APPROVAL_STATUS,
  AVAILABLE_SERVER_MODELS,
  DEFAULT_COMMERCIAL_TIMEOUT_MS,
  MIN_COMMERCIAL_TIMEOUT_MS,
  MAX_COMMERCIAL_TIMEOUT_MS,
  COMMERCIAL_ROUTE_MAX_DURATION_SECONDS,
  resolveCommercialTimeoutMs,
  resolveServerAiConfig,
  runDiagnosticWithAIFallback,
} from '../src/lib/trial/ai-pilot-lab/transports.mjs';
import { buildCandidate } from '../src/lib/trial/ai-pilot-lab/preflight.mjs';
import { auditAiDiagnosticResponse } from '../src/lib/trial/ai-pilot-lab/response-guardrails.mjs';
import {
  createPostgresBudgetStore,
  createInMemoryTransactionalBudgetStore,
} from '../src/lib/trial/ai-pilot-lab/postgres-budget-store.mjs';
import {
  buildProviderIndependentJobId,
  deriveStableBusinessScopeHash,
  createInMemoryEnrichmentJobStore,
  createPostgresEnrichmentJobStore,
} from '../src/lib/trial/ai-pilot-lab/enrichment-job-store.mjs';
import {
  createPartialHandler,
  createFullDiagnosticCandidateWithAI,
  runDecoupledDiagnosticEnrichment,
} from '../src/lib/trial/hybrid-preview/partial-preview.mjs';
import { createAdmissionDraft } from '../src/lib/trial/commercial-admission-draft.mjs';
import { toSanitizedV041ViewModel } from '../src/lib/trial/hybrid-preview/v041-adapter.mjs';
import {
  generateDiagnosticWithAIBridge,
} from '../src/lib/trial/hybrid-preview/motor/04-motor-y-ejemplos/engine/ai-provider-bridge-local.mjs';
import { generateDiagnosticV11 } from '../src/lib/trial/hybrid-preview/motor/04-motor-y-ejemplos/engine/prototype-engine-v1.1.mjs';
import { openSimulationLedger, reserveFor } from '../src/lib/trial/ai-pilot-lab/budget-guard.mjs';

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..');
const FIXTURES_DIR = path.resolve(SCRIPT_DIR, 'fixtures', 'ai-pilot-20261215');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, 'manifest.json'), 'utf8'));

const CASES_FILE = JSON.parse(
  fs.readFileSync(
    new URL('../src/lib/trial/hybrid-preview/motor/05-tests-locales/test-cases-p1.1.json', import.meta.url),
    'utf8'
  )
);
const intakeOf = (id) =>
  [...CASES_FILE.preservedP10Cases, ...CASES_FILE.benchmarkP11Cases].find((c) => c.id === id).intake;

const loadFixture = (stem) => ({
  raw: fs.readFileSync(path.join(FIXTURES_DIR, `${stem}.raw.txt`), 'utf8'),
  output: JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, `${stem}.output.json`), 'utf8')),
  telemetry: JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, `${stem}.telemetry.json`), 'utf8')),
});

const TOKEN = 'a'.repeat(43);
const TOKEN_ROTATED = 'b'.repeat(43);
const BIZ_A = deriveStableBusinessScopeHash('11111111-1111-4111-8111-111111111111');
const BIZ_B = deriveStableBusinessScopeHash('22222222-2222-4222-8222-222222222222');
const ORIGIN = 'https://lab.example.invalid';
const jsonReq = (body) =>
  new Request(`${ORIGIN}/api/wizard/partial-preview`, {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const sendaRecovery = (plan = '', version = 2) => ({
  emailVerified: true,
  found: true,
  version,
  lang: 'es',
  plan,
  completedSteps: [1, 2],
  answers: {
    step2: {
      businessName: 'Taller Acústico Senda',
      oneLiner: 'Fabricación e instalación a medida de paneles acústicos artesanales de madera para estudios y restaurantes',
      icpType: 'b2b',
    },
    step5: { activeChannels: [{ channel: 'instagram' }] },
  },
});

const brumaRecovery = (plan = '', version = 2) => ({
  emailVerified: true,
  found: true,
  version,
  lang: 'es',
  plan,
  completedSteps: [1, 2],
  answers: {
    step2: {
      businessName: 'Taller Bruma',
      oneLiner: 'Mantenimiento preventivo y reparación de máquinas de espresso comerciales para cafeterías',
      icpType: 'b2b',
    },
    step5: { activeChannels: [{ channel: 'whatsapp' }] },
  },
});

const cumbreRecovery = (plan = '', version = 3) => ({
  emailVerified: true,
  found: true,
  version,
  lang: 'es',
  plan,
  completedSteps: [1, 2, 3, 5],
  answers: {
    step2: {
      businessName: 'Grupo Automotriz Cumbre Flotillas',
      oneLiner: 'Venta de vehículos nuevos y seminuevos con financiamiento para particulares y flotillas empresariales',
      icpType: 'mixed',
    },
    step3_b2b: {
      targetIndustry: 'Empresas de logística y distribución',
      mainPain: 'Renovación de flotillas y control de tiempos de entrega',
    },
    step3_b2c: {
      mainPain: 'Claridad en precio final, financiamiento y toma de auto a cuenta',
    },
    step5: { activeChannels: [{ channel: 'whatsapp' }, { channel: 'instagram' }] },
  },
});

const confirmedSenda = ['step2.businessName', 'step2.oneLiner', 'step2.icpType', 'step5.activeChannels'];
const confirmedCumbre = [
  'step2.businessName',
  'step2.oneLiner',
  'step2.icpType',
  'step3_b2b.targetIndustry',
  'step3_b2b.mainPain',
  'step3_b2c.mainPain',
  'step5.activeChannels',
];

// 1. Server model configuration: 6 models available, Sol primary, Neon alternative, NO plan assignment, disabled by default
test('server AI config preserves 6 allowlisted models, sets gpt-6.2-sol primary & gemini-4-neon alternative pending approval, never assigns by plan, and defaults commercial OFF', () => {
  assert.equal(PRIMARY_CANDIDATE_MODEL, 'gpt-6.2-sol');
  assert.equal(ALTERNATIVE_CANDIDATE_MODEL, 'gemini-4-neon');
  assert.equal(CANDIDATE_APPROVAL_STATUS, 'pending_final_owner_approval');
  assert.equal(DEFAULT_COMMERCIAL_TIMEOUT_MS, 95_000);
  assert.deepEqual(AVAILABLE_SERVER_MODELS, [
    'gpt-6-luna',
    'gpt-6.1-terra',
    'gpt-6.2-sol',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-4-neon',
  ]);

  const def = resolveServerAiConfig({});
  assert.equal(def.commercialExecutionEnabled, false);
  assert.equal(def.valid, true);
  assert.equal(def.reason, 'commercial_ai_disabled_by_default');
  assert.equal(def.configuredModel, 'gpt-6.2-sol');
  assert.equal(def.configuredProvider, 'openai');
  assert.equal(def.primaryCandidateModel, 'gpt-6.2-sol');
  assert.equal(def.alternativeCandidateModel, 'gemini-4-neon');
  assert.equal(def.modelAssignedByPlan, false);

  for (const m of AVAILABLE_SERVER_MODELS) {
    const cfg = resolveServerAiConfig({ GROWTH_AI_MODEL: m });
    assert.equal(cfg.valid, true, m);
    assert.equal(cfg.configuredModel, m);
    assert.equal(cfg.commercialExecutionEnabled, false);
    assert.equal(cfg.modelAssignedByPlan, false);
  }

  for (const bad of ['gpt-6.2-astra', 'claude-opus-5-5', 'claude-fable-5-2', 'gemini-4-carbon', 'gemini-4-argon']) {
    const cfg = resolveServerAiConfig({ GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_MODEL: bad });
    assert.equal(cfg.valid, false, bad);
    assert.equal(cfg.commercialExecutionEnabled, false, bad);
    assert.equal(cfg.reason, 'model_denied');
  }

  const brumaNeon = buildCandidate('gemini-4-neon', 'coffee-maint-min-es');
  const sendaNeon = buildCandidate('gemini-4-neon', 'uncataloged-acoustic-min-es');
  assert.equal(brumaNeon.body.generationConfig.thinkingConfig.thinkingLevel, 'MEDIUM');
  assert.equal(sendaNeon.body.generationConfig.thinkingConfig.thinkingLevel, 'LOW');
  assert.ok(brumaNeon.body.systemInstruction.parts[0].text.includes('STRICT TRUTHFULNESS & COPY HYGIENE GUARDRAILS'));
  const sendaSol = buildCandidate('gpt-6.2-sol', 'uncataloged-acoustic-min-es');
  assert.ok(sendaSol.body.messages[0].content.includes('STRICT TRUTHFULNESS & COPY HYGIENE GUARDRAILS'));
});

// 2. Replay ALL 14 untouched accepted pilot diagnostics as offline fixtures
test('all 14 untouched pilot diagnostics verify SHA-256, replay through bridge & V0.4.1 with zero leaks, and exercise B3 guardrails with strict parity', async () => {
  assert.equal(MANIFEST.totalAcceptedDiagnostics, 14);
  assert.equal(MANIFEST.providers.google, 7);
  assert.equal(MANIFEST.providers.openai, 7);

  const expectedGuardrailOutcomes = {
    'uncataloged-acoustic-min-es__gpt-6-2-sol': { passed: true },
    'uncataloged-acoustic-min-es__gemini-4-neon': { passed: true },
    'uncataloged-acoustic-min-es__gpt-6-luna': { passed: true },
    'auto-mixed-enr-es__gpt-6-luna': { passed: true },
    'coffee-maint-min-es__gpt-6-luna': { passed: true },
    'coffee-maint-min-es__gpt-6-1-terra': { passed: true },
    'auto-mixed-enr-es__gemini-4-neon': {
      passed: false,
      mustInclude: ['text_artifact_detected', 'unconfirmed_availability', 'unconfirmed_schedule_or_duration'],
    },
    'auto-mixed-enr-es__gemini-3-8-flash': {
      passed: false,
      mustInclude: ['unconfirmed_availability', 'unconfirmed_schedule_or_duration'],
    },
    'coffee-maint-min-es__gemini-4-neon': {
      passed: false,
      mustInclude: ['unconfirmed_availability', 'unconfirmed_schedule_or_duration'],
    },
    'coffee-maint-min-es__gemini-4-hydrogen': {
      passed: false,
      mustInclude: ['unconfirmed_availability', 'unconfirmed_schedule_or_duration'],
    },
    'coffee-maint-min-es__gemini-3-8-flash': {
      passed: false,
      mustInclude: ['unconfirmed_availability', 'unconfirmed_schedule_or_duration'],
    },
    'uncataloged-acoustic-min-es__gemini-3-8-flash': {
      passed: false,
      mustInclude: ['unconfirmed_figures_or_terms'],
    },
    'auto-mixed-enr-es__gpt-6-2-sol': {
      passed: false,
      mustInclude: ['objection_response_mismatch', 'meta_label_prefix_leaked'],
    },
    'coffee-maint-min-es__gpt-6-2-sol': {
      passed: false,
      mustInclude: ['meta_label_prefix_leaked'],
    },
  };

  let passedCount = 0;
  let rejectedCount = 0;

  for (const entry of MANIFEST.fixtures) {
    const rawStr = fs.readFileSync(path.join(FIXTURES_DIR, `${entry.fixtureId}.raw.txt`), 'utf8');
    const outStr = fs.readFileSync(path.join(FIXTURES_DIR, `${entry.fixtureId}.output.json`), 'utf8');
    const telStr = fs.readFileSync(path.join(FIXTURES_DIR, `${entry.fixtureId}.telemetry.json`), 'utf8');

    assert.equal(createHash('sha256').update(rawStr, 'utf8').digest('hex'), entry.rawSha256, `raw sha ${entry.fixtureId}`);
    assert.equal(createHash('sha256').update(outStr, 'utf8').digest('hex'), entry.outputSha256, `out sha ${entry.fixtureId}`);
    assert.equal(createHash('sha256').update(telStr, 'utf8').digest('hex'), entry.telemetrySha256, `tel sha ${entry.fixtureId}`);

    const out = JSON.parse(outStr);
    const rawPatch = JSON.parse(rawStr);
    const tel = JSON.parse(telStr);
    const intake = intakeOf(entry.caseId);

    const replayed = await generateDiagnosticWithAIBridge(intake, {
      businessId: `fixture-${entry.fixtureId}`,
      aiProvider: {
        simulatedOnly: true,
        isLiveNetwork: false,
        modelKey: `${entry.provider}:${entry.model}`,
        async generateWithAI() {
          return {
            content: rawStr,
            usage: {
              inputTokens: tel.bridgeTelemetry.usage.inputTokens,
              outputTokens: tel.bridgeTelemetry.usage.outputTokens,
              costUSD: tel.standardCostUSD,
            },
            provider: entry.provider,
            model: entry.model,
          };
        },
      },
    });
    assert.equal(replayed.bridgeTelemetry.aiExecutionStatus, 'ai_success_full_active_coverage', entry.fixtureId);
    assert.equal(replayed.output.sections.length, 14, entry.fixtureId);

    const v041 = toSanitizedV041ViewModel(out, { sourceVersion: 2 });
    const v041Json = JSON.stringify(v041);
    assert.equal(v041.labControlsRemoved, true);
    assert.equal(v041Json.includes('snapref-'), false);
    assert.equal(v041Json.includes('internalTrace'), false);
    assert.equal(v041Json.includes('diagnosticId'), false);
    assert.equal(v041Json.includes('confirmedHashes'), false);

    const auditFromPatch = auditAiDiagnosticResponse(replayed.output, { intake, rawPatch });
    const auditFromOutput = auditAiDiagnosticResponse(out, { intake });
    assert.equal(auditFromPatch.passed, auditFromOutput.passed, `audit parity ${entry.fixtureId}`);

    const exp = expectedGuardrailOutcomes[entry.fixtureId];
    assert.ok(exp, `missing expectation for ${entry.fixtureId}`);
    assert.equal(auditFromPatch.passed, exp.passed, `expected passed=${exp.passed} for ${entry.fixtureId}`);
    if (exp.passed) passedCount += 1;
    else rejectedCount += 1;
    if (exp.mustInclude) {
      for (const code of exp.mustInclude) {
        assert.ok(
          auditFromPatch.failureCodes.includes(code),
          `${entry.fixtureId} missing expected guardrail code ${code}; got ${JSON.stringify(auditFromPatch.failureCodes)}`
        );
      }
    }
  }
  assert.equal(passedCount, 6);
  assert.equal(rejectedCount, 8);
});

// 3. B3 Guardrails: Strategic proposal vs operational claims, semantic figure validation (meaning/unit/currency/value/source), and ES + EN positive/negative cases
test('B3 guardrails separate strategic proposals from operational claims, validate figures semantically by meaning/unit/currency/source, and cover ES & EN positive/negative cases without mutating payloads', () => {
  const clean = loadFixture('coffee-maint-min-es__gpt-6-luna');
  const intake = intakeOf('coffee-maint-min-es');
  const basePatch = JSON.parse(clean.raw);
  assert.equal(auditAiDiagnosticResponse(clean.output, { intake, rawPatch: basePatch }).passed, true);

  // A) Strategic proposal vs outbound operational claim distinction
  {
    const strategicProposal = structuredClone(basePatch);
    strategicProposal.sections.s07.lowRiskFirstStep =
      'Proponer como paso exploratorio una revisión técnica de 20 minutos sujeta a validación de agenda interna.';
    const a1 = auditAiDiagnosticResponse(clean.output, { intake, rawPatch: strategicProposal });
    assert.equal(a1.passed, true, 'illustrative duration inside strategic proposal should be advisory warning, not blocking failure');
    assert.ok(a1.warnings.some((w) => w.code === 'strategic_proposal_concrete_duration'));

    const operationalOutbound = structuredClone(basePatch);
    operationalOutbound.sections.s12.waFollowDefault =
      'Hola, agendemos una revisión técnica de 20 minutos para revisar tu equipo.';
    const a2 = auditAiDiagnosticResponse(clean.output, { intake, rawPatch: operationalOutbound });
    assert.equal(a2.passed, false, 'operational duration in outbound s12 copy MUST fail');
    assert.ok(a2.failureCodes.includes('unconfirmed_schedule_or_duration'));
  }

  // B) Semantic figure validation: raw digit coincidence NEVER passes as evidence!
  {
    const numericIntake = structuredClone(intake);
    numericIntake.answers.economics = {
      ...(numericIntake.answers.economics || {}),
      monthlyLeads: 50,
      ticket: 5000,
      ticketCurrency: 'MXN',
    };

    // 1. Raw digit 50 from monthlyLeads MUST NOT authorize "$50 MXN", "$50 USD", "anticipo del 50%", or "reducir 50%"
    for (const [desc, phrase] of [
      ['monthlyLeads 50 reused as $50 MXN', 'El servicio inicial cuesta $50 MXN por registro.'],
      ['monthlyLeads 50 reused as $50 USD', 'La visita de revisión tiene un costo de $50 USD.'],
      ['monthlyLeads 50 reused as 50% deposit', 'Solicitamos anticipo del 50% para confirmar servicio.'],
      ['monthlyLeads 50 reused as 50% uplift', 'Este cambio permite reducir 50% los tiempos muertos.'],
    ]) {
      const p = structuredClone(basePatch);
      p.sections.s01.lead += ' ' + phrase;
      const res = auditAiDiagnosticResponse(clean.output, { intake: numericIntake, rawPatch: p });
      assert.equal(res.passed, false, desc);
      assert.ok(res.failureCodes.includes('unconfirmed_figures_or_terms'), desc);
    }

    // 2. averageTicket 5000 MXN MUST REJECT currency mismatch ("$5,000 USD") AND invented fee meaning ("precio de diagnóstico $5,000 MXN")
    for (const [desc, phrase] of [
      ['currency mismatch USD vs MXN', 'Con tu ticket promedio declarado de $5,000 USD por proyecto.'],
      ['meaning mismatch invented diagnostic fee', 'El precio de diagnóstico es de $5,000 MXN antes de iniciar.'],
    ]) {
      const p = structuredClone(basePatch);
      p.sections.s01.lead += ' ' + phrase;
      const res = auditAiDiagnosticResponse(clean.output, { intake: numericIntake, rawPatch: p });
      assert.equal(res.passed, false, desc);
      assert.ok(res.failureCodes.includes('unconfirmed_figures_or_terms'), desc);
    }

    // 3. Exact meaning + currency + value + declared source IS ALLOWED
    const supported = structuredClone(basePatch);
    supported.sections.s01.lead +=
      ' Partiendo del ticket promedio declarado de $5,000 MXN, conviene cuidar cada oportunidad activa.';
    const resOk = auditAiDiagnosticResponse(clean.output, { intake: numericIntake, rawPatch: supported });
    assert.equal(resOk.passed, true, 'declared average ticket with matching currency, value, and meaning must pass');
  }

  // C) Spanish negative mutations (read-only invariant)
  const esNegatives = [
    { name: 'ES stray JSON delimiter', mutate: (p) => { p.priorities[0].title += '}{""}'; }, code: 'text_artifact_detected' },
    { name: 'ES markdown fence', mutate: (p) => { p.sections.s01.thesis += ' ```json '; }, code: 'text_artifact_detected' },
    { name: 'ES invented price', mutate: (p) => { p.sections.s01.lead += ' El diagnóstico tiene un precio de $4,500 MXN.'; }, code: 'unconfirmed_figures_or_terms' },
    { name: 'ES unconfirmed deposit %', mutate: (p) => { p.sections.s12.waFollowDefault += ' Solicitamos anticipo del 40% para agendar.'; }, code: 'unconfirmed_figures_or_terms' },
    { name: 'ES unconfirmed immediate availability', mutate: (p) => { p.sections.s12.tonesBase[0] = 'Hola, confirmamos disponibilidad inmediata para atender tu barra hoy.'; }, code: 'unconfirmed_availability' },
    { name: 'ES specific clock hour', mutate: (p) => { p.sections.s12.waFollowDefault += ' Te vemos mañana a las 9:30 am.'; }, code: 'unconfirmed_schedule_or_duration' },
    { name: 'ES operational duration', mutate: (p) => { p.sections.s12.tonesBase[3] += ' La intervención dura menos de dos horas.'; }, code: 'unconfirmed_schedule_or_duration' },
    { name: 'ES meta-label prefix', mutate: (p) => { p.sections.s12.tonesBase[1] = 'Correo: ' + p.sections.s12.tonesBase[1]; }, code: 'meta_label_prefix_leaked' },
    {
      name: 'ES objection-response drift',
      mutate: (p) => {
        p.sections.s12.objectionQuestion = '¿Cuál es el precio total y qué cargos adicionales cobran?';
        p.sections.s12.tonesBase[3] = 'B2B · Seguimiento a Logística: estas ventanas de taller son tentativas para confirmar cupo con recepción.';
      },
      code: 'objection_response_mismatch',
    },
  ];
  for (const tc of esNegatives) {
    const cloned = structuredClone(basePatch);
    tc.mutate(cloned);
    const snap = JSON.stringify(cloned);
    const audit = auditAiDiagnosticResponse(clean.output, { intake, rawPatch: cloned });
    assert.equal(audit.passed, false, tc.name);
    assert.ok(audit.failureCodes.includes(tc.code), `${tc.name}: got ${audit.failureCodes}`);
    assert.equal(JSON.stringify(cloned), snap, `${tc.name} mutated input`);
  }

  // D) English positive AND negative cases (strictly valid dv-intake/0.1 based on official b2b-en!)
  const enIntake = structuredClone(intakeOf('b2b-en'));
  enIntake.answers.offer.description =
    'B2B custom corrugated cardboard boxes for manufacturing and logistics (typical order $2,400 USD)';
  const enDet = generateDiagnosticV11(enIntake);
  // 1. Clean EN baseline passes
  assert.equal(auditAiDiagnosticResponse(enDet, { intake: enIntake }).passed, true, 'clean EN deterministic baseline must pass');

  // 2. Clean EN patch referencing declared offer figure passes
  const cleanEnPatch = {
    priorities: [{ title: 'Standardize preventive renewal follow-up', detail: 'Track active accounts and next due dates based on confirmed schedules.' }],
    sections: {
      s01: {
        lead: 'Based on your declared typical engagement of $2,400 USD, structured follow-up protects existing accounts.',
        thesis: 'Organize active instrument records before expanding acquisition.',
      },
      s12: {
        objectionQuestion: 'How do you price preventive maintenance visits?',
        tonesBase: [
          'Hi, thank you for reaching out. Share your equipment list so we can confirm scope and next steps.',
          'Hello, we received your request and will review equipment details before proposing an estimate.',
          'Preventive calibration helps engineering teams reduce unplanned instrument downtime.',
          'Pricing depends on instrument type and calibration scope. Once we review your list, we send a clear itemized quote with no hidden charges.',
        ],
        waFollowDefault: 'Following up on your equipment list so we can confirm scope and schedule options once verified.',
      },
    },
  };
  assert.equal(auditAiDiagnosticResponse(enDet, { intake: enIntake, rawPatch: cleanEnPatch }).passed, true, 'clean EN patch must pass');

  // 3. EN negative mutations ALL fail without mutating input
  const enNegatives = [
    { name: 'EN unconfirmed immediate availability', mutate: (p) => { p.sections.s12.tonesBase[0] = 'Hi, we confirm immediate availability to visit your plant today.'; }, code: 'unconfirmed_availability' },
    { name: 'EN specific clock time', mutate: (p) => { p.sections.s12.waFollowDefault = 'Let us meet tomorrow at 10:30 am at your lab.'; }, code: 'unconfirmed_schedule_or_duration' },
    { name: 'EN operational duration', mutate: (p) => { p.sections.s12.tonesBase[1] = 'Every calibration visit lasts less than 2 hours on site.'; }, code: 'unconfirmed_schedule_or_duration' },
    { name: 'EN unconfirmed deposit', mutate: (p) => { p.sections.s12.waFollowDefault = 'We require a 40% deposit before confirming.'; }, code: 'unconfirmed_figures_or_terms' },
    { name: 'EN unconfirmed ROI uplift', mutate: (p) => { p.sections.s01.thesis = 'This workflow will boost revenue by 40% in one quarter.'; }, code: 'unconfirmed_figures_or_terms' },
    { name: 'EN invented price', mutate: (p) => { p.sections.s01.lead = 'Initial audit fee is $4,900 USD payable upfront.'; }, code: 'unconfirmed_figures_or_terms' },
    { name: 'EN currency mismatch', mutate: (p) => { p.sections.s01.lead = 'Based on your declared engagement of $2,400 MXN per project.'; }, code: 'unconfirmed_figures_or_terms' },
    { name: 'EN meta-label prefix', mutate: (p) => { p.sections.s12.tonesBase[1] = 'Email draft: ' + p.sections.s12.tonesBase[1]; }, code: 'meta_label_prefix_leaked' },
    {
      name: 'EN objection-response mismatch',
      mutate: (p) => {
        p.sections.s12.objectionQuestion = 'What is the total cost and are there extra charges?';
        p.sections.s12.tonesBase[3] = 'B2B: Fleet renewal timing can be coordinated with warehouse logistics once availability is checked.';
      },
      code: 'objection_response_mismatch',
    },
  ];
  for (const tc of enNegatives) {
    const cloned = structuredClone(cleanEnPatch);
    tc.mutate(cloned);
    const snap = JSON.stringify(cloned);
    const audit = auditAiDiagnosticResponse(enDet, { intake: enIntake, rawPatch: cloned });
    assert.equal(audit.passed, false, tc.name);
    assert.ok(audit.failureCodes.includes(tc.code), `${tc.name}: got ${audit.failureCodes}`);
    assert.equal(JSON.stringify(cloned), snap, `${tc.name} mutated input`);
  }
});

// 4. B2 PostgreSQL budget controls: global & per-business caps, mandatory stable business identity independent of session token, provider-independent idempotency, concurrency, reconciliation
test('B2 PostgreSQL budget ledger enforces mandatory stable business scope, global & per-business caps, provider-independent idempotency, concurrency, overrun halt, and reconciliation', async () => {
  const sqlDir = path.resolve(FIXTURES_DIR, '..', '..', '..', '..', 'qa', 'growth-admission-ci');
  const mig06 = fs.readFileSync(path.join(sqlDir, '06-ai-budget-ledger.candidate.sql'), 'utf8');
  const checks06 = fs.readFileSync(path.join(sqlDir, 'ai-budget-ledger-checks.sql'), 'utf8');
  const rollback06 = fs.readFileSync(path.join(sqlDir, 'ai-budget-ledger-rollback.sql'), 'utf8');
  const conc06 = fs.readFileSync(path.join(sqlDir, 'ai-budget-ledger-concurrency.sh'), 'utf8');
  const mig07 = fs.readFileSync(path.join(sqlDir, '07-ai-enrichment-jobs.candidate.sql'), 'utf8');
  const checks07 = fs.readFileSync(path.join(sqlDir, 'ai-enrichment-jobs-checks.sql'), 'utf8');
  const rollback07 = fs.readFileSync(path.join(sqlDir, 'ai-enrichment-jobs-rollback.sql'), 'utf8');
  const conc07 = fs.readFileSync(path.join(sqlDir, 'ai-enrichment-jobs-concurrency.sh'), 'utf8');

  for (const must of [
    'commercial_execution_enabled boolean NOT NULL DEFAULT false',
    'per_business_cap_micro_usd bigint NOT NULL',
    'per_business_max_in_flight integer NOT NULL',
    "business_scope_hash text NOT NULL CHECK (business_scope_hash ~ '^[0-9a-f]{64}$')",
    'public.growth_ai_resolve_business_scope',
    'business_cap_exceeded',
    'business_in_flight_limit_exceeded',
    'FOR UPDATE',
    'ENABLE ROW LEVEL SECURITY',
  ]) {
    assert.ok(mig06.includes(must), `06 SQL missing: ${must}`);
  }
  assert.ok(checks06.includes('business_cap_exceeded'));
  assert.ok(rollback06.includes('DROP FUNCTION IF EXISTS public.growth_ai_resolve_business_scope'));
  assert.ok(conc06.includes('growth_ai_budget_reserve'));
  assert.ok(mig07.includes('growth_ai_enrichment_claim') && mig07.includes('growth_ai_enrichment_complete'));
  assert.ok(checks07.includes('stale_rejected'));
  assert.ok(rollback07.includes('DROP TABLE IF EXISTS growth_admission_private.ai_enrichment_jobs'));
  assert.ok(conc07.includes('growth_ai_enrichment_claim'));

  // A) Stable business scope independent of rotating OTP session cookie token (never exposed on recoverProgress!)
  {
    const leadId = '33333333-3333-4333-8333-333333333333';
    const draft = createAdmissionDraft({
      rpc: async (name) => {
        if (name === 'growth_resolve_admission') {
          return { data: { leadId, email: 'owner@example.invalid', plan: 'growth', intent: 'growth' }, error: null };
        }
        if (name === 'growth_admission_draft') {
          return {
            data: {
              status: 'ok',
              emailVerified: true,
              plan: 'growth',
              intent: 'growth',
              found: false,
              version: 0,
              registration: { name: 'Owner Test', company: 'Test Co', phone: '' },
            },
            error: null,
          };
        }
        return { data: null, error: null };
      },
      reserve: async () => {},
    });
    const scope1 = await draft.resolveBusinessScope(TOKEN);
    const scope2 = await draft.resolveBusinessScope(TOKEN_ROTATED);
    assert.equal(scope1.businessScopeHash, scope2.businessScopeHash, 'business scope MUST survive OTP session rotation');
    assert.equal(scope1.businessScopeHash, deriveStableBusinessScopeHash(leadId));
    const recovered = await draft.recoverProgress(TOKEN);
    assert.equal(Object.hasOwn(recovered, 'businessScopeHash'), false, 'businessScopeHash must NEVER leak into browser recoverProgress');
  }

  // B) Double commercial-OFF lock + mandatory businessScopeHash
  {
    const simOff = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: false, capMicroUSD: 1_500_000 });
    assert.equal(simOff.store.distributedTransactionalControl, true);
    assert.equal(simOff.store.commercialExecutionAllowed, false);
    await assert.rejects(
      () => simOff.store.reserve({ id: 'comm-off-1', model: 'gpt-6.2-sol', kind: 'diagnostic', caseId: 'case_0001', executionContext: 'commercial', businessScopeHash: BIZ_A }),
      /commercial_ai_disabled_by_default/
    );

    const simOn = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    for (const badScope of [null, '', 'not-hex', 'a'.repeat(32)]) {
      await assert.rejects(
        () => simOn.store.reserve({ id: 'bad-scope', model: 'gpt-6.2-sol', kind: 'diagnostic', caseId: 'case_0001', executionContext: 'commercial', businessScopeHash: badScope }),
        /business_scope_required/
      );
    }
  }

  // C) Provider-independent idempotency: same jobId across OpenAI -> Gemini switch is DENIED
  {
    const fp = 'f'.repeat(64);
    const jobId = buildProviderIndependentJobId({ businessScopeHash: BIZ_A, sourceVersion: 2, contextRevision: 1, inputFingerprint: fp });
    assert.equal(jobId.includes('gpt'), false);
    assert.equal(jobId.includes('gemini'), false);

    const sim = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 2_000_000, perBusinessCapMicroUSD: 1_000_000 });
    await sim.store.reserve({ id: jobId, model: 'gpt-6.2-sol', kind: 'diagnostic', caseId: 'case_idem_1', executionContext: 'commercial', businessScopeHash: BIZ_A });
    await assert.rejects(
      () => sim.store.reserve({ id: jobId, model: 'gemini-4-neon', kind: 'diagnostic', caseId: 'case_idem_1', executionContext: 'commercial', businessScopeHash: BIZ_A }),
      /duplicate_idempotency_key/
    );
  }

  // D) Per-business cap + tenant isolation + per-business in-flight cap
  {
    const solReserve = reserveFor('gpt-6.2-sol', 'diagnostic'); // 194,000
    const sim = createInMemoryTransactionalBudgetStore({
      commercialExecutionEnabled: true,
      capMicroUSD: 2_000_000,
      perBusinessCapMicroUSD: solReserve * 2 + 10_000, // fits strictly 2 Sol calls per business
      perCallCapMicroUSD: 350_000,
      maxInFlight: 10,
      perBusinessMaxInFlight: 2,
    });
    await sim.store.reserve({ id: 'bizA-1', model: 'gpt-6.2-sol', kind: 'diagnostic', caseId: 'case_a1', executionContext: 'commercial', businessScopeHash: BIZ_A });
    await sim.store.reserve({ id: 'bizA-2', model: 'gpt-6.2-sol', kind: 'diagnostic', caseId: 'case_a2', executionContext: 'commercial', businessScopeHash: BIZ_A });
    // Business A hits per-business in-flight cap (2)
    await assert.rejects(
      () => sim.store.reserve({ id: 'bizA-3', model: 'gpt-6.2-sol', kind: 'diagnostic', caseId: 'case_a3', executionContext: 'commercial', businessScopeHash: BIZ_A }),
      /business_in_flight_limit_exceeded/
    );
    // Mark both at_risk so in-flight drops to 0 while exposure stays at 2 * solReserve -> hits per-business cap!
    await sim.store.risk('bizA-1', 'timeout');
    await sim.store.risk('bizA-2', 'timeout');
    await assert.rejects(
      () => sim.store.reserve({ id: 'bizA-4', model: 'gpt-6.2-sol', kind: 'diagnostic', caseId: 'case_a4', executionContext: 'commercial', businessScopeHash: BIZ_A }),
      /business_cap_exceeded/
    );
    // Tenant isolation: Business B STILL succeeds cleanly!
    const rB = await sim.store.reserve({ id: 'bizB-1', model: 'gpt-6.2-sol', kind: 'diagnostic', caseId: 'case_b1', executionContext: 'commercial', businessScopeHash: BIZ_B });
    assert.equal(rB, solReserve);
  }

  // E) Parallel global cap race: 20 concurrent businesses racing for 3-slot global cap
  {
    const solReserve = reserveFor('gpt-6.2-sol', 'diagnostic');
    const tightCap = solReserve * 3 + 50_000;
    const sim = createInMemoryTransactionalBudgetStore({
      commercialExecutionEnabled: true,
      capMicroUSD: tightCap,
      perBusinessCapMicroUSD: tightCap,
      perCallCapMicroUSD: 350_000,
      maxInFlight: 20,
      perBusinessMaxInFlight: 20,
      simulateLockLatencyMs: 2,
    });
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        sim.store.reserve({
          id: `race-cap-${i}`,
          model: 'gpt-6.2-sol',
          kind: 'diagnostic',
          caseId: `case_${String(i).padStart(4, '0')}`,
          executionContext: 'commercial',
          businessScopeHash: deriveStableBusinessScopeHash(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`),
        })
      )
    );
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 3);
    const denied = results.filter((r) => r.status === 'rejected');
    assert.equal(denied.length, 17);
    assert.ok(denied.every((d) => /cap_exceeded/.test(d.reason.message)));
    assert.equal(sim.inspect().exposureMicroUsd, solReserve * 3);
  }

  // F) Parallel duplicate idempotency stampede: 12 concurrent requests -> strictly 1 succeeds
  {
    const sim = createInMemoryTransactionalBudgetStore({
      commercialExecutionEnabled: true,
      capMicroUSD: 5_000_000,
      perBusinessCapMicroUSD: 5_000_000,
      perCallCapMicroUSD: 350_000,
      maxInFlight: 20,
      perBusinessMaxInFlight: 20,
      simulateLockLatencyMs: 2,
    });
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () =>
        sim.store.reserve({
          id: 'same-idem-key-001',
          model: 'gpt-6.2-sol',
          kind: 'diagnostic',
          caseId: 'case_dup_01',
          executionContext: 'commercial',
          businessScopeHash: BIZ_A,
        })
      )
    );
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.ok(results.filter((r) => r.status === 'rejected').every((d) => /duplicate_idempotency_key/.test(d.reason.message)));
  }

  // G) Settlement with real pilot usage, at_risk retention, operator reconciliation, and overrun auto-halt
  {
    const solFixture = loadFixture('uncataloged-acoustic-min-es__gpt-6-2-sol');
    const neonFixture = loadFixture('uncataloged-acoustic-min-es__gemini-4-neon');
    const sim = createInMemoryTransactionalBudgetStore({
      commercialExecutionEnabled: true,
      capMicroUSD: 600_000,
      perBusinessCapMicroUSD: 600_000,
      perCallCapMicroUSD: 350_000,
      maxInFlight: 10,
      perBusinessMaxInFlight: 10,
    });

    await sim.store.reserve({ id: 'sol-senda-1', model: 'gpt-6.2-sol', kind: 'diagnostic', caseId: 'senda_01', executionContext: 'commercial', businessScopeHash: BIZ_A });
    const expectedSolMicro = Math.round(solFixture.telemetry.reserveRateCostUSD * 1e6);
    const settledSol = await sim.store.settle('sol-senda-1', solFixture.telemetry.rawUsage);
    assert.equal(settledSol.billedMicroUsd, expectedSolMicro);
    await sim.store.finalize('sol-senda-1', true);

    await sim.store.reserve({ id: 'neon-senda-1', model: 'gemini-4-neon', kind: 'diagnostic', caseId: 'senda_02', executionContext: 'commercial', businessScopeHash: BIZ_A });
    const expectedNeonMicro = Math.round(neonFixture.telemetry.reserveRateCostUSD * 1e6);
    const settledNeon = await sim.store.settle('neon-senda-1', neonFixture.telemetry.rawUsage);
    assert.equal(settledNeon.billedMicroUsd, expectedNeonMicro);
    await sim.store.finalize('neon-senda-1', true);
    assert.equal(sim.inspect().exposureMicroUsd, expectedSolMicro + expectedNeonMicro);

    const neonReserve = reserveFor('gemini-4-neon', 'diagnostic');
    await sim.store.reserve({ id: 'neon-risk-1', model: 'gemini-4-neon', kind: 'diagnostic', caseId: 'risk_01', executionContext: 'commercial', businessScopeHash: BIZ_A });
    await sim.store.risk('neon-risk-1', 'provider_http_502');
    assert.equal(sim.inspect().exposureMicroUsd, expectedSolMicro + expectedNeonMicro + neonReserve);
    const rec = await sim.store.reconcile('neon-risk-1', 0, 'Confirmed zero billing on Google invoice');
    assert.equal(rec.finalStatus, 'reconciled');
    assert.equal(sim.inspect().exposureMicroUsd, expectedSolMicro + expectedNeonMicro);

    await sim.store.reserve({ id: 'luna-overrun-1', model: 'gpt-6-luna', kind: 'diagnostic', caseId: 'overrun_01', executionContext: 'commercial', businessScopeHash: BIZ_A });
    await assert.rejects(
      () => sim.store.settle('luna-overrun-1', { prompt_tokens: 200_000, completion_tokens: 100_000, total_tokens: 300_000 }),
      /overrun/
    );
    assert.equal(sim.inspect().policy.halted, true);
    await assert.rejects(
      () => sim.store.reserve({ id: 'after-halt-1', model: 'gpt-6-luna', kind: 'diagnostic', caseId: 'after_01', executionContext: 'commercial', businessScopeHash: BIZ_A }),
      /policy_halted/
    );
  }
});

// 5. B1 Non-blocking latency & decoupled durable enrichment: zero blocking on full_candidate/save_context, reload recovery, concurrency, logical cancellation, stale revision fencing
test('B1 eliminates blocking AI wait on full_candidate & save_context and enforces durable recovery, concurrency dedupe, logical cancel, stale revision fencing, and zero plan-to-model assignment', async (t) => {
  const solSenda = loadFixture('uncataloged-acoustic-min-es__gpt-6-2-sol');
  const neonSenda = loadFixture('uncataloged-acoustic-min-es__gemini-4-neon');

  const makeHandler = ({ recoveryRef, revisionRef = { value: 0 }, businessScopeHash = BIZ_A, aiOptions }) =>
    createPartialHandler({
      enabled: () => true,
      readCookie: async () => TOKEN,
      service: () => ({
        draft: {
          hybridPersistenceEnabled: true,
          recoverProgress: async () => recoveryRef.value,
          recoverProgressWithHybrid: async () => ({
            progress: recoveryRef.value,
            hybrid: { enabled: true, stored: { found: revisionRef.value > 0, revision: revisionRef.value } },
          }),
          resolveBusinessScope: async () => ({ businessScopeHash }),
          saveHybridContext: async (_token, sourceVersion, expectedRevision) => {
            revisionRef.value = expectedRevision + 1;
            return { saved: true, sourceVersion, revision: revisionRef.value, progress: recoveryRef.value };
          },
        },
      }),
      aiOptions,
    });

  // A) Default OFF: zero network calls, zero extra RPC scope lookups, immediate deterministic 14 sections
  {
    let scopeLookups = 0;
    const h = createPartialHandler({
      enabled: () => true,
      readCookie: async () => TOKEN,
      service: () => ({
        draft: {
          recoverProgress: async () => sendaRecovery('growth'),
          resolveBusinessScope: async () => {
            scopeLookups += 1;
            return { businessScopeHash: BIZ_A };
          },
        },
      }),
      aiOptions: { env: {}, budgetStore: null, enrichmentStore: null, fetcher: () => assert.fail('must not call network') },
    });
    const res = await h(jsonReq({ action: 'full_candidate', sourceVersion: 2, confirmed: confirmedSenda }));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'full_candidate_deterministic');
    assert.equal(body.aiUsed, false);
    assert.equal(body.enrichment.status, 'disabled');
    assert.equal(body.aiExecution.executionOutcome, 'commercial_ai_disabled_by_default');
    assert.equal(body.aiExecution.modelAssignedByPlan, false);
    assert.equal(body.sectionCount, 14);
    assert.equal(scopeLookups, 0, 'OFF by default must not add extra RPC overhead');
  }

  // B) Flag ON with local file guard (not distributed PG) -> BLOCKED cleanly
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-comm-block-'));
    const fileLedger = openSimulationLedger(path.join(dir, 'ledger.json'));
    t.after(() => {
      fileLedger.close();
      fs.rmSync(dir, { recursive: true, force: true });
    });
    const h = makeHandler({
      recoveryRef: { value: sendaRecovery('scale') },
      aiOptions: {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-key' },
        budgetStore: fileLedger,
        enrichmentStore: createInMemoryEnrichmentJobStore().store,
        fetcher: () => assert.fail('must not hit network without distributed PG store'),
      },
    });
    const res = await h(jsonReq({ action: 'enrichment_run', sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda }));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'disabled');
    assert.equal(body.reason, 'commercial_blocked_no_distributed_reservation');
  }

  // C) LATENCY PROOF: Even with a 2500ms slow provider, BOTH full_candidate AND save_context(includeFullCandidate:true)
  //    return deterministic 14 sections in < 200ms with 0 LLM calls and 0 abandoned promises!
  {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore();
    let providerCalls = 0;
    const h = makeHandler({
      recoveryRef: { value: sendaRecovery('growth') },
      aiOptions: {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-openai-key' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        fetcher: async () => {
          providerCalls += 1;
          await new Promise((r) => setTimeout(r, 2500));
          return new Response('should never be invoked during full_candidate/save_context', { status: 200 });
        },
      },
    });

    const t0 = Date.now();
    const res1 = await h(jsonReq({ action: 'full_candidate', sourceVersion: 2, confirmed: confirmedSenda }));
    const dt1 = Date.now() - t0;
    assert.equal(res1.status, 200);
    assert.ok(dt1 < 250, `full_candidate must never block on AI (took ${dt1}ms)`);
    const b1 = await res1.json();
    assert.equal(b1.status, 'full_candidate_deterministic');
    assert.equal(b1.sectionCount, 14);
    assert.equal(b1.enrichment.status, 'available');
    assert.equal(b1.enrichment.eligible, true);
    assert.equal(providerCalls, 0);

    const t1 = Date.now();
    const res2 = await h(jsonReq({ action: 'save_context', sourceVersion: 2, revision: 0, confirmed: confirmedSenda, includeFullCandidate: true }));
    const dt2 = Date.now() - t1;
    assert.equal(res2.status, 200);
    assert.ok(dt2 < 250, `save_context(includeFullCandidate:true) must never block on AI (took ${dt2}ms)`);
    const b2 = await res2.json();
    assert.equal(b2.saved, true);
    assert.equal(b2.revision, 1);
    assert.equal(b2.fullCandidate.status, 'full_candidate_deterministic');
    assert.equal(b2.fullCandidate.enrichment.status, 'available');
    assert.equal(b2.fullCandidate.enrichment.contextRevision, 1);
    assert.equal(providerCalls, 0);
  }

  // D) Decoupled enrichment_run + reload recovery + zero plan-to-model assignment + Neon alternative
  {
    const observedModels = [];
    for (const [planTier, bizScope] of [['growth', BIZ_A], ['scale', BIZ_B]]) {
      const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
      const simJobs = createInMemoryEnrichmentJobStore();
      let calls = 0;
      const h = makeHandler({
        recoveryRef: { value: sendaRecovery(planTier) },
        businessScopeHash: bizScope,
        aiOptions: {
          env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-openai-key' },
          budgetStore: simBudget.store,
          enrichmentStore: simJobs.store,
          fetcher: async (url, opts) => {
            calls += 1;
            assert.equal(url, 'https://api.openai.com/v1/chat/completions');
            observedModels.push(JSON.parse(opts.body).model);
            return new Response(
              JSON.stringify({ choices: [{ message: { content: solSenda.raw } }], usage: solSenda.telemetry.rawUsage }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          },
        },
      });

      // Step 1: Decoupled enrichment_run
      const runRes = await h(jsonReq({ action: 'enrichment_run', sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda }));
      assert.equal(runRes.status, 200);
      const runBody = await runRes.json();
      assert.equal(runBody.status, 'completed');
      assert.equal(runBody.applied, true);
      assert.equal(runBody.fullCandidate.status, 'full_candidate_ai_assisted');
      assert.equal(runBody.fullCandidate.aiUsed, true);
      assert.equal(runBody.fullCandidate.aiExecution.modelAssignedByPlan, false);
      assert.equal(runBody.fullCandidate.v041.generationMode, 'batched_ai_assisted');
      assert.equal(JSON.stringify(runBody).includes('syn-openai-key'), false);
      assert.equal(calls, 1);

      // Step 2: Reload recovery via full_candidate AND enrichment_status -> 0 new LLM calls!
      const reloadRes = await h(jsonReq({ action: 'full_candidate', sourceVersion: 2, confirmed: confirmedSenda }));
      const reloadBody = await reloadRes.json();
      assert.equal(reloadBody.aiUsed, true);
      assert.equal(reloadBody.enrichment.status, 'completed');
      assert.equal(reloadBody.enrichment.recovered, true);

      const stRes = await h(jsonReq({ action: 'enrichment_status', sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda }));
      const stBody = await stRes.json();
      assert.equal(stBody.status, 'completed');
      assert.equal(stBody.fullCandidate.aiUsed, true);
      assert.equal(calls, 1, 'reload and status checks MUST reuse durable result with 0 new LLM calls');
      assert.equal(simBudget.inspect().reservations[0].status, 'accepted');
    }
    assert.deepEqual(observedModels, ['gpt-6.2-sol', 'gpt-6.2-sol'], 'plan tier must NEVER change model');

    // Configurable alternative: Gemini 4 Neon via GROWTH_AI_MODEL=gemini-4-neon
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore();
    const hNeon = makeHandler({
      recoveryRef: { value: sendaRecovery('') },
      aiOptions: {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_MODEL: 'gemini-4-neon', GROWTH_AI_GEMINI_API_KEY: 'syn-g' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        fetcher: async (url, opts) => {
          assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent');
          assert.equal(JSON.parse(opts.body).generationConfig.thinkingConfig.thinkingLevel, 'LOW');
          return new Response(
            JSON.stringify({ candidates: [{ content: { parts: [{ text: neonSenda.raw }] } }], usageMetadata: neonSenda.telemetry.rawUsage }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        },
      },
    });
    const neonRes = await hNeon(jsonReq({ action: 'enrichment_run', sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda }));
    const neonBody = await neonRes.json();
    assert.equal(neonBody.status, 'completed');
    assert.equal(neonBody.fullCandidate.aiUsed, true);
    assert.equal(simBudget.inspect().reservations[0].model, 'gemini-4-neon');
  }

  // E) Concurrency deduplication: 6 parallel enrichment_run calls -> strictly 1 provider call!
  {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore({ simulateLockLatencyMs: 3 });
    let providerCalls = 0;
    const h = makeHandler({
      recoveryRef: { value: sendaRecovery('growth') },
      aiOptions: {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        fetcher: async () => {
          providerCalls += 1;
          await new Promise((r) => setTimeout(r, 35));
          return new Response(
            JSON.stringify({ choices: [{ message: { content: solSenda.raw } }], usage: solSenda.telemetry.rawUsage }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        },
      },
    });
    const responses = await Promise.all(
      Array.from({ length: 6 }, () => h(jsonReq({ action: 'enrichment_run', sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda })))
    );
    const bodies = await Promise.all(responses.map((r) => r.json()));
    assert.equal(providerCalls, 1, 'concurrent tabs/clicks MUST execute strictly 1 AI call');
    assert.equal(bodies.filter((b) => b.status === 'completed' && !b.deduplicated).length, 1);
    assert.equal(bodies.filter((b) => b.deduplicated === true).length, 5);
  }

  // F) Logical cancellation while in-flight + cross-tenant cancel denial
  {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore();
    let releaseProvider;
    let providerStarted;
    const startedPromise = new Promise((r) => { providerStarted = r; });
    const hBizA = makeHandler({
      recoveryRef: { value: sendaRecovery('growth') },
      businessScopeHash: BIZ_A,
      aiOptions: {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        fetcher: async () => {
          providerStarted();
          await new Promise((r) => { releaseProvider = r; });
          return new Response(
            JSON.stringify({ choices: [{ message: { content: solSenda.raw } }], usage: solSenda.telemetry.rawUsage }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        },
      },
    });
    const hBizB = makeHandler({
      recoveryRef: { value: sendaRecovery('growth') },
      businessScopeHash: BIZ_B,
      aiOptions: {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
      },
    });

    const inFlight = hBizA(jsonReq({ action: 'enrichment_run', sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda }));
    await startedPromise;
    const jobId = simJobs.inspect()[0].job_id;

    // Cross-tenant cancel attempt by Business B MUST fail
    const crossCancel = await (await hBizB(jsonReq({ action: 'enrichment_cancel', jobId }))).json();
    assert.equal(crossCancel.cancelled, false);
    assert.equal(crossCancel.status, 'not_found');

    // Authorized owner Business A cancels logically
    const ownCancel = await (await hBizA(jsonReq({ action: 'enrichment_cancel', jobId }))).json();
    assert.equal(ownCancel.cancelled, true);
    assert.equal(ownCancel.currentStatus, 'cancelled');

    // Late provider completion MUST be fenced and discarded
    releaseProvider();
    const runResult = await (await inFlight).json();
    assert.equal(runResult.applied, false);
    assert.equal(runResult.staleRejected, true);
    assert.equal(runResult.status, 'cancelled');

    // Reload MUST NOT serve cancelled payload
    const afterReload = await (await hBizA(jsonReq({ action: 'full_candidate', sourceVersion: 2, confirmed: confirmedSenda }))).json();
    assert.equal(afterReload.aiUsed, false);
    assert.equal(afterReload.enrichment.status, 'cancelled');
  }

  // G) Stale revision fencing: context revision OR Wizard draft version advances while AI is in-flight -> late result rejected as superseded!
  {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore();
    const recoveryRef = { value: sendaRecovery('growth', 2) };
    const revisionRef = { value: 0 };
    let releaseProvider;
    let providerStarted;
    const startedPromise = new Promise((r) => { providerStarted = r; });

    const h = makeHandler({
      recoveryRef,
      revisionRef,
      aiOptions: {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        fetcher: async () => {
          providerStarted();
          await new Promise((r) => { releaseProvider = r; });
          return new Response(
            JSON.stringify({ choices: [{ message: { content: solSenda.raw } }], usage: solSenda.telemetry.rawUsage }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        },
      },
    });

    const inFlight = h(jsonReq({ action: 'enrichment_run', sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda }));
    await startedPromise;
    // User edits context revision (0 -> 1) while AI is running
    revisionRef.value = 1;
    releaseProvider();

    const runResult = await (await inFlight).json();
    assert.equal(runResult.applied, false);
    assert.equal(runResult.staleRejected, true);
    assert.equal(runResult.status, 'superseded');
    assert.equal(simJobs.inspect()[0].status, 'superseded');
    assert.equal(simJobs.inspect()[0].result_payload, null);
  }
});

// 6. Strict non-delivery of guardrail-rejected responses + error recovery without blocking Wizard or auto-retrying paid calls
test('guardrail-rejected AI outputs NEVER reach client even when passing JSON Schema, and HTTP 500, timeout, cap exhaustion, and RPC outages recover cleanly with 0 retries', async () => {
  const neonCumbre = loadFixture('auto-mixed-enr-es__gemini-4-neon');
  const solCumbre = loadFixture('auto-mixed-enr-es__gpt-6-2-sol');

  // 1) Real Cumbre Neon (valid JSON Schema, contains `}{""}` + unconfirmed availability/hours) -> NEVER delivered!
  {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore();
    let calls = 0;
    const res = await runDecoupledDiagnosticEnrichment(
      cumbreRecovery('growth'),
      { sourceVersion: 3, contextRevision: 0, confirmed: confirmedCumbre },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_MODEL: 'gemini-4-neon', GROWTH_AI_GEMINI_API_KEY: 'syn-g' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        businessScopeHash: BIZ_A,
        fetcher: async () => {
          calls += 1;
          return new Response(
            JSON.stringify({ candidates: [{ content: { parts: [{ text: neonCumbre.raw }] } }], usageMetadata: neonCumbre.telemetry.rawUsage }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        },
      }
    );
    assert.equal(calls, 1);
    assert.equal(res.status, 'fallback');
    assert.equal(res.applied, false);
    assert.equal(res.fallbackUsed, true);
    assert.equal(res.fallbackReason, 'post_ai_response_guardrails');
    assert.equal(res.fullCandidate.aiUsed, false);
    assert.equal(res.fullCandidate.status, 'full_candidate_deterministic');
    assert.equal(JSON.stringify(res).includes('}{""}'), false, 'rejected AI artifact MUST NOT reach client');
    assert.equal(simBudget.inspect().reservations[0].status, 'rejected_billed');
    assert.equal(simJobs.inspect()[0].status, 'fallback');
    assert.equal(simJobs.inspect()[0].result_payload, null);

    // Reload MUST NOT serve the rejected AI payload
    const reload = await createFullDiagnosticCandidateWithAI(
      cumbreRecovery('growth'),
      { sourceVersion: 3, confirmed: confirmedCumbre },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_MODEL: 'gemini-4-neon', GROWTH_AI_GEMINI_API_KEY: 'syn-g' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        businessScopeHash: BIZ_A,
      }
    );
    assert.equal(reload.aiUsed, false);
    assert.equal(reload.enrichment.status, 'fallback');
  }

  // 2) Real Cumbre Sol (valid JSON Schema, contains S12 objection mismatch + meta-label) -> NEVER delivered!
  {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore();
    const res = await runDecoupledDiagnosticEnrichment(
      cumbreRecovery('growth'),
      { sourceVersion: 3, contextRevision: 0, confirmed: confirmedCumbre },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_MODEL: 'gpt-6.2-sol', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        businessScopeHash: BIZ_A,
        fetcher: async () =>
          new Response(
            JSON.stringify({ choices: [{ message: { content: solCumbre.raw } }], usage: solCumbre.telemetry.rawUsage }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          ),
      }
    );
    assert.equal(res.status, 'fallback');
    assert.equal(res.applied, false);
    assert.equal(res.fullCandidate.aiUsed, false);
    assert.equal(res.fullCandidate.aiExecution.executionOutcome, 'fallback_after_guardrail_rejection');
    assert.equal(simBudget.inspect().reservations[0].status, 'rejected_billed');
    assert.equal(simJobs.inspect()[0].result_payload, null);
  }

  // 3) Provider HTTP 500 -> honest fallback, strictly 1 attempt (0 retries), PG row at_risk
  {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore();
    let calls = 0;
    const res = await runDecoupledDiagnosticEnrichment(
      sendaRecovery('growth'),
      { sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-k' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        businessScopeHash: BIZ_A,
        fetcher: async () => {
          calls += 1;
          return new Response('Upstream error', { status: 500 });
        },
      }
    );
    assert.equal(calls, 1);
    assert.equal(res.status, 'fallback');
    assert.equal(res.fullCandidate.aiUsed, false);
    assert.equal(res.fullCandidate.sectionCount, 14);
    assert.equal(simBudget.inspect().reservations[0].status, 'at_risk');
  }

  // 4) Bounded timeout (25ms) -> failed_timeout + honest deterministic fallback, 1 attempt, PG row at_risk
  {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore();
    let calls = 0;
    const res = await runDecoupledDiagnosticEnrichment(
      sendaRecovery(''),
      { sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-k' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        businessScopeHash: BIZ_A,
        timeoutMs: 25,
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
      }
    );
    assert.equal(calls, 1);
    assert.equal(res.status, 'failed_timeout');
    assert.equal(res.fullCandidate.aiUsed, false);
    assert.equal(res.fullCandidate.sectionCount, 14);
    assert.equal(simBudget.inspect().reservations[0].status, 'at_risk');
  }

  // 5) Budget cap exhausted BEFORE send -> 0 network calls, honest fallback
  {
    const simBudget = createInMemoryTransactionalBudgetStore({
      commercialExecutionEnabled: true,
      capMicroUSD: 50_000,
      perBusinessCapMicroUSD: 50_000,
      perCallCapMicroUSD: 50_000,
    });
    const simJobs = createInMemoryEnrichmentJobStore();
    const res = await runDecoupledDiagnosticEnrichment(
      brumaRecovery('growth'),
      { sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        businessScopeHash: BIZ_A,
        fetcher: () => assert.fail('must NOT call network when cap is exhausted'),
      }
    );
    assert.equal(res.status, 'fallback');
    assert.equal(res.fullCandidate.aiUsed, false);
    assert.equal(res.fullCandidate.sectionCount, 14);
  }

  // 6) Broken PostgreSQL budget RPC AND broken enrichment claim RPC -> never crashes, 0 network calls!
  {
    const brokenBudget = createPostgresBudgetStore({
      rpc: async () => ({ data: null, error: { message: 'connection_refused' } }),
      commercialExecutionAllowed: true,
    });
    const simJobs = createInMemoryEnrichmentJobStore();
    const res1 = await runDecoupledDiagnosticEnrichment(
      sendaRecovery('growth'),
      { sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: brokenBudget,
        enrichmentStore: simJobs.store,
        businessScopeHash: BIZ_A,
        fetcher: () => assert.fail('must NOT call provider when budget RPC fails'),
      }
    );
    assert.equal(res1.status, 'fallback');
    assert.equal(res1.fullCandidate.aiUsed, false);

    const brokenJobs = createPostgresEnrichmentJobStore({
      rpc: async () => ({ data: null, error: { message: 'db_unavailable' } }),
    });
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const res2 = await runDecoupledDiagnosticEnrichment(
      sendaRecovery('growth'),
      { sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: simBudget.store,
        enrichmentStore: brokenJobs,
        businessScopeHash: BIZ_A,
        fetcher: () => assert.fail('must NOT call provider when enrichment claim RPC fails'),
      }
    );
    assert.equal(res2.status, 'fallback');
    assert.equal(res2.fallbackReason, 'enrichment_claim_unavailable');
  }

  // 7) Direct runDiagnosticWithAIFallback also enforces mandatory businessScopeHash in commercial mode
  {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const res = await runDiagnosticWithAIFallback({
      intake: intakeOf('uncataloged-acoustic-min-es'),
      caseId: 'senda_missing_scope',
      ledger: simBudget.store,
      executionContext: 'commercial',
      businessScopeHash: null,
      env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
      fetcher: () => assert.fail('must NOT call provider without businessScopeHash'),
    });
    assert.equal(res.meta.fallbackUsed, true);
    assert.equal(res.meta.fallbackReason, 'business_scope_required');
    assert.equal(res.meta.liveCallsAttempted, 0);
  }
});

// 7. Closure of ChatGPT's 6 P0 findings (P0-1 latency/timeout, P0-3 fail-closed + transactional DB revision fencing,
//    P0-4 lease expiration inside complete without prior status poll, P0-5 persisted preparation priorities, P0-6 real route PG store wiring)
test('P0-1..P0-6 closure: 95s/120s timeout envelope, strict fail-closed + transactional revision race, lease expiry in complete, persisted priorities, and triple-lock PG store HTTP wiring', async () => {
  const solSenda = loadFixture('uncataloged-acoustic-min-es__gpt-6-2-sol');
  const SESSION_HASH_A = '11'.repeat(32);

  // P0-1: Commercial timeout envelope matches real GPT Sol (34-64s) & Gemini Neon (36-62s) latencies under Fluid Compute maxDuration=120
  assert.equal(DEFAULT_COMMERCIAL_TIMEOUT_MS, 95_000);
  assert.equal(MIN_COMMERCIAL_TIMEOUT_MS, 5_000);
  assert.equal(MAX_COMMERCIAL_TIMEOUT_MS, 105_000);
  assert.equal(COMMERCIAL_ROUTE_MAX_DURATION_SECONDS, 120);
  assert.equal(resolveCommercialTimeoutMs({}), 95_000);
  assert.equal(resolveCommercialTimeoutMs({ GROWTH_AI_COMMERCIAL_TIMEOUT_MS: '75000' }), 75_000);
  assert.equal(resolveCommercialTimeoutMs({ GROWTH_AI_COMMERCIAL_TIMEOUT_MS: '1000' }), 5_000);
  assert.equal(resolveCommercialTimeoutMs({ GROWTH_AI_COMMERCIAL_TIMEOUT_MS: '999999' }), 105_000);
  const routeSrc = fs.readFileSync(
    path.join(REPO_ROOT, 'growth.10xteam.com', 'src', 'app', 'api', 'wizard', 'partial-preview', 'route.ts'),
    'utf8'
  );
  assert.match(routeSrc, /export const maxDuration\s*=\s*120\s*;/, 'route.ts MUST export maxDuration = 120');
  assert.match(routeSrc, /service\?\.aiBudgetStore/, 'route.ts MUST wire real aiBudgetStore from admissionService()');
  assert.match(routeSrc, /service\?\.aiEnrichmentStore/, 'route.ts MUST wire real aiEnrichmentStore from admissionService()');
  assert.match(routeSrc, /requireDbRevisionCheck:\s*true/, 'route.ts MUST enable transactional DB revision check');

  const serverSrc = fs.readFileSync(
    path.join(REPO_ROOT, 'growth.10xteam.com', 'src', 'lib', 'trial', 'commercial-admission.server.ts'),
    'utf8'
  );
  assert.match(serverSrc, /GROWTH_AI_COMMERCIAL_ENABLED==="true"&&[\s\S]*GROWTH_AI_PG_BUDGET_MIGRATION_CERTIFIED==="true"/);

  // P0-3 (a): Strict FAIL-CLOSED when recoverCurrentRevision throws OR is missing -> NEVER commits or returns AI output!
  for (const mode of ['missing', 'throws', 'invalid_shape']) {
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore();
    const res = await runDecoupledDiagnosticEnrichment(
      sendaRecovery('growth'),
      { sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        businessScopeHash: BIZ_A,
        recoverCurrentRevision:
          mode === 'missing'
            ? null
            : mode === 'throws'
              ? async () => {
                  throw new Error('transient_db_timeout');
                }
              : async () => ({ sourceVersion: null, contextRevision: -1 }),
        fetcher: async () =>
          new Response(
            JSON.stringify({ choices: [{ message: { content: solSenda.raw } }], usage: solSenda.telemetry.rawUsage }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          ),
      }
    );
    assert.equal(res.status, 'fallback', `mode=${mode} must fail closed to fallback`);
    assert.equal(res.applied, false);
    assert.equal(res.staleRejected, true);
    assert.equal(res.fallbackReason, 'revision_verification_unavailable');
    assert.equal(res.fullCandidate.aiUsed, false, `mode=${mode} MUST NOT expose unverified AI output`);
    assert.equal(simJobs.inspect()[0].status, 'fallback');
    assert.equal(simJobs.inspect()[0].result_payload, null, `mode=${mode} MUST NOT persist unverified AI payload`);
  }

  // P0-3 (b): Transactional DB revision check catches race AFTER recoverCurrentRevision() returns stale (2,0)
  //           while DB has already moved to (2,1) before complete() executes!
  {
    let liveDbRev = { sourceVersion: 2, contextRevision: 0, businessScopeHash: BIZ_A };
    const simBudget = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobs = createInMemoryEnrichmentJobStore({
      getLiveRevision: async () => liveDbRev,
    });
    const res = await runDecoupledDiagnosticEnrichment(
      sendaRecovery('growth'),
      { sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda },
      {
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: simBudget.store,
        enrichmentStore: simJobs.store,
        businessScopeHash: BIZ_A,
        sessionHash: SESSION_HASH_A,
        requireDbRevisionCheck: true,
        recoverCurrentRevision: async () => {
          const snapshot = { sourceVersion: 2, contextRevision: 0 };
          liveDbRev = { sourceVersion: 2, contextRevision: 1, businessScopeHash: BIZ_A };
          return snapshot;
        },
        fetcher: async () =>
          new Response(
            JSON.stringify({ choices: [{ message: { content: solSenda.raw } }], usage: solSenda.telemetry.rawUsage }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          ),
      }
    );
    assert.equal(res.status, 'superseded');
    assert.equal(res.applied, false);
    assert.equal(res.staleRejected, true);
    assert.equal(res.fullCandidate, undefined);
    assert.equal(simJobs.inspect()[0].status, 'superseded');
    assert.equal(simJobs.inspect()[0].result_payload, null);
  }

  // P0-4: Lease expiration enforced directly INSIDE `complete` even when `status` was NEVER polled!
  {
    let fakeNow = 1_765_800_000_000;
    const simJobs = createInMemoryEnrichmentJobStore({ now: () => fakeNow });
    const fp = 'd'.repeat(64);
    const jobId = buildProviderIndependentJobId({ businessScopeHash: BIZ_A, sourceVersion: 2, contextRevision: 0, inputFingerprint: fp });
    const claimed = await simJobs.store.claim({
      businessScopeHash: BIZ_A,
      jobId,
      sourceVersion: 2,
      contextRevision: 0,
      inputFingerprint: fp,
      locale: 'es',
      leaseSeconds: 60,
    });
    assert.equal(claimed.status, 'claimed');
    fakeNow += 61_000;
    const lateComplete = await simJobs.store.complete({
      businessScopeHash: BIZ_A,
      jobId,
      claimToken: claimed.claimToken,
      currentSourceVersion: 2,
      currentContextRevision: 0,
      outcome: 'completed',
      resultPayload: { aiUsed: true, sections: [] },
    });
    assert.equal(lateComplete.status, 'stale_rejected');
    assert.equal(lateComplete.reason, 'lease_expired');
    assert.equal(lateComplete.finalStatus, 'failed_timeout');
    assert.equal(lateComplete.applied, false);
    assert.equal(simJobs.inspect()[0].status, 'failed_timeout');
    assert.equal(simJobs.inspect()[0].result_payload, null);
  }

  // P0-4 (b): Lock-wait lease expiration: `complete` starts BEFORE lease expires, blocks behind another
  //           transaction holding the per-business lock, clock passes expiry while waiting, and post-lock
  //           clock check rejects the commit cleanly!
  {
    let fakeNow = 1_765_800_100_000;
    const simJobs = createInMemoryEnrichmentJobStore({
      now: () => fakeNow,
      simulateLockLatencyMs: 35,
    });
    const fp = 'e'.repeat(64);
    const jobId = buildProviderIndependentJobId({ businessScopeHash: BIZ_B, sourceVersion: 2, contextRevision: 0, inputFingerprint: fp });
    const claimed = await simJobs.store.claim({
      businessScopeHash: BIZ_B,
      jobId,
      sourceVersion: 2,
      contextRevision: 0,
      inputFingerprint: fp,
      locale: 'es',
      leaseSeconds: 2,
    });
    assert.equal(claimed.status, 'claimed');
    // Start a contending operation on the SAME business lock (holds lock for 35ms),
    // and start `complete` BEFORE lease expires (fakeNow + 500ms < lease 2000ms).
    fakeNow += 500;
    const lockHolder = simJobs.store.cancel({ businessScopeHash: BIZ_B, jobId: 'ai_diag:unrelated_other_job' });
    const waitingComplete = simJobs.store.complete({
      businessScopeHash: BIZ_B,
      jobId,
      claimToken: claimed.claimToken,
      currentSourceVersion: 2,
      currentContextRevision: 0,
      outcome: 'completed',
      resultPayload: { aiUsed: true, stale: 'lock_wait_before_expiry' },
    });
    // While `waitingComplete` is queued behind `lockHolder`, real time advances PAST the 2s lease!
    await new Promise((r) => setTimeout(r, 15));
    fakeNow += 2_000;
    await lockHolder;
    const resWait = await waitingComplete;
    assert.equal(resWait.status, 'stale_rejected');
    assert.equal(resWait.reason, 'lease_expired');
    assert.equal(resWait.finalStatus, 'failed_timeout');
    assert.equal(resWait.applied, false);
    assert.equal(simJobs.inspect()[0].status, 'failed_timeout');
    assert.equal(simJobs.inspect()[0].result_payload, null);
  }

  // P0-5: Persisted commercial preparation priorities over HTTP (`save_preparation_priorities` + reload bootstrap + CAS + forged key rejection)
  {
    const sql08 = fs.readFileSync(path.join(REPO_ROOT, 'qa', 'growth-admission-ci', '08-preparation-priorities.candidate.sql'), 'utf8');
    assert.ok(sql08.includes('CREATE TABLE growth_admission_private.preparation_priorities'));
    assert.ok(sql08.includes('CREATE FUNCTION public.growth_admission_preparation_priorities'));

    let storedPriorities = null;
    const h = createPartialHandler({
      enabled: () => true,
      readCookie: async () => TOKEN,
      service: () => ({
        draft: {
          hybridPersistenceEnabled: true,
          preparationPrioritiesEnabled: true,
          recoverProgress: async () => sendaRecovery('growth'),
          recoverProgressWithHybrid: async () => ({
            progress: sendaRecovery('growth'),
            hybrid: {
              enabled: true,
              stored: { found: true, revision: 1 },
              prioritiesPersistenceAvailable: true,
              preparationPriorities: storedPriorities
                ? { found: true, ...storedPriorities, stale: false, executionAllowed: false, ghlProvisioned: false }
                : { found: false, priorityRevision: 0, executionAllowed: false, ghlProvisioned: false },
            },
          }),
          savePreparationPriorities: async (_token, srcVer, ctxRev, expectedRev, payload) => {
            const curRev = storedPriorities?.priorityRevision ?? 0;
            if (expectedRev !== curRev) throw Object.assign(new Error('session_conflict'), { status: 409 });
            storedPriorities = {
              sourceVersion: srcVer,
              contextRevision: ctxRev,
              priorityRevision: curRev + 1,
              ...payload,
            };
            return {
              saved: true,
              sourceVersion: srcVer,
              contextRevision: ctxRev,
              priorityRevision: storedPriorities.priorityRevision,
              executionAllowed: false,
              ghlProvisioned: false,
            };
          },
        },
      }),
    });

    const saveRes = await h(
      jsonReq({
        action: 'save_preparation_priorities',
        sourceVersion: 2,
        selectionRevision: 1,
        expectedPriorityRevision: 0,
        confirmed: confirmedSenda,
        selectedKeys: ['pilot_referral_partners', 'pilot_quotes_followup'],
        requestedPlan: 'growth',
        deferredModules: ['whatsapp'],
      })
    );
    assert.equal(saveRes.status, 200);
    const saveBody = await saveRes.json();
    assert.equal(saveBody.saved, true);
    assert.equal(saveBody.priorityRevision, 1);
    assert.equal(saveBody.executionAllowed, false);
    assert.equal(saveBody.activationAllowed, false);
    assert.equal(saveBody.trialStarted, false);
    assert.equal(saveBody.ghlProvisioned, false);
    assert.deepEqual(saveBody.persistedPriorities.selectedKeys, ['pilot_referral_partners', 'pilot_quotes_followup']);
    assert.deepEqual(saveBody.persistedPriorities.deferredModules, ['whatsapp']);

    const fieldsRes = await h(jsonReq({ action: 'fields' }));
    assert.equal(fieldsRes.status, 200);
    const fieldsBody = await fieldsRes.json();
    assert.equal(fieldsBody.prioritiesPersistenceStatus, 'server_persisted_candidate');
    assert.equal(fieldsBody.persistedPriorities.priorityRevision, 1);
    assert.deepEqual(fieldsBody.persistedPriorities.selectedKeys, ['pilot_referral_partners', 'pilot_quotes_followup']);

    const staleRes = await h(
      jsonReq({
        action: 'save_preparation_priorities',
        sourceVersion: 2,
        selectionRevision: 1,
        expectedPriorityRevision: 0,
        confirmed: confirmedSenda,
        selectedKeys: ['pilot_quotes_followup'],
        requestedPlan: 'growth',
        deferredModules: [],
      })
    );
    assert.equal(staleRes.status, 409);

    const forgedRes = await h(
      jsonReq({
        action: 'save_preparation_priorities',
        sourceVersion: 2,
        selectionRevision: 1,
        expectedPriorityRevision: 1,
        confirmed: confirmedSenda,
        selectedKeys: ['pilot_fleet_sales'],
        requestedPlan: 'growth',
        deferredModules: [],
      })
    );
    assert.equal(forgedRes.status, 400);
  }

  // P0-6: Real HTTP route wiring with `aiBudgetStore` & `aiEnrichmentStore` attached to `service()`:
  //       (a) Commercial AI OFF by default -> ZERO DB RPC calls to scope/budget/enrichment stores!
  //       (b) Commercial AI ON + certified flag -> runs end-to-end with real stores, transactional revision check & budget settlement!
  {
    let scopeCalls = 0;
    let budgetRpcCalls = 0;
    let enrichRpcCalls = 0;
    const simBudgetOff = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: false, capMicroUSD: 1_500_000 });
    const simJobsOff = createInMemoryEnrichmentJobStore();

    const hOff = createPartialHandler({
      enabled: () => true,
      readCookie: async () => TOKEN,
      service: () => ({
        draft: {
          recoverProgress: async () => sendaRecovery('growth'),
          resolveBusinessScope: async () => {
            scopeCalls += 1;
            return { businessScopeHash: BIZ_A, sessionHash: SESSION_HASH_A };
          },
        },
        aiBudgetStore: createPostgresBudgetStore({
          rpc: async (n, a) => {
            budgetRpcCalls += 1;
            return simBudgetOff.rpc(n, a);
          },
          commercialExecutionAllowed: false,
        }),
        aiEnrichmentStore: createPostgresEnrichmentJobStore({
          rpc: async (n, a) => {
            enrichRpcCalls += 1;
            return simJobsOff.rpc(n, a);
          },
        }),
      }),
      aiOptions: ({ service }) => ({
        env: {},
        budgetStore: service.aiBudgetStore,
        enrichmentStore: service.aiEnrichmentStore,
        requireDbRevisionCheck: true,
        fetcher: () => assert.fail('must NOT hit network when OFF'),
      }),
    });

    const offRes = await hOff(jsonReq({ action: 'full_candidate', sourceVersion: 2, confirmed: confirmedSenda }));
    assert.equal(offRes.status, 200);
    const offBody = await offRes.json();
    assert.equal(offBody.enrichment.status, 'disabled');
    assert.equal(scopeCalls, 0, 'P0-6: OFF by default must make ZERO resolveBusinessScope calls');
    assert.equal(budgetRpcCalls, 0, 'P0-6: OFF by default must make ZERO budget RPC calls');
    assert.equal(enrichRpcCalls, 0, 'P0-6: OFF by default must make ZERO enrichment RPC calls');

    const simBudgetOn = createInMemoryTransactionalBudgetStore({ commercialExecutionEnabled: true, capMicroUSD: 1_500_000 });
    const simJobsOn = createInMemoryEnrichmentJobStore({
      getLiveRevision: async (sessHash) => {
        assert.equal(sessHash, SESSION_HASH_A);
        return { sourceVersion: 2, contextRevision: 0, businessScopeHash: BIZ_A };
      },
    });
    const hOn = createPartialHandler({
      enabled: () => true,
      readCookie: async () => TOKEN,
      service: () => ({
        draft: {
          recoverProgress: async () => sendaRecovery('growth'),
          resolveBusinessScope: async () => ({ businessScopeHash: BIZ_A, sessionHash: SESSION_HASH_A }),
        },
        aiBudgetStore: simBudgetOn.store,
        aiEnrichmentStore: simJobsOn.store,
      }),
      aiOptions: ({ service }) => ({
        env: { GROWTH_AI_COMMERCIAL_ENABLED: 'true', GROWTH_AI_OPENAI_API_KEY: 'syn-o' },
        budgetStore: service.aiBudgetStore,
        enrichmentStore: service.aiEnrichmentStore,
        requireDbRevisionCheck: true,
        fetcher: async () =>
          new Response(
            JSON.stringify({ choices: [{ message: { content: solSenda.raw } }], usage: solSenda.telemetry.rawUsage }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          ),
      }),
    });

    const onRun = await hOn(jsonReq({ action: 'enrichment_run', sourceVersion: 2, contextRevision: 0, confirmed: confirmedSenda }));
    assert.equal(onRun.status, 200);
    const onBody = await onRun.json();
    assert.equal(onBody.status, 'completed');
    assert.equal(onBody.applied, true);
    assert.equal(onBody.fullCandidate.aiUsed, true);
    assert.equal(simBudgetOn.inspect().reservations.length, 1);
    assert.equal(simBudgetOn.inspect().reservations[0].status, 'accepted');
    assert.equal(simJobsOn.inspect()[0].status, 'completed');
  }
});
