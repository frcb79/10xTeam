// AUT-Z1 Certification Suite (Z1, Z2, Z4 + Synthetic Harness Fail-Closed Security Matrix).
// Verifies on real disposable PostgreSQL (PGlite locally; mirrored on real postgres:17 in CI):
//   1. Exact 10xteam baseline parity (12 migrations + 01b search_path + ensure_rls event trigger + 3 historical onboarding_sessions).
//   2. 01-precheck-read-only.sql PASS before migration.
//   3. All 8 promoted versioned Supabase migrations (growth.10xteam.com/supabase/migrations/20261221010001..08_*.sql)
//      apply cleanly inside transactions with ZERO collateral mutation to historical rows and compatibility with ensure_rls.
//   4. 02-postcheck-read-only.sql PASS (9 private tables RLS, 18 RPCs SECURITY INVOKER + search_path="", default_commercial OFF).
//   5. Full SQL 01..08 checks pass on promoted versioned migrations.
//   6. Z4: Real HMAC / AES-GCM key rotation drills (GROWTH_HYBRID_CONTEXT_KEY, GROWTH_ADMISSION_CHALLENGE_KEY, GROWTH_ADMISSION_BUDGET_KEY).
//   7. Z2: Real Non-Destructive Rollback (03-rollback-non-destructive.sql) preserves 100% of rows while blocking service_role RPCs,
//      and symmetric re-grant (04-regrant-after-non-destructive-rollback.sql) restores access keeping commercial_execution_enabled = false.
//   8. Synthetic LAB AI Harness fail-closed security matrix (6-point guard: preview-only, commercial locks OFF, 0 real keys, no OpenAI/Google host).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { createAdmissionBudget } from '../src/lib/trial/commercial-admission-budget.mjs';
import { createCommercialOtp } from '../src/lib/trial/commercial-admission-otp.mjs';
import { createAdmissionDraft } from '../src/lib/trial/commercial-admission-draft.mjs';
import { confirmationFields } from '../src/lib/trial/hybrid-preview/partial-preview.mjs';
import { buildIntake } from '../src/lib/trial/hybrid-preview/intake-bridge.mjs';
import {
  DEFAULT_SYNTHETIC_POLICY_KEY,
  CONTROLLED_SYNTHETIC_ENDPOINT_PATH,
  resolveSyntheticHostedHarnessConfig,
  isAllowedSyntheticEndpointUrl,
  signSyntheticRequest,
} from '../src/lib/trial/ai-pilot-lab/synthetic-hosted-harness.mjs';
import {
  createIsolatedLabTransport,
  runDiagnosticWithAIFallback,
} from '../src/lib/trial/ai-pilot-lab/transports.mjs';

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..');
const QA_DIR = path.join(REPO_ROOT, 'qa', 'growth-admission-ci');
const OPS_DIR = path.join(QA_DIR, 'ops-z1');
const PROMOTED_MIG_DIR = path.join(REPO_ROOT, 'growth.10xteam.com', 'supabase', 'migrations');
const PINNED_BASELINE_COMMIT = 'fb621c77b87d93278a24bab317e76882958829fc';
const BASELINE_FILES = [
  'growth.10xteam.com/docs/project/migrations/01_create_businesses.sql',
  'growth.10xteam.com/docs/project/migrations/07_create_ai_usage.sql',
  'growth.10xteam.com/docs/project/migrations/08_create_plan_ai_allowances.sql',
  'growth.10xteam.com/docs/project/migrations/10_create_wizard_drafts.sql',
  'growth.10xteam.com/docs/project/migrations/11_create_diagnostic_records.sql',
  'growth.10xteam.com/docs/project/migrations/12_create_ghl_sessions.sql',
  'growth.10xteam.com/docs/project/migrations/13_create_contact_leads.sql',
  'growth.10xteam.com/supabase/migrations/20261107134052_secure_existing_api.sql',
  'growth.10xteam.com/supabase/migrations/20261109173128_intelligent_onboarding.sql',
  'growth.10xteam.com/supabase/migrations/20261110202912_lab_synthetic_form_route_isolation.sql',
];
const PROMOTED_MIGRATIONS = [
  '20261221010001_growth_admission_01_budget.sql',
  '20261221010002_growth_admission_02_persistence.sql',
  '20261221010003_growth_admission_03_resume.sql',
  '20261221010004_growth_admission_04_strategy_review.sql',
  '20261221010005_growth_admission_05_hybrid_context.sql',
  '20261221010006_growth_admission_06_ai_budget_ledger.sql',
  '20261221010007_growth_admission_07_ai_enrichment_jobs.sql',
  '20261221010008_growth_admission_08_preparation_priorities.sql',
];

