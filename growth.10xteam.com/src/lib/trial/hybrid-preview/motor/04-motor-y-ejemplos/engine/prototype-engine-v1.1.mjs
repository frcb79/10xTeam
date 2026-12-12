/**
 * P1.1 Compositional Sector Intelligence Engine (`dv-intake/0.1` -> `dv-output/1.1`).
 *
 * TRANSPARENCY NOTICE:
 * Local, offline, deterministic prototype combining versioned rules (v1.1.0),
 * compact compositional sector cards (v1.1.0), uncataloged offer archetypes,
 * Snapshot reference mappings (strictly uncertified), and code-only math.
 * Makes ZERO paid API calls, ZERO web scraping, stores ZERO client data,
 * and is NOT a certified generative AI engine.
 */

import crypto from 'node:crypto';
import { validateSchema } from './intake-validator.mjs';
import { sanitizeIntakePayloadV11, normalizeText } from './sanitizer-v1.1.mjs';
import { classifyBusinessOffer, determineIntelligenceLevel } from './offer-classifier.mjs';
import { synthesizeBlueprintV11 } from './compositional-synthesizer.mjs';
import { evaluateEvidenceSufficiency } from './evidence-sufficiency.mjs';
import { calculateEditableScenario } from './scenario-math.mjs';
// Bundling adaptation for Next.js/Turbopack: static ESM JSON imports preserve exact relative paths and file contents.
import INTAKE_SCHEMA from '../../03-contrato-salida/intake.schema.ref.json' with { type: 'json' };
import RULES_CATALOG from '../../02-reglas-y-sectores/rules-catalog-v1.1.0.json' with { type: 'json' };
import SECTOR_CARDS from '../../02-reglas-y-sectores/sector-cards-v1.1.0.json' with { type: 'json' };
import SECTION_MAP from '../../02-reglas-y-sectores/section-mapping-14-v1.1.0.json' with { type: 'json' };
import SNAPSHOT_LAYER from '../../01-arquitectura-sectorial-y-snapshots/snapshot-reference-layer-v1.1.0.json' with { type: 'json' };

const RULE_BY_ID = Object.fromEntries(RULES_CATALOG.rules.map((r) => [r.ruleId, r]));
const SNAPSHOT_BY_ID = Object.fromEntries(SNAPSHOT_LAYER.archetypes.map((s) => [s.snapshotRefId, s]));

export function detectContradictionsV11(sanitized) {
  const { answers, locale } = sanitized;
  const isEn = locale === 'en';
  const contradictions = [];

  if (Array.isArray(answers.channels) && answers.channels.length === 0 && answers.obstacle === 'followup') {
    contradictions.push({
      code: 'channels_none_vs_followup',
      fields: ['answers.channels', 'answers.obstacle'],
      note: isEn
        ? 'You reported zero active acquisition channels yet listed follow-up as the main bottleneck.'
        : 'Declaraste que hoy no tienes canales activos de captación, pero marcaste el seguimiento como principal freno.',
      clarificationQuestion: isEn
        ? 'Are inquiries arriving offline/untracked right now, or do you first need a steady channel before optimizing follow-up?'
        : '¿Hoy sí te llegan consultas fuera de canales digitales o primero necesitas activar una fuente constante antes de ordenar el seguimiento?'
    });
  }

  if (Array.isArray(answers.channels) && answers.channels.length === 0 && answers.goal === 'retention') {
    contradictions.push({
      code: 'channels_none_vs_retention',
      fields: ['answers.channels', 'answers.goal'],
      note: isEn
        ? 'Your goal is retention while declaring zero active customer channels.'
        : 'Tu objetivo declarado es retención, pero indicaste cero canales activos de contacto.',
      clarificationQuestion: isEn
        ? 'Do you already have an active client base contacted manually, and through which permissioned channel should follow-up happen?'
        : '¿Ya cuentas con una base de clientes activos y por qué canal autorizado prefieren recibir seguimiento?'
    });
  }

  if (answers.handling === 'automated' && answers.obstacle === 'followup') {
    contradictions.push({
      code: 'automated_handling_vs_followup',
      fields: ['answers.handling', 'answers.obstacle'],
      note: isEn
        ? 'You indicated opportunity handling is already automated, yet follow-up remains the primary bottleneck.'
        : 'Indicaste que la atención actual ya está automatizada, pero el seguimiento sigue siendo tu principal freno.',
      clarificationQuestion: isEn
        ? 'Where does the current automation break—message timing, lack of human handoff, or low reply quality?'
        : '¿Dónde falla hoy tu automatización actual: mensajes fríos sin traspaso humano, tiempos largos o falta de respuesta?'
    });
  }

  if (answers.handling === 'automated' && Array.isArray(answers.channels) && answers.channels.length === 0) {
    contradictions.push({
      code: 'automated_handling_vs_zero_channels',
      fields: ['answers.handling', 'answers.channels'],
      note: isEn
        ? 'Handling is marked automated while declaring zero active inquiry channels.'
        : 'Marcaste atención automatizada mientras declaraste cero canales activos de entrada.',
      clarificationQuestion: isEn
        ? 'Which incoming source feeds your current automation, or is automation still planned rather than active?'
        : '¿Qué canal alimenta hoy tu automatización o todavía está en etapa planeada?'
    });
  }

  if (answers.goal === 'mixed' && answers.buyer.profile !== 'Mixed') {
    contradictions.push({
      code: 'mixed_goal_non_mixed_profile',
      fields: ['answers.goal', 'answers.buyer.profile'],
      note: isEn
        ? 'You selected a mixed commercial goal without declaring a Mixed (B2B + B2C) buyer profile.'
        : 'Elegiste un objetivo mixto, pero tu perfil de comprador no está marcado como Mixto (empresas + particulares).',
      clarificationQuestion: isEn
        ? 'Do you serve two separate buyer types (companies and individuals) that require independent pipelines, or one primary buyer?'
        : '¿Atiendes dos tipos de comprador distintos (empresas y personas) que requieren recorridos separados, o uno solo?'
    });
  }

  const buyerDescNorm = normalizeText(answers.buyer.description);
  if (answers.buyer.profile === 'B2C' && /\b(empresas|corporativ|procurement|compras b2b|b2b|flotillas corporativas)\b/.test(buyerDescNorm)) {
    contradictions.push({
      code: 'profile_b2c_vs_b2b_description',
      fields: ['answers.buyer.profile', 'answers.buyer.description'],
      note: isEn
        ? 'Buyer profile is marked B2C, while the description mentions business/corporate buyers.'
        : 'El perfil indica personas particulares (B2C), pero la descripción menciona compradores empresariales o corporativos.',
      clarificationQuestion: isEn
        ? 'Should we structure your diagnostic for individual consumers (B2C), corporate buyers (B2B), or two isolated Mixed tracks?'
        : '¿Conviene estructurar el diagnóstico para particulares (B2C), empresas (B2B) o dos carriles separados (Mixto)?'
    });
  }

  if (answers.buyer.profile === 'B2B' && /\b(consumidor final|publico en general|público en general|familias particulares|pacientes particulares)\b/.test(buyerDescNorm)) {
    contradictions.push({
      code: 'profile_b2b_vs_b2c_description',
      fields: ['answers.buyer.profile', 'answers.buyer.description'],
      note: isEn
        ? 'Buyer profile is marked B2B, while the description mentions individual retail consumers.'
        : 'El perfil indica empresas (B2B), pero la descripción menciona consumidores finales o particulares.',
      clarificationQuestion: isEn
        ? 'Do you sell primarily to businesses (B2B), individual consumers (B2C), or two separate Mixed tracks?'
        : '¿Vendes principalmente a empresas (B2B), particulares (B2C) o en dos carriles separados (Mixto)?'
    });
  }

  return contradictions;
}

function buildFocusState(bp, focusIdx = 0, userPicked = false) {
  const safeIdx = [0, 1, 2].includes(focusIdx) ? focusIdx : 0;
  const ids = ['prio-01', 'prio-02', 'prio-03'];
  const activePriorityId = ids[safeIdx];
  const orderedPriorityIds = [activePriorityId, ...ids.filter((id) => id !== activePriorityId)];
  return {
    activePriorityId,
    focusIdx: safeIdx,
    userPicked,
    focusToWeek: bp.focusToWeek,
    focusToKit: bp.focusToKit,
    kitOptToFocus: bp.kitOptToFocus,
    syncedWeekIdx: bp.focusToWeek[safeIdx],
    syncedKitIdx: bp.focusToKit[safeIdx],
    orderedPriorityIds
  };
}

