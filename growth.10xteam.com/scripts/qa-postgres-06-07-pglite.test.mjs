// Real disposable PostgreSQL certification test for SQL 06 (AI Budget Ledger), SQL 07 (AI Enrichment Jobs),
// and SQL 08 (Preparation Priorities) using embedded PostgreSQL WASM (`@electric-sql/pglite`) locally at $0.
// NOTE: PGlite runs real PostgreSQL SQL/PLpgSQL/constraints/RLS/triggers/ROLLBACK in a single connection.
// Multi-connection `FOR UPDATE` row-lock contention is tested separately in `.github/workflows/growth-isolated-qa.yml`
// via `ai-budget-ledger-concurrency.sh`, `ai-enrichment-jobs-concurrency.sh`, and `preparation-priorities-concurrency.sh` against PostgreSQL 16.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..');
const QA_DIR = path.join(REPO_ROOT, 'qa', 'growth-admission-ci');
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
const LOCAL_SQL_FILES = [
  '01-budget.candidate.sql',
  '02-persistence.candidate.sql',
  '03-resume.candidate.sql',
  '04-strategy-review.candidate.sql',
  '05-hybrid-context.candidate.sql',
  '06-ai-budget-ledger.candidate.sql',
  '07-ai-enrichment-jobs.candidate.sql',
  '08-preparation-priorities.candidate.sql',
];

async function tryLoadPGlite() {
  const candidates = [
    path.join(REPO_ROOT, 'growth.10xteam.com', 'node_modules', '@electric-sql', 'pglite', 'dist', 'index.js'),
    // Worktree fallback when node_modules is installed in sibling main repo
    path.resolve(REPO_ROOT, '..', '10xteam', 'growth.10xteam.com', 'node_modules', '@electric-sql', 'pglite', 'dist', 'index.js'),
  ];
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
  try {
    return execFileSync('git', ['-C', REPO_ROOT, 'show', `${PINNED_BASELINE_COMMIT}:${relPath}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    return null;
  }
}

test('SQL 06, 07 & 08 pass full schema application, PL/pgSQL assertions (including lease expiry & transactional revision check), clean rollback, and idempotent reapply on real disposable PostgreSQL (PGlite)', async (t) => {
  const PGlite = await tryLoadPGlite();
  if (!PGlite) {
    t.skip('@electric-sql/pglite not installed locally (covered by real postgres:16 CI job in growth-isolated-qa.yml)');
    return;
  }

  const baselineContents = BASELINE_FILES.map((rel) => ({ rel, sql: readBaselineSql(rel) }));
  if (baselineContents.some((x) => !x.sql)) {
    t.skip(`Pinned baseline commit ${PINNED_BASELINE_COMMIT} not present in local git history (covered by CI checkout)`);
    return;
  }

  const db = new PGlite();
  t.after(async () => {
    await db.close();
  });

  const stripPsqlMeta = (sql) => sql.replace(/^\s*\\[^\r\n]*$/gm, '');

  // 1. Setup roles + pinned baseline + SQL 01..07
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'setup.sql'), 'utf8')));
  for (const { sql } of baselineContents) {
    await db.exec(stripPsqlMeta(sql));
  }
  await db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS contact_leads_growth_early_access_email_uidx ON public.contact_leads(lower(btrim(email))) WHERE source='growth_contact' AND service_type='growth_early_access';"
  );
  for (const file of LOCAL_SQL_FILES) {
    await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, file), 'utf8')));
  }

  // 2. Execute full SQL 06 checks (double OFF lock, mandatory scope, OTP token-rotation stability, per-business cap, global cap, provider-independent idempotency, at_risk, overrun, reconciliation, grants/RLS)
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'ai-budget-ledger-checks.sql'), 'utf8')));

  // 3. Execute full SQL 07 checks (claim, deduplication, reload status recovery, cross-tenant cancel denial, logical cancellation fencing, stale revision superseding, P0-4 real 1s lease expiry inside complete without status poll, P0-3 transactional DB revision race & fail-closed, guardrail-rejected null payload, grants/RLS)
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'ai-enrichment-jobs-checks.sql'), 'utf8')));

  // 4. Execute full SQL 08 checks (P0-5 preparation priorities grants/RLS, strict closed-vocabulary rejection, CAS, idempotent retry, cross-version stale detection, A/B isolation, OTP token rotation, expiry, revocation, zero operational side effects)
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'preparation-priorities-checks.sql'), 'utf8')));

  // 5. Verify rollback of 08 + 07 + 06 cleanly removes ONLY 06/07/08 objects while preserving 01..05
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'preparation-priorities-rollback.sql'), 'utf8')));
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'ai-enrichment-jobs-rollback.sql'), 'utf8')));
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, 'ai-budget-ledger-rollback.sql'), 'utf8')));

  const afterRollback = await db.query(`
    SELECT
      to_regclass('growth_admission_private.ai_budget_policies') AS t_pol,
      to_regclass('growth_admission_private.ai_budget_reservations') AS t_res,
      to_regclass('growth_admission_private.ai_budget_events') AS t_evt,
      to_regclass('growth_admission_private.ai_enrichment_jobs') AS t_job,
      to_regclass('growth_admission_private.preparation_priorities') AS t_prep,
      to_regclass('growth_admission_private.binding') AS t_02_intact,
      to_regclass('growth_admission_private.hybrid_context') AS t_05_intact
  `);
  assert.equal(afterRollback.rows[0].t_pol, null);
  assert.equal(afterRollback.rows[0].t_res, null);
  assert.equal(afterRollback.rows[0].t_evt, null);
  assert.equal(afterRollback.rows[0].t_job, null);
  assert.equal(afterRollback.rows[0].t_prep, null);
  assert.ok(afterRollback.rows[0].t_02_intact, '02 binding table must remain intact after 06/07/08 rollback');
  assert.ok(afterRollback.rows[0].t_05_intact, '05 hybrid_context table must remain intact after 06/07/08 rollback');

  // 6. Reapply 06 + 07 + 08 cleanly and confirm commercial_execution_enabled defaults strictly to FALSE and 08 table starts empty
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, '06-ai-budget-ledger.candidate.sql'), 'utf8')));
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, '07-ai-enrichment-jobs.candidate.sql'), 'utf8')));
  await db.exec(stripPsqlMeta(fs.readFileSync(path.join(QA_DIR, '08-preparation-priorities.candidate.sql'), 'utf8')));
  const pol = await db.query(`
    SELECT commercial_execution_enabled, global_cap_micro_usd, per_business_cap_micro_usd, halted
    FROM growth_admission_private.ai_budget_policies
    WHERE policy_key = 'default_commercial'
  `);
  assert.equal(pol.rows.length, 1);
  assert.equal(pol.rows[0].commercial_execution_enabled, false);
  assert.equal(pol.rows[0].halted, false);
  assert.ok(Number(pol.rows[0].per_business_cap_micro_usd) <= Number(pol.rows[0].global_cap_micro_usd));
  const prepCount = await db.query('SELECT count(*)::integer AS n FROM growth_admission_private.preparation_priorities');
  assert.equal(prepCount.rows[0].n, 0);
});
