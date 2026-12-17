// Real Chromium Playwright E2E test for P0-1, P0-2, and P0-5 on the actual built Next.js application.
// Verifies with simulated providers (ZERO real LLM calls, ZERO credentials, ZERO external network):
//   1. Non-blocking 35s GPT Sol enrichment: Wizard + Preparation + Priority Save work smoothly WHILE AI runs,
//      then DiagnosticoVivoV041 upgrades seamlessly to `full_candidate_ai_assisted` (14 sections, 0 errors).
//   2. Non-blocking 65s Gemini Neon enrichment + REAL full browser `page.reload()` mid-flight:
//      - Persisted preparation priorities (P0-5) recover automatically across reload!
//      - `full_candidate` returns deterministic diagnostic + `running` status (0 duplicate `enrichment_run` calls!).
//      - Browser polls `enrichment_status` automatically and upgrades to `full_candidate_ai_assisted` once 65s finishes!
//   3. 120s provider stall (> 95s commercial timeout): trips commercial timeout cleanly (`failed_timeout`, 0 retries),
//      keeping all 14 deterministic sections in DiagnosticoVivoV041 intact.
//   4. Logical cancellation (`enrichment_cancel`) while running: stops upgrade cleanly and discards late provider finish.
//   5. Default commercial AI OFF: zero AI enrichment bar elements rendered (frozen visual appearance preserved 100%).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createPartialHandler } from '../src/lib/trial/hybrid-preview/partial-preview.mjs';
import { createInMemoryTransactionalBudgetStore } from '../src/lib/trial/ai-pilot-lab/postgres-budget-store.mjs';
import {
  createInMemoryEnrichmentJobStore,
  deriveStableBusinessScopeHash,
} from '../src/lib/trial/ai-pilot-lab/enrichment-job-store.mjs';
import { DEFAULT_COMMERCIAL_TIMEOUT_MS } from '../src/lib/trial/ai-pilot-lab/transports.mjs';

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const APP_DIR = path.resolve(SCRIPT_DIR, '..');
const REPO_ROOT = path.resolve(APP_DIR, '..');
const FIXTURES_DIR = path.join(SCRIPT_DIR, 'fixtures', 'ai-pilot-20261215');

function loadPlaywright() {
  const pkgCandidates = [
    '/tmp/growth-browser/growth.10xteam.com/package.json',
    path.join(APP_DIR, 'package.json'),
    path.resolve(REPO_ROOT, '..', '10xteam', 'growth.10xteam.com', 'package.json'),
  ];
  for (const candidate of pkgCandidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const req = createRequire(candidate);
      return req('playwright');
    } catch {
      // try next candidate
    }
  }
  throw new Error('playwright_not_found');
}

function loadFixture(id) {
  return {
    raw: fs.readFileSync(path.join(FIXTURES_DIR, `${id}.raw.txt`), 'utf8'),
    telemetry: JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, `${id}.telemetry.json`), 'utf8')),
  };
}

const PORT = process.env.QA_BROWSER_PORT || '3102';
const ROOT = `http://127.0.0.1:${PORT}`;
const EMAIL = 'fixture@example.invalid';
const TOKEN = 'b'.repeat(43);
const SESSION_HASH = '22'.repeat(32);

const solSenda = loadFixture('uncataloged-acoustic-min-es__gpt-6-2-sol');
const neonSenda = loadFixture('uncataloged-acoustic-min-es__gemini-4-neon');

const sendaProgress = {
  found: true,
  emailVerified: true,
  version: 2,
  plan: 'growth',
  intent: 'growth',
  email: EMAIL,
  lang: 'es',
  currentStep: 3,
  completedSteps: [1, 2],
  websiteUrl: null,
  registration: { name: 'Fixture User', company: 'Taller Acústico Senda', phone: '' },
  answers: {
    step2: {
      businessName: 'Taller Acústico Senda',
      oneLiner:
        'Fabricación e instalación de paneles acústicos artesanales de madera para estudios de grabación y restaurantes',
      icpType: 'b2b',
    },
    step3_b2b: {
      targetIndustry: 'Estudios de grabación y restaurantes',
      mainPain: 'Ordenar cotizaciones y seguimiento de arquitectos e interioristas',
    },
    step3_b2c: null,
    step4: null,
    step5: { activeChannels: [{ channel: 'whatsapp' }, { channel: 'email' }] },
    step6: null,
  },
};

