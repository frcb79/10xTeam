// Local unit & contract verification for the integrated hybrid-preview layer (S3 candidate).
// Zero network, external DB, Supabase, GHL or AI provider calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  createPartialPreview,
  createFullDiagnosticCandidate,
  createPartialHandler,
  confirmationFields,
} from '../src/lib/trial/hybrid-preview/partial-preview.mjs';
import {
  buildHybridScopeId,
  buildScopedFieldDigests,
  reconcileHybridContext,
  scopedFieldDigest,
  toPublicReconciledContext,
} from '../src/lib/trial/hybrid-preview/hybrid-context.mjs';
import { createAdmissionDraft } from '../src/lib/trial/commercial-admission-draft.mjs';
import {
  createAdmissionHandler,
  progressLabEnabled,
} from '../src/lib/trial/commercial-progress-http.mjs';
import { createProgressClient } from '../src/lib/trial/commercial-progress-client.mjs';

const TEST_HMAC_KEY = randomBytes(32).toString('hex');
const TEST_HMAC_KEY_ROTATED = randomBytes(32).toString('hex');
const SCOPE_A = buildHybridScopeId({
  leadId: '00000000-0000-4000-8000-000000000001',
  plan: 'growth',
  intent: 'growth',
});
const SCOPE_B = buildHybridScopeId({
  leadId: '00000000-0000-4000-8000-000000000002',
  plan: 'growth',
  intent: 'growth',
});

const brumaEs = {
  found: true,
  emailVerified: true,
  version: 2,
  lang: 'es',
  completedSteps: [1, 2],
  answers: {
    step2: {
      businessName: 'Taller Bruma',
      oneLiner: 'Mantenimiento y calibración de máquinas profesionales de café espresso',
      icpType: 'b2b',
    },
    step3_b2b: { targetIndustry: 'Cafeterías', mainPain: 'Evitar paros de servicio' },
    step5: { activeChannels: [{ channel: 'whatsapp' }] },
    step6: { ownerEmail: 'synthetic-a@example.invalid', ownerPhone: '555000001' },
  },
};

const cumbreMixedEs = {
  ...structuredClone(brumaEs),
  answers: {
    ...structuredClone(brumaEs.answers),
    step2: {
      businessName: 'Cumbre Flotillas',
      oneLiner: 'Agencia automotriz venta de vehículos a particulares y flotillas empresariales y posventa',
      icpType: 'mixed',
    },
  },
};

const sendaEs = {
  ...structuredClone(brumaEs),
  answers: {
    ...structuredClone(brumaEs.answers),
    step2: {
      businessName: 'Taller Acústico Senda',
      oneLiner: 'Fabricación e instalación de paneles acústicos artesanales de madera para estudios de grabación y restaurantes',
      icpType: 'b2b',
    },
  },
};

