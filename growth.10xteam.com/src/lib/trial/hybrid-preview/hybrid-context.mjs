// Pure deterministic helper for hybrid preview context reconciliation, scoped HMAC-SHA256 confirmation digests,
// selective dependency invalidation, six-element Growth OS opportunity projection, and sanitized 14-section output.
// Zero DB calls, zero network calls, zero browser storage, zero persistent digests returned to browser.
import { createHmac } from 'node:crypto';
import { renderDiagnosticMarkdown } from './motor/04-motor-y-ejemplos/engine/render-markdown.mjs';
import { toSanitizedV041ViewModel } from './v041-adapter.mjs';

const HEX_64 = /^[0-9a-f]{64}$/;
const OPTIONAL_ENUMS = {
  goal: new Set(['leads', 'sales', 'appointments', 'retention', 'mixed', 'unknown']),
  obstacle: new Set(['demand', 'followup', 'conversion', 'qualification', 'capacity', 'mixed_journey', 'other', 'unknown']),
  handling: new Set(['manual', 'automated', 'hybrid', 'unknown']),
};

export function canonicalFieldValue(value) {
  if (Array.isArray(value)) return JSON.stringify([...value].map(String).sort());
  return typeof value === 'string' ? value.trim() : JSON.stringify(value ?? null);
}

// Tenant/business/admission scope binding for keyed confirmation digests.
export function buildHybridScopeId({ leadId, plan = '', intent = '' }) {
  const cleanLead = typeof leadId === 'string' ? leadId.trim().toLowerCase() : '';
  if (!cleanLead) throw new Error('hybrid_scope_required');
  return `${cleanLead}|${String(plan)}|${String(intent)}`;
}

// Server-only keyed HMAC-SHA256 digest scoped by user/business (scopeId) and fieldId.
// NOTE: This is integrity/change-detection keying for durable storage, NOT anonymization.
// Fails closed if server secret key (64 lowercase hex) or scope is missing/malformed.
// Persistent digests must NEVER be sent back to the browser.
export function scopedFieldDigest({ key, scopeId, fieldId, value }) {
  if (typeof key !== 'string' || !HEX_64.test(key)) {
    throw new Error('hybrid_context_key_invalid');
  }
  if (typeof scopeId !== 'string' || !scopeId.trim()) {
    throw new Error('hybrid_scope_required');
  }
  if (typeof fieldId !== 'string' || !fieldId.trim()) {
    throw new Error('hybrid_field_required');
  }
  return createHmac('sha256', Buffer.from(key, 'hex'))
    .update('10xteam/hybrid-confirm/hmac-v1\0' + scopeId + '\0' + fieldId + '\0' + canonicalFieldValue(value))
    .digest('hex');
}

export function buildScopedFieldDigests(fields, { key, scopeId }) {
  const out = {};
  for (const f of fields || []) {
    if (f && typeof f.id === 'string') {
      out[f.id] = scopedFieldDigest({ key, scopeId, fieldId: f.id, value: f.value });
    }
  }
  return out;
}

