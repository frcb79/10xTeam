// Reused from Piloto-Preflight-Acceso-20261213/preflight.mjs — wired to the already-integrated P1.1 motor
// and updated with allowlist-based OpenAI Structured Outputs & Gemini wire-schema serialization (15 dic 2026).
// Only synthetic cases. Metadata GETs require explicit --check-access. ZERO generation calls. ZERO prompts sent in GET.
// Local dv-output/1.1 contract & D1-D12 validation remain 100% untouched.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import plan from './plan.json' with { type: 'json' };
import fixtures from '../hybrid-preview/motor/05-tests-locales/test-cases-p1.1.json' with { type: 'json' };
import { generateDiagnosticV11 } from '../hybrid-preview/motor/04-motor-y-ejemplos/engine/prototype-engine-v1.1.mjs';
import { buildBatchedNarrativeRequest } from '../hybrid-preview/motor/04-motor-y-ejemplos/engine/ai-provider-bridge-local.mjs';
import { AI_RESPONSE_GUARDRAIL_PROMPT_ADDENDUM } from './response-guardrails.mjs';

const allow = Object.keys(plan.models);
const checkedModel = (m) => {
  if (!allow.includes(m)) throw new Error('model_denied');
  return m;
};
const sha = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const bytes = (x) => Buffer.byteLength(JSON.stringify(x));

export const OPENAI_ALLOWED_SCHEMA_KEYWORDS = Object.freeze([
  'type',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'enum',
  'description',
  'anyOf',
]);

export const OPENAI_STRUCTURED_LIMITS = Object.freeze({
  maxObjectDepth: 5,
  maxTotalProperties: 100,
  maxTotalEnumValues: 500,
  maxCombinedNameEnumChars: 15_000,
});

function inferJsonType(val) {
  if (typeof val === 'string') return 'string';
  if (typeof val === 'boolean') return 'boolean';
  if (typeof val === 'number') return Number.isInteger(val) ? 'integer' : 'number';
  if (val === null) return 'null';
  throw new Error(`unsupported_const_type:${typeof val}`);
}

function buildConstraintHint(node) {
  const hints = [];
  if (typeof node.minItems === 'number' && typeof node.maxItems === 'number') {
    hints.push(
      node.minItems === node.maxItems
        ? `Exact array length: ${node.minItems} items.`
        : `Array length: ${node.minItems}..${node.maxItems} items.`
    );
  } else if (typeof node.minItems === 'number') {
    hints.push(`At least ${node.minItems} items.`);
  } else if (typeof node.maxItems === 'number') {
    hints.push(`At most ${node.maxItems} items.`);
  }
  if (typeof node.minLength === 'number' && typeof node.maxLength === 'number') {
    hints.push(`Length: ${node.minLength}..${node.maxLength} chars.`);
  } else if (typeof node.minLength === 'number') {
    hints.push(`Min length: ${node.minLength} chars.`);
  } else if (typeof node.maxLength === 'number') {
    hints.push(`Max length: ${node.maxLength} chars.`);
  }
  return hints.join(' ');
}

