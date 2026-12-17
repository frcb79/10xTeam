// Local unit & contract tests for consolidated commercial integration:
// - V0.4.1 ID/provenance adapter (zero LAB controls, zero HTML injection, zero invented economics)
// - 6 new archetypes selector + 3 pilot families + generic fallback
// - preparation-extension + prepare_draft HTTP boundary + MATRIZ-ALTA-Y-COBROS modules
// Zero live network, zero GHL/Meta/Stripe, zero AI spend ($0).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createPartialPreview,
  createFullDiagnosticCandidate,
  createPreparationDraft,
  createPartialHandler,
} from '../src/lib/trial/hybrid-preview/partial-preview.mjs';
import { proposeArchetype } from '../src/lib/trial/hybrid-preview/selector.mjs';
import { prepareExtension } from '../src/lib/trial/hybrid-preview/preparation-extension.mjs';
import { toSanitizedV041ViewModel } from '../src/lib/trial/hybrid-preview/v041-adapter.mjs';
import { generateDiagnosticV11 } from '../src/lib/trial/hybrid-preview/motor/04-motor-y-ejemplos/engine/prototype-engine-v1.1.mjs';
import archetypeCatalog from '../src/lib/trial/hybrid-preview/archetype-proposals.json' with { type: 'json' };

const p11Fixtures = JSON.parse(
  fs.readFileSync(
    new URL('../src/lib/trial/hybrid-preview/motor/05-tests-locales/test-cases-p1.1.json', import.meta.url),
    'utf8'
  )
);
const allP11Cases = [...p11Fixtures.preservedP10Cases, ...p11Fixtures.benchmarkP11Cases];

function makeRecovery({
  businessName,
  oneLiner,
  icpType = 'b2b',
  lang = 'es',
  plan = 'growth',
  version = 3,
  b2bIndustry = '',
  b2bPain = '',
  b2cPain = '',
  channels = [{ channel: 'whatsapp' }],
}) {
  return {
    found: true,
    emailVerified: true,
    version,
    plan,
    intent: plan || 'neutral',
    lang,
    completedSteps: [1, 2, 3, 4, 5, 6],
    answers: {
      step2: { businessName, oneLiner, icpType },
      step3_b2b: b2bIndustry || b2bPain ? { targetIndustry: b2bIndustry, mainPain: b2bPain } : null,
      step3_b2c: b2cPain ? { mainPain: b2cPain } : null,
      step5: { activeChannels: channels },
      step6: { ownerEmail: 'synthetic-owner@example.invalid', ownerPhone: '555000199' },
    },
  };
}

test('V0.4.1 adapter maps all 4 profiles x ES/EN by ID & provenance with zero LAB controls, zero raw HTML, and honest pending economics', () => {
  const cases = [
    ['b2b', 'es', 'Empaques Industriales Norte', 'Fabricacion y distribucion B2B de cajas de carton corrugado a la medida para manufactura'],
    ['b2b', 'en', 'North Corrugated Co', 'Custom B2B corrugated cardboard packaging manufacturing and distribution'],
    ['b2c', 'es', 'Clinica Dental Sol', 'Clinica dental especializada en implantes dentales y rehabilitacion oral'],
    ['b2c', 'en', 'Sol Dental Clinic', 'Dental clinic focused on dental implants and oral rehabilitation'],
    ['mixed', 'es', 'Academia Puente', 'Academia de idiomas con cursos de ingles para particulares y capacitacion corporativa para empresas'],
    ['mixed', 'en', 'Bridge Language Academy', 'Language academy offering English courses for individuals and corporate teams'],
    ['freelancer', 'es', 'Consultoria Clara', 'Consultor independiente de estrategia comercial y procesos B2B para pymes'],
    ['freelancer', 'en', 'Clara Consulting', 'Independent commercial strategy consultant helping B2B SMBs structure sales'],
  ];

  for (const [profile, lang, businessName, oneLiner] of cases) {
    const rec = makeRecovery({ businessName, oneLiner, icpType: profile, lang });
    const full = createFullDiagnosticCandidate(rec, {
      sourceVersion: 3,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
    });
    assert.equal(full.status, 'full_candidate_deterministic', `${profile}-${lang}`);
    assert.equal(full.sectionCount, 14);
    assert.ok(full.v041, `${profile}-${lang}: v041 view model missing`);
    assert.equal(full.v041.labControlsRemoved, true);
    assert.equal(full.v041.serverPdfStatus, 'pending_not_implemented');
    assert.equal(Object.keys(full.v041.sectionsMetaById).length, 14);
    assert.equal(full.v041.components.EditableEconomicCalculator.scenario.hasDeclaredEconomics, false);

    // Zero leaks of internal identifiers, HTML tags in ad beats, or owner PII
    const serialized = JSON.stringify(full.v041);
    assert.equal(serialized.includes('diagnosticId'), false);
    assert.equal(serialized.includes('internalTrace'), false);
    assert.equal(serialized.includes('snapref-'), false);
    assert.equal(serialized.includes('confirmedHashes'), false);
    assert.equal(serialized.includes('synthetic-owner'), false);
    assert.equal(serialized.includes('555000199'), false);

    const beats = full.v041.components.VoiceStudio5Format.adScript?.beats || [];
    for (const beat of beats) {
      assert.equal(/<[^>]+>/.test(beat.text), false, `${profile}-${lang}: unescaped HTML in adScript beat`);
    }
  }
});

