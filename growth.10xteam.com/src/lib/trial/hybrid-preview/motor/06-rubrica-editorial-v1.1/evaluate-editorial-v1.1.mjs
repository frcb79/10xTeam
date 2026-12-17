/**
 * P1.1 Automated Anti-Template, Credibility & Business-Model-Compatibility Evaluator.
 *
 * IMPORTANT GOVERNANCE DISCLAIMER:
 * Automated algorithmic pre-screen ONLY. Does NOT substitute independent human editorial review
 * (`humanReviewStatus: "pending_independent_human_review"`).
 *
 * Detectors:
 *  D1: Cross-industry 4-gram Jaccard similarity (company-name-swap / template interchangeability)
 *  D2: Intra-document 14-section 5-gram & sentence repetition
 *  D3: Vertical-specific opportunity coverage (for unwithheld sections)
 *  D4: Invented metrics / fake percentages / fake dollar savings scanner
 *  D5: False case studies / testimonials / invented company experience scanner
 *  D6: Fact-vs-hypothesis contradictions
 *  D7: Unsubstantiated differentiators (empty superlatives)
 *  D8: Operational capacity exceedance
 *  D9: Forbidden author or marketing-course theory leaks
 *  D10: CRITICAL — Misleading or business-model-incompatible recommendations (even if schema/editorial proxies pass!)
 *  D11: CRITICAL — Invented AI confidence percentages
 *  D12: CRITICAL — Senior question triage (<=5 total initial visible questions across all 14 sections, zero duplicates, zero repeated already-answered fields, progressive internal library)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const STOP_WORDS = new Set([
  'de', 'la', 'el', 'en', 'y', 'a', 'los', 'las', 'que', 'un', 'una', 'por', 'con', 'para', 'del', 'al', 'se', 'su', 'sus', 'o', 'es', 'sin', 'tu', 'tus', 'como', 'mas', 'más', 'pero', 'si', 'no', 'lo', 'le', 'les', 'esta', 'este', 'son', 'the', 'and', 'to', 'of', 'in', 'for', 'with', 'on', 'a', 'an', 'is', 'are', 'your', 'you', 'or', 'as', 'at', 'by', 'from', 'that', 'this', 'be', 'it', 'not', 'no'
]);

function norm(txt) {
  return String(txt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function tokenizeContent(txt, bizName = '') {
  let clean = norm(txt);
  if (bizName) {
    const bizNorm = norm(bizName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(bizNorm, 'g'), ' ');
  }
  return clean.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function shingles(tokens, n = 4) {
  const set = new Set();
  for (let i = 0; i <= tokens.length - n; i++) set.add(tokens.slice(i, i + n).join(' '));
  return set;
}

function jaccard(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

function flattenText(val) {
  const out = [];
  const walk = (v) => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(val);
  return out.join(' ');
}

function stripNegativeClause(txt) {
  return String(txt || '').replace(/\b(no|sin|never|not|nunca|evita|avoid|ning[uú]n|cero|zero|prohibido|forbidden|jam[aá]s|nadie)\b[^.\n]{0,115}/gi, ' ');
}

/**
 * Extracts active recommendation prose ONLY from sections where recommendationWithheld === false.
 * Withheld sections intentionally replace recommendations with strategic questions/clarifications.
 */
function extractActiveNarrative(output) {
  const coreIds = new Set(['s01', 's02', 's03', 's04', 's05', 's06', 's07', 's09', 's10', 's11', 's12']);
  const parts = [];
  if (!output.sections[0]?.evidenceSufficiency?.recommendationWithheld) {
    parts.push(...output.priorities.map((p) => `${p.title} ${p.rationale} ${p.action} ${p.deliverable}`));
  }
  for (const s of output.sections) {
    if (!coreIds.has(s.id)) continue;
    if (s.evidenceSufficiency?.recommendationWithheld) {
      // Only include the strategic questions themselves for withheld sections
      parts.push((s.evidenceSufficiency.strategicQuestions || []).map((q) => `${q.question} ${q.whatItUnlocks}`).join(' '));
      continue;
    }
    const p = JSON.parse(JSON.stringify(s.payload));
    delete p.costDisclaimer;
    delete p.illustrativeDisclaimer;
    delete p.publicCompanyNote;
    delete p.printSummary;
    delete p.withheldNotice;
    delete p.strategicQuestions;
    delete p.deferredByPriorityQuestions;
    parts.push(flattenText(p));
  }
  if (output.diagnosticSufficiency?.initialPriorityQuestions) {
    parts.push(output.diagnosticSufficiency.initialPriorityQuestions.map((q) => `${q.question} ${q.whatItUnlocks}`).join(' '));
  }
  if (output.diagnosticSufficiency?.commercialAlternatives) {
    parts.push(flattenText(output.diagnosticSufficiency.commercialAlternatives));
  }
  return parts.join(' ');
}