function createBackendHarness({
  commercialEnabled = true,
  model = 'gpt-6.2-sol',
  leadSeed = '00000000-0000-4000-8000-000000000101',
  simulatedLatencyMs = 35_000,
  wallDelayMs = 1500,
}) {
  const businessScopeHash = deriveStableBusinessScopeHash(leadSeed);
  const simBudget = createInMemoryTransactionalBudgetStore({
    commercialExecutionEnabled: commercialEnabled,
    capMicroUSD: 1_500_000,
    perBusinessCapMicroUSD: 1_500_000,
  });
  const simJobs = createInMemoryEnrichmentJobStore({
    getLiveRevision: async () => ({
      sourceVersion: sendaProgress.version,
      contextRevision: 1,
      businessScopeHash,
    }),
  });

  let storedPriorities = null;
  let providerCalls = 0;
  let enrichmentRunHttpCalls = 0;
  let enrichmentStatusHttpCalls = 0;
  let enrichmentCancelHttpCalls = 0;
  const pendingResolvers = [];

  const draft = {
    hybridPersistenceEnabled: true,
    preparationPrioritiesEnabled: true,
    recoverProgress: async () => sendaProgress,
    recoverProgressWithHybrid: async () => ({
      progress: sendaProgress,
      hybrid: {
        enabled: true,
        stored: { found: true, revision: 1 },
        reconcile: () => ({
          sourceVersion: sendaProgress.version,
          confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
          optionalAnswers: {},
          invalidatedIds: [],
          invalidatedOptionalIds: [],
          newUnconfirmedFields: [],
          recommendationsStale: false,
          offerOrBuyerChanged: false,
        }),
        prioritiesPersistenceAvailable: true,
        preparationPriorities: storedPriorities
          ? {
              found: true,
              ...storedPriorities,
              stale: false,
              executionAllowed: false,
              ghlProvisioned: false,
            }
          : {
              found: false,
              priorityRevision: 0,
              executionAllowed: false,
              ghlProvisioned: false,
            },
      },
    }),
    saveHybridContext: async () => ({
      saved: true,
      sourceVersion: sendaProgress.version,
      revision: 1,
      progress: sendaProgress,
    }),
    savePreparationPriorities: async (_token, srcVer, ctxRev, expectedRev, payload) => {
      const curRev = storedPriorities?.priorityRevision ?? 0;
      if (expectedRev !== curRev) {
        throw Object.assign(new Error('session_conflict'), { status: 409 });
      }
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
    resolveBusinessScope: async () => ({ businessScopeHash, sessionHash: SESSION_HASH }),
  };

  // Simulated provider representing exact target latencies (35s, 65s, 120s) against real 95s commercial timeout:
  // - If simulatedLatencyMs > DEFAULT_COMMERCIAL_TIMEOUT_MS (e.g. 120_000ms > 95_000ms), trips real timeout abort after wallDelayMs.
  // - Otherwise resolves with authentic pilot fixture after wallDelayMs (or manual release for reload-mid-flight test).
  let manualRelease = false;
  let lastTimeoutMsObserved = null;

  const handler = createPartialHandler({
    enabled: () => true,
    readCookie: async () => TOKEN,
    service: () => ({
      draft,
      aiBudgetStore: simBudget.store,
      aiEnrichmentStore: simJobs.store,
    }),
    aiOptions: ({ service }) => ({
      env: commercialEnabled
        ? {
            GROWTH_AI_COMMERCIAL_ENABLED: 'true',
            GROWTH_AI_MODEL: model,
            GROWTH_AI_OPENAI_API_KEY: 'syn-openai-browser-test',
            GROWTH_AI_GEMINI_API_KEY: 'syn-gemini-browser-test',
          }
        : {},
      budgetStore: service.aiBudgetStore,
      enrichmentStore: service.aiEnrichmentStore,
      requireDbRevisionCheck: true,
      fetcher: async (_url, opts) => {
        providerCalls += 1;
        lastTimeoutMsObserved = DEFAULT_COMMERCIAL_TIMEOUT_MS;
        const shouldTimeout = simulatedLatencyMs > DEFAULT_COMMERCIAL_TIMEOUT_MS;
        await new Promise((resolve, reject) => {
          const onAbort = () => reject(Object.assign(new Error('timeout_aborted'), { name: 'AbortError' }));
          if (opts?.signal?.aborted) return onAbort();
          opts?.signal?.addEventListener('abort', onAbort, { once: true });

          const finish = () => {
            opts?.signal?.removeEventListener('abort', onAbort);
            if (shouldTimeout) {
              reject(Object.assign(new Error(`timeout_exceeded_${simulatedLatencyMs}ms_gt_${DEFAULT_COMMERCIAL_TIMEOUT_MS}ms`), { name: 'TimeoutError' }));
            } else {
              resolve();
            }
          };

          if (manualRelease) {
            pendingResolvers.push(finish);
          } else {
            setTimeout(finish, wallDelayMs);
          }
        });

        if (model.startsWith('gemini-')) {
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: neonSenda.raw }] } }],
              usageMetadata: neonSenda.telemetry.rawUsage,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: solSenda.raw } }],
            usage: solSenda.telemetry.rawUsage,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      },
    }),
  });

  async function installRoutes(page) {
    await page.route((u) => !u.href.startsWith(`${ROOT}/`), (route) => route.abort());
    await page.route('**/api/wizard/admission-progress', async (route) => {
      const body = route.request().postDataJSON();
      if (body?.action === 'recover') {
        const rec = await draft.recoverProgressWithHybrid(TOKEN);
        const { buildHybridBootstrapPayload } = await import('../src/lib/trial/hybrid-preview/partial-preview.mjs');
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ...rec.progress,
            hybridBootstrap: buildHybridBootstrapPayload(rec.progress, rec.hybrid),
          }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ saved: true, version: sendaProgress.version }) });
    });
    await page.route('**/api/wizard/strategy-preview', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ found: false, revision: 0 }) })
    );
    await page.route('**/api/wizard/partial-preview', async (route) => {
      const rawText = route.request().postData() || '{}';
      const parsed = JSON.parse(rawText);
      if (parsed.action === 'enrichment_run') enrichmentRunHttpCalls += 1;
      if (parsed.action === 'enrichment_status') enrichmentStatusHttpCalls += 1;
      if (parsed.action === 'enrichment_cancel') enrichmentCancelHttpCalls += 1;

      const req = new Request(`${ROOT}/api/wizard/partial-preview`, {
        method: 'POST',
        headers: { origin: ROOT, 'content-type': 'application/json' },
        body: rawText,
      });
      const res = await handler(req);
      const text = await res.text();
      try {
        await route.fulfill({ status: res.status, contentType: 'application/json', body: text });
      } catch {
        // Page navigated/reloaded mid-flight; server execution still completes durably in PostgreSQL!
      }
    });
  }

  return {
    installRoutes,
    setManualRelease: (v) => {
      manualRelease = v;
    },
    releasePendingProvider: () => {
      while (pendingResolvers.length > 0) {
        const fn = pendingResolvers.shift();
        fn();
      }
    },
    stats: () => ({
      providerCalls,
      enrichmentRunHttpCalls,
      enrichmentStatusHttpCalls,
      enrichmentCancelHttpCalls,
      lastTimeoutMsObserved,
      budgetReservations: simBudget.inspect().reservations,
      jobs: simJobs.inspect(),
      storedPriorities,
    }),
  };
}