export function validateOpenAIStrictSchema(schema) {
  const errors = [];
  const allowedSet = new Set(OPENAI_ALLOWED_SCHEMA_KEYWORDS);
  let maxObjDepth = 0;
  let totalProps = 0;
  let totalEnumValues = 0;
  let combinedNameEnumChars = 0;

  if (!schema || typeof schema !== 'object' || schema.type !== 'object') {
    errors.push('$: root schema must have type=object');
    return { ok: false, errors, stats: { maxObjDepth, totalProps, totalEnumValues, combinedNameEnumChars } };
  }

  function walk(node, objDepth = 0, p = '$') {
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      errors.push(`${p}: invalid schema node`);
      return;
    }
    for (const k of Object.keys(node)) {
      if (!allowedSet.has(k)) errors.push(`${p}: disallowed keyword "${k}"`);
    }
    if (!('type' in node) && !('anyOf' in node)) {
      errors.push(`${p}: missing "type" or "anyOf"`);
    }
    if (Array.isArray(node.enum)) {
      totalEnumValues += node.enum.length;
      for (const ev of node.enum) {
        if (typeof ev === 'string') combinedNameEnumChars += ev.length;
      }
    }
    const nextObjDepth = node.type === 'object' ? objDepth + 1 : objDepth;
    if (nextObjDepth > maxObjDepth) maxObjDepth = nextObjDepth;

    if (node.type === 'object') {
      if (node.additionalProperties !== false) errors.push(`${p}: missing additionalProperties=false`);
      if (!node.properties || typeof node.properties !== 'object') {
        errors.push(`${p}: object missing properties`);
      } else {
        const keys = Object.keys(node.properties);
        const req = new Set(Array.isArray(node.required) ? node.required : []);
        for (const k of keys) {
          totalProps += 1;
          combinedNameEnumChars += k.length;
          if (!req.has(k)) errors.push(`${p}.${k}: property omitted from required[]`);
          walk(node.properties[k], nextObjDepth, `${p}.${k}`);
        }
        for (const rk of req) {
          if (!Object.hasOwn(node.properties, rk)) errors.push(`${p}.${rk}: required key missing from properties`);
        }
      }
    } else if (node.type === 'array') {
      if (!node.items) errors.push(`${p}: array missing items`);
      else walk(node.items, nextObjDepth, `${p}[]`);
    }
    if (Array.isArray(node.anyOf)) {
      if (p === '$') errors.push('$: anyOf not allowed at root');
      node.anyOf.forEach((b, i) => walk(b, nextObjDepth, `${p}.anyOf[${i}]`));
    }
  }

  walk(schema, 0, '$');

  if (maxObjDepth > OPENAI_STRUCTURED_LIMITS.maxObjectDepth) {
    errors.push(`maxObjectDepth=${maxObjDepth} exceeds ${OPENAI_STRUCTURED_LIMITS.maxObjectDepth}`);
  }
  if (totalProps > OPENAI_STRUCTURED_LIMITS.maxTotalProperties) {
    errors.push(`totalProperties=${totalProps} exceeds ${OPENAI_STRUCTURED_LIMITS.maxTotalProperties}`);
  }
  if (totalEnumValues > OPENAI_STRUCTURED_LIMITS.maxTotalEnumValues) {
    errors.push(`totalEnumValues=${totalEnumValues} exceeds ${OPENAI_STRUCTURED_LIMITS.maxTotalEnumValues}`);
  }
  if (combinedNameEnumChars > OPENAI_STRUCTURED_LIMITS.maxCombinedNameEnumChars) {
    errors.push(`combinedNameEnumChars=${combinedNameEnumChars} exceeds ${OPENAI_STRUCTURED_LIMITS.maxCombinedNameEnumChars}`);
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: { maxObjDepth, totalProps, totalEnumValues, combinedNameEnumChars },
  };
}