const req = (body, origin = 'https://lab.example.invalid', path = '/api/wizard/partial-preview') =>
  new Request(`https://lab.example.invalid${path}`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const hybridEnabled = (env) =>
  progressLabEnabled(env) && env.GROWTH_HYBRID_OFFLINE_LAB_ENABLED === 'true';

test('hybrid endpoint flag fails closed by default even when admission LAB is enabled', () => {
  const labBase = {
    VERCEL: '1',
    VERCEL_ENV: 'preview',
    GROWTH_ADMISSION_LAB_ENABLED: 'true',
    GROWTH_ADMISSION_LAB_INGRESS_CERTIFIED: 'true',
    GROWTH_ADMISSION_LAB_EMAILS: 'fixture@example.invalid',
    NEXT_PUBLIC_SUPABASE_URL: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co',
    GROWTH_ADMISSION_LAB_SUPABASE_URL: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co',
  };
  assert.equal(progressLabEnabled(labBase), true);
  assert.equal(hybridEnabled(labBase), false);
  assert.equal(hybridEnabled({ ...labBase, GROWTH_HYBRID_OFFLINE_LAB_ENABLED: 'false' }), false);
  assert.equal(hybridEnabled({ ...labBase, GROWTH_HYBRID_OFFLINE_LAB_ENABLED: 'true' }), true);
  assert.equal(
    hybridEnabled({ ...labBase, VERCEL_ENV: 'production', GROWTH_HYBRID_OFFLINE_LAB_ENABLED: 'true' }),
    false
  );
  assert.equal(
    hybridEnabled({
      ...labBase,
      NEXT_PUBLIC_SUPABASE_URL: 'https://rasnxpsmzmdyradclxtb.supabase.co',
      GROWTH_ADMISSION_LAB_SUPABASE_URL: 'https://rasnxpsmzmdyradclxtb.supabase.co',
      GROWTH_HYBRID_OFFLINE_LAB_ENABLED: 'true',
    }),
    false
  );
});

test('missing draft honors validated fallback locale without inventing business, while saved draft enforces server lang', () => {
  const missingEn = createPartialPreview(
    { found: false, emailVerified: true, version: 0 },
    { sourceVersion: 0, confirmed: [], locale: 'en' }
  );
  assert.equal(missingEn.status, 'needs_minimum');
  assert.equal(missingEn.saved, false);
  assert.match(missingEn.orientation, /confirm your offer/i);
  assert.ok(missingEn.questions.every((q) => !q.prompt.includes('¿')));

  const savedEsSpoofEn = createPartialPreview(brumaEs, {
    sourceVersion: 2,
    confirmed: ['step2.businessName', 'step2.oneLiner'],
    locale: 'en',
  });
  assert.equal(savedEsSpoofEn.status, 'partial_preview');
  assert.ok(savedEsSpoofEn.opportunities.some((o) => o.title === 'Recurrencia preventiva'));
  assert.ok(savedEsSpoofEn.questions.every((q) => q.prompt.includes('¿')));

  assert.throws(
    () =>
      createPartialPreview(
        { found: false, emailVerified: true, version: 0 },
        { sourceVersion: 0, confirmed: [], locale: 'fr' }
      ),
    { message: 'invalid_answers' }
  );
});

test('HTTP handler rejects invalid locale and partial preview never leaks full 14-section payload', async () => {
  const token = 'a'.repeat(43);
  const h = createPartialHandler({
    enabled: () => true,
    readCookie: async () => token,
    service: () => ({ draft: { recoverProgress: async () => brumaEs } }),
  });

  const badLocale = await h(
    req({ action: 'preview', sourceVersion: 2, confirmed: ['step2.businessName', 'step2.oneLiner'], locale: 'de' })
  );
  assert.equal(badLocale.status, 400);

  const ok = await h(
    req({ action: 'preview', sourceVersion: 2, confirmed: ['step2.businessName', 'step2.oneLiner'] })
  );
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.mode, 'offline_lab');
  assert.equal(body.saved, false);
  assert.equal(body.diagnosticSectionCount, 14);
  assert.equal(Object.hasOwn(body, 'sections'), false);
  assert.equal(Object.hasOwn(body, 'internalTrace'), false);
  assert.ok(Array.isArray(body.opportunitiesSixElements) && body.opportunitiesSixElements.length > 0);
  assert.deepEqual(body.flags, {
    operationalPreparationStarted: false,
    functionalReady: false,
    trialStarted: false,
    automationsActive: false,
  });
});

test('scoped HMAC-SHA256 digests isolate tenants/fields, fail closed without valid key, and support key rotation (P0.2)', () => {
  // Same value + same scope + same field -> identical digest
  const d1 = scopedFieldDigest({
    key: TEST_HMAC_KEY,
    scopeId: SCOPE_A,
    fieldId: 'step2.businessName',
    value: 'Taller Bruma',
  });
  const d2 = scopedFieldDigest({
    key: TEST_HMAC_KEY,
    scopeId: SCOPE_A,
    fieldId: 'step2.businessName',
    value: '  Taller Bruma  ',
  });
  assert.match(d1, /^[0-9a-f]{64}$/);
  assert.equal(d1, d2);

  // Different tenant/business scope -> different digest for identical business name!
  const dOtherTenant = scopedFieldDigest({
    key: TEST_HMAC_KEY,
    scopeId: SCOPE_B,
    fieldId: 'step2.businessName',
    value: 'Taller Bruma',
  });
  assert.notEqual(d1, dOtherTenant);

  // Different fieldId in same scope -> different digest for identical value!
  const dOtherField = scopedFieldDigest({
    key: TEST_HMAC_KEY,
    scopeId: SCOPE_A,
    fieldId: 'step2.oneLiner',
    value: 'Taller Bruma',
  });
  assert.notEqual(d1, dOtherField);

  // Different server key (rotation) -> different digest
  const dRotated = scopedFieldDigest({
    key: TEST_HMAC_KEY_ROTATED,
    scopeId: SCOPE_A,
    fieldId: 'step2.businessName',
    value: 'Taller Bruma',
  });
  assert.notEqual(d1, dRotated);

  // Fail closed when key or scope missing/malformed
  for (const badKey of [undefined, null, '', 'not-hex', 'a'.repeat(63), 'A'.repeat(64)]) {
    assert.throws(
      () => scopedFieldDigest({ key: badKey, scopeId: SCOPE_A, fieldId: 'step2.oneLiner', value: 'x' }),
      { message: 'hybrid_context_key_invalid' }
    );
  }
  assert.throws(
    () => scopedFieldDigest({ key: TEST_HMAC_KEY, scopeId: '', fieldId: 'step2.oneLiner', value: 'x' }),
    { message: 'hybrid_scope_required' }
  );
});