function buildRoadmapStages(bp, focusState, locale, cadenceLabel = null) {
  const isEn = locale === 'en';
  const prioById = Object.fromEntries(bp.priorities.map((p) => [p.id, p]));
  const [p1, p2, p3] = focusState.orderedPriorityIds.map((id) => prioById[id]);
  const cadNote = cadenceLabel
    ? (isEn ? ` Selected review cadence: ${cadenceLabel}.` : ` Cadencia seleccionada: ${cadenceLabel}.`)
    : '';

  if (isEn) {
    return [
      { stage: 'stage_1', label: '30-Day Minimal Validation Test', horizon: 'Proposed · First 30 days', focus: p1.title, deliverable: p1.deliverable, kpi: `${p1.indicator} (stop/go evidence check)`, note: `Pilot Priority #1 on real conversations before broader spend; confirm which hypotheses hold.${cadNote}` },
      { stage: 'stage_2', label: 'Consolidate & Second Lever', horizon: 'Proposed · Days 31–60', focus: p2.title, deliverable: p2.deliverable, kpi: p2.indicator, note: 'Keep only what produced observed buyer traction in days 1–30 and launch Priority #2.' },
      { stage: 'stage_3', label: 'Expand & Third Lever', horizon: 'Proposed · Days 61–90', focus: p3.title, deliverable: p3.deliverable, kpi: p3.indicator, note: 'Activate Priority #3 while measuring baseline conversion and delivery capacity cleanly.' },
      { stage: 'stage_4', label: '6-Month Operating Rhythm', horizon: 'Proposed · Months 4–6', focus: 'Optimize repeat/retention loops & retire low-signal assets', deliverable: 'Quarterly 180-day compounding asset audit', kpi: 'Repeat/reactivated share and margin stability', note: 'Strengthen channels and assets producing real conversations; cut noise.' },
      { stage: 'stage_5', label: '12-Month Evolution (Future Level 3)', horizon: 'Proposed · Months 7–12 (non-blocking)', focus: 'Authorized operational intelligence & selective expansion', deliverable: 'Periodic strategic review grounded in observed CRM baselines', kpi: bp.kpiLongTerm, note: 'Continuous Level 3 intelligence is a future post-launch evolution outside launch critical path.' }
    ];
  }

  return [
    { stage: 'stage_1', label: 'Prueba mínima de 30 días', horizon: 'Propuesta · Primeros 30 días', focus: p1.title, deliverable: p1.deliverable, kpi: `${p1.indicator} (criterio de evidencia)`, note: `Probar Prioridad #1 en conversaciones reales antes de invertir más; validar qué hipótesis se confirman.${cadNote}` },
    { stage: 'stage_2', label: 'Consolidar y segunda palanca', horizon: 'Propuesta · Días 31–60', focus: p2.title, deliverable: p2.deliverable, kpi: p2.indicator, note: 'Conservar únicamente lo que generó señal real en los primeros 30 días y activar Prioridad #2.' },
    { stage: 'stage_3', label: 'Ampliar y tercera palanca', horizon: 'Propuesta · Días 61–90', focus: p3.title, deliverable: p3.deliverable, kpi: p3.indicator, note: 'Activar Prioridad #3 midiendo conversión base y respetando capacidad real de entrega.' },
    { stage: 'stage_4', label: 'Ritmo operativo a 6 meses', horizon: 'Propuesta · Meses 4–6', focus: 'Fortalecer recurrencia/retención y retirar piezas sin señal', deliverable: 'Auditoría trimestral de activos con efecto compuesto', kpi: 'Recurrencia/reactivación y estabilidad de margen', note: 'Reforzar canales y activos que siguen generando conversaciones; retirar ruido.' },
    { stage: 'stage_5', label: 'Evolución 12 meses (Nivel 3 futuro)', horizon: 'Propuesta · Meses 7–12 (no bloqueante)', focus: 'Inteligencia operativa autorizada y expansión selectiva', deliverable: 'Revisión estratégica periódica sobre métricas reales del CRM', kpi: bp.kpiLongTerm, note: 'La inteligencia operativa Nivel 3 es evolución futura poslanzamiento fuera de la ruta crítica.' }
  ];
}

function buildAvailableQuestions(bp, locale) {
  const isEn = locale === 'en';
  const kitOpts = [bp.kitDeliverables[0].title.slice(0, 56), bp.kitDeliverables[1].title.slice(0, 56), bp.kitDeliverables[2].title.slice(0, 56), isEn ? 'Follow suggested order' : 'Seguir el orden sugerido'];
  return {
    q1: { sectionId: 's01', prompt: bp.q1.prompt, options: bp.q1.options, effects: bp.q1.effects, invalidatesSections: ['s01', 's05', 's11', 's13'] },
    q2: {
      sectionId: 's02',
      prompt: isEn ? 'How accurate is this buyer & sector classification?' : '¿Qué tan precisa te parece esta lectura de sector y comprador?',
      options: isEn ? ['Spot on — matches our core buyers', 'Mostly right — tweak subsegment', 'We serve a different buyer mix'] : ['Muy acertada — describe bien a nuestros compradores', 'Casi exacta — afinar subsegmento', 'Atendemos otro perfil de comprador'],
      effects: isEn ? ['Confirms buyer/sector hypotheses as validated baseline.', 'Marks subsegment refinement note for Level 2 review.', 'Flags buyer mix adjustment before activation.'] : ['Confirma hipótesis sectoriales y de comprador como línea base.', 'Anota ajuste fino de subsegmento para Nivel 2.', 'Señala cambio de perfil de comprador antes de activar.'],
      invalidatesSections: ['s02', 's03', 's04', 's12']
    },
    q3: {
      sectionId: 's03',
      prompt: isEn ? 'Does this buyer tension match your last 5 sales conversations?' : '¿Esta tensión de decisión coincide con tus últimas 5 conversaciones de venta?',
      options: isEn ? ['Yes — exact hesitation we hear', 'Price/terms worry dominates more', 'Timing/trust delay dominates more'] : ['Sí — es justo lo que escuchamos', 'Pesa más la duda de precio/condiciones', 'Pesa más el retraso de decisión/confianza'],
      effects: isEn ? ['Locks current buyer dossier as field-aligned.', 'Prioritizes transparent pricing & value-framing assets.', 'Prioritizes low-risk entry step & follow-up proof.'] : ['Valida el retrato actual frente a conversaciones reales.', 'Refuerza activos de transparencia de precio y valor.', 'Refuerza primer paso seguro y seguimiento con pruebas.'],
      invalidatesSections: ['s03', 's04', 's12']
    },
    q4: {
      sectionId: 's04',
      prompt: isEn ? 'Which buyer proof check stalls your deals most often?' : '¿Cuál de estas comprobaciones frena más tus cierres hoy?',
      options: bp.beliefs.map((b) => b.asset.slice(0, 54)),
      effects: bp.beliefs.map((b) => `${isEn ? 'Moves to first proof asset to build' : 'Prioriza construir primero este activo de prueba'}: ${b.asset}`),
      invalidatesSections: ['s04', 's07', 's10', 's12']
    },
    q5: {
      sectionId: 's05',
      prompt: isEn ? 'Where does your team lose the most weekly time?' : '¿En cuál momento semanal pierdes hoy más tiempo comercial?',
      options: bp.weekItems.map((w) => w.title.slice(0, 52)),
      effects: bp.weekItems.map((w) => `${isEn ? 'Prioritizes simplifying first' : 'Prioriza simplificar primero'}: ${w.title}`),
      invalidatesSections: ['s05', 's06', 's11']
    },
    q6: {
      sectionId: 's06',
      prompt: isEn ? 'Which follow-up boundary fits your business best?' : '¿Qué límite de seguimiento encaja mejor con tu operación?',
      options: isEn ? ['Strict human approval before any outbound', 'Reminders only after opt-in + human quotes', 'Keep everything internal task-based first'] : ['Aprobación humana estricta antes de enviar nada', 'Solo recordatorios con permiso + cotización humana', 'Solo tareas internas primero sin envíos externos'],
      effects: isEn ? ['Keeps all client outreach strictly human-triggered.', 'Enables opt-in reminder blueprint with human handoff.', 'Restricts proposed flow to internal CRM tasks first.'] : ['Mantiene todo contacto externo disparado por humanos.', 'Mantiene diseño de recordatorios con permiso y traspaso humano.', 'Acota la propuesta inicial a tareas internas de seguimiento.'],
      invalidatesSections: ['s06', 's09', 's11', 's13']
    },
    q7: {
      sectionId: 's07',
      prompt: isEn ? 'Can your operation consistently uphold the proposed low-risk first step?' : '¿Tu operación actual puede sostener de forma constante este primer paso seguro?',
      options: isEn ? ['Yes — ready as framed', 'Yes — needs smaller weekly cap', 'Prefer to adapt scope first'] : ['Sí — viable tal como está', 'Sí — con cupo semanal acotado', 'Prefiero ajustar alcance antes'],
      effects: isEn ? ['Confirms entry step for messaging drafts.', 'Adds explicit weekly capacity cap to entry offer.', 'Flags entry offer for owner tailoring before publishing.'] : ['Confirma el primer paso para borradores de comunicación.', 'Agrega tope semanal explícito de capacidad a la oferta.', 'Marca el primer paso para ajuste fino con el titular.'],
      invalidatesSections: ['s07', 's12']
    },
    q9: {
      sectionId: 's09',
      prompt: isEn ? 'How do you currently track inquiries and follow-ups?' : '¿Cómo registras hoy tus consultas y seguimientos?',
      options: isEn ? ['Chats & memory only', 'Spreadsheets / notebook', 'Existing CRM we want to audit first'] : ['Solo chats y memoria', 'Hojas de cálculo / libreta', 'CRM actual que queremos auditar primero'],
      effects: isEn ? ['Start with lean central pipeline before adding automations.', 'Migrate active opportunities cleanly without losing history.', 'Audit current CRM costs, permissions, and gaps before replacing anything.'] : ['Arrancar con pipeline central ligero antes de automatizar.', 'Migrar oportunidades abiertas ordenadamente sin perder historial.', 'Auditar costos, permisos y brechas del CRM actual antes de sustituir nada.'],
      invalidatesSections: ['s09', 's11']
    },
    q10: {
      sectionId: 's10',
      prompt: isEn ? 'Which demand source is most realistic for your next 30 days?' : '¿Qué fuente de demanda es más realista sostener los próximos 30 días?',
      options: isEn ? ['Optimize existing inquiries & past clients first', 'Targeted outreach / partner referrals', 'One focused content/search channel'] : ['Exprimir consultas actuales y base previa primero', 'Prospección acotada / alianzas referenciales', 'Un solo canal enfocado de contenido o búsqueda'],
      effects: isEn ? ['Focuses S10/S11 on conversion & win-back before paid media.', 'Focuses S10/S11 on partner/prospecting kit within capacity.', 'Focuses S10/S11 on one sustainable editorial asset per week.'] : ['Enfoca S10/S11 en conversión y recuperación antes de pauta.', 'Enfoca S10/S11 en kit de prospección/alianzas dentro de capacidad.', 'Enfoca S10/S11 en 1 pieza sostenible semanal en un solo canal.'],
      invalidatesSections: ['s10', 's11', 's12']
    },
    q11: {
      sectionId: 's11',
      prompt: isEn ? 'Which commercial asset would you build first?' : '¿Qué activo comercial quieres priorizar primero?',
      options: kitOpts,
      effects: [
        `${isEn ? 'Aligns active focus to' : 'Sincroniza el foco activo con'}: ${bp.kitDeliverables[0].title}`,
        `${isEn ? 'Aligns active focus to' : 'Sincroniza el foco activo con'}: ${bp.kitDeliverables[1].title}`,
        `${isEn ? 'Aligns active focus to' : 'Sincroniza el foco activo con'}: ${bp.kitDeliverables[2].title}`,
        isEn ? 'Keeps current recommended asset sequence.' : 'Conserva la secuencia recomendada de activos.'
      ],
      invalidatesSections: ['s01', 's05', 's11', 's13']
    },
    q12: {
      sectionId: 's12',
      prompt: isEn ? 'Which communication tone fits your brand best?' : '¿Qué tono de comunicación representa mejor a tu negocio?',
      options: isEn ? ['Direct & concise', 'Warm & approachable', 'Formal & executive', 'Balanced base'] : ['Directo y breve', 'Cercano y cálido', 'Formal y ejecutivo', 'Base equilibrado'],
      effects: isEn ? ['Switches sample drafts to Direct tone.', 'Switches sample drafts to Warm tone.', 'Switches sample drafts to Formal tone.', 'Keeps Balanced base drafts.'] : ['Cambia los borradores al tono Directo.', 'Cambia los borradores al tono Cercano.', 'Cambia los borradores al tono Formal.', 'Mantiene el tono Base equilibrado.'],
      invalidatesSections: ['s12']
    },
    q13: {
      sectionId: 's13',
      prompt: isEn ? 'Which review cadence can your team realistically keep?' : '¿Qué ritmo de revisión puede sostener realmente tu equipo?',
      options: isEn ? ['Weekly 15-min check', 'Biweekly 30-min check', 'Monthly 45-min review'] : ['Semanal de 15 minutos', 'Quincenal de 30 minutos', 'Mensual de 45 minutos'],
      effects: isEn ? ['Sets weekly lightweight execution check-ins.', 'Sets biweekly milestone review rhythm.', 'Sets monthly strategic review rhythm.'] : ['Fija revisión ligera semanal de ejecución.', 'Fija revisión quincenal de hitos.', 'Fija revisión estratégica mensual.'],
      invalidatesSections: ['s13']
    }
  };
}

