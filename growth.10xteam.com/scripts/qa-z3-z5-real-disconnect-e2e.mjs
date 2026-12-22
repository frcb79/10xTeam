// AUT-Z1 Real Browser + Real TCP Disconnect + Real HTTP Synthetic AI + Real PostgreSQL E2E Suite (Z3 & Z5).
// ZERO `page.route` mocking of `/api/wizard/*`! Every browser action travels over real TCP/HTTP to:
//   - Real compiled Next.js 16.2.6 UI server (`next start`),
//   - Real admission & partial-preview HTTP handlers (`createAdmissionHandler`, `createPartialHandler`),
//   - Real PostgreSQL (`@electric-sql/pglite` running exact 12 baseline + 8 promoted versioned migrations 01..08),
//   - Real HTTP Synthetic AI Provider server (`127.0.0.1`) authenticated with HMAC (ZERO paid LLM calls, ZERO real API keys).
// All 3 commercial AI locks remain STRICTLY OFF (`default_commercial.commercial_execution_enabled = false`).
//
// Parameterized cutover readiness:
//   - Local / CI ($0): runs full self-contained local stack (`QA_REAL_CLOCK_TIMEOUT=true` switches D1/D2/D3 to 35s/65s/95s wall clock).
//   - Future Staging Pro: preserves identical scenario contract (Z3 OTP/Priorities/Isolation + D1-D7 Disconnect/Timeout/Fallback/Idempotency).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { createAdmissionBudget } from '../src/lib/trial/commercial-admission-budget.mjs';
import { createCommercialOtp } from '../src/lib/trial/commercial-admission-otp.mjs';
import { createAdmissionDraft } from '../src/lib/trial/commercial-admission-draft.mjs';
import { createAdmissionHandler } from '../src/lib/trial/commercial-progress-http.mjs';
import { createPartialHandler } from '../src/lib/trial/hybrid-preview/partial-preview.mjs';
import { createPostgresBudgetStore } from '../src/lib/trial/ai-pilot-lab/postgres-budget-store.mjs';
import { createPostgresEnrichmentJobStore } from '../src/lib/trial/ai-pilot-lab/enrichment-job-store.mjs';
import {
  DEFAULT_COMMERCIAL_TIMEOUT_MS,
  MAX_COMMERCIAL_TIMEOUT_MS,
  COMMERCIAL_ROUTE_MAX_DURATION_SECONDS,
} from '../src/lib/trial/ai-pilot-lab/transports.mjs';
import {
  DEFAULT_SYNTHETIC_POLICY_KEY,
  signSyntheticRequest,
} from '../src/lib/trial/ai-pilot-lab/synthetic-hosted-harness.mjs';

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const APP_DIR = path.resolve(SCRIPT_DIR, '..');
const REPO_ROOT = path.resolve(APP_DIR, '..');
const QA_DIR = path.join(REPO_ROOT, 'qa', 'growth-admission-ci');
const OPS_DIR = path.join(QA_DIR, 'ops-z1');
const PROMOTED_MIG_DIR = path.join(APP_DIR, 'supabase', 'migrations');
const FIXTURES_DIR = path.join(SCRIPT_DIR, 'fixtures', 'ai-pilot-20261215');
const PINNED_BASELINE_COMMIT = 'fb621c77b87d93278a24bab317e76882958829fc';
const REAL_CLOCK = process.env.QA_REAL_CLOCK_TIMEOUT === 'true';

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

const stripPsqlMeta = (sql) => sql.replace(/^\s*\\[^\r\n]*$/gm, '');

function loadFixture(id) {
  return {
    raw: fs.readFileSync(path.join(FIXTURES_DIR, `${id}.raw.txt`), 'utf8'),
    telemetry: JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, `${id}.telemetry.json`), 'utf8')),
  };
}

function loadPlaywright() {
  const pkgCandidates = [
    process.env.QA_BROWSER_PACKAGE,
    '/tmp/growth-browser/growth.10xteam.com/package.json',
    path.join(APP_DIR, 'package.json'),
    path.resolve(REPO_ROOT, '..', '10xteam', 'growth.10xteam.com', 'package.json'),
    'C:/Users/Usuario1/FRCB/10xteam/growth.10xteam.com/package.json',
  ].filter(Boolean);
  for (const candidate of pkgCandidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const req = createRequire(candidate);
      return req('playwright');
    } catch {
      // try next
    }
  }
  throw new Error('playwright_not_found');
}

async function loadPGlite() {
  const candidates = [
    process.env.QA_PGLITE_PATH,
    '/tmp/growth-browser/growth.10xteam.com/node_modules/@electric-sql/pglite/dist/index.js',
    path.join(APP_DIR, 'node_modules', '@electric-sql', 'pglite', 'dist', 'index.js'),
    path.resolve(REPO_ROOT, '..', '10xteam', 'growth.10xteam.com', 'node_modules', '@electric-sql', 'pglite', 'dist', 'index.js'),
    'C:/Users/Usuario1/FRCB/10xteam/growth.10xteam.com/node_modules/@electric-sql/pglite/dist/index.js',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const mod = await import(`file:///${p.replace(/\\/g, '/')}`);
      if (mod?.PGlite) return mod.PGlite;
    }
  }
  throw new Error('pglite_not_found');
}

function readBaselineSql(relPath) {
  const direct = path.join(REPO_ROOT, relPath);
  if (fs.existsSync(direct)) return fs.readFileSync(direct, 'utf8');
  for (const repo of [REPO_ROOT, process.env.QA_BASELINE_GIT_DIR, 'C:/Users/Usuario1/FRCB/10xteam'].filter(Boolean)) {
    if (!fs.existsSync(repo)) continue;
    try {
      return execFileSync('git', ['-C', repo, 'show', `${PINNED_BASELINE_COMMIT}:${relPath}`], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch {
      // try next
    }
  }
  throw new Error(`baseline_sql_not_found:${relPath}`);
}

function resolveChromiumExecutable(chromium) {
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

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

async function readNodeBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

async function waitUntil(pred, label, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (pred()) return;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error(`wait_until_timeout:${label}`);
}

async function waitForHttp(url, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`timeout_waiting_for:${url}`);
}

// Sanity-check route timeout constants match certified P0-1 spec
assert.equal(DEFAULT_COMMERCIAL_TIMEOUT_MS, 95_000);
assert.equal(MAX_COMMERCIAL_TIMEOUT_MS, 105_000);
assert.equal(COMMERCIAL_ROUTE_MAX_DURATION_SECONDS, 120);

const solSenda = loadFixture('uncataloged-acoustic-min-es__gpt-6-2-sol');
const neonSenda = loadFixture('uncataloged-acoustic-min-es__gemini-4-neon');

const PGlite = await loadPGlite();
const { chromium } = loadPlaywright();

// =========================================================================
// 1. BOOT REAL POSTGRESQL (PGlite) WITH EXACT 12 BASELINE + 8 PROMOTED MIGRATIONS
// =========================================================================
const db = new PGlite();
let pgQueue = Promise.resolve();
function withPg(fn) {
  const next = pgQueue.then(fn, fn);
  pgQueue = next.then(() => {}, () => {});
  return next;
}

await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'setup.sql'), 'utf8')));
for (const rel of BASELINE_FILES) {
  await db.exec(stripPsqlMeta(readBaselineSql(rel)));
}
await db.exec(
  "CREATE UNIQUE INDEX contact_leads_growth_early_access_email_uidx ON public.contact_leads(lower(btrim(email))) WHERE source='growth_contact' AND service_type='growth_early_access';"
);
await db.exec(stripPsqlMeta(fs.readFileSync(path.join(OPS_DIR, '00-parity-baseline-extras.sql'), 'utf8')));
await db.exec(stripPsqlMeta(fs.readFileSync(path.join(OPS_DIR, '01-precheck-read-only.sql'), 'utf8')));
for (const mig of PROMOTED_MIGRATIONS) {
  await db.exec(`BEGIN;\n${fs.readFileSync(path.join(PROMOTED_MIG_DIR, mig), 'utf8')}\nCOMMIT;`);
}
await db.exec(stripPsqlMeta(fs.readFileSync(path.join(OPS_DIR, '02-postcheck-read-only.sql'), 'utf8')));