export function adaptSchemaForProvider(schema, provider) {
  if (!['openai', 'google'].includes(provider)) throw new Error(`unsupported_provider:${provider}`);
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
    throw new Error('schema_must_be_object');
  }

  function transform(node, p = '$') {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map((x, i) => transform(x, `${p}[${i}]`));

    if (provider === 'google') {
      const out = {};
      for (const [k, v] of Object.entries(node)) {
        if (k === 'const') {
          if (!('type' in node)) out.type = inferJsonType(v);
          out.enum = [v];
        } else if (k === 'properties' && v && typeof v === 'object') {
          const props = {};
          for (const [pk, pv] of Object.entries(v)) props[pk] = transform(pv, `${p}.${pk}`);
          out.properties = props;
        } else if (k === 'items') {
          out.items = transform(v, `${p}[]`);
        } else {
          out[k] = transform(v, `${p}.${k}`);
        }
      }
      return out;
    }

    const out = {};
    if ('const' in node) {
      out.type = 'type' in node ? node.type : inferJsonType(node.const);
      out.enum = [node.const];
    } else if ('type' in node) {
      out.type = node.type;
    }
    if ('enum' in node && !('const' in node)) out.enum = [...node.enum];
    if ('anyOf' in node && Array.isArray(node.anyOf)) {
      out.anyOf = node.anyOf.map((branch, idx) => transform(branch, `${p}.anyOf[${idx}]`));
    }
    if (out.type === 'object') {
      if (node.additionalProperties !== false) {
        throw new Error(`openai_strict_requires_additionalProperties_false:${p}`);
      }
      const rawProps = node.properties && typeof node.properties === 'object' ? node.properties : {};
      const propKeys = Object.keys(rawProps);
      const reqSet = new Set(Array.isArray(node.required) ? node.required : []);
      for (const pk of propKeys) {
        if (!reqSet.has(pk)) throw new Error(`openai_strict_requires_all_properties_in_required:${p}.${pk}`);
      }
      const props = {};
      for (const pk of propKeys) props[pk] = transform(rawProps[pk], `${p}.${pk}`);
      out.properties = props;
      out.required = [...(node.required || [])];
      out.additionalProperties = false;
    }
    if (out.type === 'array') {
      if (!node.items || typeof node.items !== 'object') {
        throw new Error(`openai_strict_array_requires_items:${p}`);
      }
      out.items = transform(node.items, `${p}[]`);
    }

    const baseDesc = typeof node.description === 'string' ? node.description.trim() : '';
    const hint = buildConstraintHint(node);
    const mergedDesc = [baseDesc, hint].filter(Boolean).join(' ').trim();
    if (mergedDesc) out.description = mergedDesc;
    return out;
  }

  const adapted = transform(schema, '$');
  if (provider === 'openai') {
    const audit = validateOpenAIStrictSchema(adapted);
    if (!audit.ok) throw new Error(`openai_strict_audit_failed:${audit.errors.join(' | ')}`);
  }
  return adapted;
}

export const CANARY_CONTRACT = Object.freeze({
  systemPrompt: 'Return a JSON object matching the schema. No extra text.',
  userPrompt: 'Return ok=true.',
  outputSchema: {
    type: 'object',
    properties: { ok: { type: 'boolean' } },
    required: ['ok'],
    additionalProperties: false,
  },
});

export function buildCandidateFromRequest(model, kind, requestContract) {
  checkedModel(model);
  if (!['canary', 'diagnostic'].includes(kind)) throw new Error('kind_denied');
  const provider = model.startsWith('gpt-') ? 'openai' : 'google';
  const max = plan[kind].billableOutput;
  const wireSchema = adaptSchemaForProvider(requestContract.outputSchema, provider);
  const systemPrompt =
    kind === 'diagnostic' &&
    typeof requestContract.systemPrompt === 'string' &&
    !requestContract.systemPrompt.includes('STRICT TRUTHFULNESS & COPY HYGIENE GUARDRAILS')
      ? `${requestContract.systemPrompt}\n${AI_RESPONSE_GUARDRAIL_PROMPT_ADDENDUM}`
      : requestContract.systemPrompt;
  const activeSectionsCount = Array.isArray(requestContract.activeSectionIds)
    ? requestContract.activeSectionIds.length
    : Object.keys(requestContract.outputSchema?.properties?.sections?.properties || {}).length;
  let body;
  let endpoint;
  if (provider === 'openai') {
    endpoint = 'https://api.openai.com/v1/chat/completions';
    // Omit `n` (default is 1; explicitly rejected by gpt-6.2-sol with HTTP 400).
    body = {
      model,
      messages: [
        { role: 'developer', content: systemPrompt },
        { role: 'user', content: requestContract.userPrompt },
      ],
      max_completion_tokens: max,
      stream: false,
      store: false,
      reasoning_effort: 'low',
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'growth_narrative',
          strict: true,
          schema: wireSchema,
        },
      },
    };
  } else {
    endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    // Adaptive thinking budget for gemini-4-neon: keep MEDIUM for full diagnostics (>4 active sections),
    // use LOW on compact/withheld diagnostics (<=4 active sections) to avoid excessive reasoning tokens.
    const neonThinkingLevel = kind === 'diagnostic' && activeSectionsCount > 4 ? 'MEDIUM' : 'LOW';
    body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: requestContract.userPrompt }] }],
      generationConfig: {
        candidateCount: 1,
        maxOutputTokens: max,
        responseMimeType: 'application/json',
        responseJsonSchema: wireSchema,
        thinkingConfig: {
          thinkingLevel: model === 'gemini-4-neon' ? neonThinkingLevel : 'LOW',
          includeThoughts: false,
        },
      },
    };
  }
  return {
    model,
    provider,
    endpoint,
    body,
    requestSHA256: sha(body),
    bodyBytes: bytes(body),
    schemaBytes: bytes(wireSchema),
    status: 'wire_adapted_provider_compatible',
  };
}