export function generateDiagnosticV11(rawIntake, options = {}) {
  const validationErrors = validateSchema(INTAKE_SCHEMA, rawIntake);
  if (validationErrors.length > 0) {
    throw new Error(`Invalid dv-intake/0.1 payload: ${validationErrors.join('; ')}`);
  }

  const now = options.timestamp || '2026-12-09T13:00:00-06:00';
  const { sanitized, sanitizationApplied, securityFlags, offerSufficiency } = sanitizeIntakePayloadV11(rawIntake);
  const locale = sanitized.locale;
  const isEn = locale === 'en';
  const a = sanitized.answers;

  const classification = classifyBusinessOffer(sanitized, offerSufficiency, SECTOR_CARDS.sectors);
  const levelInfo = determineIntelligenceLevel(sanitized, classification, false);
  const contradictions = detectContradictionsV11(sanitized);
  const { diagnosticSufficiency, sectionSufficiencyById } = evaluateEvidenceSufficiency(sanitized, classification, levelInfo, contradictions, []);
  const bp = synthesizeBlueprintV11(sanitized, classification, levelInfo);

  const hash = crypto.createHash('sha256').update(JSON.stringify({ b: sanitized.businessName, o: a.offer.description, l: locale, p: a.buyer.profile, g: a.goal, ob: a.obstacle, m: classification.commercialModelKey })).digest('hex').slice(0, 16);
  const diagnosticId = `dv_${hash}`;

  const evidence = [
    {
      id: 'ev_input_01',
      kind: 'input',
      sourceRef: `User Intake dv-intake/0.1 (${sanitized.businessName})`,
      retrievedAt: now,
      region: 'user_declared',
      summary: isEn ? 'Direct answers provided across the 7 base intake groups (web optional, zero extra mandatory fields).' : 'Respuestas directas declaradas en los 7 grupos base (web opcional, sin preguntas obligatorias nuevas).',
      url: null
    },
    ...(bp.verifiedSources || []).map((src, idx) => ({
      id: `ev_sector_0${idx + 1}`,
      kind: 'sector',
      sourceRef: src.title,
      retrievedAt: src.retrievedAt,
      region: classification.card ? classification.card.regionScope : 'directional_reference',
      summary: src.scope,
      url: src.url
    }))
  ];

  const unknownVal = isEn ? 'Not declared yet (to confirm)' : 'No declarado aún (por confirmar)';
  const formatChannels = (ch) => {
    if (ch === null) return unknownVal;
    if (ch.length === 0) return isEn ? 'None declared currently' : 'Ninguno declarado actualmente';
    return ch.join(', ');
  };

  const facts = [
    { id: 'fact_business_name', key: 'businessName', label: isEn ? 'Business name' : 'Nombre del negocio', value: sanitized.businessName, status: 'declared', evidenceIds: ['ev_input_01'], recordedAt: now },
    { id: 'fact_offer', key: 'answers.offer.description', label: isEn ? 'Declared offer' : 'Oferta declarada', value: a.offer.description, status: 'declared', evidenceIds: ['ev_input_01'], recordedAt: now },
    { id: 'fact_industry', key: 'answers.offer.industry', label: isEn ? 'Declared industry' : 'Industria declarada', value: a.offer.industry, status: a.offer.industry ? 'declared' : 'unknown', evidenceIds: ['ev_input_01'], recordedAt: now },
    { id: 'fact_buyer_profile', key: 'answers.buyer.profile', label: isEn ? 'Buyer profile' : 'Perfil de comprador', value: a.buyer.profile, status: a.buyer.profile === 'unknown' ? 'unknown' : 'declared', evidenceIds: ['ev_input_01'], recordedAt: now },
    { id: 'fact_goal', key: 'answers.goal', label: isEn ? 'Commercial goal' : 'Objetivo comercial', value: a.goal, status: a.goal === 'unknown' ? 'unknown' : 'declared', evidenceIds: ['ev_input_01'], recordedAt: now },
    { id: 'fact_obstacle', key: 'answers.obstacle', label: isEn ? 'Main obstacle' : 'Principal freno', value: a.obstacle, status: a.obstacle === 'unknown' ? 'unknown' : 'declared', evidenceIds: ['ev_input_01'], recordedAt: now },
    { id: 'fact_channels', key: 'answers.channels', label: isEn ? 'Active channels' : 'Canales activos', value: a.channels, status: a.channels === null ? 'unknown' : 'declared', evidenceIds: ['ev_input_01'], recordedAt: now },
    { id: 'fact_handling', key: 'answers.handling', label: isEn ? 'Current handling' : 'Atención actual', value: a.handling, status: a.handling === 'unknown' ? 'unknown' : 'declared', evidenceIds: ['ev_input_01'], recordedAt: now },
    { id: 'fact_website', key: 'websiteUrl', label: isEn ? 'Public website' : 'Sitio web público', value: sanitized.websiteUrl, status: sanitized.websiteUrl ? 'declared' : 'unknown', evidenceIds: ['ev_input_01'], recordedAt: now }
  ];

  const isCurated = classification.mode === 'curated_card';
  const isInferred = classification.classificationProvenance === 'inferred_from_offer_hypothesis';
  const isInsufficient = classification.mode === 'insufficient_offer';

  const claims = [
    { id: 'clm_s01_fact', sectionId: 's01', text: isEn ? `${sanitized.businessName} declared offer: ${a.offer.description}.` : `${sanitized.businessName} declaró la oferta: ${a.offer.description}.`, category: 'fact', evidenceIds: ['ev_input_01'], premise: null, scope: sanitized.businessName, date: now, internalRuleIds: ['R-GOV-002'] },
    ...(bp.verifiedSources.length ? [{ id: 'clm_s01_sector', sectionId: 's01', text: bp.localApplicabilityNote, category: 'sector_context', evidenceIds: ['ev_sector_01'], premise: isInferred ? (isEn ? 'Sector inferred from offer description as hypothesis pending owner confirmation.' : 'Sector inferido desde la oferta como hipótesis pendiente de confirmación del titular.') : null, scope: classification.card.regionScope, date: now, internalRuleIds: [isInferred ? 'R-P11-002' : 'R-P11-001'] }] : []),
    { id: 'clm_s01_rec', sectionId: 's01', text: bp.thesis, category: isInsufficient ? 'recommendation' : 'hypothesis', evidenceIds: ['ev_input_01'], premise: isEn ? 'Working consultative hypothesis to validate with real client conversations.' : 'Hipótesis consultiva de trabajo por validar en conversaciones reales.', scope: sanitized.businessName, date: now, internalRuleIds: [isInsufficient ? 'R-P11-003' : 'R-P11-001', 'R-S01-001'] },
    { id: 'clm_s02_hyp', sectionId: 's02', text: bp.icpLayers[0].text, category: 'hypothesis', evidenceIds: ['ev_input_01'], premise: isEn ? 'Buyer dimensions require field validation over next 5–10 inquiries.' : 'Las dimensiones del comprador requieren validación en las próximas 5–10 consultas.', scope: classification.sectorId, date: now, internalRuleIds: ['R-S02-001', 'R-S02-003'] },
    { id: 'clm_s03_hyp', sectionId: 's03', text: bp.personas[0].thought, category: 'hypothesis', evidenceIds: ['ev_input_01'], premise: isEn ? 'Illustrative buyer tension hypothesis—not recorded interview transcript.' : 'Hipótesis ilustrativa de tensión de compra — no es entrevista grabada.', scope: classification.sectorId, date: now, internalRuleIds: ['R-S03-001'] },
    { id: 'clm_s04_rec', sectionId: 's04', text: bp.beliefs[0].argument, category: 'recommendation', evidenceIds: ['ev_input_01'], premise: isEn ? 'Isolated engagement signals never prove certainty of purchase.' : 'Una señal aislada nunca prueba certeza de compra.', scope: sanitized.businessName, date: now, internalRuleIds: ['R-S04-001', 'R-P11-006'] },
    { id: 'clm_s05_rec', sectionId: 's05', text: bp.weekItems[0].afterProposed, category: 'recommendation', evidenceIds: ['ev_input_01'], premise: isEn ? 'Proposed workflow inactive until approved; respects real capacity.' : 'Flujo propuesto inactivo hasta aprobación; respeta capacidad real.', scope: sanitized.businessName, date: now, internalRuleIds: ['R-S05-001', 'R-P11-005'] },
    { id: 'clm_s06_rec', sectionId: 's06', text: bp.scenes[0].systemProposed, category: 'recommendation', evidenceIds: ['ev_input_01'], premise: isEn ? 'Proposed journey only—zero automations active.' : 'Recorrido propuesto únicamente — cero automatizaciones activas.', scope: sanitized.businessName, date: now, internalRuleIds: ['R-S06-001', 'R-P11-008'] },
    { id: 'clm_s07_hyp', sectionId: 's07', text: bp.mechanism, category: 'hypothesis', evidenceIds: ['ev_input_01'], premise: isEn ? 'Differentiator candidate grounded strictly in verifiable execution facts.' : 'Candidato a diferenciador basado estrictamente en hechos verificables de ejecución.', scope: sanitized.businessName, date: now, internalRuleIds: ['R-S07-001', 'R-P11-006'] },
    { id: 'clm_s08_scn', sectionId: 's08', text: isEn ? 'Editable mathematical scenario calculated deterministically in code per isolated cohort.' : 'Escenario matemático editable calculado determinísticamente por código para una cohorte aislada.', category: 'scenario', evidenceIds: ['ev_input_01'], premise: isEn ? 'Illustrative math only—not forecast, profit, or ROI.' : 'Matemática ilustrativa únicamente — no pronóstico, utilidad ni ROI.', scope: 'single_isolated_cohort', date: now, internalRuleIds: ['R-S08-001', 'R-S08-002'] },
    { id: 'clm_s09_rec', sectionId: 's09', text: bp.stackModules[0].role, category: 'recommendation', evidenceIds: ['ev_input_01'], premise: isEn ? 'Current software spend unknown; zero savings invented; Snapshot refs uncertified.' : 'Gasto actual de software desconocido; cero ahorros inventados; referencias de Snapshot no certificadas.', scope: sanitized.businessName, date: now, internalRuleIds: ['R-S09-001', 'R-P11-008'] },
    { id: 'clm_s10_rec', sectionId: 's10', text: bp.readinessStages[0].concreteAssetIdea, category: 'recommendation', evidenceIds: ['ev_input_01'], premise: isEn ? '3%/17%/20%/60% readiness proportions are illustrative planning references only.' : 'Las proporciones 3 % / 17 % / 20 % / 60 % son solo referencia ilustrativa de planeación.', scope: classification.sectorId, date: now, internalRuleIds: ['R-S10-001', 'R-P11-004'] },
    { id: 'clm_s11_rec', sectionId: 's11', text: bp.kitDeliverables[0].title, category: 'recommendation', evidenceIds: ['ev_input_01'], premise: isEn ? 'Proposed asset blueprint—not generated or live.' : 'Activo propuesto — no generado ni activo.', scope: sanitized.businessName, date: now, internalRuleIds: ['R-S11-001', 'R-P11-008'] },
    { id: 'clm_s12_rec', sectionId: 's12', text: bp.voice.emailSubj, category: 'recommendation', evidenceIds: ['ev_input_01'], premise: isEn ? 'Editable sample drafts—not sent or published.' : 'Borradores editables de muestra — no enviados ni publicados.', scope: sanitized.businessName, date: now, internalRuleIds: ['R-S12-001', 'R-P11-006'] },
    { id: 'clm_s13_rec', sectionId: 's13', text: isEn ? '30-day minimal validation test on Priority #1 before wider rollout.' : 'Prueba mínima de 30 días sobre Prioridad #1 antes de ampliar alcance.', category: 'recommendation', evidenceIds: ['ev_input_01'], premise: isEn ? 'Proposed milestones without guaranteed dates or outcomes.' : 'Hitos propuestos sin fechas ni resultados garantizados.', scope: sanitized.businessName, date: now, internalRuleIds: ['R-S13-001', 'R-P11-007'] },
    { id: 'clm_s14_fact', sectionId: 's14', text: isEn ? 'Five mandatory operational gates precede any 14-day trial activation.' : 'Cinco compuertas operativas obligatorias preceden cualquier activación del trial de 14 días.', category: 'fact', evidenceIds: ['ev_input_01'], premise: null, scope: '10xteam_commercial_policy', date: now, internalRuleIds: ['R-S14-001', 'R-GOV-005'] }
  ];

  const priorities = bp.priorities.map((p, idx) => ({
    ...p,
    basisIds: idx === 0 ? ['fact_offer', 'clm_s01_rec'] : idx === 1 ? ['fact_obstacle', 'clm_s06_rec'] : ['fact_channels', 'clm_s10_rec'],
    internalRuleIds: idx === 0 ? ['R-P11-001', 'R-S01-001', 'R-P11-004'] : idx === 1 ? ['R-S06-002', 'R-P11-006'] : ['R-S01-005', 'R-P11-005']
  }));

  const focusState = buildFocusState(bp, bp.initialFocusIdx || 0, false);

  const isMixedProfile = a.buyer.profile === 'Mixed' || classification.isMixedAutomotiveFleet;
  const economicScenario = calculateEditableScenario({
    locale,
    buyerProfile: isMixedProfile ? 'Mixed' : a.buyer.profile,
    activeSegment: options.activeSegment || (isMixedProfile ? 'B2C' : 'single'),
    currency: options.currency,
    ticketCurrency: options.ticketCurrency,
    basisMode: options.basisMode || 'illustrative',
    monthlyLeads: options.monthlyLeads,
    ticket: options.ticket,
    conversionPct: options.conversionPct,
    upliftPp: options.upliftPp,
    grossMarginBand: options.grossMarginBand
  });

  const businessSegments = (a.buyer.profile === 'Mixed' && Array.isArray(a.buyer.segments) && a.buyer.segments.length)
    ? a.buyer.segments.map((s) => ({ kind: s.kind, description: s.description, cohortId: s.kind === 'B2B' ? 'seg_b2b' : 'seg_b2c' }))
    : (classification.isMixedAutomotiveFleet
        ? [
            { kind: 'B2C', description: isEn ? 'Individual retail buyers' : 'Compradores particulares (retail)', cohortId: 'seg_b2c' },
            { kind: 'B2B', description: isEn ? 'Corporate fleet buyers' : 'Flotillas corporativas (B2B)', cohortId: 'seg_b2b' }
          ]
        : []);

  const publicCompanyNote = isEn
    ? (sanitized.websiteUrl
        ? 'Public website URL recorded as candidate; NOT fetched automatically in this offline prototype (zero scraping).'
        : 'No website provided; public company information was not queried. Zero external company facts were invented.')
    : (sanitized.websiteUrl
        ? 'URL pública registrada como candidata; NO consultada automáticamente en este prototipo local (cero scraping).'
        : 'Sin sitio web proporcionado; información pública de la empresa no consultada. Cero hechos externos de la empresa inventados.');

  const questionsToConfirm = [
    ...contradictions.map((c) => c.clarificationQuestion),
    ...(isInferred
      ? [
          isEn
            ? `We inferred "${classification.card.labels.en}" from your offer description—does this accurately reflect your core business?`
            : `Inferimos el giro «${classification.card.labels.es}» a partir de tu oferta; ¿refleja con precisión tu negocio principal?`,
          isEn
            ? 'Which of the proposed sector levers (e.g., recurring plans, prior-client win-back, or specific buyer segments) already exists or feels most feasible?'
            : '¿Cuál de las palancas sectoriales propuestas (recurrencia, reactivación de clientes previos o segmentación por tipo de cliente/equipo) ya operas o ves más viable probar primero?',
          isEn
            ? 'What is your real weekly delivery capacity and primary contact channel so we can tailor Level 2?'
            : '¿Cuál es tu capacidad operativa semanal real y tu canal principal de contacto para personalizar Nivel 2?'
        ]
      : []),
    ...(classification.mode === 'uncataloged_archetype'
      ? [
          isEn ? 'Which exact subsector or customer segment produces your highest-margin work?' : '¿Qué subsector o tipo de cliente concentra hoy tus proyectos más rentables?',
          isEn ? 'Does your trade carry local installation, safety, or advertising permits we must respect?' : '¿Tu oficio tiene permisos locales, normas de seguridad o restricciones de comunicación que debamos respetar?',
          isEn ? 'What is your typical decision timeline and repeat/referral cycle?' : '¿Cuánto dura tu ciclo habitual de cotización a cierre y existe recompra o recomendación frecuente?'
        ]
      : []),
    ...(isInsufficient
      ? [
          isEn ? 'What exact product or service does your business deliver?' : '¿Qué producto o servicio exacto entrega tu negocio?',
          isEn ? 'Who pays for it—individual consumers (B2C), companies (B2B), or both?' : '¿Quién te paga: personas particulares (B2C), empresas (B2B) o ambos?',
          isEn ? 'What concrete situation triggers buyers to contact you?' : '¿Qué situación concreta detona que un cliente te busque?'
        ]
      : [])
  ];

  const clarificationGuide = questionsToConfirm.length
    ? {
        reason: isInsufficient
          ? (isEn ? 'Offer description is too general—clarify these 3 items to unlock Level 1/2 sector intelligence.' : 'La descripción de oferta es demasiado general — aclara estos 3 datos para activar inteligencia sectorial Nivel 1/2.')
          : isInferred
            ? (isEn ? 'Sector inferred as a working hypothesis from your offer description (industry not selected).' : 'Giro inferido como hipótesis de trabajo a partir de tu oferta (industria no seleccionada).')
            : classification.mode === 'uncataloged_archetype'
              ? (isEn ? 'Subsector not yet cataloged—offer-anchored operating hypotheses with zero fabricated sector sources.' : 'Subsector aún no catalogado — hipótesis operativas basadas en tu oferta con cero fuentes sectoriales inventadas.')
              : (isEn ? 'Input tension detected—confirm transparently before activation.' : 'Tensión entre respuestas detectada — confirmar antes de activar.'),
        questionsToConfirm
      }
    : null;

  const s01DeclaredSummary = [
    { label: isEn ? 'Offer' : 'Oferta', value: a.offer.description },
    { label: isEn ? 'Industry status' : 'Clasificación sectorial', value: classification.industryDisplay },
    { label: isEn ? 'Buyer' : 'Comprador', value: a.buyer.description || (a.buyer.profile === 'unknown' ? unknownVal : a.buyer.profile) },
    { label: isEn ? 'Motivation' : 'Motivación', value: a.motivation || unknownVal },
    { label: isEn ? 'Channels' : 'Canales', value: formatChannels(a.channels) },
    { label: isEn ? 'Current handling' : 'Atención actual', value: a.handling === 'unknown' ? unknownVal : a.handling }
  ];

  const preTrialGates = isEn
    ? [
        'Verified identity and owner; confirmed country, currency, and timezone.',
        'Confirmed plan, explicit consent, and selected operational modules.',
        'Channel permissions and connections; calendar rules if applicable.',
        'Verified Functional Ready technical status with evidence.',
        'Satisfactory mandatory kickoff call, commercial authorization, and certified subscription mechanism.'
      ]
    : [
        'Identidad y propietario verificados; país, moneda y zona horaria confirmados.',
        'Plan confirmado, consentimiento explícito y módulos operativos seleccionados.',
        'Permisos y conexiones por canal; reglas de calendario si aplica.',
        'Estado técnico Functional Ready comprobado con evidencia.',
        'Llamada obligatoria de arranque satisfactoria, autorización comercial y mecanismo de suscripción certificado.'
      ];

  const mapById = Object.fromEntries(SECTION_MAP.sections.map((s) => [s.id, s]));
  const whyFromRule = (ruleId) => RULE_BY_ID[ruleId].clientFacingRationale[locale];

  const buildSection = (id, provenanceLabel, whyRuleId, claimIds, ruleIds, sourceIds, payload) => {
    const meta = mapById[id];
    const suff = sectionSufficiencyById[id];
    const enrichedPayload = suff.recommendationWithheld
      ? {
          ...payload,
          withheldNotice: suff.rationale,
          ...(suff.strategicQuestions.length ? { strategicQuestions: suff.strategicQuestions } : {}),
          ...(suff.deferredByPriorityQuestions.length ? { deferredByPriorityQuestions: suff.deferredByPriorityQuestions } : {})
        }
      : {
          ...payload,
          ...(suff.strategicQuestions.length ? { strategicQuestions: suff.strategicQuestions } : {})
        };
    const mergedRuleIds = [...new Set([...ruleIds, 'R-P11-009', ...(suff.strategicQuestions.length ? ['R-P11-010'] : []), ...(id === 's01' || id === 's14' ? ['R-P11-011'] : [])])];
    return {
      id,
      order: meta.order,
      title: meta.title[locale],
      summary: meta.clientValueAtBase[locale],
      provenanceLabel,
      evidenceSufficiency: suff,
      whyRecommendedBusiness: suff.recommendationWithheld ? whyFromRule('R-P11-009') : whyFromRule(whyRuleId),
      optionalQuestionId: meta.optionalEnrichment.questionId,
      invalidatesOnChange: meta.optionalEnrichment.invalidatesSections,
      claimIds,
      internalTrace: {
        clientVisible: false,
        ruleIds: mergedRuleIds,
        sourceIds,
        ruleVersion: RULES_CATALOG.catalogVersion
      },
      payload: enrichedPayload
    };
  };

  const levelBadge = levelInfo.currentLevelShort === 'orientation'
    ? (isEn ? 'Orientation mode (offer pending)' : 'Modo orientación (oferta por precisar)')
    : levelInfo.currentLevelShort === 'level_1'
      ? (isEn ? 'Level 1 · Sector intelligence (minimal input)' : 'Nivel 1 · Inteligencia sectorial (info mínima)')
      : (isEn ? 'Level 2 · Personalized declared diagnostic' : 'Nivel 2 · Diagnóstico personalizado declarado');

  const sections = [
    buildSection(
      's01',
      `${levelBadge} · ${isInferred ? (isEn ? 'Sector inferred as hypothesis' : 'Sector inferido como hipótesis') : isCurated ? (isEn ? 'Curated sector reference' : 'Referencia sectorial curada') : (isEn ? 'Zero simulated sector sources' : 'Cero fuentes sectoriales simuladas')}`,
      isInsufficient ? 'R-P11-003' : isInferred ? 'R-P11-002' : levelInfo.currentLevelShort === 'level_1' ? 'R-P11-001' : isMixedProfile ? 'R-S01-003' : 'R-S01-001',
      ['clm_s01_fact', 'clm_s01_rec', ...(bp.verifiedSources.length ? ['clm_s01_sector'] : [])],
      ['R-P11-001', ...(isInferred ? ['R-P11-002'] : []), ...(isInsufficient ? ['R-P11-003'] : []), 'R-P11-004', 'R-S01-001', 'R-S01-002', ...(isMixedProfile ? ['R-S01-003'] : []), ...(contradictions.length ? ['R-S01-006'] : []), 'R-GOV-001', 'R-GOV-002', 'R-GOV-003'],
      ['K01', 'K04', 'K06', 'K08', 'AITOS'],
      {
        heroHeadlines: bp.heroHeadlines,
        heroFlows: bp.heroFlows,
        lead: bp.lead,
        thesis: bp.thesis,
        declaredSummary: s01DeclaredSummary,
        sectorBrief: bp.localApplicabilityNote,
        publicCompanyNote,
        novelDiscoveries: bp.novelDiscoveries,
        sectorStrategicBlocks: {
          segmentationAxis: bp.sectorStrategicBlocks.segmentationAxis,
          recurrenceLevers: bp.sectorStrategicBlocks.recurrenceLevers
        },
        clarificationGuide
      }
    ),
    buildSection(
      's02',
      `${levelBadge} · ${isEn ? 'Hypotheses to validate' : 'Hipótesis por validar'}`,
      a.buyer.profile === 'Freelancer' ? 'R-S02-004' : isMixedProfile ? 'R-S01-003' : 'R-S02-001',
      ['clm_s02_hyp'],
      ['R-S02-001', 'R-S02-003', 'R-P11-004', ...(a.buyer.profile === 'B2B' || isMixedProfile ? ['R-S02-002'] : []), ...(a.buyer.profile === 'Freelancer' ? ['R-S02-004'] : [])],
      ['K02', 'K06', 'AITOS'],
      {
        layers: bp.icpLayers,
        antiIcpPolicy: bp.antiIcpPolicy,
        highRiskSignals: bp.highRiskSignals,
        segmentBreakdown: bp.segmentBreakdown
      }
    ),
    buildSection(
      's03',
      isEn ? 'Illustrative decision tension · Hypothesis to validate with real buyers' : 'Tensión de decisión ilustrativa · Hipótesis por validar con clientes reales',
      'R-S03-001',
      ['clm_s03_hyp'],
      ['R-S03-001', 'R-S05-003'],
      ['K01', 'K02'],
      { personas: bp.personas }
    ),
    buildSection(
      's04',
      isEn ? 'Proof milestones · Proposed recommendation' : 'Hitos de prueba · Recomendación propuesta',
      'R-S04-001',
      ['clm_s04_rec'],
      ['R-S04-001', 'R-P11-006'],
      ['K04', 'K03', 'K07'],
      {
        beliefs: bp.beliefs.map((b) => ({
          ...b,
          isolatedSignalNote: isEn ? 'One isolated action does not prove buying certainty.' : 'Una señal aislada no prueba certeza de compra.'
        }))
      }
    ),
    buildSection(
      's05',
      isEn ? 'Capacity-bounded weekly proposal · Inactive' : 'Propuesta semanal acotada a capacidad · No activa',
      'R-P11-005',
      ['clm_s05_rec'],
      ['R-S05-001', 'R-S05-002', 'R-P11-005'],
      ['K01', 'K08', 'AITOS'],
      { weekItems: bp.weekItems }
    ),
    buildSection(
      's06',
      isEn ? 'Proposed journey & retention loop · Zero active automations' : 'Recorrido y retención propuestos · Cero automatizaciones activas',
      'R-S06-001',
      ['clm_s06_rec'],
      ['R-S06-001', 'R-S06-002', 'R-S05-002', 'R-P11-008'],
      ['K04', 'K01', 'K03', 'AITOS'],
      {
        scenes: bp.scenes,
        printSummary: bp.scenes.map((sc) => ({ stepNum: sc.stepNum, title: sc.shortTitle, summary: sc.systemProposed })),
        handoffContrast: bp.handoffContrast,
        dualTrackNote: isMixedProfile
          ? (isEn ? 'Two isolated tracks (B2C and B2B) run independently with separate tags, scripts, and cohort metrics.' : 'Dos carriles aislados (B2C y B2B) operan aparte con etiquetas, guiones y métricas de cohorte independientes.')
          : null
      }
    ),
    buildSection(
      's07',
      isEn ? 'Verifiable differentiator candidate · Transparent value framing' : 'Diferenciador verificable candidato · Transparencia de valor y condiciones',
      'R-P11-006',
      ['clm_s07_hyp'],
      ['R-S07-001', 'R-S07-002', 'R-P11-006'],
      ['K02', 'K01', 'K07'],
      {
        statement: bp.mechanism,
        checks: bp.proofChecks,
        lowRiskFirstStep: bp.lowRiskFirstStep
      }
    ),
    buildSection(
      's08',
      isEn ? 'Editable economic scenario · Code-calculated · Isolated cohort' : 'Escenario económico editable · Calculado por código · Cohorte aislada',
      'R-S08-001',
      ['clm_s08_scn'],
      ['R-S08-001', 'R-S08-002', 'R-P11-004'],
      ['AITOS', 'K05', 'K08'],
      {
        baselineGuide: isEn
          ? [
              'Count qualified inquiries received in one full month for ONE single segment/cohort.',
              'Count closed sales originating from that exact same cohort (not leads or visits alone).',
              'Enter your real average ticket in your billing currency and optional gross margin band.'
            ]
          : [
              'Cuenta consultas calificadas de un mes completo para UN solo segmento o cohorte.',
              'Cuenta ventas cerradas provenientes exactamente de esa misma cohorte (no solo citas o cotizaciones).',
              'Ingresa tu ticket promedio real en tu moneda de cobro y banda opcional de margen bruto.'
            ],
        mixedSegmentWarning: isMixedProfile
          ? (isEn ? 'Mixed business: simulate one segment at a time (B2C OR B2B); never mix distinct cohorts or tickets.' : 'Negocio mixto: simula un segmento por vez (B2C O B2B); nunca mezcles cohortes ni tickets distintos.')
          : null
      }
    ),
    buildSection(
      's09',
      isEn ? 'Proposed functional modules · Current tool spend unknown · Zero certified Snapshots assumed' : 'Módulos funcionales propuestos · Costo actual desconocido · Cero Snapshots certificados asumidos',
      'R-P11-008',
      ['clm_s09_rec'],
      ['R-S09-001', 'R-P11-008'],
      ['K01', 'K04', 'AITOS'],
      {
        modules: bp.stackModules,
        costDisclaimer: isEn
          ? 'We do not guess current software spend or invent tool savings, and no HighLevel Snapshot is assumed installed or certified. Audit existing tools, costs, and P0 verification before changing anything.'
          : 'No suponemos qué software pagas hoy ni inventamos ahorros, y ningún Snapshot se asume instalado ni certificado. Conservar, conectar o configurar solo tras auditar costos, permisos y verificación técnica.'
      }
    ),
    buildSection(
      's10',
      isEn ? 'Illustrative readiness & sector demand map · Proposed' : 'Mapa ilustrativo de madurez y demanda sectorial · Propuesto',
      'R-S10-001',
      ['clm_s10_rec'],
      ['R-S10-001', 'R-S10-002', 'R-P11-004'],
      ['K05', 'K04', 'K06'],
      {
        readinessStages: bp.readinessStages,
        demandChannelsNote: bp.sectorStrategicBlocks.prospectingSources.join(' '),
        illustrativeDisclaimer: isEn
          ? 'The 3% / 17% / 20% / 60% split is an illustrative planning reference—not a measurement of your local market.'
          : 'El reparto 3 % / 17 % / 20 % / 60 % es una referencia ilustrativa de planeación, no una medición de tu mercado local.'
      }
    ),
    buildSection(
      's11',
      isEn ? 'Proposed commercial assets · Draft blueprints (inactive)' : 'Activos comerciales propuestos · Diseño inactivo',
      'R-S11-001',
      ['clm_s11_rec'],
      ['R-S11-001', 'R-P11-005', 'R-P11-008', 'R-GOV-003'],
      ['K04', 'K05', 'AITOS'],
      {
        deliverables: bp.kitDeliverables.map((d) => ({ ...d, status: 'proposed_inactive' }))
      }
    ),
    buildSection(
      's12',
      isEn ? 'Editable sample drafts · Never sent or published' : 'Borradores de muestra editables · No enviados ni publicados',
      'R-S12-001',
      ['clm_s12_rec'],
      ['R-S12-001', 'R-S12-002', 'R-S01-002', 'R-P11-006', 'R-GOV-001'],
      ['K01', 'K02', 'K07'],
      {
        ...bp.voice,
        activeToneKey: 'base',
        draftStatus: 'unsent_drafts_require_review'
      }
    ),
    buildSection(
      's13',
      isEn ? 'Proposed 12-month roadmap & 30-day minimal validation test · No guaranteed dates' : 'Hoja de ruta 12 meses y prueba mínima de 30 días · Sin fechas garantizadas',
      'R-P11-007',
      ['clm_s13_rec'],
      ['R-S13-001', 'R-S13-002', 'R-P11-007', 'R-GOV-003'],
      ['K04', 'K08', 'AITOS'],
      {
        stages: buildRoadmapStages(bp, focusState, locale),
        selectedCadence: null,
        compoundingAuditNote: isEn
          ? 'Review evidence after the 30-day minimal test (scale, revise, or drop) and audit compounding assets quarterly.'
          : 'Revisar evidencia tras la prueba mínima de 30 días (escalar, ajustar o descartar) y auditar activos compuestos cada trimestre.'
      }
    ),
    buildSection(
      's14',
      isEn ? 'Real setup conditions · Growth base & future Scale proposal' : 'Condiciones reales de preparación · Base Growth y propuesta futura Scale',
      'R-S14-001',
      ['clm_s14_fact'],
      ['R-S14-001', 'R-P11-008', 'R-GOV-005'],
      ['K01', 'AITOS'],
      {
        growthFeatures: isEn
          ? [
              'Complete 14-section Living Diagnostic (Level 1 sector intelligence → Level 2 tailored)',
              'Optional pre-sale contextual enrichment (no extra mandatory questions)',
              'Private diagnostic reference inside your account',
              'Guided operational setup for verified modules only'
            ]
          : [
              'Diagnóstico Vivo completo de 14 secciones (Nivel 1 inteligencia sectorial → Nivel 2 personalizado)',
              'Personalización opcional antes de contratar (sin preguntas obligatorias nuevas)',
              'Consulta privada de tu diagnóstico en plataforma',
              'Configuración operativa guiada únicamente para módulos verificados'
            ],
        scaleFeatures: isEn
          ? [
              'Everything included in Growth',
              'Level 3 operational intelligence with authorized business metrics (future post-launch proposal)',
              'Ongoing private business memory & periodic strategic reviews (proposed)'
            ]
          : [
              'Todo lo incluido en Growth',
              'Nivel 3: inteligencia operativa con métricas autorizadas del negocio (propuesta futura poslanzamiento)',
              'Memoria viva privada y revisiones estratégicas periódicas (propuesta)'
            ],
        scaleProposalNote: isEn
          ? 'Level 3 operational intelligence in Scale is a future post-launch evolution outside launch critical path and subject to technical/commercial validation.'
          : 'La inteligencia operativa Nivel 3 en Scale es una evolución futura poslanzamiento fuera de la ruta crítica, sujeta a validación técnica y comercial.',
        closingTitle: isEn ? 'Your diagnostic already shows the clearest next step.' : 'Tu diagnóstico ya te muestra el siguiente paso más claro.',
        closingBody: isEn
          ? 'No extra strategic form is required to move forward. Real account preparation verifies identity, permissions, confirmed modules, and the mandatory kickoff call before any 14-day trial begins.'
          : 'No necesitas llenar otro cuestionario estratégico para avanzar. La preparación real verifica identidad, permisos, módulos confirmados y la llamada obligatoria de arranque antes de iniciar tu prueba de 14 días.',
        primaryCta: isEn ? 'Prepare my account' : 'Preparar mi cuenta',
        secondaryCta: isEn ? 'Download editorial PDF' : 'Descargar PDF editorial',
        preTrialGates
      }
    )
  ];

  const snapRef = SNAPSHOT_BY_ID[classification.snapshotRefId] || SNAPSHOT_BY_ID['snapref-uncataloged-lean-core'];
  const snapshotReferenceMapping = {
    clientVisible: false,
    snapshotRefId: snapRef.snapshotRefId,
    availabilityAssumed: false,
    installed: false,
    certified: false,
    p0CapabilityStatus: 'not_run_in_commercial_subaccount',
    matriz220FamilyRefs: snapRef.matriz220FamilyRefs,
    proposedPipelinesCount: snapRef.proposedPipelines.length,
    proposedCustomFields: snapRef.proposedCustomFields,
    proposedHumanHandoffTriggers: snapRef.proposedHumanHandoffTriggers
  };

  const allRuleIds = [...new Set(sections.flatMap((s) => s.internalTrace.ruleIds).concat(['R-GOV-001', 'R-GOV-002', 'R-GOV-003', 'R-GOV-004', 'R-GOV-005']))];
  const allSourceIds = [...new Set(sections.flatMap((s) => s.internalTrace.sourceIds))];

  const advisoryItems = [
    isMixedProfile
      ? { opportunityId: 'adv-dual-track-design', serviceCategory: 'process_optimization', needSignal: isEn ? 'Dual B2C/B2B tracks needing isolated pipelines, reporting, and governance.' : 'Dos carriles B2C y B2B simultáneos que requieren embudos, gobierno y métricas separados.', requiresOwnerConsent: true, pricingApproved: false }
      : { opportunityId: 'adv-30d-evidence-review', serviceCategory: 'strategic_review', needSignal: isEn ? 'Optional post-activation review once the 30-day minimal validation test yields real baseline counts.' : 'Revisión estratégica opcional posactivación cuando la prueba mínima de 30 días arroje cifras base reales.', requiresOwnerConsent: true, pricingApproved: false }
  ];

  const nextUnlockSummary = levelInfo.currentLevelShort === 'orientation'
    ? (isEn ? 'Refine Group 1 with your exact product/service, buyer, and problem to unlock Level 1/2 sector intelligence.' : 'Precisa el Grupo 1 con tu producto/servicio exacto, comprador y problema para activar Nivel 1/2.')
    : levelInfo.currentLevelShort === 'level_1'
      ? (isEn ? 'Confirm the inferred sector and declare your buyer, channels, or optional enrichment answers to upgrade to Level 2 personalized depth.' : 'Confirma el giro inferido y completa comprador, canales o preguntas opcionales para pasar a Nivel 2 personalizado.')
      : (isEn ? 'Personalized at Level 2 with declared data; Level 3 operational intelligence with authorized CRM metrics is a future post-launch evolution.' : 'Personalizado en Nivel 2 con tus datos declarados; Nivel 3 con métricas operativas autorizadas es evolución futura poslanzamiento.');

  return {
    schemaVersion: 'dv-output/1.1',
    diagnosticId,
    revision: 1,
    inputVersion: 1,
    locale,
    status: levelInfo.status,
    intelligenceLevel: levelInfo.intelligenceLevel,
    certaintyLevel: levelInfo.certaintyLevel,
    generationMode: 'local_deterministic_compositional',
    engineMaturityNotice: isEn
      ? 'Local deterministic compositional prototype using versioned rules and sector cards—NOT a certified generative AI engine, and zero Snapshots are installed or certified.'
      : 'Prototipo local determinista composicional con reglas y fichas versionadas — NO es un motor generativo de IA certificado y cero Snapshots están instalados o certificados.',
    generatedAt: now,
    versions: {
      rulesCatalogVersion: RULES_CATALOG.catalogVersion,
      sectorCatalogVersion: SECTOR_CARDS.catalogVersion,
      snapshotRefVersion: SNAPSHOT_LAYER.catalogVersion,
      copyTemplateVersion: '1.1.0',
      formulaVersion: 'scenario-v2-editable',
      modelVersion: null
    },
    gateSeparation: {
      wizardSixStepGateSatisfied: false,
      operationalPreparationStarted: false,
      functionalReady: false,
      trialStarted: false,
      automationsActive: false,
      mandatoryPreTrialGatesCount: 5
    },
    levelProgression: {
      currentLevel: levelInfo.currentLevelShort,
      nextUnlockSummary,
      level3FutureStatus: 'future_post_launch_out_of_critical_path'
    },
    diagnosticSufficiency,
    businessContext: {
      businessName: sanitized.businessName,
      buyerProfile: a.buyer.profile,
      commercialModelKey: classification.commercialModelKey,
      industryDisplay: classification.industryDisplay,
      sectorId: classification.sectorId,
      classificationProvenance: classification.classificationProvenance,
      offerSufficiency,
      researchStatus: classification.researchStatus,
      publicCompanyInfoStatus: 'not_queried',
      websiteProvided: Boolean(sanitized.websiteUrl),
      segments: businessSegments,
      contradictionsDetected: contradictions
    },
    facts,
    evidence,
    claims,
    priorities,
    focusState,
    sections,
    economicScenario,
    snapshotReferenceMapping,
    enrichment: {
      appliedAnswers: [],
      availableQuestions: buildAvailableQuestions(bp, locale)
    },
    preparation: {
      allowedWithoutEnrichment: true,
      status: 'not_started',
      ctaLabel: isEn ? 'Prepare my account' : 'Preparar mi cuenta',
      pendingOperationalFields: [
        'owner_identity_verified',
        'country_currency_timezone_confirmed',
        'plan_and_explicit_consent',
        'channel_permissions_and_connections',
        'functional_ready_and_kickoff_call'
      ],
      gates: preTrialGates
    },
    futureAdvisoryOpportunities: {
      status: 'conceptual_post_launch_only',
      blocksLaunch: false,
      autoSellEnabled: false,
      items: advisoryItems
    },
    internalTrace: {
      clientVisible: false,
      rulesApplied: allRuleIds,
      sourcesReferenced: allSourceIds,
      nonIndependentSourcesNote: 'K03 synthesizes K04 + K05 and is never counted as independent empirical evidence. K07 is treated strictly as preliminary hypothesis.',
      sanitizationApplied,
      securityFlags
    }
  };
}