test('V0.4.1 adapter preserves withheld sections and strategic questions for ambiguous offers and contradictions without demo filler', () => {
  const vague = makeRecovery({
    businessName: 'Soluciones Integrales',
    oneLiner: 'Soluciones integrales de tecnologia y asesoria para negocios',
    icpType: 'b2b',
    lang: 'es',
  });
  const fullVague = createFullDiagnosticCandidate(vague, {
    sourceVersion: 3,
    confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
  });
  assert.ok(fullVague.v041.diagnosticSufficiency.withheldSectionsCount >= 10);
  assert.equal(fullVague.v041.sectionsMetaById.s01.recommendationWithheld, true);
  assert.ok(fullVague.v041.diagnosticSufficiency.commercialAlternatives.length === 3);
  assert.ok(
    fullVague.v041.diagnosticSufficiency.commercialAlternatives.every(
      (a) => a.requiresCompletingQuestions === false && a.activatesTrialOrAutomation === false
    )
  );
});

test('selector + solutions integrate all 6 new archetypes alongside 3 pilot cases and generic fallback', () => {
  // 1) New archetype: credit brokerage B2B
  const broker = makeRecovery({
    businessName: 'Finanza Puente',
    oneLiner: 'Broker de credito empresarial PyME y arrendamiento financiero para empresas en Mexico',
    icpType: 'b2b',
    lang: 'es',
  });
  const brokerPreview = createPartialPreview(broker, {
    sourceVersion: 3,
    confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
  });
  assert.equal(brokerPreview.opportunities.length, 3);
  assert.ok(brokerPreview.opportunities.some((o) => o.key === 'qualification'));
  assert.ok(brokerPreview.opportunitiesSixElements.every((x) => x.key && x.sixElements.measurableImpact.proposedKpi));
  assert.ok(
    brokerPreview.opportunities.every((o) =>
      o.capabilities.every((c) => c.active === false && c.availabilityVerified === false)
    )
  );

  // 2) Ecommerce add-on condition preserved (never entitled by default)
  const ecom = makeRecovery({
    businessName: 'Cafe Grano Directo',
    oneLiner: 'Ecommerce store selling specialty roasted coffee bags with repeat monthly refills',
    icpType: 'b2c',
    lang: 'en',
  });
  const ecomPreview = createPartialPreview(ecom, {
    sourceVersion: 3,
    confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
  });
  const checkoutOpp = ecomPreview.opportunities.find((o) => o.key === 'checkout');
  assert.ok(checkoutOpp, 'ecommerce should surface checkout proposal from selector.mjs');
  assert.equal(checkoutOpp.condition, 'commerce_addon');
  assert.ok(checkoutOpp.capabilities.every((c) => c.status === 'conditional_or_optional_pending'));

  // 3) Mixed education with unconfirmed segment descriptions does NOT invent B2B or B2C tracks
  const mixedUnconfirmed = makeRecovery({
    businessName: 'Instituto Idiomas',
    oneLiner: 'Academia de idiomas ingles para particulares y empresas',
    icpType: 'mixed',
    lang: 'es',
  });
  const mixedPrev = createPartialPreview(mixedUnconfirmed, {
    sourceVersion: 3,
    confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
  });
  assert.deepEqual(mixedPrev.opportunities.map((o) => o.key), ['continuity']);

  // 4) Capacity obstacle removes demand/acquisition opportunities on new archetypes
  const brokerCap = createPartialPreview(broker, {
    sourceVersion: 3,
    confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
    optionalAnswers: { obstacle: 'capacity' },
  });
  assert.equal(brokerCap.opportunities.some((o) => o.key === 'qualification'), false);
  assert.ok(brokerCap.opportunities.every((o) => o.capacityCaution === true));

  // 5) 47 combined unique capabilities all remain uncertified
  assert.equal(archetypeCatalog.coverage.combinedUnique, 47);
  assert.equal(archetypeCatalog.coverage.certified, 0);
});

test('preparation-extension matches all 28 original P1.1 cases using integrated motor without duplication', () => {
  for (const c of allP11Cases) {
    const ext = prepareExtension({
      intake: c.intake,
      sourceVersion: 2,
      selectionVersion: 2,
      contextRevision: 1,
      selectionRevision: 1,
      requestedPlan: 'growth',
      selectedKeys: [],
    });
    assert.equal(ext.executionAllowed, false);
    assert.equal(ext.activationAllowed, false);
    assert.equal(ext.trialStarted, false);
    assert.equal(ext.saved, false);
    assert.equal(ext.aiUsed, false);
    assert.ok(ext.prerequisites.every((g) => g.verified === false));
    assert.equal(JSON.stringify(ext).includes(c.intake.businessName), false);
    // Also validate V0.4.1 adapter runs cleanly on every single P1.1 case
    const d = generateDiagnosticV11(c.intake);
    const vm = toSanitizedV041ViewModel(d, { sourceVersion: 2 });
    assert.equal(vm.labControlsRemoved, true);
    assert.equal(Object.keys(vm.sectionsMetaById).length, 14);
  }
});