export function buildCandidate(model, caseId) {
  checkedModel(model);
  const kind = caseId === 'canary' ? 'canary' : 'diagnostic';
  if (kind === 'diagnostic' && ![plan.round1, ...plan.round2, plan.round3Optional].includes(caseId)) {
    throw new Error('case_denied');
  }
  const c =
    kind === 'canary'
      ? CANARY_CONTRACT
      : buildBatchedNarrativeRequest(
          generateDiagnosticV11(fixtures.benchmarkP11Cases.find((x) => x.id === caseId).intake)
        );
  return {
    ...buildCandidateFromRequest(model, kind, c),
    caseId,
  };
}

export async function checkAccess(model, { env = process.env, fetcher = fetch } = {}) {
  checkedModel(model);
  const g = model.startsWith('gemini-');
  const key = g ? env.GROWTH_LAB_GEMINI_API_KEY : env.GROWTH_LAB_OPENAI_API_KEY;
  if (!key) return { model, provider: g ? 'google' : 'openai', status: 'missing_lab_key' };
  const url = g
    ? `https://generativelanguage.googleapis.com/v1beta/models/${model}`
    : `https://api.openai.com/v1/models/${model}`;
  const headers = g ? { 'x-goog-api-key': key } : { Authorization: `Bearer ${key}` };
  try {
    const r = await fetcher(url, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) {
      return {
        model,
        provider: g ? 'google' : 'openai',
        status: 'metadata_http_error',
        httpStatus: r.status,
      };
    }
    const d = await r.json();
    if ((g ? d.name : d.id) !== (g ? 'models/' + model : model)) {
      return { model, provider: g ? 'google' : 'openai', status: 'metadata_identity_mismatch' };
    }
    return {
      model,
      provider: g ? 'google' : 'openai',
      status: 'metadata_access_confirmed',
      generationAccess: 'not_run',
      billing: 'not_verified',
      ...(g
        ? {
            inputTokenLimit: d.inputTokenLimit ?? null,
            outputTokenLimit: d.outputTokenLimit ?? null,
            generateContentListed:
              Array.isArray(d.supportedGenerationMethods) &&
              d.supportedGenerationMethods.includes('generateContent'),
          }
        : {}),
    };
  } catch {
    return { model, provider: g ? 'google' : 'openai', status: 'metadata_transport_error' };
  }
}

export function offlineReport() {
  return allow.flatMap((m) =>
    ['canary', plan.round1, ...plan.round2, plan.round3Optional].map((c) => {
      const { body: _ignored, ...info } = buildCandidate(m, c);
      return info;
    })
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length && !(args.length === 1 && args[0] === '--check-access')) {
    throw new Error('argument_denied');
  }
  const report = {
    generation: 'BLOCKED',
    authorizedSpendUSD: 0,
    historicalReferenceModels: ['claude-haiku-5-5', 'claude-sonnet-5-5'],
    requests: offlineReport(),
    access: [],
  };
  for (const m of allow) {
    report.access.push(args.length ? await checkAccess(m) : { model: m, status: 'not_run' });
  }
  console.log(JSON.stringify(report, null, 2));
}