test('selective invalidation retains applicable context, invalidates edited offer/profile, and drops inapplicable optionalAnswers (P05/P06/P0.2)', () => {
  const fieldsV2 = confirmationFields(brumaEs);
  const digestsV2 = buildScopedFieldDigests(fieldsV2, { key: TEST_HMAC_KEY, scopeId: SCOPE_A });
  const prevCtx = {
    sourceVersion: 2,
    confirmedHashes: {
      'step2.businessName': digestsV2['step2.businessName'],
      'step2.oneLiner': digestsV2['step2.oneLiner'],
    },
    optionalAnswers: { obstacle: 'capacity', goal: 'retention', handling: 'manual' },
  };

  // Advance step without changing step2 -> retains both confirmations + optional answers, new fields stay unconfirmed!
  const v3SameOffer = structuredClone(brumaEs);
  v3SameOffer.version = 3;
  v3SameOffer.answers.step3_b2b.mainPain = 'Nuevo dolor agregado en paso 3';
  const recAdvance = reconcileHybridContext(prevCtx, confirmationFields(v3SameOffer), 3, {
    key: TEST_HMAC_KEY,
    scopeId: SCOPE_A,
  });
  assert.deepEqual(recAdvance.confirmed, ['step2.businessName', 'step2.oneLiner']);
  assert.deepEqual(recAdvance.invalidatedFields, []);
  assert.deepEqual(recAdvance.invalidatedOptional, []);
  assert.equal(recAdvance.recommendationsStale, false);
  assert.deepEqual(recAdvance.optionalAnswers, { obstacle: 'capacity', goal: 'retention', handling: 'manual' });
  assert.ok(recAdvance.newUnconfirmedFields.includes('step3_b2b.mainPain'));
  // Public projection strips confirmedHashes completely!
  const pubAdvance = toPublicReconciledContext(recAdvance);
  assert.equal(Object.hasOwn(pubAdvance, 'confirmedHashes'), false);

  // Edit offer in Step 2 (P06) -> invalidates ONLY step2.oneLiner, retains step2.businessName & applicable optional answers!
  const v4EditedOffer = structuredClone(v3SameOffer);
  v4EditedOffer.version = 4;
  v4EditedOffer.answers.step2.oneLiner = 'Fabricación de letreros de madera a medida para locales comerciales';
  const recEdit = reconcileHybridContext(prevCtx, confirmationFields(v4EditedOffer), 4, {
    key: TEST_HMAC_KEY,
    scopeId: SCOPE_A,
  });
  assert.deepEqual(recEdit.confirmed, ['step2.businessName']);
  assert.deepEqual(recEdit.invalidatedFields, [{ id: 'step2.oneLiner', reason: 'value_changed' }]);
  assert.equal(recEdit.recommendationsStale, true);
  assert.equal(recEdit.offerOrBuyerChanged, true);
  assert.deepEqual(recEdit.optionalAnswers, { obstacle: 'capacity', goal: 'retention', handling: 'manual' });

  // Profile change: Mixed -> B2B drops inapplicable obstacle='mixed_journey' while keeping applicable handling!
  const cumbreFields = confirmationFields(cumbreMixedEs);
  const cumbreDigests = buildScopedFieldDigests(cumbreFields, { key: TEST_HMAC_KEY, scopeId: SCOPE_A });
  const cumbrePrev = {
    sourceVersion: 2,
    confirmedHashes: {
      'step2.businessName': cumbreDigests['step2.businessName'],
      'step2.icpType': cumbreDigests['step2.icpType'],
    },
    optionalAnswers: { obstacle: 'mixed_journey', handling: 'hybrid' },
  };
  const cumbreNowB2b = structuredClone(cumbreMixedEs);
  cumbreNowB2b.answers.step2.icpType = 'b2b';
  const recProfile = reconcileHybridContext(cumbrePrev, confirmationFields(cumbreNowB2b), 3, {
    key: TEST_HMAC_KEY,
    scopeId: SCOPE_A,
  });
  assert.deepEqual(recProfile.confirmed, ['step2.businessName']);
  assert.deepEqual(recProfile.invalidatedFields, [{ id: 'step2.icpType', reason: 'value_changed' }]);
  assert.deepEqual(recProfile.invalidatedOptional, [{ id: 'obstacle', reason: 'profile_changed_inapplicable' }]);
  assert.deepEqual(recProfile.optionalAnswers, { handling: 'hybrid' });
  assert.equal(recProfile.recommendationsStale, true);

  // Full business pivot (BOTH businessName and oneLiner changed) -> drops business-dependent goal & obstacle, retains handling
  const pivoted = structuredClone(brumaEs);
  pivoted.answers.step2.businessName = 'Otro Negocio Completamente Distinto';
  pivoted.answers.step2.oneLiner = 'Clínica dental preventiva y rehabilitación';
  const recPivot = reconcileHybridContext(prevCtx, confirmationFields(pivoted), 5, {
    key: TEST_HMAC_KEY,
    scopeId: SCOPE_A,
  });
  assert.deepEqual(recPivot.confirmed, []);
  assert.deepEqual(recPivot.optionalAnswers, { handling: 'manual' });
  assert.equal(recPivot.invalidatedOptional.length, 2);

  // Key rotation conservatively invalidates stored confirmations & business-dependent optional answers without crashing, retaining handling
  const recRotated = reconcileHybridContext(prevCtx, fieldsV2, 2, {
    key: TEST_HMAC_KEY_ROTATED,
    scopeId: SCOPE_A,
  });
  assert.deepEqual(recRotated.confirmed, []);
  assert.equal(recRotated.invalidatedFields.length, 2);
  assert.deepEqual(recRotated.optionalAnswers, { handling: 'manual' });
});