// Seed isolated synthetic budget policy (commercial_execution_enabled=false; default_commercial untouched & OFF!)
await db.exec(`
  INSERT INTO growth_admission_private.ai_budget_policies (
    policy_key, commercial_execution_enabled,
    global_cap_micro_usd, per_business_cap_micro_usd, per_call_cap_micro_usd,
    max_in_flight, per_business_max_in_flight
  ) VALUES ('${DEFAULT_SYNTHETIC_POLICY_KEY}', false, 1500000, 350000, 350000, 10, 2);
`);

async function pgServiceRpc(name, args) {
  return withPg(async () => {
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
  });
}

// =========================================================================
// 2. BOOT REAL LOCAL HTTP SYNTHETIC AI PROVIDER SERVER (ZERO EXTERNAL EGRESS)
// =========================================================================
const SYNTH_AUTH_KEY = randomBytes(32).toString('hex');
const aiState = {
  mode: 'sol_ok', // sol_ok | neon_hold | d2b_hold | manual_hold | stall_timeout | http_502 | redirect_302 | malformed_json | oversize_600kb | guardrail_violation
  delayMs: REAL_CLOCK ? 35_000 : 2500,
  calls: [],
  pendingReleases: [],
  releaseAll() {
    while (this.pendingReleases.length > 0) this.pendingReleases.shift()();
  },
};

const synthAiServer = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/synthetic-ai') {
    res.writeHead(404).end('not_found');
    return;
  }
  const rawBody = await readNodeBody(req);
  const model = String(req.headers['x-10x-synthetic-model'] || '');
  const provider = String(req.headers['x-10x-synthetic-provider'] || '');
  const idem = String(req.headers['x-10x-synthetic-idempotency'] || '');
  const sig = String(req.headers['x-10x-synthetic-auth'] || '');
  const expectedSig = signSyntheticRequest({ authKey: SYNTH_AUTH_KEY, model, idempotencyKey: idem });
  if (sig !== expectedSig) {
    res.writeHead(401, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'invalid_synthetic_hmac' }));
    return;
  }

  const callRecord = {
    seq: aiState.calls.length + 1,
    mode: aiState.mode,
    model,
    provider,
    idempotencyKey: idem,
    bodyBytes: rawBody.byteLength,
    startedAt: Date.now(),
    abortedByClient: false,
    completedAt: null,
  };
  aiState.calls.push(callRecord);
  req.on('close', () => {
    if (!res.writableEnded) callRecord.abortedByClient = true;
  });

  if (aiState.mode === 'http_502') {
    callRecord.completedAt = Date.now();
    res.writeHead(502, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'synthetic_upstream_502' }));
    return;
  }
  if (aiState.mode === 'redirect_302') {
    callRecord.completedAt = Date.now();
    res.writeHead(302, { Location: 'https://api.openai.com/v1/chat/completions' }).end();
    return;
  }
  if (aiState.mode === 'malformed_json') {
    callRecord.completedAt = Date.now();
    res.writeHead(200, { 'Content-Type': 'application/json' }).end('{malformed-synthetic-json');
    return;
  }
  if (aiState.mode === 'oversize_600kb') {
    callRecord.completedAt = Date.now();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ pad: 'X'.repeat(600_000) }));
    return;
  }
  if (aiState.mode === 'stall_timeout') {
    const hold = REAL_CLOCK ? 102_000 : 8_000;
    const timer = setTimeout(() => {
      if (!res.writableEnded) {
        callRecord.completedAt = Date.now();
        res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
      }
    }, hold);
    req.on('close', () => clearTimeout(timer));
    return;
  }

  if (aiState.mode === 'neon_hold') {
    await new Promise((resolve) => {
      if (REAL_CLOCK) {
        setTimeout(resolve, 65_000);
      } else {
        aiState.pendingReleases.push(resolve);
      }
    });
  } else if (aiState.mode === 'd2b_hold') {
    await new Promise((resolve) => {
      if (REAL_CLOCK) {
        setTimeout(resolve, 22_000);
      } else {
        aiState.pendingReleases.push(resolve);
      }
    });
  } else if (aiState.mode === 'manual_hold') {
    await new Promise((resolve) => {
      aiState.pendingReleases.push(resolve);
    });
  } else {
    await new Promise((resolve) => setTimeout(resolve, aiState.delayMs));
  }

  let contentText = provider === 'google' ? neonSenda.raw : solSenda.raw;
  if (aiState.mode === 'guardrail_violation') {
    const parsed = JSON.parse(solSenda.raw);
    if (parsed?.sections?.s01) {
      parsed.sections.s01.thesis =
        'Atendemos 24/7 con cita garantizada lunes a viernes de 9:00 a 18:00 y precio fijo de $4,990 MXN con ROI del 300%.';
    }
    contentText = JSON.stringify(parsed);
  }

  const envelope =
    provider === 'google'
      ? {
          candidates: [{ content: { parts: [{ text: contentText }] } }],
          usageMetadata: neonSenda.telemetry.rawUsage,
        }
      : {
          choices: [{ message: { content: contentText } }],
          usage: solSenda.telemetry.rawUsage,
        };

  callRecord.completedAt = Date.now();
  if (!res.writableEnded) {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(envelope));
  }
});

await new Promise((resolve) => synthAiServer.listen(0, '127.0.0.1', resolve));
const synthAiPort = synthAiServer.address().port;
const SYNTH_AI_URL = `http://127.0.0.1:${synthAiPort}/synthetic-ai`;

// =========================================================================
// 3. BOOT REAL COMPILED NEXT.JS 16.2.6 SERVER + REAL LOCAL HTTP GATEWAY
// =========================================================================
const TENANT_A = 'lab-senda-es@example.invalid';
const TENANT_B = 'lab-cumbre-es@example.invalid';
const TENANT_C = 'lab-bruma-en@example.invalid';
const ALLOWED_EMAILS = [TENANT_A, TENANT_B, TENANT_C];

