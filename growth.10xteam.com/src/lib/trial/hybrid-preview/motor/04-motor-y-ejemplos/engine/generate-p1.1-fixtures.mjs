/**
 * Generates all 26 P1.1 diagnostic outputs (10 preserved P1.0 + 16 independent P1.1 comparative
 * benchmark profiles) AND clean executive Markdown renderings for human & ChatGPT review.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateDiagnosticV11, applyEnrichmentV11, estimateTokenBreakdown } from './prototype-engine-v1.1.mjs';
import { renderDiagnosticMarkdown } from './render-markdown.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

const cases = JSON.parse(fs.readFileSync(path.join(ROOT, '05-tests-locales', 'test-cases-p1.1.json'), 'utf8'));

const dirP10 = path.join(ROOT, '04-motor-y-ejemplos', 'fixtures-p1.0-preserved');
const dirP11 = path.join(ROOT, '04-motor-y-ejemplos', 'fixtures-p1.1-benchmark');
const dirMd = path.join(ROOT, '04-motor-y-ejemplos', 'ejemplos-markdown');
fs.mkdirSync(dirP10, { recursive: true });
fs.mkdirSync(dirP11, { recursive: true });
fs.mkdirSync(dirMd, { recursive: true });

const tokenMetrics = [];

for (const c of cases.preservedP10Cases) {
  const out = generateDiagnosticV11(c.intake);
  fs.writeFileSync(path.join(dirP10, `${c.id}.output.json`), JSON.stringify(out, null, 2), 'utf8');
  tokenMetrics.push({ group: 'p1.0_preserved', id: c.id, level: out.intelligenceLevel, sectorId: out.businessContext.sectorId, ...estimateTokenBreakdown(out) });
}

for (const c of cases.benchmarkP11Cases) {
  let out = generateDiagnosticV11(c.intake);
  if (Array.isArray(c.enrichments)) {
    for (const e of c.enrichments) {
      out = applyEnrichmentV11(out, e.q, e.opt);
    }
  }
  fs.writeFileSync(path.join(dirP11, `${c.id}.output.json`), JSON.stringify(out, null, 2), 'utf8');
  tokenMetrics.push({ group: 'p1.1_benchmark', id: c.id, level: out.intelligenceLevel, sectorId: out.businessContext.sectorId, ...estimateTokenBreakdown(out) });
  if (c.renderMarkdown) {
    const md = renderDiagnosticMarkdown(out);
    fs.writeFileSync(path.join(dirMd, `${c.id}.md`), md, 'utf8');
  }
}

fs.writeFileSync(path.join(ROOT, '07-arquitectura-ia-y-presupuesto', 'token-measurements-p1.1.json'), JSON.stringify({
  measuredAt: '2026-12-09',
  estimatorNote: 'Conservative 3.8 characters per token across minified JSON (accounts for Spanish accents and JSON punctuation).',
  count: tokenMetrics.length,
  summary: {
    avgFullOutputTokens: Math.round(tokenMetrics.reduce((s, m) => s + m.fullOutputTokensEst, 0) / tokenMetrics.length),
    maxFullOutputTokens: Math.max(...tokenMetrics.map((m) => m.fullOutputTokensEst)),
    avgDeterministicEnvelopeTokens: Math.round(tokenMetrics.reduce((s, m) => s + m.deterministicEnvelopeTokensEst, 0) / tokenMetrics.length),
    avgLlmNarrative4TonesTokens: Math.round(tokenMetrics.reduce((s, m) => s + m.llmNarrative4TonesTokensEst, 0) / tokenMetrics.length),
    maxLlmNarrative4TonesTokens: Math.max(...tokenMetrics.map((m) => m.llmNarrative4TonesTokensEst)),
    avgLlmNarrativeOptimizedBaseToneTokens: Math.round(tokenMetrics.reduce((s, m) => s + m.llmNarrativeOptimizedBaseToneTokensEst, 0) / tokenMetrics.length),
    maxLlmNarrativeOptimizedBaseToneTokens: Math.max(...tokenMetrics.map((m) => m.llmNarrativeOptimizedBaseToneTokensEst))
  },
  items: tokenMetrics
}, null, 2), 'utf8');

console.log('GENERATED_P11_FIXTURES_OK', { p10Preserved: cases.preservedP10Cases.length, p11Benchmark: cases.benchmarkP11Cases.length, mdCount: cases.benchmarkP11Cases.filter((c) => c.renderMarkdown).length });