test('real createAdmissionDraft S3 wiring + M1 bootstrap: 0 extra recovers, 0 digests in HTTP, fail-closed 501, CAS & idempotency (P0.3/P0.4/P15)', async () => {
  const token = 'a'.repeat(43);
  const leadId = '00000000-0000-4000-8000-000000000001';
  const email = 'synthetic-a@example.invalid';

  // Stateful mock RPC matching exact SQL signatures for admission_draft + hybrid_context
  let draftVersion = 2;
  let draftState = {
    currentStep: 3,
    completedSteps: [1, 2],
    websiteUrl: null,
    lang: 'es',
    answers: {
      step2: {
        businessName: 'Taller Bruma',
        oneLiner: 'Mantenimiento y calibración de máquinas profesionales de café espresso',
        icpType: 'b2b',
        industry: 'servicios',
        industrySubcategory: 'mantenimiento',
        productType: 'servicio',
        revenueModel: 'suscripcion',
        ticketCurrency: 'MXN',
        priceRange: '3000_10000',
        marginBand: '40_60',
        purchaseFrequency: 'mensual',
      },
      step3_b2b: null,
      step3_b2c: null,
      step4: null,
      step5: null,
      step6: null,
    },
  };
  let hybridRow = null;
  const budgetLog = [];

  const reserve = async (op) => {
    budgetLog.push(op);
    return true;
  };
  const rpc = async (name, args) => {
    if (name === 'growth_resolve_admission') {
      return { data: { leadId, email, plan: 'growth', intent: 'growth' } };
    }
    if (name === 'growth_admission_draft') {
      if (args.p_action === 'recover_progress') {
        return {
          data: {
            status: 'ok',
            found: true,
            version: draftVersion,
            plan: 'growth',
            intent: 'growth',
            emailVerified: true,
            registration: { name: 'Synthetic A', company: 'Taller Bruma', phone: '' },
            ...draftState,
          },
        };
      }
      if (args.p_action === 'save_progress') {
        if (args.p_expected_version !== draftVersion) return { data: { status: 'conflict' } };
        draftVersion += 1;
        draftState = {
          currentStep: args.p_payload.currentStep,
          completedSteps: args.p_payload.completedSteps,
          websiteUrl: args.p_payload.websiteUrl,
          lang: args.p_payload.commercial.lang,
          answers: args.p_payload.answers,
        };
        return { data: { status: 'ok', saved: true, version: draftVersion } };
      }
    }
    if (name === 'growth_admission_hybrid_context') {
      if (args.p_action === 'recover') {
        if (!hybridRow) return { data: { status: 'ok', found: false, revision: 0 } };
        return { data: { status: 'ok', found: true, ...hybridRow } };
      }
      if (args.p_action === 'save') {
        if (args.p_source_version !== draftVersion) return { data: { status: 'conflict' } };
        const curRev = hybridRow ? hybridRow.revision : 0;
        if (
          curRev > 0 &&
          (args.p_expected_revision === curRev || args.p_expected_revision === curRev - 1) &&
          hybridRow.sourceVersion === args.p_source_version &&
          JSON.stringify(hybridRow.confirmedHashes) === JSON.stringify(args.p_payload.confirmedHashes) &&
          JSON.stringify(hybridRow.optionalAnswers) === JSON.stringify(args.p_payload.optionalAnswers)
        ) {
          return { data: { status: 'ok', saved: true, revision: curRev } };
        }
        if (args.p_expected_revision !== curRev) return { data: { status: 'conflict' } };
        hybridRow = {
          sourceVersion: args.p_source_version,
          revision: curRev + 1,
          confirmedHashes: args.p_payload.confirmedHashes,
          optionalAnswers: args.p_payload.optionalAnswers,
        };
        return { data: { status: 'ok', saved: true, revision: hybridRow.revision } };
      }
    }
    throw new Error('Unexpected RPC ' + name);
  };

  // 1) Without hybridContextKey -> save_context fails closed 501, fields reports memory_only_migration_pending
  const draftNoKey = createAdmissionDraft({ rpc, reserve });
  const partialNoKey = createPartialHandler({
    enabled: () => true,
    readCookie: async () => token,
    service: () => ({ draft: draftNoKey }),
  });
  const noKeySave = await partialNoKey(
    req({ action: 'save_context', sourceVersion: 2, revision: 0, confirmed: ['step2.businessName'] })
  );
  assert.equal(noKeySave.status, 501);
  assert.deepEqual(await noKeySave.json(), { error: 'persistence_not_enabled' });

  // 2) Standard admission-progress (includeHybridBootstrap off) returns 100% baseline response without hybridBootstrap
  const draftWithKey = createAdmissionDraft({ rpc, reserve, hybridContextKey: TEST_HMAC_KEY });
  const progStd = createAdmissionHandler({
    kind: 'progress',
    enabled: () => true,
    readCookie: async () => token,
    service: () => ({ draft: draftWithKey }),
  });
  const stdBody = await (await progStd(req({ action: 'recover' }, 'https://lab.example.invalid', '/api/wizard/admission-progress'))).json();
  assert.equal(Object.hasOwn(stdBody, 'hybridBootstrap'), false);

  // 3) Hybrid LAB admission-progress (M1) returns hybridBootstrap in SAME recover (1 recover, 0 extra!)
  budgetLog.length = 0;
  const progHybrid = createAdmissionHandler({
    kind: 'progress',
    enabled: () => true,
    includeHybridBootstrap: () => true,
    readCookie: async () => token,
    service: () => ({ draft: draftWithKey }),
  });
  const bootRes = await progHybrid(req({ action: 'recover' }, 'https://lab.example.invalid', '/api/wizard/admission-progress'));
  assert.equal(bootRes.status, 200);
  const bootBody = await bootRes.json();
  assert.deepEqual(budgetLog, ['recover']);
  assert.equal(bootBody.hybridBootstrap.persistenceStatus, 'server_persisted_candidate');
  assert.equal(bootBody.hybridBootstrap.revision, 0);
  assert.equal(JSON.stringify(bootBody).includes('confirmedHashes'), false);
  assert.equal(JSON.stringify(bootBody).includes('fieldHashes'), false);

  // 4) save_context with includePreview: true -> 1 save, 0 recover, stores scoped HMAC only, returns preview, leaks 0 digests!
  budgetLog.length = 0;
  const partialWithKey = createPartialHandler({
    enabled: () => true,
    readCookie: async () => token,
    service: () => ({ draft: draftWithKey }),
  });
  const saveRes = await partialWithKey(
    req({
      action: 'save_context',
      sourceVersion: 2,
      revision: 0,
      confirmed: ['step2.businessName', 'step2.oneLiner'],
      optionalAnswers: { obstacle: 'capacity' },
      includePreview: true,
    })
  );
  assert.equal(saveRes.status, 200);
  const saveBody = await saveRes.json();
  assert.deepEqual(budgetLog, ['save']);
  assert.equal(saveBody.saved, true);
  assert.equal(saveBody.revision, 1);
  assert.equal(saveBody.preview.status, 'partial_preview');
  assert.equal(saveBody.preview.saved, false);
  // Zero HMAC digests leaked in HTTP body!
  const saveJson = JSON.stringify(saveBody);
  assert.equal(saveJson.includes('confirmedHashes'), false);
  assert.equal(saveJson.includes(hybridRow.confirmedHashes['step2.businessName']), false);
  // DB row contains ONLY scoped HMAC digests, zero plaintext business name or offer!
  const dbJson = JSON.stringify(hybridRow);
  assert.equal(dbJson.includes('Taller Bruma'), false);
  assert.equal(dbJson.includes('espresso'), false);
  assert.equal(
    hybridRow.confirmedHashes['step2.businessName'],
    scopedFieldDigest({
      key: TEST_HMAC_KEY,
      scopeId: SCOPE_A,
      fieldId: 'step2.businessName',
      value: 'Taller Bruma',
    })
  );

  // 5) Idempotent retry with rev=0 returns rev=1; stale CAS with different payload returns 409!
  const retryRes = await partialWithKey(
    req({
      action: 'save_context',
      sourceVersion: 2,
      revision: 0,
      confirmed: ['step2.businessName', 'step2.oneLiner'],
      optionalAnswers: { obstacle: 'capacity' },
    })
  );
  assert.equal(retryRes.status, 200);
  assert.equal((await retryRes.json()).revision, 1);

  const conflictRes = await partialWithKey(
    req({
      action: 'save_context',
      sourceVersion: 2,
      revision: 0,
      confirmed: ['step2.businessName'],
      optionalAnswers: { goal: 'leads' },
    })
  );
  assert.equal(conflictRes.status, 409);

  // 6) Reload via M1 admission-progress recover -> restores confirmed + optionalAnswers with 1 recover and 0 digests!
  budgetLog.length = 0;
  const reloadBody = await (
    await progHybrid(req({ action: 'recover' }, 'https://lab.example.invalid', '/api/wizard/admission-progress'))
  ).json();
  assert.deepEqual(budgetLog, ['recover']);
  assert.deepEqual(reloadBody.hybridBootstrap.persistedContext.confirmed, ['step2.businessName', 'step2.oneLiner']);
  assert.deepEqual(reloadBody.hybridBootstrap.persistedContext.optionalAnswers, { obstacle: 'capacity' });
  assert.equal(reloadBody.hybridBootstrap.revision, 1);
  assert.equal(JSON.stringify(reloadBody).includes(hybridRow.confirmedHashes['step2.businessName']), false);
  assert.equal(JSON.stringify(reloadBody).includes(TEST_HMAC_KEY), false);

  // 7) Item 4 partial failure: draft save_progress commits v2->v3, then hybrid_context recover fails ->
  //    MUST still acknowledge saved:true, version:3 (never claim rollback), avoid blind retry in createProgressClient,
  //    mark hybridBootstrap.syncStatus='hybrid_recovery_unavailable', and recover cleanly on explicit fields refresh!
  let failNextHybridRecover = true;
  let saveDraftRpcCalls = 0;
  const rpcPartialFail = async (name, args) => {
    if (name === 'growth_admission_draft' && args.p_action === 'save_progress') {
      saveDraftRpcCalls += 1;
    }
    if (name === 'growth_admission_hybrid_context' && args.p_action === 'recover' && failNextHybridRecover) {
      failNextHybridRecover = false;
      return { data: null, error: { code: '57014', message: 'transient_hybrid_read_timeout' } };
    }
    return rpc(name, args);
  };
  const draftPartial = createAdmissionDraft({ rpc: rpcPartialFail, reserve, hybridContextKey: TEST_HMAC_KEY });
  const progPartial = createAdmissionHandler({
    kind: 'progress',
    enabled: () => true,
    includeHybridBootstrap: () => true,
    readCookie: async () => token,
    service: () => ({ draft: draftPartial }),
  });
  const partialForPartial = createPartialHandler({
    enabled: () => true,
    readCookie: async () => token,
    service: () => ({ draft: draftPartial }),
  });
  const bootSeen = [];
  const client = createProgressClient({
    send: async (body) => {
      const r = await progPartial(req(body, 'https://lab.example.invalid', '/api/wizard/admission-progress'));
      const json = await r.json();
      if (json.hybridBootstrap) bootSeen.push(json.hybridBootstrap);
      return { ok: r.ok, status: r.status, body: json };
    },
  });
  const recInitial = await client.recover();
  assert.equal(recInitial.version, 2);
  client.acceptRecovery();
  // First hybrid recover failed during initial recover -> degraded notice, NOT blocked Wizard!
  assert.equal(bootSeen.at(-1).syncStatus, 'hybrid_recovery_unavailable');

  // Now fail hybrid recover specifically AFTER draft save_progress commits v2 -> v3!
  failNextHybridRecover = true;
  const nextProgress = {
    answers: draftState.answers,
    currentStep: 3,
    completedSteps: [1, 2],
    websiteUrl: null,
    plan: 'growth',
    intent: 'growth',
    lang: 'es',
    consent: true,
  };
  const saveState = await client.enqueue(nextProgress);
  assert.equal(saveDraftRpcCalls, 1, 'Must commit draft once without blind retry');
  assert.equal(saveState.phase, 'ready', 'Draft commit must not falsely fail or claim rollback');
  assert.equal(saveState.version, 3, 'Client must advance to confirmed server version 3');
  assert.equal(saveState.pending, false);
  const degradedBoot = bootSeen.at(-1);
  assert.equal(degradedBoot.sourceVersion, 3);
  assert.equal(degradedBoot.syncStatus, 'hybrid_recovery_unavailable');
  assert.equal(degradedBoot.revision, null);
  assert.equal(JSON.stringify(degradedBoot).includes(TEST_HMAC_KEY), false);

  // Explicit fields refresh after transient fault clears recovers persisted context at v3 cleanly!
  const recoveredFields = await (await partialForPartial(req({ action: 'fields' }))).json();
  assert.equal(recoveredFields.sourceVersion, 3);
  assert.equal(recoveredFields.syncStatus, 'ok');
  assert.equal(recoveredFields.revision, 1);
  assert.deepEqual(recoveredFields.persistedContext.confirmed, ['step2.businessName', 'step2.oneLiner']);
  assert.deepEqual(recoveredFields.persistedContext.optionalAnswers, { obstacle: 'capacity' });
});