const nextPort = 3211;
const nextProc = spawn(
  process.execPath,
  [path.join(APP_DIR, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '--hostname', '127.0.0.1', '--port', String(nextPort)],
  {
    cwd: APP_DIR,
    env: {
      ...process.env,
      VERCEL: '1',
      VERCEL_ENV: 'preview',
      GROWTH_ADMISSION_LAB_ENABLED: 'true',
      GROWTH_ADMISSION_LAB_INGRESS_CERTIFIED: 'true',
      GROWTH_ADMISSION_LAB_EMAILS: ALLOWED_EMAILS.join(','),
      GROWTH_HYBRID_OFFLINE_LAB_ENABLED: 'true',
      NEXT_PUBLIC_SUPABASE_URL: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co',
      GROWTH_ADMISSION_LAB_SUPABASE_URL: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co',
      NEXT_TELEMETRY_DISABLED: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  }
);

let nextLog = '';
nextProc.stdout.on('data', (d) => { nextLog += d.toString(); });
nextProc.stderr.on('data', (d) => { nextLog += d.toString(); });

// Local real OTP sink backed by PostgreSQL auth.users
const authUsersByEmail = new Map();
const mailSink = [];
const localAuth = {
  async request({ email, shouldCreateUser }) {
    let userId = authUsersByEmail.get(email);
    if (!userId) {
      if (!shouldCreateUser) return; // uniform anti-enumeration
      userId = randomUUID();
      authUsersByEmail.set(email, userId);
      await withPg(() => db.query('INSERT INTO auth.users(id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]));
    }
    const code = String(100000 + Math.floor(Math.random() * 899999));
    mailSink.push({ email, code, used: false, issuedAt: Date.now() });
  },
  async verify({ email, token }) {
    const userId = authUsersByEmail.get(email);
    const msg = [...mailSink].reverse().find((m) => m.email === email && !m.used);
    if (!userId || !msg || msg.code !== token) return null;
    msg.used = true;
    return { id: userId, email, emailConfirmedAt: new Date().toISOString() };
  },
};

const challengeKey = randomBytes(32).toString('hex');
const budgetKey = randomBytes(32).toString('hex');
const hybridKey = randomBytes(32).toString('hex');
let syntheticHarnessEnabledOnGateway = true;
let activeModelOnGateway = 'gpt-6.2-sol';
let activeTimeoutMsOnGateway = REAL_CLOCK ? 95_000 : 25_000;

const reserveFn = createAdmissionBudget({ rpc: pgServiceRpc, key: budgetKey });
const otpService = createCommercialOtp({
  key: challengeKey,
  consentVersion: 'aut-z1-v1',
  allowedEmails: ALLOWED_EMAILS,
  reserve: reserveFn,
  rpc: pgServiceRpc,
  auth: localAuth,
});
const draftService = createAdmissionDraft({
  rpc: pgServiceRpc,
  reserve: reserveFn,
  hybridContextKey: hybridKey,
  enablePreparationPriorities: true,
});
const enrichmentStore = createPostgresEnrichmentJobStore({ rpc: pgServiceRpc });

function currentGatewayService() {
  return {
    otp: otpService,
    draft: draftService,
    aiBudgetStore: createPostgresBudgetStore({
      rpc: pgServiceRpc,
      policyKey: syntheticHarnessEnabledOnGateway ? DEFAULT_SYNTHETIC_POLICY_KEY : 'default_commercial',
      commercialExecutionAllowed: false, // TRIPLE-LOCK COMMERCIAL STRICTLY OFF!
    }),
    aiEnrichmentStore: enrichmentStore,
  };
}

function currentGatewayAiEnv() {
  if (!syntheticHarnessEnabledOnGateway) {
    return { VERCEL_ENV: 'preview' };
  }
  return {
    VERCEL_ENV: 'preview',
    GROWTH_AI_SYNTHETIC_HOSTED_TEST: 'true',
    GROWTH_AI_SYNTHETIC_ENDPOINT_URL: SYNTH_AI_URL,
    GROWTH_AI_SYNTHETIC_AUTH_KEY: SYNTH_AUTH_KEY,
    GROWTH_AI_SYNTHETIC_POLICY_KEY: DEFAULT_SYNTHETIC_POLICY_KEY,
    GROWTH_AI_MODEL: activeModelOnGateway,
    GROWTH_AI_COMMERCIAL_TIMEOUT_MS: String(activeTimeoutMsOnGateway),
    // Explicitly ZERO real LLM keys and ZERO commercial locks!
  };
}

const gatewayStats = {
  otpCalls: 0,
  progressCalls: 0,
  partialCalls: 0,
  enrichmentRunCalls: 0,
  enrichmentStatusCalls: 0,
  enrichmentCancelCalls: 0,
  prioritiesSaveCalls: 0,
  clientDisconnectsObserved: 0,
  injected429Count: 0,
  injected503Count: 0,
};

// Controlled transient status-poll fault queue for real Chromium D2b (429 + Retry-After + 503 recovery & idempotency)
const statusPollFaultQueue = [];
const statusPollTimestamps = [];

let gatewayOrigin = '';
const gatewayServer = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const isApi = [
    '/api/wizard/admission-otp',
    '/api/wizard/admission-progress',
    '/api/wizard/partial-preview',
  ].includes(urlPath);

  if (isApi && req.method === 'POST') {
    const rawBody = await readNodeBody(req);
    const cookies = parseCookies(req.headers.cookie);
    const parsed = (() => {
      try { return JSON.parse(rawBody.toString('utf8')); } catch { return {}; }
    })();

    if (urlPath === '/api/wizard/admission-otp') gatewayStats.otpCalls += 1;
    if (urlPath === '/api/wizard/admission-progress') gatewayStats.progressCalls += 1;
    if (urlPath === '/api/wizard/partial-preview') {
      gatewayStats.partialCalls += 1;
      if (parsed.action === 'enrichment_run') gatewayStats.enrichmentRunCalls += 1;
      if (parsed.action === 'enrichment_status') {
        gatewayStats.enrichmentStatusCalls += 1;
        statusPollTimestamps.push(Date.now());
        if (statusPollFaultQueue.length > 0) {
          const fault = statusPollFaultQueue.shift();
          if (fault.status === 429) {
            gatewayStats.injected429Count += 1;
            res.writeHead(429, {
              'Content-Type': 'application/json',
              'Cache-Control': 'private, no-store',
              'Retry-After': String(fault.retryAfterSeconds),
            });
            res.end(JSON.stringify({ error: 'too_many_requests' }));
            return;
          }
          if (fault.status === 503) {
            gatewayStats.injected503Count += 1;
            res.writeHead(503, {
              'Content-Type': 'application/json',
              'Cache-Control': 'private, no-store',
            });
            res.end(JSON.stringify({ error: 'preview_unavailable' }));
            return;
          }
        }
      }
      if (parsed.action === 'enrichment_cancel') gatewayStats.enrichmentCancelCalls += 1;
      if (parsed.action === 'save_preparation_priorities') gatewayStats.prioritiesSaveCalls += 1;
    }

    res.on('close', () => {
      if (!res.writableEnded) gatewayStats.clientDisconnectsObserved += 1;
    });

    const webHeaders = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === 'string') webHeaders.set(k, v);
    }
    if (!webHeaders.has('x-forwarded-for')) webHeaders.set('x-forwarded-for', '192.0.2.77');

    const webReq = new Request(`${gatewayOrigin}${req.url}`, {
      method: 'POST',
      headers: webHeaders,
      body: rawBody,
    });

    let webRes;
    if (urlPath === '/api/wizard/admission-otp') {
      const h = createAdmissionHandler({
        kind: 'otp',
        enabled: () => true,
        readCookie: async (name) => cookies[name],
        service: currentGatewayService,
      });
      webRes = await h(webReq);
    } else if (urlPath === '/api/wizard/admission-progress') {
      const h = createAdmissionHandler({
        kind: 'progress',
        enabled: () => true,
        includeHybridBootstrap: () => true,
        readCookie: async (name) => cookies[name],
        service: currentGatewayService,
      });
      webRes = await h(webReq);
    } else {
      const h = createPartialHandler({
        enabled: () => true,
        readCookie: async (name) => cookies[name],
        service: currentGatewayService,
        aiOptions: ({ service }) => ({
          env: currentGatewayAiEnv(),
          budgetStore: service.aiBudgetStore,
          enrichmentStore: service.aiEnrichmentStore,
          requireDbRevisionCheck: true,
        }),
      });
      webRes = await h(webReq);
    }

    const resBuf = Buffer.from(await webRes.arrayBuffer());
    if (process.env.QA_TRACE === '1') {
      console.log(`[TRACE] ${urlPath} action=${parsed.action || '-'} -> ${webRes.status} ${resBuf.toString('utf8').slice(0, 260)}`);
    }
    if (!res.writableEnded && !res.destroyed) {
      const outHeaders = { 'Content-Type': webRes.headers.get('content-type') || 'application/json' };
      const retryAfter = webRes.headers.get('retry-after');
      if (retryAfter) outHeaders['Retry-After'] = retryAfter;
      const setCookies = webRes.headers.getSetCookie?.() || [];
      if (setCookies.length) outHeaders['Set-Cookie'] = setCookies;
      res.writeHead(webRes.status, outHeaders);
      res.end(resBuf);
    }
    return;
  }

  // Forward all UI & static requests directly to real compiled Next.js 16.2.6 server
  const proxyReq = http.request(
    {
      hostname: '127.0.0.1',
      port: nextPort,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: `127.0.0.1:${nextPort}` },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );
  proxyReq.on('error', () => {
    if (!res.writableEnded) res.writeHead(502).end('next_upstream_error');
  });
  req.pipe(proxyReq);
});