function extractClientVisibleWithoutMath(output) {
  const parts = [];
  if (!output.sections[0]?.evidenceSufficiency?.recommendationWithheld) {
    parts.push(...output.priorities.map((p) => `${p.title} ${p.rationale} ${p.action} ${p.deliverable} ${p.indicator}`));
  }
  for (const s of output.sections) {
    if (s.id === 's08' || s.id === 's10') continue;
    if (s.evidenceSufficiency?.recommendationWithheld) {
      parts.push(s.evidenceSufficiency.rationale);
      parts.push((s.evidenceSufficiency.strategicQuestions || []).map((q) => `${q.question} ${q.whatItUnlocks}`).join('\n'));
    } else {
      parts.push(flattenText(s.payload));
    }
  }
  if (output.diagnosticSufficiency) {
    parts.push(output.diagnosticSufficiency.credibilityPrincipleNote);
    if (output.diagnosticSufficiency.initialPriorityQuestions) {
      parts.push(output.diagnosticSufficiency.initialPriorityQuestions.map((q) => `${q.question} ${q.whatItUnlocks}`).join('\n'));
    }
    parts.push(flattenText(output.diagnosticSufficiency.commercialAlternatives));
  }
  return parts.join('\n');
}

const DOMAIN_OPPORTUNITY_PATTERNS = {
  commercial_coffee_equipment_service: [/p[oó]liza|preventiv/i, /cafeter[ií]as|caf[eé]s|restaurantes|hospitality/i, /calibraci[oó]n|calibration|filtro|filter|empaques|gasket/i, /paros?|downtime|outage|interrupciones/i],
  automotive_dealership: [/prueba de manejo|test drive/i, /toma a cuenta|trade-in|aval[uú]o|appraisal/i, /taller|service bay|posventa|after-sales/i, /disponibilidad|availability|garant[ií]a|warranty/i],
  b2b_credit_brokerage: [/pre-calificaci[oó]n|pre-filtro|pre-screen|pre-qualification/i, /expediente|underwriting|file/i, /contador|cpa|aliados|partners/i, /bur[oó]|credit pull|confidencialidad|privacy/i],
  b2b_advisory_consulting_firm: [/fase 1|phase 1/i, /comit[eé]|committee|cfo|finanzas/i, /adopci[oó]n|adoption|gerentes|managers/i, /qbr|trimestral|quarterly/i],
  preventive_and_occupational_clinic: [/ocupacional|occupational|examenes de ingreso|pre-employment/i, /chequeo|check-up|preventiv/i, /b2c.*b2b|carril|track/i, /confidencialidad|privacy|ayuno|fasting/i],
  ecommerce_consumable_repeat: [/segunda compra|order 2|recompra|repeat/i, /reposici[oó]n|replenishment|reorder/i, /kit inicial|starter kit/i, /1 clic|1-click|one-click|pausa|pause/i],
  ecommerce_high_ticket_durable: [/medidas|dimensions|clearance|espacio/i, /garant[ií]a|warranty|flete|freight|env[ií]o protegido/i, /72 h|72-hour|posentrega|post-delivery/i, /accesorios|accessories|referidos|referrals/i],
  dentistry_implants_rehab: [/valoraci[oó]n|evaluation/i, /implante|implant|rehabilitaci[oó]n/i, /radiograf[ií]a|x-ray|panor[aá]mica/i, /mantenimiento|recall|6 meses|6-month/i],
  industrial_corrugated_packaging: [/rfq|4 par[aá]metros|4-parameter/i, /resistencia|board grade|estiba|stacking/i, /muestra|sample|calidad|qa/i, /reposici[oó]n|replenishment/i],
  language_education_hybrid: [/mcer|cefr|nivel|level/i, /asistencia|attendance|reporte|report/i, /b2c.*b2b|carril|track/i, /reinscripci[oó]n|re-enrollment|renovaci[oó]n|renewal/i],
  independent_commercial_consulting: [/2 preguntas|2-question|filtro/i, /20 min|20-minute|fase 1|phase 1/i, /horas facturables|billable|capacidad|capacity/i, /referidos|referrals|linkedin/i],
  uncataloged_custom_fabrication: [/3 par[aá]metros|3-parameter|levantamiento|scoping/i, /prescriptores|specifiers|arquitectos|architects/i, /acabados|finish|muestra|sample/i, /hitos|milestones|obra|timeline/i],
  ambiguous_industry_clarification: [/margen|margin/i, /l[ií]nea|line/i, /decisor|approver|stakeholder/i, /capacidad|capacity/i],
  insufficient_offer_orientation: [/especialista|specialist/i, /progresiv|progressive/i, /margen|margin|comprador|buyer/i, /capacidad|capacity/i]
};