async function tryLoadPGlite() {
  const candidates = [
    process.env.QA_PGLITE_PATH,
    path.join(REPO_ROOT, 'growth.10xteam.com', 'node_modules', '@electric-sql', 'pglite', 'dist', 'index.js'),
    path.resolve(REPO_ROOT, '..', '10xteam', 'growth.10xteam.com', 'node_modules', '@electric-sql', 'pglite', 'dist', 'index.js'),
    'C:/Users/Usuario1/FRCB/10xteam/growth.10xteam.com/node_modules/@electric-sql/pglite/dist/index.js',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const mod = await import(`file:///${p.replace(/\\/g, '/')}`);
      if (mod?.PGlite) return mod.PGlite;
    }
  }
  try {
    const req = createRequire(import.meta.url);
    const mod = await import(req.resolve('@electric-sql/pglite'));
    return mod?.PGlite ?? null;
  } catch {
    return null;
  }
}

function readBaselineSql(relPath) {
  const direct = path.join(REPO_ROOT, relPath);
  if (fs.existsSync(direct)) return fs.readFileSync(direct, 'utf8');
  const gitRepos = [REPO_ROOT, process.env.QA_BASELINE_GIT_DIR, 'C:/Users/Usuario1/FRCB/10xteam'].filter(Boolean);
  for (const repo of gitRepos) {
    if (!fs.existsSync(repo)) continue;
    try {
      return execFileSync('git', ['-C', repo, 'show', `${PINNED_BASELINE_COMMIT}:${relPath}`], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch {
      // try next repo
    }
  }
  return null;
}

const stripPsqlMeta = (sql) => sql.replace(/^\s*\\[^\r\n]*$/gm, '');

test('Synthetic LAB AI harness enforces all 6 fail-closed security guards (preview-only, 3 commercial locks OFF, 0 real keys, strict 127.0.0.1/synthetic-ai, exclusive lab_synthetic_qa policy, redirect error)', async () => {
  const validAuthKey = 'a'.repeat(64);
  const validBase = {
    VERCEL_ENV: 'preview',
    GROWTH_AI_SYNTHETIC_HOSTED_TEST: 'true',
    GROWTH_AI_SYNTHETIC_AUTH_KEY: validAuthKey,
    GROWTH_AI_SYNTHETIC_ENDPOINT_URL: `http://127.0.0.1:4319${CONTROLLED_SYNTHETIC_ENDPOINT_PATH}`,
  };

  assert.equal(resolveSyntheticHostedHarnessConfig({}).enabled, false);
  assert.equal(resolveSyntheticHostedHarnessConfig({ ...validBase, VERCEL_ENV: 'production' }).enabled, false);
  assert.equal(resolveSyntheticHostedHarnessConfig({ ...validBase, VERCEL_ENV: 'development' }).enabled, false);
  assert.equal(resolveSyntheticHostedHarnessConfig({ ...validBase, GROWTH_AI_COMMERCIAL_ENABLED: 'true' }).enabled, false);
  assert.equal(resolveSyntheticHostedHarnessConfig({ ...validBase, GROWTH_AI_PG_BUDGET_MIGRATION_CERTIFIED: 'true' }).enabled, false);

  for (const forbiddenKey of [
    'GROWTH_AI_OPENAI_API_KEY',
    'GROWTH_AI_GEMINI_API_KEY',
    'GROWTH_LAB_OPENAI_API_KEY',
    'GROWTH_LAB_GEMINI_API_KEY',
    'OPENAI_API_KEY',
    'GOOGLE_AI_API_KEY',
    'ANTHROPIC_API_KEY',
  ]) {
    const res = resolveSyntheticHostedHarnessConfig({ ...validBase, [forbiddenKey]: 'sk-forbidden' });
    assert.equal(res.enabled, false, `Must reject when ${forbiddenKey} is present`);
    assert.equal(res.reason, 'real_provider_key_present_denied');
  }

  // Condition 1 negative controls: reject ALL external HTTPS endpoints, non-127.0.0.1 hosts, missing port, arbitrary paths/queries/credentials
  for (const badUrl of [
    'https://api.openai.com/v1/chat/completions',
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent',
    'https://api.anthropic.com/v1/messages',
    'https://synth.example.invalid/synthetic-ai',
    'https://evil.example/synthetic-ai',
    'https://127.0.0.1:4319/synthetic-ai',
    'http://example.com/synthetic-ai',
    'http://localhost:4319/synthetic-ai',
    'http://[::1]:4319/synthetic-ai',
    'http://0.0.0.0:4319/synthetic-ai',
    'http://127.0.0.2:4319/synthetic-ai',
    'http://127.0.0.1/synthetic-ai',
    'http://127.0.0.1:4319/',
    'http://127.0.0.1:4319/other-endpoint',
    'http://127.0.0.1:4319/synthetic-ai/extra',
    'http://127.0.0.1:4319/synthetic-ai?x=1',
    'http://127.0.0.1:4319/synthetic-ai#frag',
    'http://user:pass@127.0.0.1:4319/synthetic-ai',
    'https://user:pass@synth.example.invalid/ai',
  ]) {
    assert.equal(isAllowedSyntheticEndpointUrl(badUrl).ok, false, `Must deny URL: ${badUrl}`);
    assert.equal(
      resolveSyntheticHostedHarnessConfig({ ...validBase, GROWTH_AI_SYNTHETIC_ENDPOINT_URL: badUrl }).enabled,
      false,
      `resolveSyntheticHostedHarnessConfig must fail closed for URL: ${badUrl}`
    );
  }

  // Condition 2 negative controls: reject default_commercial AND EVERY custom policyKey other than exact `lab_synthetic_qa`
  for (const badPolicy of [
    'default_commercial',
    'lab_synthetic_d5',
    'lab_synthetic_custom',
    'custom_policy',
    'lab_qa',
    'lab_synthetic_qa_2',
    'LAB_SYNTHETIC_QA',
  ]) {
    const res = resolveSyntheticHostedHarnessConfig({ ...validBase, GROWTH_AI_SYNTHETIC_POLICY_KEY: badPolicy });
    assert.equal(res.enabled, false, `Synthetic harness must reject policyKey=${badPolicy}`);
    assert.equal(res.reason, 'synthetic_policy_key_invalid');
  }

  const ok = resolveSyntheticHostedHarnessConfig(validBase);
  assert.equal(ok.enabled, true);
  assert.equal(ok.executionContext, 'lab_synthetic');
  assert.equal(ok.policyKey, DEFAULT_SYNTHETIC_POLICY_KEY);
  assert.equal(ok.endpointUrl, 'http://127.0.0.1:4319/synthetic-ai');
  assert.equal(ok.isLoopback, true);

  const okExplicit = resolveSyntheticHostedHarnessConfig({
    ...validBase,
    GROWTH_AI_SYNTHETIC_POLICY_KEY: DEFAULT_SYNTHETIC_POLICY_KEY,
  });
  assert.equal(okExplicit.enabled, true);
  assert.equal(okExplicit.policyKey, DEFAULT_SYNTHETIC_POLICY_KEY);

  // Store-binding negative control: transport & fallback runner reject any ledger whose policyKey !== 'lab_synthetic_qa'
  const validTestIntake = buildIntake({
    answers: {
      step2: {
        businessName: 'Taller Negativo',
        oneLiner: 'Mantenimiento industrial preventivo para plantas y talleres',
        icpType: 'b2b',
      },
    },
    locale: 'es',
    confirmedPaths: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
  }).intake;
  for (const wrongStorePolicy of ['default_commercial', 'custom_policy', undefined]) {
    const wrongLedger = {
      distributedTransactionalControl: true,
      policyKey: wrongStorePolicy,
      reserve: async () => 100,
      settle: async () => ({ input: 10, output: 10, costUSD: 0.001 }),
      finalize: async () => ({}),
      risk: async () => ({}),
    };
    assert.throws(
      () =>
        createIsolatedLabTransport({
          model: 'gpt-6.2-sol',
          caseId: 'diag_neg_pol',
          ledger: wrongLedger,
          env: validBase,
          executionContext: 'lab_synthetic',
          businessScopeHash: 'b'.repeat(64),
          syntheticHarness: ok,
        }),
      /synthetic_policy_key_mismatch/
    );
    const fb = await runDiagnosticWithAIFallback({
      intake: validTestIntake,
      caseId: 'diag_neg_pol',
      ledger: wrongLedger,
      env: validBase,
      executionContext: 'lab_synthetic',
      businessScopeHash: 'b'.repeat(64),
      syntheticHarness: ok,
    });
    assert.equal(fb.meta.fallbackUsed, true);
    assert.equal(fb.meta.fallbackReason, 'synthetic_policy_key_mismatch');
    assert.equal(fb.meta.liveCallsAttempted, 0);
  }

  // Redirect prohibition negative control: transport enforces `redirect: 'error'` and fails closed on redirect error with 0 retries
  let seenFetchOpts = null;
  let redirectAttempts = 0;
  let markedRisk = false;
  const validLedger = {
    distributedTransactionalControl: true,
    policyKey: DEFAULT_SYNTHETIC_POLICY_KEY,
    reserve: async () => 100,
    settle: async () => ({ input: 10, output: 10, costUSD: 0.001 }),
    finalize: async () => ({}),
    risk: async () => {
      markedRisk = true;
      return {};
    },
  };
  const redirectTransport = createIsolatedLabTransport({
    model: 'gpt-6.2-sol',
    caseId: 'diag_redir',
    ledger: validLedger,
    env: validBase,
    executionContext: 'lab_synthetic',
    businessScopeHash: 'b'.repeat(64),
    syntheticHarness: ok,
    fetcher: async (url, opts) => {
      redirectAttempts += 1;
      seenFetchOpts = { url, opts };
      throw new TypeError('fetch failed: unexpected redirect');
    },
  });
  await assert.rejects(
    () =>
      redirectTransport.generateWithAI({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        outputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
        metadata: { activeSectionIds: ['s01'] },
      }),
    /unexpected redirect/
  );
  assert.equal(seenFetchOpts.url, 'http://127.0.0.1:4319/synthetic-ai');
  assert.equal(seenFetchOpts.opts.redirect, 'error');
  assert.equal(seenFetchOpts.opts.headers.Authorization, undefined);
  assert.equal(seenFetchOpts.opts.headers['x-goog-api-key'], undefined);
  assert.equal(redirectAttempts, 1);
  assert.equal(markedRisk, true);

  const sig = signSyntheticRequest({ authKey: validAuthKey, model: 'gpt-6.2-sol', idempotencyKey: 'ai_diag:test' });
  assert.match(sig, /^[0-9a-f]{64}$/);
});

test('Z1/Z2/Z4: Promoted versioned migrations 01..08, 10xteam parity (ensure_rls + 3 historical rows), precheck/postcheck, HMAC rotation, and non-destructive rollback/re-grant on real PostgreSQL', async (t) => {
  const PGlite = await tryLoadPGlite();
  if (!PGlite) {
    t.skip('@electric-sql/pglite not installed locally (executed on real postgres:17 in CI)');
    return;
  }

  const baselineContents = BASELINE_FILES.map((rel) => ({ rel, sql: readBaselineSql(rel) }));
  if (baselineContents.some((x) => !x.sql)) {
    t.skip(`Pinned baseline ${PINNED_BASELINE_COMMIT} not accessible locally`);
    return;
  }

  const db = new PGlite();
  t.after(async () => {
    await db.close();
  });

  // 1. Setup roles + exact 12 baseline migrations + 10xteam parity extras (01b, ensure_rls trigger, 3 historical onboarding_sessions)
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'setup.sql'), 'utf8')));
  for (const { sql } of baselineContents) {
    await db.exec(stripPsqlMeta(sql));
  }
  await db.exec(
    "CREATE UNIQUE INDEX contact_leads_growth_early_access_email_uidx ON public.contact_leads(lower(btrim(email))) WHERE source='growth_contact' AND service_type='growth_early_access';"
  );
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(OPS_DIR, '00-parity-baseline-extras.sql'), 'utf8')));

  const histBefore = await db.query(
    'SELECT id, owner_user_id, guest_hash, draft, plan FROM public.onboarding_sessions ORDER BY id'
  );
  assert.equal(histBefore.rows.length, 3, 'Must seed 3 synthetic historical sessions mirroring live 10xteam');

  // 2. Execute 01-precheck-read-only.sql -> MUST PASS
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(OPS_DIR, '01-precheck-read-only.sql'), 'utf8')));

  // 3. Apply all 8 promoted versioned migrations inside individual transactions (mirroring Supabase CLI/MCP & psql -1)
  for (const mig of PROMOTED_MIGRATIONS) {
    const migSql = fs.readFileSync(path.join(PROMOTED_MIG_DIR, mig), 'utf8');
    assert.ok(!/^\s*(BEGIN|COMMIT);\s*$/m.test(migSql), `${mig} must not contain nested BEGIN/COMMIT`);
    await db.exec(`BEGIN;\n${migSql}\nCOMMIT;`);
  }

  // 4. Execute 02-postcheck-read-only.sql -> MUST PASS
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(OPS_DIR, '02-postcheck-read-only.sql'), 'utf8')));

  // Verify the 3 pre-existing historical rows were NOT altered
  const histAfter = await db.query(
    'SELECT id, owner_user_id, guest_hash, draft, plan FROM public.onboarding_sessions ORDER BY id'
  );
  assert.deepEqual(histAfter.rows, histBefore.rows, 'Historical onboarding_sessions rows must be untouched by SQL 01..08');

  // Remove ONLY the 3 synthetic parity fixture rows before running legacy *-checks.sql (which assert global plan IS NULL)
  await db.exec("DELETE FROM public.onboarding_sessions WHERE draft ? 'historical';");

  // 5. Run full SQL checks across promoted 01..08 (mirroring CI sequence including qa-b v0->v1 from concurrency.sh)
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'checks.sql'), 'utf8')));
  await db.exec(`
    SET ROLE service_role;
    DO $$ DECLARE r jsonb; BEGIN
      r := public.growth_admission_draft(
        repeat('4', 64),
        'save_progress',
        0,
        '{"currentStep":2,"completedSteps":[1],"websiteUrl":null,"answers":{"step2":null,"step3_b2b":null,"step3_b2c":null,"step4":null,"step5":null,"step6":null},"commercial":{"lang":"es","requestedPlan":"scale","intent":"scale","consent":true}}'::jsonb
      );
      IF r->>'status' IS DISTINCT FROM 'ok' OR r->>'version' IS DISTINCT FROM '1' THEN
        RAISE EXCEPTION 'qa-b v0->v1 precondition failed %', r;
      END IF;
    END $$;
    RESET ROLE;
  `);
  for (const checkFile of [
    'strategy-review-checks.sql',
    'hybrid-context-checks.sql',
    'ai-budget-ledger-checks.sql',
    'ai-enrichment-jobs-checks.sql',
    'preparation-priorities-checks.sql',
  ]) {
    await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, checkFile), 'utf8')));
  }

  // 6. Z4: Real HMAC / AES-GCM Key Rotation Drills against real PostgreSQL RPCs
  async function serviceRpc(name, args) {
    const keys = Object.keys(args);
    const paramClause = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
    const vals = keys.map((k) => {
      const v = args[k];
      if (v === undefined) return null;
      return typeof v === 'object' && v !== null ? JSON.stringify(v) : v;
    });
    await db.exec('BEGIN; SET LOCAL ROLE service_role;');
    try {
      const res = await db.query(`SELECT public.${name}(${paramClause}) AS data`, vals);
      await db.exec('COMMIT;');
      return { data: res.rows[0]?.data ?? null, error: null };
    } catch (error) {
      await db.exec('ROLLBACK;');
      return { data: null, error };
    }
  }

  const rotUserId = '00000000-0000-4000-8000-000000000951';
  const rotEmail = 'hmac-rot-z4@example.invalid';
  await db.query('INSERT INTO auth.users(id) VALUES ($1) ON CONFLICT DO NOTHING', [rotUserId]);

  const challengeKey1 = randomBytes(32).toString('hex');
  const challengeKey2 = randomBytes(32).toString('hex');
  const budgetKey1 = randomBytes(32).toString('hex');
  const budgetKey2 = randomBytes(32).toString('hex');
  const hybridKey1 = randomBytes(32).toString('hex');
  const hybridKey2 = randomBytes(32).toString('hex');

  const fakeAuth = {
    async request() {},
    async verify({ email, token }) {
      if (token !== '654321') return null;
      return { id: rotUserId, email, emailConfirmedAt: new Date().toISOString() };
    },
  };

  const reserve1 = createAdmissionBudget({ rpc: serviceRpc, key: budgetKey1 });
  const otp1 = createCommercialOtp({
    key: challengeKey1,
    consentVersion: 'z4-rot-v1',
    allowedEmails: [rotEmail],
    reserve: reserve1,
    rpc: serviceRpc,
    auth: fakeAuth,
  });

  // Issue OTP challenge under Key 1
  const req1 = await otp1.request(
    {
      mode: 'register',
      email: rotEmail,
      lang: 'es',
      name: 'Rotacion Z4',
      company: 'Taller Rotacion',
      phone: '',
      plan: 'growth',
      intent: 'growth',
      consent: true,
    },
    '192.0.2.55'
  );
  // Challenge signed with Key 1 MUST fail closed under rotated Challenge Key 2!
  const otp2 = createCommercialOtp({
    key: challengeKey2,
    consentVersion: 'z4-rot-v1',
    allowedEmails: [rotEmail],
    reserve: createAdmissionBudget({ rpc: serviceRpc, key: budgetKey2 }),
    rpc: serviceRpc,
    auth: fakeAuth,
  });
  await assert.rejects(
    () => otp2.verify(req1.challenge, '654321', '192.0.2.55'),
    (e) => e.status === 401 && e.message === 'verification_required',
    'Rotated challenge key must fail-closed reject in-flight challenge from prior key'
  );

  // Verify with Key 1 to obtain active session token (active session survives challenge & budget key rotation!)
  const verified = await otp1.verify(req1.challenge, '654321', '192.0.2.55');
  const sessionToken = verified.sessionToken;

  // Missing HYBRID_CONTEXT_KEY -> fail-closed 501 on saveHybridContext
  const draftNoKey = createAdmissionDraft({ rpc: serviceRpc, reserve: reserve1, hybridContextKey: '' });
  const progressPayload = {
    currentStep: 3,
    completedSteps: [1, 2],
    websiteUrl: null,
    lang: 'es',
    plan: 'growth',
    intent: 'growth',
    consent: true,
    answers: {
      step2: {
        businessName: 'Taller Rotacion',
        oneLiner: 'Mantenimiento industrial preventivo para plantas y talleres',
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
  await draftNoKey.saveProgress(sessionToken, 0, progressPayload);
  await assert.rejects(
    () =>
      draftNoKey.saveHybridContext(sessionToken, 1, 0, {
        confirmed: ['step2.businessName'],
        optionalAnswers: {},
        extractFields: confirmationFields,
      }),
    (e) => e.status === 501 && e.message === 'persistence_not_enabled'
  );

  // Save hybrid context under Hybrid Key 1 (using rotated Budget Key 2 to prove budget rotation does not break session)
  const reserve2 = createAdmissionBudget({ rpc: serviceRpc, key: budgetKey2 });
  const draftKey1 = createAdmissionDraft({
    rpc: serviceRpc,
    reserve: reserve2,
    hybridContextKey: hybridKey1,
    enablePreparationPriorities: true,
  });
  const savedCtx1 = await draftKey1.saveHybridContext(sessionToken, 1, 0, {
    confirmed: ['step2.businessName', 'step2.oneLiner'],
    optionalAnswers: { goal: 'retention', handling: 'manual' },
    extractFields: confirmationFields,
  });
  assert.equal(savedCtx1.revision, 1);

  // Recover with Key 1 -> confirmed fields retained
  const recKey1 = await draftKey1.recoverProgressWithHybrid(sessionToken);
  const reconciled1 = recKey1.hybrid.reconcile(confirmationFields(recKey1.progress));
  assert.deepEqual(reconciled1.confirmed, ['step2.businessName', 'step2.oneLiner']);
  assert.equal(reconciled1.invalidatedFields.length, 0);

  // Rotate to Hybrid Key 2 -> existing hashes MUST fail-closed as invalidated (value_changed) without corrupting data!
  const draftKey2 = createAdmissionDraft({
    rpc: serviceRpc,
    reserve: reserve2,
    hybridContextKey: hybridKey2,
    enablePreparationPriorities: true,
  });
  const recKey2 = await draftKey2.recoverProgressWithHybrid(sessionToken);
  const reconciled2 = recKey2.hybrid.reconcile(confirmationFields(recKey2.progress));
  assert.deepEqual(reconciled2.confirmed, [], 'Rotated HMAC key must never falsely confirm prior digests');
  assert.deepEqual(
    reconciled2.invalidatedFields.map((x) => x.id).sort(),
    ['step2.businessName', 'step2.oneLiner']
  );
  assert.equal(reconciled2.optionalAnswers.handling, 'manual', 'Non-business-dependent optionalAnswers remain intact on key rotation');
  assert.equal(reconciled2.optionalAnswers.goal, undefined, 'Business-dependent optionalAnswers conservatively invalidated on full digest mismatch');

  // Re-confirm cleanly under Hybrid Key 2 -> revision 2
  const savedCtx2 = await draftKey2.saveHybridContext(sessionToken, 1, 1, {
    confirmed: ['step2.businessName', 'step2.oneLiner'],
    optionalAnswers: { goal: 'retention', handling: 'manual' },
    extractFields: confirmationFields,
  });
  assert.equal(savedCtx2.revision, 2);

  // Save SQL 08 preparation priorities for the rotated-key session
  const savedPrio = await draftKey2.savePreparationPriorities(sessionToken, 1, 2, 0, {
    selectedKeys: ['pilot_preventive_retention'],
    deferredModules: ['whatsapp'],
    capabilityIds: ['V11-F022'],
    requestedPlan: 'growth',
  });
  assert.equal(savedPrio.priorityRevision, 1);
  assert.equal(savedPrio.executionAllowed, false);
  assert.equal(savedPrio.ghlProvisioned, false);

  // 7. Z2: Execute NON-DESTRUCTIVE Rollback (03-rollback-non-destructive.sql) -> 0 rows lost, 0/18 RPCs executable by service_role
  const snapshotCounts = async () => {
    const q = await db.query(`
      SELECT
        (SELECT count(*)::int FROM growth_admission_private.binding) AS bindings,
        (SELECT count(*)::int FROM growth_admission_private.hybrid_context) AS hybrid,
        (SELECT count(*)::int FROM growth_admission_private.preparation_priorities) AS priorities,
        (SELECT count(*)::int FROM growth_admission_private.ai_budget_reservations) AS reservations,
        (SELECT count(*)::int FROM growth_admission_private.ai_budget_audit_events) AS audit_events,
        (SELECT count(*)::int FROM growth_admission_private.ai_enrichment_jobs) AS jobs
    `);
    return q.rows[0];
  };
  const beforeRollbackCounts = await snapshotCounts();
  assert.ok(beforeRollbackCounts.bindings >= 1 && beforeRollbackCounts.priorities >= 1);

  await db.exec(`BEGIN;\n${fs.readFileSync(path.join(OPS_DIR, '03-rollback-non-destructive.sql'), 'utf8')}\nCOMMIT;`);

  // Confirm default_commercial is OFF + halted
  const polFrozen = await db.query(
    "SELECT commercial_execution_enabled, halted, halt_reason FROM growth_admission_private.ai_budget_policies WHERE policy_key = 'default_commercial'"
  );
  assert.equal(polFrozen.rows[0].commercial_execution_enabled, false);
  assert.equal(polFrozen.rows[0].halted, true);

  // Confirm service_role CANNOT execute any of the 18 RPCs
  const svcExecCount = await db.query(`
    SELECT count(*)::int AS n
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname LIKE 'growth_%'
      AND has_function_privilege('service_role', p.oid, 'EXECUTE')
  `);
  assert.equal(svcExecCount.rows[0].n, 0, 'Non-destructive rollback must revoke service_role EXECUTE on all 18 RPCs');

  const blockedCall = await serviceRpc('growth_resolve_admission', { p_session_hash: '0'.repeat(64) });
  assert.ok(blockedCall.error, 'Frozen RPC must reject service_role call');

  // Confirm ZERO rows were lost!
  const afterRollbackCounts = await snapshotCounts();
  assert.deepEqual(afterRollbackCounts, beforeRollbackCounts, 'Non-destructive rollback must preserve 100% of rows');

  // 8. Execute symmetric re-grant (04-regrant-after-non-destructive-rollback.sql) -> recovers access with commercial AI STILL OFF
  await db.exec(
    `BEGIN;\n${fs.readFileSync(path.join(OPS_DIR, '04-regrant-after-non-destructive-rollback.sql'), 'utf8')}\nCOMMIT;`
  );
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(OPS_DIR, '02-postcheck-read-only.sql'), 'utf8')));

  const recAfterRegrant = await draftKey2.recoverProgressWithHybrid(sessionToken);
  assert.equal(recAfterRegrant.progress.version, 1);
  assert.equal(recAfterRegrant.hybrid.preparationPriorities.found, true);
  assert.deepEqual(recAfterRegrant.hybrid.preparationPriorities.selectedKeys, ['pilot_preventive_retention']);
});