const evidence = {
  executedAt: new Date().toISOString(),
  nodeVersion: process.version,
  realClockMode: REAL_CLOCK,
  commercialAiLocksOff: true,
  scenarios: {},
};

const executablePath = resolveChromiumExecutable(chromium);
let browser;

try {
  await waitForHttp(`http://127.0.0.1:${nextPort}/admission`);
  await new Promise((resolve) => gatewayServer.listen(0, '127.0.0.1', resolve));
  const gatewayPort = gatewayServer.address().port;
  gatewayOrigin = `http://127.0.0.1:${gatewayPort}`;

  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  const sendaAnswers = {
    step2: {
      businessName: 'Taller Acústico Senda',
      oneLiner: 'Fabricación e instalación de paneles acústicos artesanales de madera para estudios de grabación y restaurantes',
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
  };

  async function apiPostInContext(context, apiPath, body) {
    const r = await context.request.post(`${gatewayOrigin}${apiPath}`, {
      headers: { Origin: gatewayOrigin, 'Content-Type': 'application/json' },
      data: body,
      timeout: 150_000,
    });
    return { status: r.status(), json: await r.json() };
  }

  async function onboardTenant(context, { email, name, company, plan = 'growth', intent = 'growth', lang = 'es' }) {
    const reqRes = await apiPostInContext(context, '/api/wizard/admission-otp', {
      action: 'request',
      registration: { mode: 'register', email, lang, name, company, phone: '', plan, intent, consent: true },
    });
    assert.equal(reqRes.status, 200, `OTP request failed for ${email}: ${JSON.stringify(reqRes.json)}`);
    const latest = [...mailSink].reverse().find((m) => m.email === email && !m.used);
    assert.ok(latest?.code, `OTP not captured for ${email}`);

    // Wrong OTP -> 401
    const wrong = await apiPostInContext(context, '/api/wizard/admission-otp', {
      action: 'verify',
      code: latest.code === '000000' ? '000001' : '000000',
    });
    assert.equal(wrong.status, 401);

    // Valid OTP -> 200 + HttpOnly growth_admission_v2 cookie
    const ok = await apiPostInContext(context, '/api/wizard/admission-otp', {
      action: 'verify',
      code: latest.code,
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.verified, true);
    return { code: latest.code };
  }

  // =========================================================================
  // Z3: REAL E2E (OTP -> Progress v0->v1 -> Hybrid HMAC -> SQL 08 Priorities -> Reload -> CAS -> Stale -> OTP Re-entry/Rotation -> Multi-Tenant Isolation)
  // =========================================================================
  {
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 900 } });

    // Unlisted email denied 403
    const denied = await apiPostInContext(ctxA, '/api/wizard/admission-otp', {
      action: 'request',
      registration: { mode: 'register', email: 'unlisted@example.invalid', lang: 'es', name: 'No', company: 'NoCo', phone: '', plan: 'growth', intent: 'growth', consent: true },
    });
    assert.equal(denied.status, 403);

    await onboardTenant(ctxA, { email: TENANT_A, name: 'Senda Owner', company: 'Taller Acústico Senda', plan: 'growth', intent: 'growth', lang: 'es' });
    await onboardTenant(ctxB, { email: TENANT_B, name: 'Cumbre Owner', company: 'Automotriz Cumbre', plan: 'scale', intent: 'scale', lang: 'es' });

    // Save Wizard progress v0 -> v1 on real PostgreSQL
    const saveA1 = await apiPostInContext(ctxA, '/api/wizard/admission-progress', {
      action: 'save',
      version: 0,
      progress: { currentStep: 3, completedSteps: [1, 2], websiteUrl: null, lang: 'es', plan: 'growth', intent: 'growth', consent: true, answers: sendaAnswers },
    });
    assert.equal(saveA1.status, 200);
    assert.equal(saveA1.json.version, 1);

    // Stale CAS save -> 409
    const staleSave = await apiPostInContext(ctxA, '/api/wizard/admission-progress', {
      action: 'save',
      version: 0,
      progress: { currentStep: 3, completedSteps: [1, 2], websiteUrl: null, lang: 'es', plan: 'growth', intent: 'growth', consent: true, answers: sendaAnswers },
    });
    assert.equal(staleSave.status, 409);

    // Save hybrid context r0 -> r1 (real SQL 05)
    const ctxSaveA = await apiPostInContext(ctxA, '/api/wizard/partial-preview', {
      action: 'save_context',
      sourceVersion: 1,
      revision: 0,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'sales' },
    });
    assert.equal(ctxSaveA.status, 200);
    assert.equal(ctxSaveA.json.revision, 1);
    // Zero HMAC digests leaked in HTTP payload
    assert.equal(JSON.stringify(ctxSaveA.json).includes('confirmedHashes'), false);

    // Open real Next.js page in Chromium (ZERO page.route mocks!) and verify D1 (35s/fast Sol) + SQL 08 Priorities persistence across reload!
    aiState.mode = 'sol_ok';
    activeModelOnGateway = 'gpt-6.2-sol';
    const pageA = await ctxA.newPage();
    const pageErrorsA = [];
    pageA.on('pageerror', (e) => pageErrorsA.push(e.message));

    const tStartDet = Date.now();
    await pageA.goto(`${gatewayOrigin}/wizard/step/3?early_access=1&lang=es&plan=growth&intent=growth`);
    await pageA.getByRole('status').filter({ hasText: 'Sesión y progreso sincronizados' }).waitFor({ timeout: 20_000 });
    await pageA.getByRole('button', { name: 'Ver soluciones Growth OS' }).click();
    await pageA.getByRole('button', { name: /Ver borrador completo de 14 secciones/i }).click();
    await pageA.locator('[data-full-status="full_candidate_deterministic"]').waitFor({ timeout: 15_000 });
    const detMs = Date.now() - tStartDet;
    assert.ok((await pageA.locator('.dv041-root').count()) >= 1);

    // D1: Start real HTTP synthetic Sol enrichment (non-blocking) AND save SQL 08 priorities in real PostgreSQL while in-flight!
    await pageA.locator('[data-enrichment-run="true"]').click();
    await pageA.locator('[data-enrichment-status="running"]').waitFor({ timeout: 10_000 });

    await pageA.getByRole('button', { name: /Preparar mi cuenta/i }).first().click();
    await pageA.locator('#growth-commercial-preparation').waitFor({ timeout: 10_000 });
    await pageA.locator('[data-prep-opp="pilot_referral_partners"]').click();
    await pageA.locator('[data-prep-opp="pilot_quotes_followup"]').click();
    await pageA.locator('[data-prep-save="true"]').click();
    await pageA.locator('[data-priorities-saved="true"][data-priority-revision="1"]').waitFor({ timeout: 15_000 });

    // Wait for real HTTP synthetic Sol to finish -> upgrades UI seamlessly!
    await pageA.locator('[data-full-status="full_candidate_ai_assisted"]').waitFor({ timeout: REAL_CLOCK ? 50_000 : 15_000 });
    await pageA.locator('[data-enrichment-status="completed"]').waitFor({ timeout: 10_000 });
    assert.equal(aiState.calls.length, 1, 'D1 must invoke synthetic HTTP AI strictly once');

    // Reload page -> recovers BOTH completed AI diagnostic (0 new calls!) AND SQL 08 persisted priorities!
    await pageA.reload();
    await pageA.getByRole('status').filter({ hasText: 'Sesión y progreso sincronizados' }).waitFor({ timeout: 20_000 });
    await pageA.getByRole('button', { name: 'Ver soluciones Growth OS' }).click();
    await pageA.getByRole('button', { name: /Ver borrador completo de 14 secciones/i }).click();
    await pageA.locator('[data-full-status="full_candidate_ai_assisted"]').waitFor({ timeout: 15_000 });
    assert.equal(aiState.calls.length, 1, 'Reload after D1 must NOT re-call provider');
    await pageA.getByRole('button', { name: /Preparar mi cuenta/i }).first().click();
    await pageA.locator('[data-priorities-saved="true"][data-priority-revision="1"]').waitFor({ timeout: 10_000 });
    assert.equal(await pageA.locator('[data-prep-opp="pilot_referral_partners"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await pageA.locator('[data-prep-opp="pilot_quotes_followup"]').getAttribute('aria-pressed'), 'true');
    assert.equal(pageErrorsA.length, 0, `D1/Z3 page errors: ${pageErrorsA.join('; ')}`);

    // Verify Tenant B sees ZERO of Tenant A's data (strict multi-tenant isolation in real DB!)
    const recB = await apiPostInContext(ctxB, '/api/wizard/admission-progress', { action: 'recover' });
    assert.equal(recB.status, 200);
    assert.equal(recB.json.found, false);
    assert.equal(recB.json.hybridBootstrap?.persistedPriorities, undefined);

    // Verify OTP re-entry & cookie rotation preserves SQL 08 priorities and invalidates old session cookie!
    const oldCookiesA = await ctxA.cookies(gatewayOrigin);
    const oldSessionVal = oldCookiesA.find((c) => c.name === 'growth_admission_v2')?.value;
    assert.ok(oldSessionVal);

    // Bypass 60s resend bucket only for synthetic test clock check via fresh budget row clear on resend bucket
    await withPg(() => db.exec("DELETE FROM growth_admission_private.budget WHERE kind = 'resend';"));
    const recoverReq = await apiPostInContext(ctxA, '/api/wizard/admission-otp', {
      action: 'request',
      registration: { mode: 'recover', email: TENANT_A, lang: 'es' },
    });
    assert.equal(recoverReq.status, 200);
    const recOtpMsg = [...mailSink].reverse().find((m) => m.email === TENANT_A && !m.used);
    const recVerify = await apiPostInContext(ctxA, '/api/wizard/admission-otp', {
      action: 'verify',
      code: recOtpMsg.code,
    });
    assert.equal(recVerify.status, 200);
    const newSessionVal = (await ctxA.cookies(gatewayOrigin)).find((c) => c.name === 'growth_admission_v2')?.value;
    assert.notEqual(newSessionVal, oldSessionVal, 'OTP re-entry must rotate session cookie');

    // Old cookie MUST immediately return 401
    const oldCookieProbe = await fetch(`${gatewayOrigin}/api/wizard/admission-progress`, {
      method: 'POST',
      headers: { Origin: gatewayOrigin, 'Content-Type': 'application/json', Cookie: `growth_admission_v2=${oldSessionVal}` },
      body: JSON.stringify({ action: 'recover' }),
    });
    assert.equal(oldCookieProbe.status, 401, 'Old rotated session cookie must be rejected 401');

    // New rotated cookie recovers draft + hybrid + SQL 08 priorities
    const newRecover = await apiPostInContext(ctxA, '/api/wizard/admission-progress', { action: 'recover' });
    assert.equal(newRecover.status, 200);
    assert.equal(newRecover.json.version, 1);
    assert.deepEqual(newRecover.json.hybridBootstrap.persistedPriorities.selectedKeys, [
      'pilot_referral_partners',
      'pilot_quotes_followup',
    ]);

    evidence.scenarios.Z3_and_D1 = {
      status: 'PASS',
      deterministicRenderMs: detMs,
      syntheticAiCalls: aiState.calls.length,
      prioritiesPersistedAcrossReloadAndOtpRotation: true,
      oldCookieRejected401: true,
      crossTenantIsolated: true,
      pageErrors: 0,
    };
    console.log('PASS Z3 + D1: Real PostgreSQL OTP, SQL 08 priorities, non-blocking Sol enrichment, reload, OTP rotation & A/B isolation');
    await ctxA.close();
    await ctxB.close();
  }

  // =========================================================================
  // D2 (CRITICAL): REAL HARD BROWSER TCP DISCONNECT (`page.close()` + `context.close()`) MID-FLIGHT + RECOVERY VIA `enrichment_status`!
  // =========================================================================
  {
    const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await onboardTenant(ctx1, { email: TENANT_C, name: 'Bruma Owner', company: 'Taller Acústico Senda', plan: 'growth', intent: 'growth', lang: 'es' });
    await apiPostInContext(ctx1, '/api/wizard/admission-progress', {
      action: 'save',
      version: 0,
      progress: { currentStep: 3, completedSteps: [1, 2], websiteUrl: null, lang: 'es', plan: 'growth', intent: 'growth', consent: true, answers: sendaAnswers },
    });
    await apiPostInContext(ctx1, '/api/wizard/partial-preview', {
      action: 'save_context',
      sourceVersion: 1,
      revision: 0,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: {},
    });

    const savedCookies = await ctx1.cookies(gatewayOrigin);
    aiState.mode = 'neon_hold';
    activeModelOnGateway = 'gemini-4-neon';
    const callsBeforeD2 = aiState.calls.length;
    const runCallsBeforeD2 = gatewayStats.enrichmentRunCalls;

    const page1 = await ctx1.newPage();
    await page1.goto(`${gatewayOrigin}/wizard/step/3?early_access=1&lang=es&plan=growth&intent=growth`);
    await page1.getByRole('status').filter({ hasText: 'Sesión y progreso sincronizados' }).waitFor({ timeout: 20_000 });
    await page1.getByRole('button', { name: 'Ver soluciones Growth OS' }).click();
    await page1.getByRole('button', { name: /Ver borrador completo de 14 secciones/i }).click();
    await page1.locator('[data-full-status="full_candidate_deterministic"]').waitFor({ timeout: 15_000 });
    await page1.locator('[data-enrichment-run="true"]').click();
    await page1.locator('[data-enrichment-status="running"]').waitFor({ timeout: 10_000 });

    // Wait until real HTTP request has landed on Synthetic AI Provider server
    await waitUntil(() => aiState.calls.length >= callsBeforeD2 + 1, 'D2_provider_call');
    if (REAL_CLOCK) await new Promise((r) => setTimeout(r, 15_000));

    // REAL HARD BROWSER DISCONNECT: close page AND entire BrowserContext (TCP socket teardown!)
    const disconnectsBeforeD2 = gatewayStats.clientDisconnectsObserved;
    await page1.close();
    await ctx1.close();
    await waitUntil(() => gatewayStats.clientDisconnectsObserved > disconnectsBeforeD2, 'D2_tcp_disconnect_observed', 5_000);

    // Open a BRAND-NEW BrowserContext with the same verified session cookie (simulating reopened tab after disconnect)
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx2.addCookies(savedCookies);
    const page2 = await ctx2.newPage();
    const pageErrors2 = [];
    page2.on('pageerror', (e) => pageErrors2.push(e.message));

    await page2.goto(`${gatewayOrigin}/wizard/step/3?early_access=1&lang=es&plan=growth&intent=growth`);
    await page2.getByRole('status').filter({ hasText: 'Sesión y progreso sincronizados' }).waitFor({ timeout: 20_000 });
    await page2.getByRole('button', { name: 'Ver soluciones Growth OS' }).click();
    await page2.getByRole('button', { name: /Ver borrador completo de 14 secciones/i }).click();

    // Immediately shows deterministic 14 sections + detects durable DB job is still `running` with 0 duplicate enrichment_run calls!
    await page2.locator('[data-full-status="full_candidate_deterministic"]').waitFor({ timeout: 15_000 });
    await page2.locator('[data-enrichment-status="running"]').waitFor({ timeout: 15_000 });
    assert.equal(gatewayStats.enrichmentRunCalls - runCallsBeforeD2, 1, 'Reconnect MUST NOT fire duplicate enrichment_run');

    // Now release the held Neon HTTP response -> server commits durably to PostgreSQL -> new tab polls enrichment_status & upgrades!
    const statusCallsBeforeD2 = gatewayStats.enrichmentStatusCalls;
    if (!REAL_CLOCK) aiState.releaseAll();
    await page2.locator('[data-full-status="full_candidate_ai_assisted"]').waitFor({ timeout: REAL_CLOCK ? 95_000 : 20_000 });
    await page2.locator('[data-enrichment-status="completed"]').waitFor({ timeout: 10_000 });
    assert.equal(aiState.calls.length - callsBeforeD2, 1, 'D2 must execute strictly 1 synthetic provider call across hard TCP disconnect');
    assert.equal(pageErrors2.length, 0);

    // AUT-Z3 invariant: verify untouched SQL 01 `recover` bucket (15/600s) was NEVER exhausted during 65s Neon disconnect recovery!
    const d2BudgetRow = await withPg(() =>
      db.query("SELECT coalesce(max(used), 0)::int AS max_used FROM growth_admission_private.budget WHERE operation = 'recover' AND kind = 'secondary'")
    );
    const d2RecoverMaxUsed = d2BudgetRow.rows[0].max_used;
    const d2StatusPolls = gatewayStats.enrichmentStatusCalls - statusCallsBeforeD2;
    assert.ok(d2RecoverMaxUsed <= 11, `D2 65s recovery must stay comfortably below SQL 01 15/600s cap (used=${d2RecoverMaxUsed})`);
    assert.ok(d2StatusPolls <= 6, `D2 adaptive polling must stay <= 6 status polls (polls=${d2StatusPolls})`);

    evidence.scenarios.D2_real_tcp_disconnect = {
      status: 'PASS',
      hardContextClosedMidFlight: true,
      clientDisconnectsObservedByGateway: gatewayStats.clientDisconnectsObserved,
      syntheticAiCalls: aiState.calls.length - callsBeforeD2,
      enrichmentRunCalls: gatewayStats.enrichmentRunCalls - runCallsBeforeD2,
      enrichmentStatusPolls: d2StatusPolls,
      sql01RecoverBucketMaxUsedOutOf15: d2RecoverMaxUsed,
      recoveredInFreshBrowserContext: true,
    };
    console.log(`PASS D2: Real hard browser TCP disconnect mid-flight (Neon) recovered in brand-new BrowserContext with 1 provider call (polls=${d2StatusPolls}, SQL01 recover=${d2RecoverMaxUsed}/15)`);

    // =========================================================================
    // D2b (AUT-Z3): REAL CHROMIUM HTTP 429 + Retry-After + TRANSIENT 503 RECOVERY & IDEMPOTENCY!
    // =========================================================================
    {
      await withPg(() => db.exec('DELETE FROM growth_admission_private.budget;'));
      await withPg(() =>
        db.exec(`
          UPDATE growth_admission_private.ai_budget_policies
          SET global_cap_micro_usd = 5000000, per_business_cap_micro_usd = 5000000
          WHERE policy_key = '${DEFAULT_SYNTHETIC_POLICY_KEY}';
        `)
      );
      const saveD2b = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
        action: 'save_context',
        sourceVersion: 1,
        revision: 1,
        confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
        optionalAnswers: { goal: 'retention' },
      });
      assert.equal(saveD2b.status, 200);
      assert.equal(saveD2b.json.revision, 2);

      // Start enrichment job on server, hold it while browser reloads and hits 429 (Retry-After) then 503!
      aiState.mode = 'd2b_hold';
      activeModelOnGateway = 'gemini-4-neon';
      const callsBeforeD2b = aiState.calls.length;
      const runsBeforeD2b = gatewayStats.enrichmentRunCalls;
      const d2bRunPromise = apiPostInContext(ctx2, '/api/wizard/partial-preview', {
        action: 'enrichment_run',
        sourceVersion: 1,
        contextRevision: 2,
        confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
        optionalAnswers: { goal: 'retention' },
      });
      await waitUntil(() => aiState.calls.length >= callsBeforeD2b + 1, 'D2b_provider_call');

      const retryAfterSec = REAL_CLOCK ? 6 : 3;
      statusPollTimestamps.length = 0;
      statusPollFaultQueue.push({ status: 429, retryAfterSeconds: retryAfterSec }, { status: 503 });

      await page2.reload();
      await page2.getByRole('status').filter({ hasText: 'Sesión y progreso sincronizados' }).waitFor({ timeout: 20_000 });
      await page2.getByRole('button', { name: 'Ver soluciones Growth OS' }).click();
      await page2.getByRole('button', { name: /Ver borrador completo de 14 secciones/i }).click();
      await page2.locator('[data-enrichment-status="running"]').waitFor({ timeout: 15_000 });

      // Browser receives injected 429 + Retry-After -> MUST display backoff_429 state without abandoning!
      await page2.locator('[data-enrichment-poll-state="backoff_429"]').waitFor({ timeout: 15_000 });
      // After Retry-After elapses, browser retries and receives injected 503 -> MUST enter backoff_transient!
      await page2.locator('[data-enrichment-poll-state="backoff_transient"]').waitFor({ timeout: 20_000 });

      // Verify browser strictly respected Retry-After between poll #1 (429) and poll #2 (503)!
      assert.ok(statusPollTimestamps.length >= 2, 'Expected at least 2 status polls after 429');
      const observedRetryGapMs = statusPollTimestamps[1] - statusPollTimestamps[0];
      assert.ok(
        observedRetryGapMs >= retryAfterSec * 1000 - 300,
        `Browser must honor Retry-After (${retryAfterSec}s), observed gap=${observedRetryGapMs}ms`
      );

      // Release server Neon job -> next bounded backoff poll recovers completed diagnostic with 0 duplicates!
      if (!REAL_CLOCK) aiState.releaseAll();
      const d2bRes = await d2bRunPromise;
      assert.equal(d2bRes.status, 200);
      assert.equal(d2bRes.json.status, 'completed', `D2b enrichment_run must complete cleanly, got ${JSON.stringify(d2bRes.json)}`);
      await page2.locator('[data-full-status="full_candidate_ai_assisted"]').waitFor({ timeout: REAL_CLOCK ? 90_000 : 25_000 });
      await page2.locator('[data-enrichment-status="completed"]').waitFor({ timeout: 10_000 });
      assert.equal(aiState.calls.length - callsBeforeD2b, 1, 'D2b 429+503 recovery must invoke AI provider strictly once');
      assert.equal(gatewayStats.enrichmentRunCalls - runsBeforeD2b, 1, 'D2b 429+503 recovery must NEVER duplicate enrichment_run');

      // Restore tight cap ($0.42) on lab_synthetic_qa so D3 (~$0.28 reserve after D2+D2b ~$0.08) runs real timeout and D3b is blocked pre-network by SQL 06!
      await withPg(() =>
        db.exec(`
          UPDATE growth_admission_private.ai_budget_policies
          SET global_cap_micro_usd = 1500000, per_business_cap_micro_usd = 420000
          WHERE policy_key = '${DEFAULT_SYNTHETIC_POLICY_KEY}';
        `)
      );

      evidence.scenarios.D2b_429_retry_after_and_503_recovery = {
        status: 'PASS',
        retryAfterSecondsSent: retryAfterSec,
        observedRetryGapMs,
        injected429Handled: true,
        injected503Handled: true,
        syntheticAiCalls: 1,
        enrichmentRunCalls: 1,
        recoveredCompleted: true,
      };
      console.log(`PASS D2b: Real Chromium HTTP 429 (Retry-After=${retryAfterSec}s, observed=${observedRetryGapMs}ms) + 503 transient backoff recovered with 1 provider call & 0 duplicates`);
    }

    // Reset ephemeral SQL 01 rolling window before distinct scenarios D3..D4 (D2 itself ran 100% untouched under SQL 01!)
    await withPg(() => db.exec('DELETE FROM growth_admission_private.budget;'));

    // =========================================================================
    // D3, D4, D5, D6, D7: Real HTTP Timeout, P0-3 DB Revision Race, Guardrails/502/Malformed/Oversize, Concurrency/Caps & Triple-Lock OFF
    // =========================================================================
    // Advance hybrid context r2 -> r3 for clean job_id on Tenant C for D3 (Real AbortSignal.timeout!)
    const ctxR3 = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
      action: 'save_context',
      sourceVersion: 1,
      revision: 2,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'leads' },
    });
    assert.equal(ctxR3.status, 200);
    assert.equal(ctxR3.json.revision, 3);

    // D3: Real HTTP stall > AbortSignal.timeout
    activeTimeoutMsOnGateway = REAL_CLOCK ? 95_000 : 5_000;
    aiState.mode = 'stall_timeout';
    activeModelOnGateway = 'gpt-6.2-sol';
    const callsBeforeD3 = aiState.calls.length;
    const d3Res = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
      action: 'enrichment_run',
      sourceVersion: 1,
      contextRevision: 3,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'leads' },
    });
    assert.equal(d3Res.status, 200);
    assert.equal(d3Res.json.status, 'failed_timeout');
    assert.equal(d3Res.json.fallbackUsed, true);
    assert.equal(aiState.calls.length - callsBeforeD3, 1, 'D3 timeout must trigger 0 retries');
    const d3Db = await withPg(() =>
      db.query(
        "SELECT j.status AS j_status, j.result_payload, r.status AS r_status FROM growth_admission_private.ai_enrichment_jobs j JOIN growth_admission_private.ai_budget_reservations r ON r.idempotency_key = j.job_id WHERE j.job_id = $1",
        [d3Res.json.jobId]
      )
    );
    assert.equal(d3Db.rows[0].j_status, 'failed_timeout');
    assert.equal(d3Db.rows[0].result_payload, null);
    assert.equal(d3Db.rows[0].r_status, 'at_risk');
    evidence.scenarios.D3_real_http_timeout = { status: 'PASS', timeoutMs: activeTimeoutMsOnGateway, retries: 0, dbJobStatus: 'failed_timeout', dbBudgetStatus: 'at_risk' };
    console.log('PASS D3: Real AbortSignal.timeout -> failed_timeout + at_risk + 0 retries');

    // D3b: Verify SQL 06 per_business_cap hard denial blocks network call cleanly on exclusive `lab_synthetic_qa` policy (0 HTTP calls)!
    // Tenant C already exhausted `lab_synthetic_qa`'s $0.35 per-business cap via D2 + D2b + D3 `at_risk`.
    const saveCap = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
      action: 'save_context',
      sourceVersion: 1,
      revision: 3,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'sales', obstacle: 'followup' },
    });
    assert.equal(saveCap.status, 200);
    assert.equal(saveCap.json.revision, 4);
    activeModelOnGateway = 'gpt-6.2-sol';
    const beforeCapCalls = aiState.calls.length;
    const capRes = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
      action: 'enrichment_run',
      sourceVersion: 1,
      contextRevision: 4,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'sales', obstacle: 'followup' },
    });
    assert.equal(capRes.status, 200);
    assert.equal(capRes.json.applied, false);
    assert.equal(capRes.json.fallbackUsed, true);
    assert.equal(aiState.calls.length, beforeCapCalls, 'SQL 06 per-business cap must block BEFORE any HTTP call');

    // D4: Real P0-3 transactional DB revision race (edit context r5 -> r6 while r5 enrichment is in flight!)
    await withPg(() =>
      db.exec(`
        UPDATE growth_admission_private.ai_budget_policies
        SET global_cap_micro_usd = 5000000, per_business_cap_micro_usd = 5000000
        WHERE policy_key = '${DEFAULT_SYNTHETIC_POLICY_KEY}';
      `)
    );

    const ctxR5 = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
      action: 'save_context',
      sourceVersion: 1,
      revision: 4,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'appointments' },
    });
    assert.equal(ctxR5.json.revision, 5);
    aiState.mode = 'manual_hold';
    activeModelOnGateway = 'gemini-4-neon';
    const callsBeforeD4 = aiState.calls.length;
    const d4Promise = apiPostInContext(ctx2, '/api/wizard/partial-preview', {
      action: 'enrichment_run',
      sourceVersion: 1,
      contextRevision: 5,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'appointments' },
    });
    await waitUntil(() => aiState.calls.length >= callsBeforeD4 + 1, 'D4_provider_call');

    // Mutate real DB hybrid_context to r6 mid-flight!
    const ctxR6 = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
      action: 'save_context',
      sourceVersion: 1,
      revision: 5,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'retention' },
    });
    assert.equal(ctxR6.json.revision, 6);
    aiState.releaseAll();
    const d4Res = await d4Promise;
    assert.equal(d4Res.json.applied, false);
    assert.equal(d4Res.json.staleRejected, true);
    assert.equal(d4Res.json.status, 'superseded');
    evidence.scenarios.D4_p03_revision_race = { status: 'PASS', staleRejected: true, finalStatus: d4Res.json.status };
    console.log('PASS D4: P0-3 transactional DB revision race rejected stale enrichment cleanly (superseded)');

    // D5: Real HTTP 502 + HTTP 302 redirect blocked (`redirect: 'error'`) + Malformed JSON + Oversize >512 KB + Guardrail Rejection -> clean deterministic fallback, 0 retries!
    // Reset ONLY the ephemeral SQL 01 rolling rate-limit window between synthetic phases so D5 does not sleep 60s on Tenant C.
    await withPg(() => db.exec("DELETE FROM growth_admission_private.budget;"));
    const d5Modes = [
      { mode: 'http_502', optGoal: 'mixed', optObs: undefined, expectBudget: 'at_risk' },
      { mode: 'redirect_302', optGoal: 'mixed', optObs: 'followup', expectBudget: 'at_risk' },
      { mode: 'malformed_json', optGoal: 'unknown', optObs: undefined, expectBudget: 'at_risk' },
      { mode: 'oversize_600kb', optGoal: 'sales', optObs: undefined, expectBudget: 'at_risk' },
      { mode: 'guardrail_violation', optGoal: 'leads', optObs: undefined, expectBudget: 'rejected_billed' },
    ];
    let curRev = 6;
    const d5Results = {};
    for (const item of d5Modes) {
      const optAnswers = item.optObs ? { goal: item.optGoal, obstacle: item.optObs } : { goal: item.optGoal };
      const saveC = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
        action: 'save_context',
        sourceVersion: 1,
        revision: curRev,
        confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
        optionalAnswers: optAnswers,
      });
      curRev = saveC.json.revision;
      aiState.mode = item.mode;
      aiState.delayMs = 50;
      activeModelOnGateway = 'gpt-6.2-sol';
      const beforeCalls = aiState.calls.length;
      const r = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
        action: 'enrichment_run',
        sourceVersion: 1,
        contextRevision: curRev,
        confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
        optionalAnswers: optAnswers,
      });
      assert.equal(r.status, 200);
      assert.equal(r.json.applied, false);
      assert.equal(r.json.fallbackUsed, true);
      assert.equal(aiState.calls.length - beforeCalls, 1, `D5 ${item.mode} must do 0 retries`);
      const row = await withPg(() =>
        db.query(
          'SELECT j.status AS j_status, j.result_payload, r.status AS r_status FROM growth_admission_private.ai_enrichment_jobs j JOIN growth_admission_private.ai_budget_reservations r ON r.idempotency_key = j.job_id WHERE j.job_id = $1',
          [r.json.jobId]
        )
      );
      assert.equal(row.rows[0].j_status, 'fallback');
      assert.equal(row.rows[0].result_payload, null);
      assert.equal(row.rows[0].r_status, item.expectBudget);
      d5Results[item.mode] = { dbJob: row.rows[0].j_status, dbBudget: row.rows[0].r_status, retries: 0 };
    }
    evidence.scenarios.D5_fallbacks_and_guardrails = { status: 'PASS', cases: d5Results };
    console.log('PASS D5: HTTP 502, HTTP 302 redirect denied, malformed JSON, >512KB oversize, and guardrail rejection -> clean fallback & 0 retries');

    // D6: Concurrent double-click deduplication + cached replay (exclusively on `lab_synthetic_qa`)
    await withPg(() => db.exec("DELETE FROM growth_admission_private.budget;"));
    const saveD6 = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
      action: 'save_context',
      sourceVersion: 1,
      revision: curRev,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'retention', obstacle: 'followup' },
    });
    curRev = saveD6.json.revision;
    aiState.mode = 'manual_hold';
    const beforeD6 = aiState.calls.length;
    const reqBodyD6 = {
      action: 'enrichment_run',
      sourceVersion: 1,
      contextRevision: curRev,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'retention', obstacle: 'followup' },
    };
    const p1 = apiPostInContext(ctx2, '/api/wizard/partial-preview', reqBodyD6);
    await waitUntil(() => aiState.calls.length >= beforeD6 + 1, 'D6_provider_call');
    const p2 = await apiPostInContext(ctx2, '/api/wizard/partial-preview', reqBodyD6);
    assert.equal(p2.json.status, 'running');
    assert.equal(p2.json.deduplicated, true);
    aiState.releaseAll();
    const r1 = await p1;
    assert.equal(r1.json.status, 'completed');
    const replay = await apiPostInContext(ctx2, '/api/wizard/partial-preview', reqBodyD6);
    assert.equal(replay.json.status, 'completed');
    assert.equal(replay.json.deduplicated, true);
    assert.equal(aiState.calls.length - beforeD6, 1, 'D6 concurrent double-click + replay must invoke provider strictly once');

    evidence.scenarios.D6_concurrency_and_idempotency = {
      status: 'PASS',
      syntheticAiCallsFor3Requests: aiState.calls.length - beforeD6,
      sql06PerBusinessCapBlockedPreNetwork: true,
      exclusivePolicyKeyUsed: DEFAULT_SYNTHETIC_POLICY_KEY,
    };
    console.log('PASS D6: Concurrent double-click + post-complete replay (1 call) + SQL 06 per-business cap pre-network denial (0 calls, exclusive lab_synthetic_qa)');

    // D7: Triple-lock commercial AI OFF verification (disable synthetic harness -> 0 AI bar, 0 SQL 06/07 calls, default_commercial=false)
    syntheticHarnessEnabledOnGateway = false;
    const offRes = await apiPostInContext(ctx2, '/api/wizard/partial-preview', {
      action: 'full_candidate',
      sourceVersion: 1,
      confirmed: ['step2.businessName', 'step2.oneLiner', 'step2.icpType'],
      optionalAnswers: { goal: 'retention', obstacle: 'followup' },
    });
    assert.equal(offRes.status, 200);
    assert.equal(offRes.json.enrichment.status, 'disabled');
    assert.equal(offRes.json.enrichment.reason, 'commercial_ai_disabled_by_default');
    assert.equal(offRes.json.aiExecution.commercialExecutionEnabled, false);

    // Final DB invariants across entire run: 0 outbox rows, 0 trial/plan mutations on new sessions, default_commercial STILL false!
    const finalAudit = await withPg(() =>
      db.query(`
        SELECT
          (SELECT commercial_execution_enabled FROM growth_admission_private.ai_budget_policies WHERE policy_key = 'default_commercial') AS default_comm_enabled,
          (SELECT count(*)::int FROM public.onboarding_form_outbox) AS outbox_rows,
          (SELECT count(*)::int FROM public.onboarding_sessions WHERE draft->>'historical' IS NULL AND (plan IS NOT NULL OR commercial_trial_started_at IS NOT NULL OR provision <> '{"status":"not_started"}'::jsonb)) AS mutated_new_sessions
      `)
    );
    assert.equal(finalAudit.rows[0].default_comm_enabled, false);
    assert.equal(finalAudit.rows[0].outbox_rows, 0);
    assert.equal(finalAudit.rows[0].mutated_new_sessions, 0);
    evidence.scenarios.D7_triple_lock_off = {
      status: 'PASS',
      defaultCommercialEnabled: false,
      outboxRows: 0,
      mutatedNewSessions: 0,
    };
    console.log('PASS D7: Triple-lock commercial AI strictly OFF (default_commercial=false, 0 outbox rows, 0 side effects)');

    await ctx2.close();
  }

  evidence.gatewayStats = gatewayStats;
  evidence.totalSyntheticAiCalls = aiState.calls.length;
  evidence.overall = 'PASS';

  if (process.env.QA_EVIDENCE_OUT) {
    fs.mkdirSync(path.dirname(process.env.QA_EVIDENCE_OUT), { recursive: true });
    fs.writeFileSync(process.env.QA_EVIDENCE_OUT, JSON.stringify(evidence, null, 2), 'utf8');
  }
  console.log('PASS qa-z3-z5-real-disconnect-e2e.mjs (ALL Z3 + D1..D7 scenarios verified)');
} finally {
  if (browser) await browser.close();
  gatewayServer.closeAllConnections?.();
  gatewayServer.close();
  synthAiServer.closeAllConnections?.();
  synthAiServer.close();
  nextProc.kill('SIGTERM');
  await db.close();
}