// Selective dependency invalidation across Wizard draft versions:
// - Retains explicit confirmations whose server-scoped HMAC digest is unchanged.
// - Invalidates ONLY fields whose value changed or disappeared (never auto-confirms edited or brand-new fields).
// - Retains explicit valid optional answers ONLY while still applicable to current profile/business context.
export function reconcileHybridContext(prev, nextFields, nextVersion, { key, scopeId }) {
  const prevHashes = prev?.confirmedHashes && typeof prev.confirmedHashes === 'object' ? prev.confirmedHashes : {};
  const prevOptionalRaw = prev?.optionalAnswers && typeof prev.optionalAnswers === 'object' ? prev.optionalAnswers : {};
  const nextDigests = buildScopedFieldDigests(nextFields, { key, scopeId });

  const retainedConfirmed = [];
  const retainedHashes = {};
  const invalidatedFields = [];
  const newUnconfirmedFields = [];

  for (const f of nextFields || []) {
    const id = f.id;
    const nextDigest = nextDigests[id];
    if (Object.hasOwn(prevHashes, id)) {
      if (typeof prevHashes[id] === 'string' && prevHashes[id] === nextDigest) {
        retainedConfirmed.push(id);
        retainedHashes[id] = nextDigest;
      } else {
        invalidatedFields.push({ id, reason: 'value_changed' });
      }
    } else {
      newUnconfirmedFields.push(id);
    }
  }

  for (const oldId of Object.keys(prevHashes)) {
    if (!Object.hasOwn(nextDigests, oldId)) {
      invalidatedFields.push({ id: oldId, reason: 'field_removed' });
    }
  }

  const businessNameChanged = invalidatedFields.some((x) => x.id === 'step2.businessName');
  const offerChanged = invalidatedFields.some((x) => x.id === 'step2.oneLiner');
  const profileChanged = invalidatedFields.some((x) => x.id === 'step2.icpType');
  const icpField = (nextFields || []).find((f) => f.id === 'step2.icpType');
  const currentProfile = typeof icpField?.value === 'string' ? icpField.value : null;

  const retainedOptional = {};
  const invalidatedOptional = [];

  for (const [k, v] of Object.entries(prevOptionalRaw)) {
    if (!Object.hasOwn(OPTIONAL_ENUMS, k) || typeof v !== 'string' || !OPTIONAL_ENUMS[k].has(v)) {
      invalidatedOptional.push({ id: k, reason: 'invalid_enum' });
      continue;
    }
    // If both business name and offer changed (different business pivot), prior goal & obstacle may no longer apply.
    if (businessNameChanged && offerChanged && (k === 'goal' || k === 'obstacle')) {
      invalidatedOptional.push({ id: k, reason: 'business_and_offer_changed' });
      continue;
    }
    // mixed_journey obstacle only applies to Mixed buyer profiles (or before profile is narrowed away from mixed).
    if (k === 'obstacle' && v === 'mixed_journey' && currentProfile !== null && currentProfile !== 'mixed') {
      invalidatedOptional.push({ id: k, reason: 'profile_changed_inapplicable' });
      continue;
    }
    retainedOptional[k] = v;
  }

  const offerOrBuyerChanged = invalidatedFields.some((x) =>
    ['step2.businessName', 'step2.oneLiner', 'step2.icpType', 'step3_b2b.targetIndustry', 'step3_b2b.mainPain', 'step3_b2c.mainPain'].includes(x.id)
  ) || profileChanged;

  return {
    sourceVersion: nextVersion,
    confirmed: retainedConfirmed,
    confirmedHashes: retainedHashes,
    optionalAnswers: retainedOptional,
    invalidatedFields,
    invalidatedOptional,
    newUnconfirmedFields,
    recommendationsStale: invalidatedFields.length > 0 || invalidatedOptional.length > 0,
    offerOrBuyerChanged,
  };
}

// Browser-safe view of reconciled hybrid context: NEVER includes persistent HMAC digests.
export function toPublicReconciledContext(reconciled) {
  return {
    sourceVersion: reconciled.sourceVersion,
    confirmed: [...(reconciled.confirmed || [])],
    optionalAnswers: { ...(reconciled.optionalAnswers || {}) },
    invalidatedIds: (reconciled.invalidatedFields || []).map((x) => x.id),
    invalidatedOptionalIds: (reconciled.invalidatedOptional || []).map((x) => x.id),
    newUnconfirmedFields: [...(reconciled.newUnconfirmedFields || [])],
    recommendationsStale: Boolean(reconciled.recommendationsStale),
    offerOrBuyerChanged: Boolean(reconciled.offerOrBuyerChanged),
  };
}

const tr = (locale, es, en) => (locale === 'en' ? en : es);

