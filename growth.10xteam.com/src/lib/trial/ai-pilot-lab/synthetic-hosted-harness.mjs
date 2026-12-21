// Strictly LAB-only, fail-closed synthetic AI provider harness for zero-cost disconnect & timeout certification (AUT-Z1 / BLK-07).
// Guarantees:
//   1. NEVER activates in production (`VERCEL_ENV === 'production'` or `VERCEL_ENV !== 'preview'`).
//   2. NEVER activates if EITHER commercial AI server lock is ON (`GROWTH_AI_COMMERCIAL_ENABLED` or `GROWTH_AI_PG_BUDGET_MIGRATION_CERTIFIED`).
//   3. NEVER activates if ANY real LLM provider API key exists in `env` (OpenAI, Gemini, Anthropic).
//   4. Strictly restricted to literal IPv4 loopback `http://127.0.0.1:<port>/synthetic-ai` (ZERO external HTTPS, ZERO `localhost`/other hosts,
//      ZERO arbitrary paths/queries/credentials; paired with `redirect: 'error'` in transports). Any future hosted endpoint requires explicit
//      authorization and a dedicated allowlist.
//   5. Forces `executionContext = 'lab_synthetic'` EXCLUSIVELY on policy row `lab_synthetic_qa`,
//      leaving `default_commercial.commercial_execution_enabled = false` 100% untouched.
import { createHmac } from 'node:crypto';

const HEX_64 = /^[0-9a-f]{64}$/;
const PORT_NUM = /^[1-9][0-9]{0,4}$/;
const FORBIDDEN_REAL_KEY_ENVS = [
  'GROWTH_AI_OPENAI_API_KEY',
  'GROWTH_AI_GEMINI_API_KEY',
  'GROWTH_LAB_OPENAI_API_KEY',
  'GROWTH_LAB_GEMINI_API_KEY',
  'OPENAI_API_KEY',
  'GOOGLE_AI_API_KEY',
  'ANTHROPIC_API_KEY',
];
const FORBIDDEN_HOST_PATTERNS = [
  /(^|\.)openai\.com$/i,
  /(^|\.)googleapis\.com$/i,
  /(^|\.)anthropic\.com$/i,
];

export const DEFAULT_SYNTHETIC_POLICY_KEY = 'lab_synthetic_qa';
export const CONTROLLED_SYNTHETIC_ENDPOINT_PATH = '/synthetic-ai';

export function isAllowedSyntheticEndpointUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim() || rawUrl.length > 512) {
    return { ok: false, reason: 'synthetic_endpoint_missing' };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'synthetic_endpoint_invalid_url' };
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return { ok: false, reason: 'synthetic_endpoint_credentials_or_query_denied' };
  }
  const host = parsed.hostname.toLowerCase();
  if (FORBIDDEN_HOST_PATTERNS.some((rx) => rx.test(host))) {
    return { ok: false, reason: 'real_provider_host_denied' };
  }
  if (parsed.protocol !== 'http:') {
    return { ok: false, reason: 'synthetic_endpoint_loopback_http_only' };
  }
  if (host !== '127.0.0.1') {
    return { ok: false, reason: 'non_loopback_host_denied' };
  }
  if (!PORT_NUM.test(parsed.port)) {
    return { ok: false, reason: 'synthetic_endpoint_port_required' };
  }
  const port = Number(parsed.port);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    return { ok: false, reason: 'synthetic_endpoint_port_invalid' };
  }
  if (parsed.pathname !== CONTROLLED_SYNTHETIC_ENDPOINT_PATH) {
    return { ok: false, reason: 'synthetic_endpoint_path_denied' };
  }
  return {
    ok: true,
    url: `http://127.0.0.1:${port}${CONTROLLED_SYNTHETIC_ENDPOINT_PATH}`,
    isLoopback: true,
  };
}

export function resolveSyntheticHostedHarnessConfig(env = process.env) {
  if (!env || env.GROWTH_AI_SYNTHETIC_HOSTED_TEST !== 'true') {
    return { enabled: false, reason: 'synthetic_harness_disabled_by_default' };
  }
  if (env.VERCEL_ENV === 'production' || env.VERCEL_ENV !== 'preview') {
    return { enabled: false, reason: 'synthetic_harness_preview_only' };
  }
  // Fail closed if EITHER commercial AI lock is active: synthetic harness must NEVER mix with commercial execution.
  if (
    env.GROWTH_AI_COMMERCIAL_ENABLED === 'true' ||
    env.GROWTH_AI_PG_BUDGET_MIGRATION_CERTIFIED === 'true'
  ) {
    return { enabled: false, reason: 'commercial_locks_must_remain_off' };
  }
  // Fail closed if ANY real provider API key is configured in env (guarantees $0 paid LLM spend).
  for (const keyName of FORBIDDEN_REAL_KEY_ENVS) {
    if (typeof env[keyName] === 'string' && env[keyName].trim().length > 0) {
      return { enabled: false, reason: 'real_provider_key_present_denied' };
    }
  }
  const authKey = typeof env.GROWTH_AI_SYNTHETIC_AUTH_KEY === 'string' ? env.GROWTH_AI_SYNTHETIC_AUTH_KEY.trim() : '';
  if (!HEX_64.test(authKey)) {
    return { enabled: false, reason: 'synthetic_auth_key_invalid' };
  }
  const ep = isAllowedSyntheticEndpointUrl(env.GROWTH_AI_SYNTHETIC_ENDPOINT_URL);
  if (!ep.ok) {
    return { enabled: false, reason: ep.reason };
  }
  const rawPolicy =
    typeof env.GROWTH_AI_SYNTHETIC_POLICY_KEY === 'string' && env.GROWTH_AI_SYNTHETIC_POLICY_KEY.trim()
      ? env.GROWTH_AI_SYNTHETIC_POLICY_KEY.trim()
      : DEFAULT_SYNTHETIC_POLICY_KEY;
  if (rawPolicy !== DEFAULT_SYNTHETIC_POLICY_KEY) {
    return { enabled: false, reason: 'synthetic_policy_key_invalid' };
  }
  return {
    enabled: true,
    reason: 'synthetic_harness_active_zero_cost',
    endpointUrl: ep.url,
    authKey,
    policyKey: DEFAULT_SYNTHETIC_POLICY_KEY,
    executionContext: 'lab_synthetic',
    isLoopback: true,
  };
}

export function signSyntheticRequest({ authKey, model, idempotencyKey }) {
  if (!HEX_64.test(String(authKey || ''))) throw new Error('synthetic_auth_key_invalid');
  return createHmac('sha256', Buffer.from(authKey, 'hex'))
    .update(`10xteam/lab-synthetic-ai/v1\0${String(model || '')}\0${String(idempotencyKey || '')}`)
    .digest('hex');
}