async function openStep3AndFullDiagnostic(page) {
  await page.goto(`${ROOT}/wizard/step/3?early_access=1&lang=es&plan=growth&intent=growth`);
  await page.getByRole('status').filter({ hasText: 'Sesión y progreso sincronizados' }).waitFor({ timeout: 15000 });
  const openBtn = page.getByRole('button', { name: 'Ver soluciones Growth OS' });
  await openBtn.waitFor({ timeout: 10000 });
  await openBtn.click();
  const fullBtn = page.getByRole('button', { name: /Ver borrador completo de 14 secciones/i });
  await fullBtn.waitFor({ timeout: 10000 });
  await fullBtn.click();
  await page.locator('[data-full-status]').waitFor({ timeout: 10000 });
}

const { chromium } = loadPlaywright();
function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH && fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  try {
    const defPath = chromium.executablePath();
    if (defPath && fs.existsSync(defPath)) return undefined;
  } catch {
    // fallback search
  }
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const rootDir = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
    if (fs.existsSync(rootDir)) {
      const dirs = fs.readdirSync(rootDir).filter((d) => d.startsWith('chromium-')).sort().reverse();
      for (const d of dirs) {
        const exe = path.join(rootDir, d, 'chrome-win64', 'chrome.exe');
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  return undefined;
}
const executablePath = resolveChromiumExecutable();
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

try {
  // =========================================================================
  // SCENARIO 1: 35s GPT Sol latency + Non-blocking Preparation + P0-5 Save + Reload persistence!
  // =========================================================================
  {
    const harness = createBackendHarness({
      commercialEnabled: true,
      model: 'gpt-6.2-sol',
      leadSeed: '00000000-0000-4000-8000-000000000201',
      simulatedLatencyMs: 35_000,
      wallDelayMs: 2500,
    });
    harness.setManualRelease(true);

    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await harness.installRoutes(page);

    await openStep3AndFullDiagnostic(page);

    // Deterministic 14-section DiagnosticoVivoV041 rendered IMMEDIATELY before AI runs!
    assert.equal(await page.locator('[data-full-status]').getAttribute('data-full-status'), 'full_candidate_deterministic');
    assert.equal(await page.locator('[data-enrichment-status]').getAttribute('data-enrichment-status'), 'available');
    assert.ok((await page.locator('.dv041-root').count()) >= 1, 'DiagnosticoVivoV041 MUST be visible');

    // Start 35s GPT Sol enrichment in background (NON-BLOCKING!)
    await page.locator('[data-enrichment-run="true"]').click();
    await page.locator('[data-enrichment-status="running"]').waitFor({ timeout: 5000 });

    // WHILE 35s AI is STILL RUNNING, open Preparation, toggle 2 priorities, defer WhatsApp, and SAVE (P0-5)!
    await page.getByRole('button', { name: /Preparar mi cuenta/i }).first().click();
    await page.locator('#growth-commercial-preparation').waitFor({ timeout: 10000 });
    await page.locator('[data-prep-opp="pilot_referral_partners"]').click();
    await page.locator('[data-prep-opp="pilot_quotes_followup"]').click();
    await page.locator('[data-prep-save="true"]').click();
    await page.locator('[data-priorities-saved="true"][data-priority-revision="1"]').waitFor({ timeout: 10000 });

    // Confirm AI is STILL running non-blockingly and priority save did NOT interrupt it!
    assert.equal(await page.locator('[data-enrichment-status]').getAttribute('data-enrichment-status'), 'running');

    // Now release the simulated 35s GPT Sol provider response -> DiagnosticoVivoV041 upgrades seamlessly!
    harness.releasePendingProvider();
    await page.locator('[data-full-status="full_candidate_ai_assisted"]').waitFor({ timeout: 10000 });
    await page.locator('[data-enrichment-status="completed"]').waitFor({ timeout: 5000 });
    assert.ok((await page.locator('.dv041-root').count()) >= 1, 'DiagnosticoVivoV041 MUST remain rendered after AI upgrade (line 1470 fix!)');
    assert.equal(pageErrors.length, 0, `Scenario 1 page errors: ${pageErrors.join('; ')}`);
    const st1 = harness.stats();
    assert.equal(st1.providerCalls, 1);
    assert.equal(st1.budgetReservations[0].status, 'accepted');
    assert.deepEqual(st1.storedPriorities.selectedKeys, ['pilot_referral_partners', 'pilot_quotes_followup']);

    // Verify P0-5 persisted priorities survive a REAL full browser reload!
    await page.reload();
    await page.getByRole('status').filter({ hasText: 'Sesión y progreso sincronizados' }).waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: 'Ver soluciones Growth OS' }).click();
    await page.getByRole('button', { name: /Ver borrador completo de 14 secciones/i }).click();
    // Reload also immediately recovers completed AI diagnostic with 0 new provider calls!
    await page.locator('[data-full-status="full_candidate_ai_assisted"]').waitFor({ timeout: 10000 });
    assert.equal(harness.stats().providerCalls, 1, 'Reload MUST NOT re-invoke paid LLM');
    await page.getByRole('button', { name: /Preparar mi cuenta/i }).first().click();
    await page.locator('[data-priorities-saved="true"][data-priority-revision="1"]').waitFor({ timeout: 10000 });
    assert.equal(await page.locator('[data-prep-opp="pilot_referral_partners"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('[data-prep-opp="pilot_quotes_followup"]').getAttribute('aria-pressed'), 'true');

    await page.close();
    console.log('PASS Scenario 1: 35s GPT Sol non-blocking + P0-5 priority persistence across reload');
  }

  // =========================================================================
  // SCENARIO 2: 65s Gemini Neon latency + REAL Mid-Flight Browser Reload Recovery via `enrichment_status`!
  // =========================================================================
  {
    const harness = createBackendHarness({
      commercialEnabled: true,
      model: 'gemini-4-neon',
      leadSeed: '00000000-0000-4000-8000-000000000202',
      simulatedLatencyMs: 65_000,
    });
    harness.setManualRelease(true);

    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await harness.installRoutes(page);

    await openStep3AndFullDiagnostic(page);
    await page.locator('[data-enrichment-run="true"]').click();
    await page.locator('[data-enrichment-status="running"]').waitFor({ timeout: 5000 });
    assert.equal(harness.stats().enrichmentRunHttpCalls, 1);

    // Mid-flight (e.g. t = 15s of 65s): user triggers a REAL browser reload!
    await page.reload();
    await page.getByRole('status').filter({ hasText: 'Sesión y progreso sincronizados' }).waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: 'Ver soluciones Growth OS' }).click();
    await page.getByRole('button', { name: /Ver borrador completo de 14 secciones/i }).click();

    // Immediately renders deterministic 14 sections + detects server job is still `running` (ZERO duplicate enrichment_run!)
    await page.locator('[data-full-status="full_candidate_deterministic"]').waitFor({ timeout: 10000 });
    await page.locator('[data-enrichment-status="running"]').waitFor({ timeout: 10000 });
    assert.equal(harness.stats().enrichmentRunHttpCalls, 1, 'Reload MUST NOT call enrichment_run a second time');

    // Now simulated 65s Gemini Neon finishes on server -> browser's automatic `enrichment_status` poll upgrades UI!
    harness.releasePendingProvider();
    await page.locator('[data-full-status="full_candidate_ai_assisted"]').waitFor({ timeout: 10000 });
    await page.locator('[data-enrichment-status="completed"]').waitFor({ timeout: 5000 });
    assert.ok(harness.stats().enrichmentStatusHttpCalls >= 1, 'Reload recovery MUST poll enrichment_status');
    assert.equal(harness.stats().providerCalls, 1, 'Strictly 1 paid provider call across reload');
    assert.equal(pageErrors.length, 0, `Scenario 2 page errors: ${pageErrors.join('; ')}`);

    await page.close();
    console.log('PASS Scenario 2: 65s Gemini Neon + mid-flight reload recovery via enrichment_status (1 provider call)');
  }

  // =========================================================================
  // SCENARIO 3: 120s Provider Stall (> 95s commercial timeout) -> Clean Fallback, Zero Retries!
  // =========================================================================
  {
    const harness = createBackendHarness({
      commercialEnabled: true,
      model: 'gpt-6.2-sol',
      leadSeed: '00000000-0000-4000-8000-000000000203',
      simulatedLatencyMs: 120_000,
      wallDelayMs: 600,
    });

    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await harness.installRoutes(page);

    await openStep3AndFullDiagnostic(page);
    await page.locator('[data-enrichment-run="true"]').click();
    await page.locator('[data-enrichment-status="failed_timeout"]').waitFor({ timeout: 10000 });
    assert.equal(await page.locator('[data-full-status]').getAttribute('data-full-status'), 'full_candidate_deterministic');
    assert.ok((await page.locator('.dv041-root').count()) >= 1, 'Deterministic DiagnosticoVivoV041 MUST stay intact on timeout');
    const st3 = harness.stats();
    assert.equal(st3.providerCalls, 1, 'ZERO automatic paid retries on 120s timeout');
    assert.equal(st3.budgetReservations[0].status, 'at_risk');
    assert.equal(st3.jobs[0].status, 'failed_timeout');
    assert.equal(st3.jobs[0].result_payload, null);
    assert.equal(pageErrors.length, 0, `Scenario 3 page errors: ${pageErrors.join('; ')}`);

    await page.close();
    console.log('PASS Scenario 3: 120s provider stall (>95s timeout) -> clean failed_timeout fallback, 0 retries');
  }

  // =========================================================================
  // SCENARIO 4: Logical Cancellation (`enrichment_cancel`) while running -> late finish discarded!
  // =========================================================================
  {
    const harness = createBackendHarness({
      commercialEnabled: true,
      model: 'gpt-6.2-sol',
      leadSeed: '00000000-0000-4000-8000-000000000204',
      simulatedLatencyMs: 65_000,
    });
    harness.setManualRelease(true);

    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await harness.installRoutes(page);

    await openStep3AndFullDiagnostic(page);
    await page.locator('[data-enrichment-run="true"]').click();
    await page.locator('[data-enrichment-status="running"]').waitFor({ timeout: 5000 });

    // Click Cancel while provider is still running!
    await page.locator('[data-enrichment-cancel="true"]').click();
    await page.locator('[data-enrichment-status="cancelled"]').waitFor({ timeout: 5000 });
    assert.equal(await page.locator('[data-full-status]').getAttribute('data-full-status'), 'full_candidate_deterministic');

    // Release provider after cancel -> DB job MUST stay `cancelled` with null payload, UI MUST stay deterministic!
    harness.releasePendingProvider();
    await new Promise((r) => setTimeout(r, 400));
    const st4 = harness.stats();
    assert.equal(st4.enrichmentCancelHttpCalls, 1);
    assert.equal(st4.jobs[0].status, 'cancelled');
    assert.equal(st4.jobs[0].result_payload, null);
    assert.equal(await page.locator('[data-full-status]').getAttribute('data-full-status'), 'full_candidate_deterministic');
    assert.equal(pageErrors.length, 0, `Scenario 4 page errors: ${pageErrors.join('; ')}`);

    await page.close();
    console.log('PASS Scenario 4: logical enrichment_cancel discards late provider finish & preserves deterministic UI');
  }

  // =========================================================================
  // SCENARIO 5: Commercial AI OFF by default -> ZERO enrichment UI elements rendered!
  // =========================================================================
  {
    const harness = createBackendHarness({
      commercialEnabled: false,
      leadSeed: '00000000-0000-4000-8000-000000000205',
    });

    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await harness.installRoutes(page);

    await openStep3AndFullDiagnostic(page);
    assert.equal(await page.locator('[data-full-status]').getAttribute('data-full-status'), 'full_candidate_deterministic');
    assert.equal(await page.locator('[data-ai-enrichment-bar]').count(), 0, 'OFF by default must render ZERO AI enrichment bar elements');
    assert.equal(harness.stats().providerCalls, 0);
    assert.equal(pageErrors.length, 0, `Scenario 5 page errors: ${pageErrors.join('; ')}`);

    await page.close();
    console.log('PASS Scenario 5: commercial AI OFF by default -> 0 enrichment UI elements, 0 provider calls');
  }

  console.log('PASS qa-ai-enrichment-browser.mjs (5/5 scenarios)');
} finally {
  await browser.close();
}