// Six-element Growth OS opportunity projection (ESPECIFICACION-INCREMENTAL.md):
// 1) descubrimiento, 2) estrategia, 3) solución Growth OS (inactiva), 4) ejemplo, 5) impacto medible, 6) preparación.
export function buildSixElementOpportunities(diagnostic, opportunities, intake, matrixRows = []) {
  const locale = intake.locale === 'en' ? 'en' : 'es';
  const bc = diagnostic.businessContext;
  const s01 = diagnostic.sections?.find((s) => s.id === 's01')?.payload;
  const priorities = Array.isArray(diagnostic.priorities) ? diagnostic.priorities : [];
  const byTitleEs = new Map();
  for (const row of matrixRows || []) {
    if (row && row.opportunity && Array.isArray(row.capabilities) && row.capabilities.length > 0) {
      byTitleEs.set(row.opportunity, {
        dependencies: row.capabilities[0].dependencias || null,
        indicator: row.capabilities[0].indicador_propuesto || null,
      });
    }
  }

  const titleEnToEs = {
    'Preventive service retention': 'Recurrencia preventiva',
    'B2B acquisition': 'Adquisición B2B',
    'Service productivity': 'Productividad atención',
    'Consumer sales': 'Particulares',
    'Fleet sales': 'Flotillas',
    'After-sales': 'Posventa',
    'Segmented acquisition': 'Captación por segmento',
    'Referral partners': 'Prescriptores',
    'Quotes and follow-up': 'Cotizaciones y seguimiento',
  };

  const metaEnByEs = {
    'Recurrencia preventiva': {
      indicator: 'Visits with next service date agreed / completed visits',
      dependencies: 'Validated per-equipment tracking; technical interval and permissioned channel; do not assume custom objects',
    },
    'Adquisición B2B': {
      indicator: 'Qualified opportunities / inquiries',
      dependencies: 'Available delivery capacity; lawful contact source; F197 optional',
    },
    'Productividad atención': {
      indicator: 'Manual minutes per inquiry',
      dependencies: 'Verified knowledge base; human escalation for urgent issues; AI and channel terms apply',
    },
    'Particulares': {
      indicator: 'Attended test drives / booked test drives',
      dependencies: 'Verified inventory, booking schedule, and quoting terms; human advisor handoff',
    },
    'Flotillas': {
      indicator: 'Business proposals with agreed next action / proposals sent',
      dependencies: 'Separate segments; decision makers and fleet requirements; premium prospecting optional',
    },
    'Posventa': {
      indicator: 'Service appointments booked from eligible base / eligible contacts',
      dependencies: 'Verifiable service date and consent; do not promise renewals',
    },
    'Captación por segmento': {
      indicator: 'Inquiries with sufficient technical scope / total inquiries',
      dependencies: 'Materials, technical scope, and acoustic performance claims verified by a human',
    },
    'Prescriptores': {
      indicator: 'Qualified projects per active referral partner',
      dependencies: 'Channel hypothesis; consent and outreach rules; F197 optional',
    },
    'Cotizaciones y seguimiento': {
      indicator: 'Proposals with agreed next action / proposals sent',
      dependencies: 'Installation capacity and approved pricing; human validates every quote',
    },
  };

  return (opportunities || []).map((opp, idx) => {
    const esKey = titleEnToEs[opp.title] ?? opp.title;
    const meta = locale === 'en' && Object.hasOwn(metaEnByEs, esKey) ? metaEnByEs[esKey] : byTitleEs.get(esKey);
    const orderedIds = Array.isArray(diagnostic.focusState?.orderedPriorityIds)
      ? diagnostic.focusState.orderedPriorityIds
      : priorities.map((p) => p.id);
    const prioById = new Map(priorities.map((p) => [p.id, p]));
    const matchedId = orderedIds[idx] ?? orderedIds[0];
    const matchingPrio = (matchedId && prioById.get(matchedId)) || null;
    const discoveryBase =
      (Array.isArray(s01?.novelDiscoveries) && s01.novelDiscoveries[idx]) ||
      (Array.isArray(s01?.novelDiscoveries) && s01.novelDiscoveries[0]) ||
      bc?.industryDisplay ||
      tr(locale, 'Oportunidad detectada a partir de la oferta confirmada.', 'Opportunity identified from your confirmed offer.');

    const strategyBase = opp.capacityCaution
      ? tr(
          locale,
          'Ordenar atención, seguimiento y capacidad operativa antes de ampliar volumen de demanda.',
          'Organize service handling, follow-up, and operating capacity before expanding demand volume.'
        )
      : (opp.dependencies && opp.indicator
          ? tr(
              locale,
              'Priorizar esta capacidad sobre el recorrido confirmado y validar requisitos previos antes de activar.',
              'Prioritize this capability on the confirmed journey and validate prerequisites before activation.'
            )
          : matchingPrio?.rationale) ||
        tr(
          locale,
          'Estructurar captación, seguimiento y control comercial sobre etapas explícitas validadas contigo.',
          'Structure acquisition, follow-up, and commercial tracking around explicit stages validated with you.'
        );

    const kpiText =
      opp.indicator ||
      meta?.indicator ||
      matchingPrio?.indicator ||
      tr(locale, 'Oportunidades con próxima acción acordada / solicitudes registradas', 'Opportunities with agreed next action / logged inquiries');

    const prepText =
      opp.dependencies ||
      meta?.dependencies ||
      tr(
        locale,
        'Confirmar alcance comercial, canales autorizados, base de conocimiento y elegibilidad del plan antes de activar.',
        'Confirm commercial scope, permissioned channels, verified knowledge base, and plan eligibility before activation.'
      );

    return {
      ...(opp.key ? { key: opp.key } : {}),
      title: opp.title,
      status: 'proposal_to_validate',
      active: false,
      ...(opp.condition ? { condition: opp.condition } : {}),
      ...(opp.capacityCaution ? { capacityCaution: true } : {}),
      sixElements: {
        discovery: discoveryBase,
        strategy: strategyBase,
        growthOsSolution: opp.capabilities,
        example: opp.example,
        measurableImpact: {
          proposedKpi: kpiText,
          disclaimer: tr(
            locale,
            'Objetivo de seguimiento propuesto, no resultado comprobado ni ahorro garantizado.',
            'Proposed tracking target, not a verified result or guaranteed savings.'
          ),
        },
        preparation: {
          prerequisites: prepText,
          installed: false,
          activated: false,
        },
      },
    };
  });
}

