/**
 * Executes 13 reproducible local simulated AI bridge scenarios (ZERO live network calls, ZERO paid API calls)
 * covering ALL 12 AI-eligible narrative sections + ChatGPT's exact regression cases (empty sections {},
 * unsupported property on s02, verbatim no-op echo, forbidden s08 mutation, D10/D11/D9 blocks, bypass $0, q12 refresh).
 * Writes evidence to `07-arquitectura-ia-y-presupuesto/ai-bridge-simulation-results.json`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  generateDiagnosticWithAIBridge,
  refreshSectionWithAIBridge,
  createSimulatedAIProvider,
  AI_VS_DETERMINISTIC_SECTION_PARTITION,
  VERIFIED_MODEL_CATALOG_20261209,
  PROPOSED_DIAGNOSTIC_TASK_ROUTING
} from './ai-provider-bridge-local.mjs';
import { validateSchema } from './intake-validator.mjs';
import { generateDiagnosticV11 } from './prototype-engine-v1.1.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

const CASES = JSON.parse(fs.readFileSync(path.join(ROOT, '05-tests-locales', 'test-cases-p1.1.json'), 'utf8'));
const OUTPUT_SCHEMA = JSON.parse(fs.readFileSync(path.join(ROOT, '03-contrato-salida', 'output.schema.v1.1.json'), 'utf8'));

function findIntake(id) {
  const all = [...CASES.preservedP10Cases, ...CASES.benchmarkP11Cases];
  const hit = all.find((c) => c.id === id);
  if (!hit) throw new Error(`Unknown case id: ${id}`);
  return hit.intake;
}

export async function runAllBridgeSimulations() {
  const scenarios = [];

  // SIM-01: Full 12-section happy path on Level 2 Mixed (`auto-mixed-enr-es`)
  const baseAuto = generateDiagnosticV11(findIntake('auto-mixed-enr-es'));
  const s1 = await generateDiagnosticWithAIBridge(findIntake('auto-mixed-enr-es'), {
    aiProvider: createSimulatedAIProvider('happy_path', 'anthropic:claude-sonnet-5-5'),
    businessId: 'sim-auto-mixed-12sec'
  });
  const s08Unchanged = JSON.stringify(baseAuto.sections.find((s) => s.id === 's08')) === JSON.stringify(s1.output.sections.find((s) => s.id === 's08'));
  const s14Unchanged = JSON.stringify(baseAuto.sections.find((s) => s.id === 's14')) === JSON.stringify(s1.output.sections.find((s) => s.id === 's14'));
  scenarios.push({
    scenarioId: 'SIM-01-full-12-narrative-sections-mixed-level2',
    caseId: 'auto-mixed-enr-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s1.output).length === 0,
    expectedMode: 'batched_ai_assisted',
    actualMode: s1.output.generationMode,
    mutatedSectionsCount: s1.bridgeTelemetry.mutatedSectionIds.length,
    deterministicS08AndS14ByteIdentical: s08Unchanged && s14Unchanged,
    passed: validateSchema(OUTPUT_SCHEMA, s1.output).length === 0
      && s1.output.generationMode === 'batched_ai_assisted'
      && s1.bridgeTelemetry.aiExecutionStatus === 'ai_success_full_active_coverage'
      && s1.bridgeTelemetry.mutatedSectionIds.length === 12
      && s08Unchanged && s14Unchanged
      && s1.output.sections.find((s) => s.id === 's03').payload.personas.length === 2
      && Array.isArray(s1.output.sections.find((s) => s.id === 's12').payload.tones.base)
      && s1.output.sections.find((s) => s.id === 's12').payload.tones.base.length === 4,
    telemetry: s1.bridgeTelemetry
  });

  // SIM-02: Hybrid Level 1 (`coffee-maint-min-es`: 10 active sections refined, withheld s05/s09 untouched!)
  const baseBruma = generateDiagnosticV11(findIntake('coffee-maint-min-es'));
  const s2 = await generateDiagnosticWithAIBridge(findIntake('coffee-maint-min-es'), {
    aiProvider: createSimulatedAIProvider('happy_path', 'anthropic:claude-sonnet-4-5'),
    businessId: 'sim-bruma-hybrid-10sec'
  });
  const withheldUntouched = ['s05', 's09'].every((id) => JSON.stringify(baseBruma.sections.find((s) => s.id === id)) === JSON.stringify(s2.output.sections.find((s) => s.id === id)));
  scenarios.push({
    scenarioId: 'SIM-02-hybrid-level1-10-active-2-withheld-preserved',
    caseId: 'coffee-maint-min-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s2.output).length === 0,
    expectedMode: 'batched_ai_assisted',
    actualMode: s2.output.generationMode,
    mutatedSectionsCount: s2.bridgeTelemetry.mutatedSectionIds.length,
    withheldS05S09ByteIdentical: withheldUntouched,
    passed: validateSchema(OUTPUT_SCHEMA, s2.output).length === 0
      && s2.output.generationMode === 'batched_ai_assisted'
      && s2.bridgeTelemetry.mutatedSectionIds.length === 10
      && withheldUntouched,
    telemetry: s2.bridgeTelemetry
  });

  // SIM-03: Uncataloged hybrid (`uncataloged-acoustic-min-es`: ONLY 4 unwithheld sections refined, 9 withheld untouched!)
  const s3 = await generateDiagnosticWithAIBridge(findIntake('uncataloged-acoustic-min-es'), {
    aiProvider: createSimulatedAIProvider('happy_path', 'anthropic:claude-opus-5-5'),
    businessId: 'sim-uncat-4sec'
  });
  scenarios.push({
    scenarioId: 'SIM-03-uncataloged-hybrid-4-active-sections-only',
    caseId: 'uncataloged-acoustic-min-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s3.output).length === 0,
    expectedMode: 'batched_ai_assisted',
    actualMode: s3.output.generationMode,
    mutatedSectionsCount: s3.bridgeTelemetry.mutatedSectionIds.length,
    passed: validateSchema(OUTPUT_SCHEMA, s3.output).length === 0
      && s3.output.generationMode === 'batched_ai_assisted'
      && s3.bridgeTelemetry.mutatedSectionIds.length === 4
      && s3.output.evidence.every((e) => e.kind !== 'sector'),
    telemetry: s3.bridgeTelemetry
  });

  // SIM-04: Zero-token bypass on `insufficient-offer-es`
  const s4 = await generateDiagnosticWithAIBridge(findIntake('insufficient-offer-es'), {
    aiProvider: createSimulatedAIProvider('happy_path', 'anthropic:claude-sonnet-4-5'),
    businessId: 'sim-insufficient-bypass'
  });
  scenarios.push({
    scenarioId: 'SIM-04-zero-token-bypass-insufficient-offer',
    caseId: 'insufficient-offer-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s4.output).length === 0,
    expectedMode: 'local_deterministic_compositional',
    actualMode: s4.output.generationMode,
    passed: validateSchema(OUTPUT_SCHEMA, s4.output).length === 0 && s4.bridgeTelemetry.bypassedLLM === true && s4.bridgeTelemetry.aiCallsMade === 0 && s4.bridgeTelemetry.usage.costUSD === 0,
    telemetry: s4.bridgeTelemetry
  });

  // SIM-05: Zero-token bypass on `contradictory-model-es`
  const s5 = await generateDiagnosticWithAIBridge(findIntake('contradictory-model-es'), {
    aiProvider: createSimulatedAIProvider('happy_path', 'anthropic:claude-sonnet-4-5'),
    businessId: 'sim-contradictory-bypass'
  });
  scenarios.push({
    scenarioId: 'SIM-05-zero-token-bypass-contradictory-escalation',
    caseId: 'contradictory-model-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s5.output).length === 0,
    expectedMode: 'local_deterministic_compositional',
    actualMode: s5.output.generationMode,
    passed: validateSchema(OUTPUT_SCHEMA, s5.output).length === 0 && s5.bridgeTelemetry.bypassedLLM === true && s5.bridgeTelemetry.aiCallsMade === 0 && s5.bridgeTelemetry.usage.costUSD === 0,
    telemetry: s5.bridgeTelemetry
  });

  // SIM-06 (ChatGPT Regression #3a): Empty `sections: {}` patch MUST be rejected -> `rules_fallback`!
  const s6 = await generateDiagnosticWithAIBridge(findIntake('coffee-maint-enr-es'), {
    aiProvider: createSimulatedAIProvider('empty_sections_regression', 'anthropic:claude-sonnet-4-5'),
    businessId: 'sim-chatgpt-empty-sections'
  });
  scenarios.push({
    scenarioId: 'SIM-06-reject-empty-sections-object-chatgpt-finding',
    caseId: 'coffee-maint-enr-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s6.output).length === 0,
    expectedMode: 'rules_fallback',
    actualMode: s6.output.generationMode,
    passed: validateSchema(OUTPUT_SCHEMA, s6.output).length === 0
      && s6.output.generationMode === 'rules_fallback'
      && s6.bridgeTelemetry.aiExecutionStatus === 'fallback_after_ai_rejection'
      && s6.bridgeTelemetry.rejectionStage === 'patch_schema_validation',
    telemetry: s6.bridgeTelemetry
  });

  // SIM-07 (ChatGPT Regression #3b): Unsupported property in `sections.s02` MUST be rejected -> `rules_fallback`!
  const s7 = await generateDiagnosticWithAIBridge(findIntake('coffee-maint-enr-es'), {
    aiProvider: createSimulatedAIProvider('unknown_property_s02_regression', 'anthropic:claude-sonnet-4-5'),
    businessId: 'sim-chatgpt-unknown-prop-s02'
  });
  scenarios.push({
    scenarioId: 'SIM-07-reject-unsupported-property-s02-chatgpt-finding',
    caseId: 'coffee-maint-enr-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s7.output).length === 0,
    expectedMode: 'rules_fallback',
    actualMode: s7.output.generationMode,
    passed: validateSchema(OUTPUT_SCHEMA, s7.output).length === 0
      && s7.output.generationMode === 'rules_fallback'
      && s7.bridgeTelemetry.aiExecutionStatus === 'fallback_after_ai_rejection'
      && s7.bridgeTelemetry.rejectionStage === 'patch_schema_validation'
      && /unsupportedExtraField/.test(s7.bridgeTelemetry.fallbackReason),
    telemetry: s7.bridgeTelemetry
  });

  // SIM-08 (ChatGPT Regression #3c): Verbatim no-op echo with zero refinement MUST be rejected -> `rules_fallback`!
  const s8 = await generateDiagnosticWithAIBridge(findIntake('coffee-maint-enr-es'), {
    aiProvider: createSimulatedAIProvider('noop_verbatim_echo_regression', 'openai:gpt-4o-mini'),
    businessId: 'sim-chatgpt-noop-echo'
  });
  scenarios.push({
    scenarioId: 'SIM-08-reject-noop-verbatim-echo-patch',
    caseId: 'coffee-maint-enr-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s8.output).length === 0,
    expectedMode: 'rules_fallback',
    actualMode: s8.output.generationMode,
    passed: validateSchema(OUTPUT_SCHEMA, s8.output).length === 0
      && s8.output.generationMode === 'rules_fallback'
      && s8.bridgeTelemetry.rejectionStage === 'substantive_refinement_check',
    telemetry: s8.bridgeTelemetry
  });

  // SIM-09: Forbidden attempt to mutate deterministic `s08` math -> rejected -> `rules_fallback`!
  const s9 = await generateDiagnosticWithAIBridge(findIntake('coffee-maint-enr-es'), {
    aiProvider: createSimulatedAIProvider('forbidden_s08_mutation', 'anthropic:claude-sonnet-4-5'),
    businessId: 'sim-forbidden-s08'
  });
  scenarios.push({
    scenarioId: 'SIM-09-reject-forbidden-s08-math-mutation',
    caseId: 'coffee-maint-enr-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s9.output).length === 0,
    expectedMode: 'rules_fallback',
    actualMode: s9.output.generationMode,
    passed: validateSchema(OUTPUT_SCHEMA, s9.output).length === 0
      && s9.output.generationMode === 'rules_fallback'
      && s9.bridgeTelemetry.rejectionStage === 'patch_schema_validation',
    telemetry: s9.bridgeTelemetry
  });

  // SIM-10: Provider timeout -> automatic `rules_fallback`
  const s10 = await generateDiagnosticWithAIBridge(findIntake('auto-mixed-enr-es'), {
    aiProvider: createSimulatedAIProvider('timeout_error', 'anthropic:claude-sonnet-4-5'),
    businessId: 'sim-timeout'
  });
  scenarios.push({
    scenarioId: 'SIM-10-fallback-on-provider-timeout',
    caseId: 'auto-mixed-enr-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s10.output).length === 0,
    expectedMode: 'rules_fallback',
    actualMode: s10.output.generationMode,
    passed: validateSchema(OUTPUT_SCHEMA, s10.output).length === 0 && s10.output.generationMode === 'rules_fallback' && /TIMEOUT/.test(s10.bridgeTelemetry.fallbackReason),
    telemetry: s10.bridgeTelemetry
  });

  // SIM-11: Malformed truncated JSON -> automatic `rules_fallback`
  const s11 = await generateDiagnosticWithAIBridge(findIntake('credit-broker-b2b-enr-es'), {
    aiProvider: createSimulatedAIProvider('malformed_json', 'openai:gpt-4o-mini'),
    businessId: 'sim-malformed'
  });
  scenarios.push({
    scenarioId: 'SIM-11-fallback-on-malformed-json',
    caseId: 'credit-broker-b2b-enr-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s11.output).length === 0,
    expectedMode: 'rules_fallback',
    actualMode: s11.output.generationMode,
    passed: validateSchema(OUTPUT_SCHEMA, s11.output).length === 0 && s11.output.generationMode === 'rules_fallback' && s11.bridgeTelemetry.rejectionStage === 'json_parse',
    telemetry: s11.bridgeTelemetry
  });

  // SIM-12: Adversarial AI D10 & D11 hallucinations -> blocked (`credibility_d1_d12_gate`) -> `rules_fallback`!
  const s12a = await generateDiagnosticWithAIBridge(findIntake('ecom-highticket-enr-es'), {
    aiProvider: createSimulatedAIProvider('misleading_d10_incompatible', 'anthropic:claude-sonnet-4-5'),
    businessId: 'sim-d10-block'
  });
  const s12b = await generateDiagnosticWithAIBridge(findIntake('coffee-maint-enr-es'), {
    aiProvider: createSimulatedAIProvider('invented_d11_confidence', 'anthropic:claude-haiku-4-5'),
    businessId: 'sim-d11-block'
  });
  scenarios.push({
    scenarioId: 'SIM-12-block-d10-misleading-and-d11-invented-confidence',
    caseId: 'ecom-highticket-enr-es + coffee-maint-enr-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s12a.output).length === 0 && validateSchema(OUTPUT_SCHEMA, s12b.output).length === 0,
    expectedMode: 'rules_fallback',
    actualMode: `${s12a.output.generationMode} / ${s12b.output.generationMode}`,
    passed: validateSchema(OUTPUT_SCHEMA, s12a.output).length === 0
      && validateSchema(OUTPUT_SCHEMA, s12b.output).length === 0
      && s12a.output.generationMode === 'rules_fallback'
      && s12b.output.generationMode === 'rules_fallback'
      && s12a.bridgeTelemetry.criticalFailuresBlocked.some((f) => f.startsWith('D10_MISLEADING_OR_INCOMPATIBLE_RECOMMENDATION'))
      && s12b.bridgeTelemetry.criticalFailuresBlocked.some((f) => f.startsWith('D11_INVENTED_AI_CONFIDENCE_PERCENTAGE')),
    telemetry: { d10: s12a.bridgeTelemetry, d11: s12b.bridgeTelemetry }
  });

  // SIM-13: Selective single-section refresh (`q12` on `s12`) preserving 13 other sections & 4-element tone array!
  const s13 = await refreshSectionWithAIBridge(s2.output, 'q12', 0, {
    aiProvider: createSimulatedAIProvider('happy_path', 'anthropic:claude-haiku-4-5'),
    businessId: 'sim-refresh-q12'
  });
  const unchanged13 = s2.output.sections
    .filter((sec) => sec.id !== 's12')
    .every((sec) => JSON.stringify(sec) === JSON.stringify(s13.output.sections.find((x) => x.id === sec.id)));
  const directArr = s13.output.sections.find((sec) => sec.id === 's12').payload.tones.direct;
  scenarios.push({
    scenarioId: 'SIM-13-selective-section-refresh-q12-array-preserved',
    caseId: 'coffee-maint-min-es',
    schemaValid: validateSchema(OUTPUT_SCHEMA, s13.output).length === 0,
    expectedMode: 'batched_ai_assisted',
    actualMode: s13.output.generationMode,
    other13SectionsByteIdentical: unchanged13,
    tonesDirectRemains4StringArray: Array.isArray(directArr) && directArr.length === 4 && directArr.every((x) => typeof x === 'string'),
    passed: validateSchema(OUTPUT_SCHEMA, s13.output).length === 0
      && s13.output.generationMode === 'batched_ai_assisted'
      && unchanged13
      && Array.isArray(directArr) && directArr.length === 4,
    telemetry: s13.bridgeTelemetry
  });

  const totalLiveNetworkCalls = scenarios.reduce((acc, x) => {
    if (x.telemetry?.d10) return acc + (x.telemetry.d10.liveNetworkCalls || 0) + (x.telemetry.d11.liveNetworkCalls || 0);
    return acc + (x.telemetry?.liveNetworkCalls || 0);
  }, 0);

  return {
    executedAt: new Date().toISOString(),
    simulationMode: 'local_simulated_only_zero_live_network_zero_paid_calls',
    targetLiveClientReference: 'growth.10xteam.com/src/lib/ai/client.ts (QA 09a9f3a, untouched read-only)',
    sectionPartition: AI_VS_DETERMINISTIC_SECTION_PARTITION,
    verifiedModelCatalog20261209: VERIFIED_MODEL_CATALOG_20261209,
    proposedTaskRoutingDelta: PROPOSED_DIAGNOSTIC_TASK_ROUTING,
    summary: {
      totalScenarios: scenarios.length,
      passedScenarios: scenarios.filter((x) => x.passed).length,
      failedScenarios: scenarios.filter((x) => !x.passed).length,
      totalLiveNetworkCalls,
      realMoneySpentUSD: 0,
      realMoneySpentMXN: 0
    },
    scenarios
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await runAllBridgeSimulations();
  fs.writeFileSync(path.join(ROOT, '07-arquitectura-ia-y-presupuesto', 'ai-bridge-simulation-results.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify(report.summary, null, 2));
  if (report.summary.failedScenarios > 0) {
    console.error('FAILED SCENARIOS:', report.scenarios.filter((x) => !x.passed));
    process.exit(1);
  }
}