/**
 * Selective enrichment: updates ONLY the invalidated sections declared by the answered
 * optional question, upgrades Level 1 -> Level 2 when applicable, and keeps unaffected
 * sections byte-for-byte intact.
 */
export function applyEnrichmentV11(currentOutput, questionId, optionIdx, timestamp = '2026-12-09T13:15:00-06:00') {
  const next = JSON.parse(JSON.stringify(currentOutput));
  const qDef = next.enrichment.availableQuestions[questionId];
  if (!qDef) throw new Error(`Unknown enrichment questionId: ${questionId}`);
  if (!Number.isInteger(optionIdx) || optionIdx < 0 || optionIdx >= qDef.options.length) {
    throw new Error(`Invalid optionIdx ${optionIdx} for ${questionId}`);
  }

  const locale = next.locale;
  const isEn = locale === 'en';
  const invalidated = [...qDef.invalidatesSections];

  next.revision += 1;
  if (next.intelligenceLevel !== 'insufficient_offer_orientation') {
    next.status = 'enriched';
    next.intelligenceLevel = 'level_2_personalized_declared';
    next.certaintyLevel = 'declared_tailored_hypothesis';
    next.levelProgression.currentLevel = 'level_2';
    next.levelProgression.nextUnlockSummary = isEn
      ? 'Upgraded to Level 2 via optional contextual enrichment; Level 3 operational intelligence remains a future post-launch evolution.'
      : 'Actualizado a Nivel 2 mediante enriquecimiento opcional; Nivel 3 con métricas operativas sigue como evolución futura poslanzamiento.';
  }

  next.enrichment.appliedAnswers = next.enrichment.appliedAnswers.filter((a) => a.questionId !== questionId && !(questionId === 'q1' && a.questionId === 'q11'));
  next.enrichment.appliedAnswers.push({
    questionId,
    optionIdx,
    optionLabel: qDef.options[optionIdx],
    effectSummary: qDef.effects[optionIdx],
    updatedAt: timestamp,
    invalidatedSections: invalidated
  });

  const secById = Object.fromEntries(next.sections.map((s) => [s.id, s]));
  const bpFocus = { focusToWeek: [0, 1, 2], focusToKit: [0, 1, 2], kitOptToFocus: [0, 1, 2] };

  if (questionId === 'q1') {
    const newFocusIdx = optionIdx < 3 ? optionIdx : 0;
    next.focusState = buildFocusState(bpFocus, newFocusIdx, true);
    const fakeBp = { priorities: next.priorities, kpiLongTerm: secById.s13.payload.stages[4].kpi };
    secById.s13.payload.stages = buildRoadmapStages(fakeBp, next.focusState, locale, secById.s13.payload.selectedCadence);
  } else if (questionId === 'q11' && optionIdx < 3) {
    next.focusState = buildFocusState(bpFocus, optionIdx, true);
    const fakeBp = { priorities: next.priorities, kpiLongTerm: secById.s13.payload.stages[4].kpi };
    secById.s13.payload.stages = buildRoadmapStages(fakeBp, next.focusState, locale, secById.s13.payload.selectedCadence);
  } else if (questionId === 'q12') {
    const toneKeys = ['direct', 'warm', 'formal', 'base'];
    secById.s12.payload.activeToneKey = toneKeys[optionIdx] || 'base';
  } else if (questionId === 'q13') {
    const cadenceLabel = qDef.options[optionIdx];
    secById.s13.payload.selectedCadence = cadenceLabel;
    const fakeBp = { priorities: next.priorities, kpiLongTerm: secById.s13.payload.stages[4].kpi };
    secById.s13.payload.stages = buildRoadmapStages(fakeBp, next.focusState, locale, cadenceLabel);
  } else if (questionId === 'q9') {
    secById.s09.payload.stackAuditHint = qDef.effects[optionIdx];
  } else {
    const primarySec = secById[invalidated[0]];
    if (primarySec) {
      primarySec.payload.enrichmentAppliedNote = `${isEn ? 'Tailored choice' : 'Ajuste aplicado'}: ${qDef.options[optionIdx]} — ${qDef.effects[optionIdx]}`;
    }
  }

  return next;
}