function redactInternalRefs(text) {
  return String(text ?? '')
    .replace(/snapref-[a-z0-9-]+/gi, '[referencia-interna-no-publica]')
    .replace(/internalTrace/gi, '[redacted]')
    .replace(/diagnosticId/gi, '[redacted]');
}

function summarizeSectionPayload(section, locale) {
  const p = section.payload || {};
  const es = section.evidenceSufficiency;
  if (es?.recommendationWithheld) {
    return {
      summary: es.rationale || tr(locale, 'Sección retenida hasta confirmar información mínima.', 'Section withheld pending minimum confirmed information.'),
      highlights: (es.strategicQuestions || []).slice(0, 2).map((q) => q.question),
    };
  }
  switch (section.id) {
    case 's01':
      return {
        summary: p.thesis || p.lead || '',
        highlights: Array.isArray(p.novelDiscoveries) ? p.novelDiscoveries.slice(0, 3) : [],
      };
    case 's02':
      return {
        summary: p.antiIcpPolicy || '',
        highlights: Array.isArray(p.layers) ? p.layers.slice(0, 3).map((l) => `${l.name}: ${l.text}`) : [],
      };
    case 's03':
      return {
        summary: Array.isArray(p.personas) && p.personas[0] ? `${p.personas[0].name} — ${p.personas[0].role}` : '',
        highlights: Array.isArray(p.personas) ? p.personas.slice(0, 2).map((per) => `${per.name}: ${per.seek}`) : [],
      };
    case 's04':
      return {
        summary: tr(locale, 'Escalera de creencias y evidencia observable por validar.', 'Belief ladder and observable evidence to validate.'),
        highlights: Array.isArray(p.beliefs) ? p.beliefs.slice(0, 3).map((b) => `${b.belief} → ${b.asset}`) : [],
      };
    case 's05':
      return {
        summary: tr(locale, 'Contraste operativo antes vs propuesta inactiva con control humano.', 'Operational contrast before vs inactive proposal with human control.'),
        highlights: Array.isArray(p.weekItems) ? p.weekItems.slice(0, 3).map((w) => `${w.title}: ${w.afterProposed}`) : [],
      };
    case 's06':
      return {
        summary: p.dualTrackNote || tr(locale, 'Recorrido propuesto de 7 etapas con derivación humana.', 'Proposed 7-stage operating journey with human handoff.'),
        highlights: Array.isArray(p.scenes) ? p.scenes.slice(0, 4).map((sc) => `${sc.stepNum}. ${sc.shortTitle}: ${sc.systemProposed}`) : [],
      };
    case 's07':
      return {
        summary: p.statement || '',
        highlights: Array.isArray(p.checks) ? p.checks.slice(0, 3).map((c) => `${c.title}: ${c.guidance}`) : [],
      };
    case 's08':
      return {
        summary: p.mixedSegmentWarning || p.baselineGuide || tr(locale, 'Escenario económico sujeto a datos reales declarados; sin ROI garantizado.', 'Economic scenario subject to declared baseline data; no guaranteed ROI.'),
        highlights: [
          p.economicScenario?.disclaimer || tr(locale, 'Sin cifras inventadas ni conversión automática de moneda.', 'No fabricated numbers or automatic currency conversion.'),
        ],
      };
    case 's09':
      return {
        summary: p.costDisclaimer || tr(locale, 'Arquitectura funcional propuesta sujeta a elegibilidad y certificación.', 'Proposed functional architecture subject to eligibility and certification.'),
        highlights: Array.isArray(p.modules) ? p.modules.slice(0, 4).map((m) => `${m.name}: ${m.role}`) : [],
      };
    case 's10':
      return {
        summary: p.illustrativeDisclaimer || tr(locale, 'Demanda y contenido por etapa de madurez (referencia ilustrativa).', 'Demand and content by readiness stage (illustrative reference).'),
        highlights: Array.isArray(p.readinessStages) ? p.readinessStages.slice(0, 4).map((st) => `${st.label}: ${st.concreteAssetIdea}`) : [],
      };
    case 's11':
      return {
        summary: tr(locale, 'Entregables propuestos alineados a prioridades (estado inactivo).', 'Proposed deliverables aligned to priorities (inactive state).'),
        highlights: Array.isArray(p.deliverables) ? p.deliverables.slice(0, 3).map((del) => `${del.title} (${del.status})`) : [],
      };
    case 's12':
      return {
        summary: tr(locale, 'Borradores de voz y mensajes sin envío automático; requieren revisión humana.', 'Voice and message drafts with zero automatic sending; human review required.'),
        highlights: [p.emailSubj, p.socialHook, p.objectionQuestion].filter(Boolean).slice(0, 3),
      };
    case 's13':
      return {
        summary: p.compoundingAuditNote || tr(locale, 'Hoja de ruta progresiva antes del trial y a 30/60/90 días.', 'Progressive roadmap before trial and over 30/60/90 days.'),
        highlights: Array.isArray(p.stages) ? p.stages.slice(0, 4).map((st) => `${st.label}: ${st.focus}`) : [],
      };
    case 's14':
      return {
        summary: p.closingBody || p.closingTitle || '',
        highlights: Array.isArray(p.preTrialGates)
          ? p.preTrialGates.slice(0, 5).map((g) => (typeof g === 'string' ? g : g.label || g.title || g.description || JSON.stringify(g)))
          : [],
      };
    default:
      return { summary: '', highlights: [] };
  }
}