test('deterministic full_candidate outputs 14 sections, 6 elements per opportunity, 5 pre-trial gates, zero paid AI & zero leaks', async () => {
  const token = 'a'.repeat(43);
  for (const [label, record, confirmed] of [
    ['Bruma', brumaEs, ['step2.businessName', 'step2.oneLiner', 'step2.icpType']],
    ['Cumbre', cumbreMixedEs, ['step2.businessName', 'step2.oneLiner', 'step2.icpType']],
    ['Senda', sendaEs, ['step2.businessName', 'step2.oneLiner']],
  ]) {
    const h = createPartialHandler({
      enabled: () => true,
      readCookie: async () => token,
      service: () => ({ draft: { recoverProgress: async () => record } }),
    });
    const res = await h(req({ action: 'full_candidate', sourceVersion: 2, confirmed }));
    assert.equal(res.status, 200, label);
    const body = await res.json();
    assert.equal(body.status, 'full_candidate_deterministic');
    assert.equal(body.contractStatus, 'candidate_not_frozen');
    assert.equal(body.aiUsed, false);
    assert.equal(body.saved, false);
    assert.equal(body.sectionCount, 14);
    assert.equal(body.sections.length, 14);
    assert.equal(body.preTrialGates.length, 5);
    assert.ok(body.preTrialGates.every((g) => g.satisfied === false));
    assert.deepEqual(body.flags, {
      operationalPreparationStarted: false,
      functionalReady: false,
      trialStarted: false,
      automationsActive: false,
    });
    assert.ok(body.opportunitiesSixElements.length >= 2, label);
    for (const opp of body.opportunitiesSixElements) {
      assert.equal(opp.active, false);
      const six = opp.sixElements;
      assert.ok(six.discovery && six.strategy && six.example);
      assert.ok(Array.isArray(six.growthOsSolution) && six.growthOsSolution.length > 0);
      assert.ok(six.growthOsSolution.every((c) => c.active === false && c.availabilityVerified === false));
      assert.ok(six.measurableImpact.proposedKpi && six.measurableImpact.disclaimer);
      assert.equal(six.preparation.installed, false);
      assert.equal(six.preparation.activated, false);
    }
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes('snapref-'), false, `${label}: leaked snapref-`);
    assert.equal(serialized.includes('internalTrace'), false, `${label}: leaked internalTrace`);
    assert.equal(serialized.includes('synthetic-a'), false, `${label}: leaked owner email`);
    assert.equal(serialized.includes('555000001'), false, `${label}: leaked owner phone`);
    assert.equal(body.businessSummary.snapshotAvailabilityAssumed, false);
    assert.equal(body.businessSummary.snapshotInstalled, false);
    assert.equal(body.businessSummary.snapshotCertified, false);
    assert.ok(body.markdown.includes('## 01.') && body.markdown.includes('## 14.'), `${label}: markdown missing 14 sections`);
  }

  const minCheck = createFullDiagnosticCandidate(brumaEs, { sourceVersion: 2, confirmed: [] });
  assert.equal(minCheck.status, 'needs_minimum');
  assert.equal(minCheck.sectionCount, 0);
  assert.equal(minCheck.aiUsed, false);
});