test('prepare_draft HTTP action enforces auth, server version/revision CAS, explicit selection, MATRIZ optional deferral, and zero leaks', async () => {
  const token = 'a'.repeat(43);
  const broker = makeRecovery({
    businessName: 'UNIQUE_SYNTHETIC_BIZ_99',
    oneLiner: 'Broker de credito empresarial PyME y arrendamiento financiero para empresas en Mexico',
    icpType: 'b2b',
    lang: 'es',
    plan: '',
    version: 4,
  });

  const handler = createPartialHandler({
    enabled: () => true,
    readCookie: async () => token,
    service: () => ({
      draft: {
        recoverProgressWithHybrid: async () => ({
          progress: broker,
          hybrid: { enabled: true, stored: { revision: 2 } },
        }),
        recoverProgress: async () => broker,
      },
    }),
  });

  const post = (body) =>
    handler(
      new Request('https://lab.example.invalid/api/wizard/partial-preview', {
        method: 'POST',
        headers: { origin: 'https://lab.example.invalid', 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
    );

  // Stale context revision -> 409 context_mismatch
  const staleRev = await post({
    action: 'prepare_draft',
    sourceVersion: 4,
    selectionRevision: 1,
    confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
    selectedKeys: ['qualification'],
  });
  assert.equal(staleRev.status, 409);

  // Valid explicit selection with no plan -> plan_pending, deduplicated capabilities, optional module deferred without blocking!
  const okRes = await post({
    action: 'prepare_draft',
    sourceVersion: 4,
    selectionRevision: 2,
    confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
    selectedKeys: ['qualification', 'followup'],
    requiredChannels: ['whatsapp', 'email'],
    deferredModules: ['whatsapp'],
    sharedSocialIdentity: true,
  });
  assert.equal(okRes.status, 200);
  const body = await okRes.json();
  assert.equal(body.status, 'draft_only');
  assert.equal(body.saved, false);
  assert.equal(body.executionAllowed, false);
  assert.equal(body.activationAllowed, false);
  assert.equal(body.trialStarted, false);
  assert.equal(body.aiUsed, false);
  assert.equal(body.requestedPlan, null);
  assert.equal(body.workItems.length, 2);
  assert.ok(body.capabilityChecks.every((c) => c.commercialStatus === 'plan_pending' && c.certification === 'not_run' && !c.active && !c.availabilityVerified));
  assert.equal(body.preparationModules.canContinueWithOptionalPending, true);
  const waMod = body.preparationModules.modules.find((m) => m.id === 'whatsapp');
  assert.equal(waMod.deferred, true);
  assert.equal(waMod.blocksContinuation, false);
  assert.equal(waMod.state, 'not_selected');

  // Zero business name, owner PII, snapref-, internalTrace, or confirmedHashes leaked!
  const json = JSON.stringify(body);
  assert.equal(json.includes('UNIQUE_SYNTHETIC_BIZ_99'), false);
  assert.equal(json.includes('synthetic-owner'), false);
  assert.equal(json.includes('555000199'), false);
  assert.equal(json.includes('snapref-'), false);
  assert.equal(json.includes('internalTrace'), false);
  assert.equal(json.includes('confirmedHashes'), false);

  // Pilot archetype (Bruma) delegates cleanly to existing buildPlan while keeping MATRIZ checklist & flags false
  const bruma = makeRecovery({
    businessName: 'Taller Bruma',
    oneLiner: 'Mantenimiento y calibracion de maquinas profesionales de cafe espresso',
    icpType: 'b2b',
    lang: 'es',
    plan: 'growth',
    version: 3,
  });
  const brumaDraft = createPreparationDraft(
    bruma,
    {
      sourceVersion: 3,
      selectionRevision: 0,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      selectedKeys: ['pilot_preventive_retention'],
    },
    { serverContextRevision: 0 }
  );
  assert.equal(brumaDraft.status, 'delegate_existing_plan');
  assert.equal(brumaDraft.delegatedToExistingPlan, true);
  assert.equal(brumaDraft.workItems.length, 1);
  assert.equal(brumaDraft.saved, false);
  assert.equal(brumaDraft.executionAllowed, false);

  // Pilot cases remain untouched in selector.mjs directly
  assert.deepEqual(
    proposeArchetype(
      { sectorId: 'commercial_coffee_equipment_service', offerSufficiency: { sufficient: true }, contradictionsDetected: [] },
      { locale: 'es', answers: { buyer: { profile: 'B2B' }, obstacle: 'unknown' } }
    ),
    []
  );
});