export function projectFullDiagnosticCandidate(
  diagnostic,
  intake,
  opportunities,
  matrixRows,
  sourceVersion,
  { requestedPlan = '', aiMeta = null } = {}
) {
  const locale = intake.locale === 'en' ? 'en' : 'es';
  const bc = diagnostic.businessContext;
  const s14 = diagnostic.sections?.find((s) => s.id === 's14')?.payload;
  const rawMarkdown = renderDiagnosticMarkdown(diagnostic);
  const safeMarkdown = redactInternalRefs(rawMarkdown);
  const v041 = toSanitizedV041ViewModel(diagnostic, { sourceVersion, requestedPlan });

  const sections = (diagnostic.sections || []).map((sec, i) => {
    const summarized = summarizeSectionPayload(sec, locale);
    return {
      id: sec.id,
      index: i + 1,
      title: redactInternalRefs(sec.title),
      provenanceLabel: redactInternalRefs(sec.provenanceLabel || ''),
      evidenceOutcome: sec.evidenceSufficiency?.outcome || 'unknown',
      recommendationWithheld: Boolean(sec.evidenceSufficiency?.recommendationWithheld),
      summary: redactInternalRefs(summarized.summary),
      highlights: (summarized.highlights || []).map(redactInternalRefs),
    };
  });

  const rawPreTrial = Array.isArray(s14?.preTrialGates) ? s14.preTrialGates : [];
  const preTrialGates = rawPreTrial.map((g, idx) => ({
    index: idx + 1,
    label: redactInternalRefs(typeof g === 'string' ? g : g.label || g.title || g.description || `Gate ${idx + 1}`),
    satisfied: false,
  }));

  const aiUsed = aiMeta?.aiUsed === true && diagnostic.generationMode === 'batched_ai_assisted';
  const fallbackUsed = Boolean(aiMeta?.fallbackUsed);
  const aiExecution = {
    commercialExecutionEnabled: Boolean(aiMeta?.commercialExecutionEnabled),
    executionOutcome: aiMeta?.executionOutcome ?? 'commercial_ai_disabled_by_default',
    generationMode: diagnostic.generationMode || 'local_deterministic_compositional',
    fallbackUsed,
    modelAssignedByPlan: false,
    candidateApprovalStatus: aiMeta?.candidateApprovalStatus ?? 'pending_final_owner_approval',
  };

  const rendererDeltaNotice = aiUsed
    ? tr(
        locale,
        'Salida híbrida asistida por IA sobre motor P1.1 en componentes React V0.4.1, validada contra dv-output/1.1, D1–D12 y guardrails (propuesta inactiva; sin controles LAB ni activación; PDF de servidor pendiente).',
        'AI-assisted hybrid output on the P1.1 engine rendered in V0.4.1 React components, validated against dv-output/1.1, D1–D12 and guardrails (inactive proposal; no LAB controls or activation; server PDF pending).'
      )
    : fallbackUsed
      ? tr(
          locale,
          'Respaldo determinista local activado automáticamente con motor P1.1 en componentes React V0.4.1 sin bloquear el Wizard (sin controles LAB ni activación; PDF de servidor pendiente).',
          'Local deterministic fallback automatically activated with the P1.1 engine in V0.4.1 React components without blocking the Wizard (no LAB controls or activation; server PDF pending).'
        )
      : tr(
          locale,
          'Salida determinista local generada con motor P1.1 en componentes React V0.4.1 (sin IA pagada, sin controles LAB ni activación; PDF de servidor pendiente).',
          'Local deterministic output generated by the P1.1 engine rendered in V0.4.1 React components (no paid AI, no LAB controls, no activation; server PDF pending).'
        );

  return {
    sourceVersion,
    mode: 'offline_lab',
    status: aiUsed ? 'full_candidate_ai_assisted' : 'full_candidate_deterministic',
    contractStatus: 'candidate_not_frozen',
    aiUsed,
    aiExecution,
    saved: false,
    flags: {
      operationalPreparationStarted: false,
      functionalReady: false,
      trialStarted: false,
      automationsActive: false,
    },
    businessSummary: {
      industry: bc.industryDisplay,
      classification: bc.classificationProvenance,
      buyerProfile: bc.buyerProfile,
      intelligenceLevel: diagnostic.intelligenceLevel,
      certaintyLevel: diagnostic.certaintyLevel,
      withheldSectionsCount: diagnostic.diagnosticSufficiency?.withheldSectionsCount ?? 0,
      snapshotAvailabilityAssumed: false,
      snapshotInstalled: false,
      snapshotCertified: false,
    },
    opportunitiesSixElements: buildSixElementOpportunities(diagnostic, opportunities, intake, matrixRows),
    sectionCount: sections.length,
    sections,
    preTrialGates,
    v041,
    markdown: safeMarkdown,
    rendererDeltaNotice,
    notice: tr(
      locale,
      'Borrador determinista candidato de 14 secciones; propuesta inactiva sujeta a certificación, elegibilidad de plan y 5 gates pretrial. No se activa ningún servicio.',
      'Deterministic 14-section candidate draft; inactive proposal subject to certification, plan eligibility, and 5 pre-trial gates. No service is activated.'
    ),
  };
}