test('all motor JSON catalogs, snapshot reference layer, and capability matrix preserve exact SHA-256 provenance (P16)', () => {
  const expected = {
    'capability-matrix.json': 'e6a2b44f831bef2553ed4f4794711d76c053f458fe5ce9c2f256ff72dfc3c6a3',
    'motor/01-arquitectura-sectorial-y-snapshots/snapshot-reference-layer-v1.1.0.json':
      '41e33b7646be506950a6e26c776de66138605e46b6e78b17173607830b72a617',
    'motor/02-reglas-y-sectores/rules-catalog-v1.1.0.json':
      'a45ca98071aaf85c6b0cfbffc972459813436d2f6b3e3b9634370e5be684eeb4',
    'motor/02-reglas-y-sectores/section-mapping-14-v1.1.0.json':
      '0af0a584db0959fe497a37500d28ebaf2f69d45382479f823d666b2aa387a0f2',
    'motor/02-reglas-y-sectores/sector-cards-v1.1.0.json':
      '9d1ea8182508bc82686be5ea13c528436bf67d4549b60e852bac8d1c7dd50a3e',
    'motor/02-reglas-y-sectores/sources-provenance-v1.1.0.json':
      'f105bab0aba46fbf473e596b29bbcdebab577ac899386be5b21d6158465fd88d',
    'motor/03-contrato-salida/intake.schema.ref.json':
      'a4540c48f980b23db38b2146658799223ae1bc4eca71b41c7ff8a92b8d24486d',
    'motor/03-contrato-salida/output.schema.v1.1.json':
      '8625569e02fb995a0c216ee4cd876ed4aa00fc21c84d1563356b51124bf43ff2',
  };
  for (const [rel, sha] of Object.entries(expected)) {
    const raw = readFileSync(new URL('../src/lib/trial/hybrid-preview/' + rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const actual = createHash('sha256').update(raw, 'utf8').digest('hex');
    assert.equal(actual, sha, 'SHA mismatch for ' + rel);
  }
  const snapLayer = JSON.parse(
    readFileSync(
      new URL('../src/lib/trial/hybrid-preview/motor/01-arquitectura-sectorial-y-snapshots/snapshot-reference-layer-v1.1.0.json', import.meta.url),
      'utf8'
    )
  );
  assert.equal(snapLayer.archetypes.length, 9);
  for (const a of snapLayer.archetypes) {
    assert.equal(a.availabilityAssumed, false);
    assert.equal(a.installed, false);
    assert.equal(a.certified, false);
    assert.equal(a.p0CapabilityStatus, 'not_run_in_commercial_subaccount');
  }
});