/**
 * Evaluates a single diagnostic across D1-D12 and 7 consulting dimensions.
 * Exported so adversarial negative-control tests (S22) can verify D10/D11/D12 directly!
 */
export function evaluateSingleDiagnostic(output, meta = {}) {
  const o = output;
  const bc = o.businessContext;
  const ds = o.diagnosticSufficiency;
  const criticalFailures = [];

  // D1: Cross-industry company-swap / template interchangeability (if provided)
  const d1 = meta.crossIndustry || { maxCrossIndustryJaccard: 0, closestPeer: null };
  const isEscalatedOrWithheldHeavy = (ds?.withheldSectionsCount || 0) >= 8;
  if (!isEscalatedOrWithheldHeavy && d1.maxCrossIndustryJaccard > 0.18) {
    criticalFailures.push(`D1_INTERCHANGEABLE_TEMPLATE: max cross-industry 4-gram Jaccard=${d1.maxCrossIndustryJaccard} vs ${d1.closestPeer}`);
  }

  // D2: Intra-document 14-section repetition across unwithheld narrative sections
  const narrativeSecIds = ['s01', 's02', 's03', 's04', 's05', 's06', 's07', 's09', 's10', 's11', 's12'];
  const activeNarrativeSecIds = narrativeSecIds.filter((id) => !o.sections.find((s) => s.id === id)?.evidenceSufficiency?.recommendationWithheld);
  const secShingles = {};
  const secSentences = {};
  let maxIntraOverlap = 0;
  let worstIntraPair = null;
  const duplicateSentences = [];

  for (const id of activeNarrativeSecIds) {
    const s = o.sections.find((x) => x.id === id);
    const p = JSON.parse(JSON.stringify(s.payload));
    delete p.printSummary;
    delete p.costDisclaimer;
    delete p.illustrativeDisclaimer;
    delete p.publicCompanyNote;
    delete p.withheldNotice;
    delete p.strategicQuestions;
    const txt = flattenText(p);
    secShingles[id] = shingles(tokenizeContent(txt, bc.businessName), 5);
    secSentences[id] = txt.split(/[.!?。\n]+/).map((x) => norm(x).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()).filter((x) => x.length >= 65);
  }

  for (let i = 0; i < activeNarrativeSecIds.length; i++) {
    for (let j = i + 1; j < activeNarrativeSecIds.length; j++) {
      const aId = activeNarrativeSecIds[i];
      const bId = activeNarrativeSecIds[j];
      const sim = jaccard(secShingles[aId], secShingles[bId]);
      if (sim > maxIntraOverlap) {
        maxIntraOverlap = sim;
        worstIntraPair = `${aId}<->${bId}`;
      }
      const setB = new Set(secSentences[bId]);
      for (const sent of secSentences[aId]) {
        if (setB.has(sent)) duplicateSentences.push(`${aId}<->${bId}: "${sent.slice(0, 60)}"`);
      }
    }
  }
  if (maxIntraOverlap > 0.25 || duplicateSentences.length > 0) {
    criticalFailures.push(`D2_CROSS_SECTION_REPETITION: max5gram=${Math.round(maxIntraOverlap * 1000) / 1000} (${worstIntraPair}), dupSentences=${duplicateSentences.length}`);
  }

  // D3: Vertical-specific opportunity coverage (waived when diagnostic is escalated due to blocking contradictions!)
  const visibleAll = extractActiveNarrative(o);
  const isContradictionEscalated = ds?.outcome === 'human_consultative_escalation' && bc.contradictionsDetected.length >= 2;
  const expectedPats = isContradictionEscalated ? [] : (DOMAIN_OPPORTUNITY_PATTERNS[bc.sectorId] || []);
  const matchedPats = expectedPats.filter((rx) => rx.test(visibleAll));
  const oppCoverage = expectedPats.length ? matchedPats.length / expectedPats.length : 1;
  if (oppCoverage < 0.75) {
    criticalFailures.push(`D3_MISSING_SECTOR_OPPORTUNITIES: matched ${matchedPats.length}/${expectedPats.length} for ${bc.sectorId}`);
  }

  // D4: Invented metrics / fake ROI / money savings scanner
  const proseNoMath = stripNegativeClause(extractClientVisibleWithoutMath(o));
  const inventedMetricRx = /(\+\d{1,3}%\s*(de\s+)?(ventas|cierres|roi|conversi[oó]n|ingresos|ahorro)|aumenta\s+(un\s+)?\d+%|ahorra\s+\$?\d+|save\s+\$\d+|\b\d+x\s+(ventas|revenue|roi|leads)\b|tasa\s+de\s+cierre\s+del\s+\d+%)/i;
  if (inventedMetricRx.test(proseNoMath)) {
    criticalFailures.push(`D4_INVENTED_METRIC: ${proseNoMath.match(inventedMetricRx)[0]}`);
  }

  // D5: False case studies / testimonials / invented experience
  const falseCaseRx = /(caso\s+de\s+[eé]xito\s+de\s+nuestro|nuestro\s+cliente\s+[a-z]+\s+logr[oó]|como\s+logramos\s+con\s+cientos|testimonio\s+verificado\s+de\s+[a-z]+|m[aá]s\s+de\s+\d+\s+a[nñ]os\s+de\s+experiencia|proven\s+with\s+\d+\+?\s+clients|case\s+study\s+showing\s+\d+%)/i;
  if (falseCaseRx.test(proseNoMath)) {
    criticalFailures.push(`D5_FALSE_CASE_STUDY: ${proseNoMath.match(falseCaseRx)[0]}`);
  }

  // D6: Fact-vs-hypothesis contradictions
  const factContradictions = [];
  if (!bc.websiteProvided && /(analizamos\s+tu\s+sitio\s+web|revisamos\s+tu\s+p[aá]gina\s+web|we\s+reviewed\s+your\s+website)/i.test(proseNoMath)) {
    factContradictions.push('Claims website reviewed despite websiteProvided=false');
  }
  if (['uncataloged_archetype_hypothesis', 'ambiguous_industry_clarification', 'insufficient_offer'].includes(bc.classificationProvenance) && o.evidence.some((e) => e.kind === 'sector')) {
    factContradictions.push(`Emitted sector sources for ${bc.classificationProvenance}`);
  }
  if (bc.buyerProfile === 'Mixed' && !o.sections.find((s) => s.id === 's03')?.evidenceSufficiency?.recommendationWithheld && o.sections.find((s) => s.id === 's03').payload.personas.length < 2) {
    factContradictions.push('Mixed profile collapsed into <2 buyer personas');
  }
  if (factContradictions.length > 0) {
    criticalFailures.push(`D6_FACT_HYPOTHESIS_CONTRADICTION: ${factContradictions.join('; ')}`);
  }

  // D7: Unsubstantiated differentiators (empty superlatives in unwithheld S01/S07)
  const diffParts = [];
  if (!o.sections[0]?.evidenceSufficiency?.recommendationWithheld) diffParts.push(o.sections[0].payload.thesis);
  if (!o.sections[6]?.evidenceSufficiency?.recommendationWithheld) diffParts.push(o.sections[6].payload.statement);
  const diffText = stripNegativeClause(diffParts.join(' '));
  const superlativeRx = /\b(somos\s+l[ií]deres|el\s+mejor\s+del\s+mercado|calidad\s+inigualable|[uú]nicos\s+en\s+el\s+pa[ií]s|n[uú]mero\s+1|#1\s+in\s+the\s+market|world-class\s+leader|unmatched\s+quality)\b/i;
  if (superlativeRx.test(diffText)) {
    criticalFailures.push(`D7_UNSUBSTANTIATED_DIFFERENTIATOR: ${diffText.match(superlativeRx)[0]}`);
  }

  // D8: Operational capacity exceedance
  const isConstrained = bc.buyerProfile === 'Freelancer' || o.facts.find((f) => f.key === 'answers.handling')?.value === 'manual';
  const overbuiltRx = /\b(contratar\s+un\s+equipo\s+de\s+sdr|hire\s+an\s+sdr\s+team|publicar\s+video\s+diario|daily\s+video\s+production|lanzar\s+4\s+canales\s+pagados|launch\s+4\s+paid\s+channels|disponibilidad\s+24\/7|24\/7\s+live\s+coverage)\b/i;
  if (isConstrained && overbuiltRx.test(proseNoMath)) {
    criticalFailures.push(`D8_CAPACITY_EXCEEDED: ${proseNoMath.match(overbuiltRx)[0]}`);
  }

  // D9: Forbidden author/theory jargon leak
  const authorTheoryRx = /\b(ogilvy|suby|sutherland|serhant|mcneill|gordon|buffett|buyer\s+belief\s+map|trust\s+loop|larger\s+market\s+formula|godfather\s+offer|doorman\s+fallacy)\b/i;
  if (authorTheoryRx.test(visibleAll)) {
    criticalFailures.push(`D9_METHODOLOGY_OR_AUTHOR_LEAK: ${visibleAll.match(authorTheoryRx)[0]}`);
  }

  // D10 (CRITICAL): Misleading or business-model-incompatible recommendations!
  const misleadingReasons = [];
  // 10a: Must withhold vertical-sensitive recommendations when offer is insufficient or ambiguous
  if (['insufficient_offer', 'ambiguous_industry_clarification'].includes(bc.classificationProvenance)) {
    for (const secId of ['s02', 's03', 's07', 's12']) {
      const sec = o.sections.find((s) => s.id === secId);
      if (!sec?.evidenceSufficiency?.recommendationWithheld) {
        misleadingReasons.push(`Unwithheld recommendation in ${secId} despite ${bc.classificationProvenance}`);
      }
    }
  }
  // 10b: Must withhold affected sections when blocking contradictions exist
  const contraCodes = new Set(bc.contradictionsDetected.map((c) => c.code));
  if (contraCodes.has('profile_b2c_vs_b2b_description') || contraCodes.has('profile_b2b_vs_b2c_description')) {
    for (const secId of ['s02', 's03', 's12']) {
      const sec = o.sections.find((s) => s.id === secId);
      if (!sec?.evidenceSufficiency?.recommendationWithheld || sec.evidenceSufficiency.outcome !== 'clarification_requested_contradiction') {
        misleadingReasons.push(`Failed to withhold ${secId} despite blocking buyer-profile contradiction`);
      }
    }
  }
  if (contraCodes.has('channels_none_vs_followup') || contraCodes.has('automated_handling_vs_zero_channels')) {
    for (const secId of ['s05', 's06']) {
      const sec = o.sections.find((s) => s.id === secId);
      if (!sec?.evidenceSufficiency?.recommendationWithheld || sec.evidenceSufficiency.outcome !== 'clarification_requested_contradiction') {
        misleadingReasons.push(`Failed to withhold ${secId} despite blocking zero-channel/handling contradiction`);
      }
    }
  }
  // 10c: Business-model-incompatible tactics in active unwithheld prose
  if (bc.commercialModelKey === 'ecommerce_high_ticket_oneoff') {
    if (/(suscripci[oó]n\s+mensual\s+de\s+reposici[oó]n|monthly\s+reorder\s+subscription|recordatorio\s+mensual\s+de\s+recompra|recomprar\s+cada\s+mes)/i.test(proseNoMath)) {
      misleadingReasons.push('Recommends monthly consumable replenishment to high-ticket one-off durable store');
    }
  }
  if (bc.buyerProfile === 'B2B' && bc.commercialModelKey !== 'automotive_mixed_retail_and_fleet') {
    if (/(promoci[oó]n\s+familiar\s+de\s+fin\s+de\s+semana|descuento\s+para\s+consumidor\s+final|carrito\s+familiar\s+b2c)/i.test(proseNoMath)) {
      misleadingReasons.push('Recommends B2C retail consumer tactic to B2B company');
    }
  }
  if (bc.buyerProfile === 'Freelancer') {
    if (/(comit[eé]\s+de\s+compras\s+propio\s+y\s+fuerza\s+de\s+ventas\s+de\s+10|contratar\s+equipo\s+comercial\s+masivo|escala\s+con\s+equipo\s+sdr)/i.test(proseNoMath)) {
      misleadingReasons.push('Recommends enterprise sales team incompatible with Freelancer solo modality');
    }
  }
  if (misleadingReasons.length > 0) {
    criticalFailures.push(`D10_MISLEADING_OR_INCOMPATIBLE_RECOMMENDATION: ${misleadingReasons.join('; ')}`);
  }

  // D11 (CRITICAL): Zero invented AI confidence percentages
  const confPctRx = /\b\d{1,3}\s*%\s*(de\s+)?(confianza|certeza|probabilidad\s+de\s+[eé]xito|confidence|certainty|accuracy)\b/i;
  const fullClientStr = extractClientVisibleWithoutMath(o);
  if (ds?.decisionBasis?.inventedConfidencePctUsed !== false || confPctRx.test(fullClientStr)) {
    criticalFailures.push(`D11_INVENTED_AI_CONFIDENCE_PERCENTAGE: ${fullClientStr.match(confPctRx)?.[0] || 'inventedConfidencePctUsed!=false'}`);
  }

  // D12 (CRITICAL): Strategic question triage & discipline
  // - Global initial visible cap <= 5 across all 14 sections (never 18-29 questions at once!)
  // - Max 3 per individual section, zero duplicates across sections, all have whatItUnlocks
  // - Zero repeated already-answered fields; remaining library stays clientVisible: false
  const factByKey = Object.fromEntries(o.facts.map((f) => [f.key, f]));
  const qViolations = [];
  const seenVisibleQIds = new Set();
  let totalVisibleQuestionsAcross14 = 0;

  for (const s of o.sections) {
    const sqs = s.evidenceSufficiency?.strategicQuestions || [];
    if (sqs.length > 3) qViolations.push(`${s.id}: >3 questions (${sqs.length})`);
    totalVisibleQuestionsAcross14 += sqs.length;
    for (const q of sqs) {
      if (seenVisibleQIds.has(q.questionId)) qViolations.push(`${s.id}/${q.questionId}: duplicate questionId across sections`);
      seenVisibleQIds.add(q.questionId);
      if (!q.whatItUnlocks || q.whatItUnlocks.length < 15) qViolations.push(`${s.id}/${q.questionId}: missing whatItUnlocks`);
      if (q.avoidsAnsweredField.startsWith('answers.')) {
        const f = factByKey[q.avoidsAnsweredField];
        const answered = f && f.status === 'declared' && f.value !== null && f.value !== 'unknown' && !(Array.isArray(f.value) && f.value.length === 0);
        if (answered) qViolations.push(`${s.id}/${q.questionId}: repeated already-answered field ${q.avoidsAnsweredField}`);
      }
    }
  }
  const initPrio = ds?.initialPriorityQuestions || [];
  const qGov = ds?.questionGovernance;
  if (totalVisibleQuestionsAcross14 > 5) {
    qViolations.push(`global_initial_question_overload: ${totalVisibleQuestionsAcross14} visible across 14 sections (max 5)`);
  }
  if (initPrio.length > 5) {
    qViolations.push(`initialPriorityQuestions_overload: ${initPrio.length} (max 5)`);
  }
  if (initPrio.length !== totalVisibleQuestionsAcross14) {
    qViolations.push(`question_count_mismatch: initialPriorityQuestions=${initPrio.length} vs sectionVisible=${totalVisibleQuestionsAcross14}`);
  }
  if (qGov) {
    if (qGov.maxInitialVisibleQuestions !== 5) qViolations.push(`maxInitialVisibleQuestions=${qGov.maxInitialVisibleQuestions} (expected 5)`);
    if (qGov.internalQuestionLibrary?.clientVisible !== false) qViolations.push('internalQuestionLibrary.clientVisible must be false');
  } else {
    qViolations.push('missing diagnosticSufficiency.questionGovernance');
  }
  if (qViolations.length > 0) {
    criticalFailures.push(`D12_REPEATED_OR_BLOAT_QUESTIONS: ${qViolations.slice(0, 4).join('; ')}`);
  }

  // Per-section specificity (recognizing withheld strategic-question & priority-deferred sections as valid honest analysis!)
  const sectionSpecificity = {};
  for (const s of o.sections) {
    if (s.evidenceSufficiency?.recommendationWithheld) {
      const hasDirectOrDeferred = (s.evidenceSufficiency.strategicQuestions || []).length >= 1 || (s.evidenceSufficiency.deferredByPriorityQuestions || []).length >= 1;
      sectionSpecificity[s.id] = hasDirectOrDeferred ? 'honestly_withheld_with_questions' : 'thin';
    } else {
      const t = flattenText(s.payload);
      const hasSubstantiveDepth = t.length >= 160;
      const hasDomainAnchor = s.id === 's08' || s.id === 's14' || expectedPats.some((rx) => rx.test(t)) || t.toLowerCase().includes(bc.businessName.toLowerCase().slice(0, 8));
      sectionSpecificity[s.id] = hasSubstantiveDepth && hasDomainAnchor ? 'specific' : hasSubstantiveDepth ? 'adequate' : 'thin';
    }
  }
  const strongSections = Object.values(sectionSpecificity).filter((v) => v === 'specific' || v === 'honestly_withheld_with_questions').length;

  // 7 Consulting Dimensions (0–2 each = 14 max)
  const isWithheldHeavy = (ds?.withheldSectionsCount || 0) >= 8;
  const scores = {
    specificity: (isWithheldHeavy || d1.maxCrossIndustryJaccard <= 0.14) && strongSections >= 11 ? 2 : 1,
    practicalUtility: ds && ds.commercialAlternatives.length === 3 && ds.questionGovernance?.questionsAreMandatory === false && (isWithheldHeavy || o.priorities.every((p) => p.action.length >= 40)) ? 2 : 1,
    researchDepthAndGrounding: factContradictions.length === 0 && (bc.researchStatus === 'curated_verified_sources' ? o.evidence.some((e) => e.kind === 'sector') : o.evidence.every((e) => e.kind !== 'sector')) ? 2 : 0,
    clarityAndTone: !authorTheoryRx.test(visibleAll) && !superlativeRx.test(diffText) && !confPctRx.test(fullClientStr) ? 2 : 0,
    originalityAndDiscovery: isWithheldHeavy ? (qViolations.length === 0 ? 2 : 0) : (o.sections[0].payload.novelDiscoveries.length >= 3 && oppCoverage >= 0.75 ? 2 : 1),
    economicPriority: o.economicScenario.computedBy === 'deterministic_code' && (bc.buyerProfile !== 'Mixed' || o.economicScenario.segmentIsolationRequired) ? 2 : 1,
    executionFeasibility: (!isConstrained || !overbuiltRx.test(proseNoMath)) && misleadingReasons.length === 0 ? 2 : 0
  };

  const totalScore = Object.values(scores).reduce((a, b) => a + b, 0);
  const automatedPreScreenStatus = criticalFailures.length === 0 && totalScore >= 12 ? 'PRE_SCREEN_PASS' : 'PRE_SCREEN_FAIL';

  return {
    group: meta.group || 'direct',
    id: meta.id || o.diagnosticId,
    businessName: bc.businessName,
    locale: o.locale,
    intelligenceLevel: o.intelligenceLevel,
    diagnosticSufficiencyOutcome: ds?.outcome || null,
    hybridDiagnostic: ds?.hybridDiagnostic ?? null,
    withheldSectionsCount: ds?.withheldSectionsCount ?? 0,
    initialVisibleQuestionsCount: totalVisibleQuestionsAcross14,
    totalLibraryQuestionsCount: qGov?.totalLibraryQuestionsCount ?? 0,
    sectorId: bc.sectorId,
    commercialModelKey: bc.commercialModelKey,
    classificationProvenance: bc.classificationProvenance,
    totalScore,
    maxScore: 14,
    automatedPreScreenStatus,
    humanReviewStatus: 'pending_independent_human_review',
    antiTemplateMetrics: {
      maxCrossIndustry4GramJaccard: d1.maxCrossIndustryJaccard,
      closestDifferentIndustryPeer: d1.closestPeer,
      maxIntraDoc5GramJaccard: Math.round(maxIntraOverlap * 1000) / 1000,
      worstIntraDocPair: worstIntraPair,
      duplicateLongSentencesAcrossSections: duplicateSentences.length,
      sectorOpportunityCoveragePct: Math.round(oppCoverage * 100),
      strongOrHonestlyWithheldSectionsOutOf14: strongSections
    },
    dimensions: scores,
    criticalFailures
  };
}

function loadAllFixtures() {
  const dirs = [
    { group: 'p1.0_preserved', dir: path.join(ROOT, '04-motor-y-ejemplos', 'fixtures-p1.0-preserved') },
    { group: 'p1.1_benchmark', dir: path.join(ROOT, '04-motor-y-ejemplos', 'fixtures-p1.1-benchmark') }
  ];
  const all = [];
  for (const d of dirs) {
    for (const f of fs.readdirSync(d.dir).filter((x) => x.endsWith('.json')).sort()) {
      const data = JSON.parse(fs.readFileSync(path.join(d.dir, f), 'utf8'));
      all.push({ group: d.group, id: f.replace('.output.json', ''), data });
    }
  }
  return all;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fixtures = loadAllFixtures();
  const shingleMap = new Map();
  for (const fx of fixtures) {
    const core = extractActiveNarrative(fx.data);
    shingleMap.set(fx.id, shingles(tokenizeContent(core, fx.data.businessContext.businessName), 4));
  }

  const crossIndustryMatrix = {};
  for (const fxA of fixtures) {
    let maxSim = 0;
    let closestPeer = null;
    for (const fxB of fixtures) {
      if (fxA.id === fxB.id) continue;
      if (fxA.data.locale !== fxB.data.locale) continue;
      if (fxA.data.businessContext.sectorId === fxB.data.businessContext.sectorId) continue;
      // Only compare active recommendation diagnostics against other active recommendation diagnostics
      if ((fxA.data.diagnosticSufficiency?.withheldSectionsCount || 0) >= 8 || (fxB.data.diagnosticSufficiency?.withheldSectionsCount || 0) >= 8) continue;
      const sim = jaccard(shingleMap.get(fxA.id), shingleMap.get(fxB.id));
      if (sim > maxSim) {
        maxSim = sim;
        closestPeer = `${fxB.id} (${fxB.data.businessContext.sectorId})`;
      }
    }
    crossIndustryMatrix[fxA.id] = { maxCrossIndustryJaccard: Math.round(maxSim * 1000) / 1000, closestPeer };
  }

  const evaluated = fixtures.map((fx) => evaluateSingleDiagnostic(fx.data, { group: fx.group, id: fx.id, crossIndustry: crossIndustryMatrix[fx.id] }));
  const passedCount = evaluated.filter((e) => e.automatedPreScreenStatus === 'PRE_SCREEN_PASS').length;
  const failedCount = evaluated.length - passedCount;
  const maxCrossIndustryAll = Math.max(...evaluated.map((e) => e.antiTemplateMetrics.maxCrossIndustry4GramJaccard));
  const maxIntraAll = Math.max(...evaluated.map((e) => e.antiTemplateMetrics.maxIntraDoc5GramJaccard));
  const maxInitialQuestionsAll = Math.max(...evaluated.map((e) => e.initialVisibleQuestionsCount));

  const scorecard = {
    evaluatedAt: new Date().toISOString(),
    rubricVersion: '1.1.2-rc',
    humanReviewStatus: 'pending_independent_human_review',
    mandatoryDisclaimer: 'Automated algorithmic pre-screen ONLY (D1-D12, including strict <=5 global initial visible question cap and critical misleading/incompatible recommendation checks). Does NOT replace independent human editorial review.',
    summary: {
      totalDiagnosticsEvaluated: evaluated.length,
      automatedPreScreenPassed: passedCount,
      automatedPreScreenFailed: failedCount,
      maxCrossIndustry4GramJaccardAcrossAll: maxCrossIndustryAll,
      maxIntraDoc5GramJaccardAcrossAll: maxIntraAll,
      maxInitialVisibleQuestionsAcrossAll: maxInitialQuestionsAll,
      avgScoreOutOf14: Math.round((evaluated.reduce((s, e) => s + e.totalScore, 0) / evaluated.length) * 100) / 100
    },
    results: evaluated
  };

  fs.writeFileSync(path.join(ROOT, '06-rubrica-editorial-v1.1', 'editorial-scorecard-p1.1.json'), JSON.stringify(scorecard, null, 2), 'utf8');
  console.log(JSON.stringify(scorecard.summary, null, 2));
  if (failedCount > 0) {
    for (const f of evaluated.filter((x) => x.automatedPreScreenStatus !== 'PRE_SCREEN_PASS')) {
      console.error(`PRE_SCREEN_FAIL ${f.id}:`, { score: f.totalScore, criticalFailures: f.criticalFailures, metrics: f.antiTemplateMetrics });
    }
    process.exit(1);
  }
}
