/**
 * Renders any validated `dv-output/1.1` JSON into a clean, readable executive Markdown document
 * for direct owner & ChatGPT consulting-quality inspection (zero internal rule/author leaks).
 */

export function renderDiagnosticMarkdown(output) {
  const isEn = output.locale === 'en';
  const bc = output.businessContext;
  const byId = Object.fromEntries(output.sections.map((s) => [s.id, s]));
  const s01 = byId.s01.payload;
  const s02 = byId.s02.payload;
  const s03 = byId.s03.payload;
  const s04 = byId.s04.payload;
  const s05 = byId.s05.payload;
  const s06 = byId.s06.payload;
  const s07 = byId.s07.payload;
  const s08 = byId.s08.payload;
  const s09 = byId.s09.payload;
  const s10 = byId.s10.payload;
  const s11 = byId.s11.payload;
  const s12 = byId.s12.payload;
  const s13 = byId.s13.payload;
  const s14 = byId.s14.payload;
  const lines = [];

  lines.push(`# ${isEn ? 'Living Diagnostic' : 'Diagnóstico Vivo'} — ${bc.businessName}`);
  lines.push('');
  lines.push(`- **${isEn ? 'Level & Certainty' : 'Nivel y certidumbre'}:** \`${output.intelligenceLevel}\` · \`${output.certaintyLevel}\``);
  if (output.diagnosticSufficiency) {
    const ds = output.diagnosticSufficiency;
    const qg = ds.questionGovernance;
    lines.push(`- **${isEn ? 'Evidence Sufficiency Outcome' : 'Dictamen de suficiencia de evidencia'}:** \`${ds.outcome}\` · ${isEn ? 'Hybrid' : 'Híbrido'}: \`${ds.hybridDiagnostic}\` · ${isEn ? 'Withheld sections' : 'Secciones retenidas sin relleno'}: \`${ds.withheldSectionsCount}/14\``);
    lines.push(`- **${isEn ? 'Initial Questions Budget' : 'Gobierno de preguntas'}:** \`${qg.initialVisibleQuestionsCount}\` ${isEn ? 'optional priority questions shown (demonstration, never mandatory)' : 'preguntas iniciales opcionales mostradas (demostración consultiva, no obligatorias)'} (máx. \`${qg.maxInitialVisibleQuestions}\`) · \`${qg.deferredLibraryCount}\` ${isEn ? 'kept in internal progressive library' : 'en biblioteca interna para despliegue progresivo'}`);
    lines.push(`- **${isEn ? 'Credibility Guardrail' : 'Principio de credibilidad'}:** ${ds.credibilityPrincipleNote}`);
  }
  lines.push(`- **${isEn ? 'Sector Classification' : 'Clasificación sectorial'}:** ${bc.industryDisplay} (\`${bc.classificationProvenance}\`)`);
  lines.push(`- **${isEn ? 'Buyer Profile & Commercial Model' : 'Perfil y modelo comercial'}:** \`${bc.buyerProfile}\` · \`${bc.commercialModelKey}\``);
  lines.push(`- **${isEn ? 'Research & Public Info' : 'Investigación e info pública'}:** \`${bc.researchStatus}\` · \`${bc.publicCompanyInfoStatus}\` · Web: \`${bc.websiteProvided}\``);
  lines.push(`- **${isEn ? 'Transparency Notice' : 'Aviso de madurez'}:** ${output.engineMaturityNotice}`);
  lines.push('');
  lines.push('---');
  lines.push('');

  const renderWithheldBlock = (sec) => {
    const es = sec.evidenceSufficiency;
    if (!es || !es.recommendationWithheld) return false;
    lines.push(`> **${isEn ? 'Evidence Sufficiency Status' : 'Estado de suficiencia'}:** \`${es.outcome}\` — *${es.rationale}*`);
    lines.push('');
    if (es.strategicQuestions && es.strategicQuestions.length > 0) {
      lines.push(`### ${isEn ? 'Priority Question(s) Anchored to This Section' : 'Pregunta(s) prioritaria(s) anclada(s) a esta sección'}`);
      for (const q of es.strategicQuestions) {
        lines.push(`- **[${q.dimension}] ${q.question}**`);
        lines.push(`  - *${isEn ? 'What answering this unlocks' : 'Qué nos permitirá descubrir'}:* ${q.whatItUnlocks}`);
      }
      lines.push('');
    } else if (es.deferredByPriorityQuestions && es.deferredByPriorityQuestions.length > 0) {
      lines.push(`*${isEn ? 'Progressive unlock' : 'Desbloqueo progresivo'}:* ${isEn ? 'No extra questions asked here yet—unlocked after answering initial priority question(s):' : 'Sin preguntas adicionales aquí por ahora — se desbloquea al contestar las preguntas iniciales:'} \`${es.deferredByPriorityQuestions.join(', ')}\`.`);
      lines.push('');
    }
    return true;
  };

  // Top-level Initial Priority Questions Summary (3-5 max!) before sections
  if (output.diagnosticSufficiency?.initialPriorityQuestions?.length > 0) {
    const ipqs = output.diagnosticSufficiency.initialPriorityQuestions;
    lines.push(`## ${isEn ? `Top ${ipqs.length} Priority Questions to Ask First (Out of ${output.diagnosticSufficiency.questionGovernance.totalLibraryQuestionsCount} in Internal Library)` : `Las ${ipqs.length} preguntas prioritarias para empezar (de ${output.diagnosticSufficiency.questionGovernance.totalLibraryQuestionsCount} en biblioteca interna)`}`);
    for (const q of ipqs) {
      lines.push(`${q.priorityRank}. **[${q.dimension} · ${q.primarySectionId}] ${q.question}** (\`${q.questionId}\`)`);
      lines.push(`   - *${isEn ? 'What it unlocks' : 'Qué permitirá descubrir'}:* ${q.whatItUnlocks}`);
      lines.push(`   - *${isEn ? 'Sections unlocked' : 'Secciones que desbloquea'}:* \`${q.unlocksSections.join(', ')}\` · *${isEn ? 'Priority basis' : 'Criterio'}:* \`${q.priorityReason}\``);
    }
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  // S01
  lines.push(`## 01. ${byId.s01.title}`);
  lines.push(`> **${isEn ? 'Provenance' : 'Procedencia'}:** ${byId.s01.provenanceLabel} · **${isEn ? 'Sufficiency' : 'Suficiencia'}:** \`${byId.s01.evidenceSufficiency.outcome}\``);
  lines.push('');
  if (output.diagnosticSufficiency && ['strategic_questions_with_purpose', 'clarification_requested_contradiction', 'human_consultative_escalation'].includes(output.diagnosticSufficiency.outcome)) {
    lines.push(`### ${isEn ? 'Three Optional Paths Forward (Zero Mandatory Questions or Extra Stages)' : 'Tres caminos opcionales para avanzar (sin preguntas ni etapas obligatorias)'}`);
    for (const alt of output.diagnosticSufficiency.commercialAlternatives) {
      lines.push(`- **${alt.label} (\`${alt.alternativeId}\`):** ${alt.description}`);
    }
    lines.push('');
  }
  if (!renderWithheldBlock(byId.s01)) {
    lines.push(`**${s01.heroHeadlines[output.focusState.focusIdx].join('')}**`);
    lines.push('');
    lines.push(s01.lead);
    lines.push('');
    lines.push(`### ${isEn ? 'Executive Thesis' : 'Tesis consultiva'}`);
    lines.push(s01.thesis);
    lines.push('');
    lines.push(`### ${isEn ? 'Non-Obvious Sector Discoveries' : 'Descubrimientos sectoriales no evidentes'}`);
    for (const d of s01.novelDiscoveries) lines.push(`- ${d}`);
    lines.push('');
    lines.push(`### ${isEn ? 'Top 3 Priorities (Ordered by Impact & Feasibility)' : 'Tres prioridades ordenadas por impacto y viabilidad'}`);
    for (const p of output.priorities) {
      lines.push(`1. **${p.title}** (\`${p.id}\`)`);
      lines.push(`   - *${isEn ? 'Why' : 'Por qué'}:* ${p.rationale}`);
      lines.push(`   - *${isEn ? 'Action' : 'Acción'}:* ${p.action}`);
      lines.push(`   - *${isEn ? 'Deliverable' : 'Entregable'}:* ${p.deliverable} · *KPI:* ${p.indicator}`);
    }
    lines.push('');
    if (s01.sectorStrategicBlocks) {
      lines.push(`### ${isEn ? 'Sector Recurrence & Segmentation Hypotheses' : 'Hipótesis sectoriales de recurrencia y segmentación'}`);
      lines.push(`- **${isEn ? 'Segmentation' : 'Segmentación'}:** ${s01.sectorStrategicBlocks.segmentationAxis}`);
      for (const r of s01.sectorStrategicBlocks.recurrenceLevers) lines.push(`- **${isEn ? 'Recurrence / Retention' : 'Recurrencia / Retención'}:** ${r}`);
      lines.push('');
    }
    if (s01.clarificationGuide) {
      lines.push(`### ${isEn ? 'Questions to Confirm with Owner' : 'Preguntas clave para confirmar contigo'}`);
      lines.push(`*${s01.clarificationGuide.reason}*`);
      for (const q of s01.clarificationGuide.questionsToConfirm) lines.push(`- ${q}`);
      lines.push('');
    }
    lines.push(`*${isEn ? 'Public sources & scope' : 'Fuentes públicas y alcance'}:* ${s01.sectorBrief}`);
    const sectorEvs = output.evidence.filter((e) => e.kind === 'sector');
    if (sectorEvs.length) {
      for (const ev of sectorEvs) lines.push(`- [${ev.sourceRef}](${ev.url}) (${ev.retrievedAt}) — ${ev.summary}`);
    } else {
      lines.push(`- ${isEn ? 'Zero external sector sources emitted (not cataloged or orientation mode).' : 'Cero fuentes sectoriales externas emitidas (subsector no catalogado o modo orientación).'}`);
    }
    lines.push('');
  } else {
    lines.push(`### ${isEn ? 'Declared Inputs Reviewed (Zero Assumptions Emitted)' : 'Datos declarados revisados (cero recomendaciones forzadas)'}`);
    for (const item of s01.declaredSummary) lines.push(`- **${item.label}:** ${item.value}`);
    lines.push('');
  }

  // S02
  lines.push(`## 02. ${byId.s02.title}`);
  if (!renderWithheldBlock(byId.s02)) {
    for (const l of s02.layers) lines.push(`- **${l.index}. ${l.name} (${l.subtitle})** [\`${l.provenanceTag}\`]: ${l.text}`);
    lines.push(`- **Anti-ICP:** ${s02.antiIcpPolicy}`);
    if (s02.segmentBreakdown) {
      lines.push('');
      lines.push(`### ${isEn ? 'Strict Mixed Isolation (B2C vs B2B)' : 'Separación estricta de segmentos (B2C vs B2B)'}`);
      lines.push(`- **B2C:** ${s02.segmentBreakdown.B2C.buyer} · *${isEn ? 'Process' : 'Proceso'}:* ${s02.segmentBreakdown.B2C.salesProcess}`);
      lines.push(`- **B2B:** ${s02.segmentBreakdown.B2B.buyer} · *${isEn ? 'Process' : 'Proceso'}:* ${s02.segmentBreakdown.B2B.salesProcess}`);
    }
    lines.push('');
  }

  // S03
  lines.push(`## 03. ${byId.s03.title}`);
  if (!renderWithheldBlock(byId.s03)) {
    for (const per of s03.personas) {
      lines.push(`### ${per.name} (\`${per.segmentKind}\`)`);
      lines.push(`- **${isEn ? 'Role' : 'Rol'}:** ${per.role}`);
      lines.push(`- **${isEn ? 'Decision thought' : 'Pensamiento real'}:** ${per.thought}`);
      lines.push(`- **${isEn ? 'Worry' : 'Freno'}:** ${per.worry} · **${isEn ? 'How to help' : 'Cómo ayudar'}:** ${per.help}`);
    }
    lines.push('');
  }

  // S04
  lines.push(`## 04. ${byId.s04.title}`);
  if (!renderWithheldBlock(byId.s04)) {
    for (const b of s04.beliefs) {
      lines.push(`- **${b.belief}** → *${isEn ? 'Asset' : 'Activo'}:* ${b.asset} · *${isEn ? 'Signal' : 'Señal'}:* ${b.signal}`);
    }
    lines.push('');
  }

  // S05
  lines.push(`## 05. ${byId.s05.title}`);
  if (!renderWithheldBlock(byId.s05)) {
    for (const w of s05.weekItems) {
      lines.push(`- **${w.title}**: *${isEn ? 'Today' : 'Hoy'}:* ${w.beforeManual} → *${isEn ? 'Proposed (inactive)' : 'Propuesta (inactiva)'}:* ${w.afterProposed} *(Humano: ${w.keepHumanNote})*`);
    }
    lines.push('');
  }

  // S06
  lines.push(`## 06. ${byId.s06.title}`);
  if (!renderWithheldBlock(byId.s06)) {
    for (const sc of s06.scenes) {
      lines.push(`${sc.stepNum}. **${sc.shortTitle}** — ${sc.buyer} *${sc.buyerQuote}* → **${isEn ? 'Proposed' : 'Propuesta'}:** ${sc.systemProposed}`);
    }
    lines.push('');
    lines.push(`- **${isEn ? 'Avoid generic handoff' : 'Evitar seguimiento genérico'}:** ${s06.handoffContrast.avoidGeneric}`);
    lines.push(`- **${isEn ? 'Proposed contextual handoff' : 'Seguimiento contextual propuesto'}:** ${s06.handoffContrast.proposedContextual}`);
    lines.push('');
  }

  // S07
  lines.push(`## 07. ${byId.s07.title}`);
  if (!renderWithheldBlock(byId.s07)) {
    lines.push(`- **${isEn ? 'Differentiator candidate' : 'Diferenciador candidato'}:** ${s07.statement}`);
    lines.push(`- **${isEn ? 'Low-risk first step' : 'Primer paso seguro'}:** ${s07.lowRiskFirstStep}`);
    lines.push('');
  }

  // S08
  lines.push(`## 08. ${byId.s08.title}`);
  if (!renderWithheldBlock(byId.s08)) {
    const ec = output.economicScenario;
    lines.push(`- **Status:** \`${ec.status}\` · **${isEn ? 'Formula' : 'Fórmula'}:** \`${ec.formulaVersion}\` (\`${ec.computedBy}\`) · **${isEn ? 'Currency' : 'Moneda'}:** \`${ec.currency}\` · **${isEn ? 'Cohort' : 'Cohorte'}:** ${ec.cohortScope}`);
    if (ec.computed) {
      lines.push(`- **${isEn ? 'Illustrative / Declared inputs' : 'Datos del escenario'}:** ${ec.inputs.monthlyLeads} leads/mes · ticket ${ec.inputs.ticket} ${ec.currency} · conv. ${ec.inputs.conversionPct}% (+${ec.computed.effectiveUpliftPp} pp → ${ec.computed.simulatedConversionPct}%) → +${ec.computed.incrementalRevenueMonthly} ${ec.currency}/mes`);
    }
    lines.push(`- *${ec.disclaimer}*`);
    if (s08.mixedSegmentWarning) lines.push(`- **${s08.mixedSegmentWarning}**`);
    lines.push('');
  }

  // S09
  lines.push(`## 09. ${byId.s09.title}`);
  if (!renderWithheldBlock(byId.s09)) {
    for (const m of s09.modules) lines.push(`- **${m.name}:** ${m.role} *(${m.auditCriterion})*`);
    lines.push(`- *${s09.costDisclaimer}*`);
    lines.push('');
  }

  // S10
  lines.push(`## 10. ${byId.s10.title}`);
  if (!renderWithheldBlock(byId.s10)) {
    if (s10.demandChannelsNote) lines.push(`- **${isEn ? 'Primary Sector Demand & Prospecting Sources' : 'Fuentes prioritarias de demanda y prospección en tu sector'}:** ${s10.demandChannelsNote}`);
    for (const r of s10.readinessStages) lines.push(`- **${r.label} (${r.illustrativePct}% ${isEn ? 'illustrative' : 'ilustrativo'}):** ${r.concreteAssetIdea}`);
    lines.push(`- *${s10.illustrativeDisclaimer}*`);
    lines.push('');
  }

  // S11
  lines.push(`## 11. ${byId.s11.title}`);
  if (!renderWithheldBlock(byId.s11)) {
    for (const d of s11.deliverables) lines.push(`- **${d.title}** (\`${d.status}\`) — ${d.bottleneckSolved}`);
    lines.push('');
  }

  // S12
  lines.push(`## 12. ${byId.s12.title}`);
  if (!renderWithheldBlock(byId.s12)) {
    lines.push(`- **${isEn ? 'Status' : 'Estado'}:** \`${s12.draftStatus}\` · **${isEn ? 'Active tone' : 'Tono activo'}:** \`${s12.activeToneKey}\``);
    lines.push(`- **WhatsApp ${isEn ? 'reply draft' : 'respuesta sugerida'}:** ${s12.tones[s12.activeToneKey][0]}`);
    lines.push(`- **${isEn ? 'Email subject' : 'Asunto correo'}:** ${s12.emailSubj}`);
    lines.push(`- **${isEn ? 'Social hook' : 'Gancho editorial'}:** ${s12.socialHook}`);
    lines.push(`- **${isEn ? 'Top objection' : 'Objeción clave'}:** ${s12.objectionQuestion} → ${s12.tones[s12.activeToneKey][3]}`);
    lines.push('');
  }

  // S13
  lines.push(`## 13. ${byId.s13.title}`);
  if (!renderWithheldBlock(byId.s13)) {
    for (const st of s13.stages) lines.push(`- **${st.label} (${st.horizon}):** ${st.focus} · *KPI:* ${st.kpi}`);
    lines.push('');
  }

  // S14
  lines.push(`## 14. ${byId.s14.title}`);
  lines.push(`**${s14.closingTitle}** — ${s14.closingBody}`);
  for (const g of s14.preTrialGates) lines.push(`- [ ] ${g}`);
  lines.push('');
  lines.push(`---`);
  lines.push(`*${isEn ? 'Gate Separation' : 'Separación del gate'}:* \`wizardSixStepGateSatisfied=false\`, \`functionalReady=false\`, \`trialStarted=false\`, \`automationsActive=false\`. *${isEn ? 'Next level unlock' : 'Progresión'}:* ${output.levelProgression.nextUnlockSummary}`);

  return lines.join('\n');
}