/**
 * Empirical token estimator (conservative 3.8 chars/token for Spanish/English JSON payloads)
 * splitting deterministic code-emitted envelope vs pure LLM consulting narrative payload.
 */
export function estimateTokenBreakdown(output) {
  const est = (obj) => Math.ceil(JSON.stringify(obj).length / 3.8);

  const fullMinifiedChars = JSON.stringify(output).length;
  const fullTokens = Math.ceil(fullMinifiedChars / 3.8);

  // Code-generated deterministic envelope (ZERO LLM output tokens!)
  const deterministicEnvelope = {
    schemaVersion: output.schemaVersion,
    diagnosticId: output.diagnosticId,
    revision: output.revision,
    inputVersion: output.inputVersion,
    locale: output.locale,
    status: output.status,
    intelligenceLevel: output.intelligenceLevel,
    certaintyLevel: output.certaintyLevel,
    generationMode: output.generationMode,
    engineMaturityNotice: output.engineMaturityNotice,
    generatedAt: output.generatedAt,
    versions: output.versions,
    gateSeparation: output.gateSeparation,
    levelProgression: output.levelProgression,
    diagnosticSufficiency: output.diagnosticSufficiency,
    businessContext: output.businessContext,
    facts: output.facts,
    evidence: output.evidence,
    focusState: output.focusState,
    economicScenario: output.economicScenario,
    snapshotReferenceMapping: output.snapshotReferenceMapping,
    enrichment: output.enrichment,
    preparation: output.preparation,
    futureAdvisoryOpportunities: output.futureAdvisoryOpportunities,
    internalTrace: output.internalTrace
  };

  // Pure narrative payload across 14 sections (all 4 tones included)
  const narrativeWith4Tones = {
    priorities: output.priorities.map(({ title, rationale, action, deliverable, indicator }) => ({ title, rationale, action, deliverable, indicator })),
    sections: output.sections.map((s) => ({ id: s.id, payload: s.payload }))
  };

  // Pure narrative payload with ONLY base tone in S12 (direct/warm/formal generated lazily on-demand)
  const narrativeOptimized = {
    priorities: output.sections[0]?.evidenceSufficiency?.recommendationWithheld ? [] : narrativeWith4Tones.priorities,
    sections: output.sections
      .filter((s) => s.id !== 's08' && s.id !== 's14' && !s.evidenceSufficiency?.recommendationWithheld)
      .map((s) => {
        const cloned = JSON.parse(JSON.stringify(s.payload));
        delete cloned.withheldNotice;
        delete cloned.strategicQuestions;
        delete cloned.deferredByPriorityQuestions;
        if (s.id === 's06') delete cloned.printSummary;
        if (s.id === 's12') cloned.tones = { base: cloned.tones.base };
        if (s.id === 's13') return { id: s.id, kpiLongTerm: cloned.stages?.[4]?.kpi };
        return { id: s.id, payload: cloned };
      })
  };

  return {
    fullMinifiedChars,
    fullOutputTokensEst: fullTokens,
    deterministicEnvelopeTokensEst: est(deterministicEnvelope),
    llmNarrative4TonesTokensEst: est(narrativeWith4Tones),
    llmNarrativeOptimizedBaseToneTokensEst: est(narrativeOptimized)
  };
}
