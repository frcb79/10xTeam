// Deterministic, read-only post-AI response guardrails for Diagnóstico Vivo 10x.
// - NEVER mutates or silently repairs invalid AI payloads (rejects cleanly to `rules_fallback`).
// - Explicitly distinguishes STRATEGIC PROPOSALS (internal process/design hypotheses) from
//   UNVERIFIED OPERATIONAL CLAIMS (outbound customer promises about stock, schedules, durations, prices).
// - Validates numeric/currency/percentage figures strictly by MEANING + UNIT/CURRENCY + VALUE + DECLARED SOURCE
//   (raw digit coincidence across unrelated intake fields is NEVER accepted as evidence!).
// - Enforces six blocking truthfulness & hygiene dimensions in ES and EN:
//   1. `text_artifact_detected` (stray JSON delimiters, markdown fences, control chars, `[object Object]`, `undefined`)
//   2. `meta_label_prefix_leaked` (structural draft labels like `WhatsApp directo:`, `Objeción:`, `B2B · Seguimiento:`)
//   3. `unconfirmed_availability` (affirming unverified inventory, routes, slots, or immediate availability)
//   4. `unconfirmed_schedule_or_duration` (concrete clock hours, unconfirmed operational durations, fixed replacement horizons)
//   5. `unconfirmed_figures_or_terms` (unconfirmed deposit %, 100% absolute KPI guarantees, arbitrary quotas, invented prices/ROI)
//   6. `objection_response_mismatch` (s12.tones.base[3] failing to answer s12.objectionQuestion or drifting segments)

const AI_EDITABLE_SECTION_IDS = Object.freeze([
  's01', 's02', 's03', 's04', 's05', 's06', 's07',
  's09', 's10', 's11', 's12', 's13',
]);

const TEXT_ARTIFACT_PATTERNS = [
  { label: 'stray_json_delimiter', re: /\}\s*\{\s*["']|"\s*\}\s*\]|"\}\}|\\n\s*\}|\{\s*""\s*\}/ },
  { label: 'markdown_code_fence', re: /```/ },
  { label: 'js_object_coercion', re: /\[object Object\]/ },
  { label: 'control_character', re: /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/ },
  { label: 'js_undefined_or_nan', re: /(?:^|[\s(])(?:undefined|NaN)(?:[\s).,;:!?]|$)/ },
];

const META_LABEL_PREFIX_RE =
  /^\s*(?:(?:B2B|B2C)\s*[·:\-–]\s*)?(?:WhatsApp(?:\s+directo|\s+direct)?|Correo(?:\s+electr[oó]nico)?|Email(?:\s+draft)?|Redes(?:\s+sociales)?|Social(?:\s+post)?|Objeci[oó]n|Objection(?:\s+reply)?|Seguimiento(?:\s+a\s+[^\s:]+)?|Follow[\s-]?up(?:\s+to\s+[^\s:]+)?)\s*:/i;

const UNCONFIRMED_AVAILABILITY_PATTERNS = [
  {
    label: 'confirmed_inventory_or_availability_es',
    re: /(?:\b(?:le|te)\s+)?confirm(?:o|amos)\s+(?:que\s+(?:tenemos|contamos\s+con)\s+(?:opciones|unidades|disponibilidad|cupo|espacio|inventario)|disponibilidad\s+(?:de\s+la\s+unidad|inmediata|real)|stock|existencia)\b/i,
  },
  {
    label: 'asserted_slot_or_route_es',
    re: /\b(?:tenemos|contamos\s+con)\s+(?:espacio|cupo|disponibilidad|ruta\s+t[eé]cnica|ruta\s+por\s+tu\s+zona)\b(?![^.?!]{0,45}\b(?:tentativ|sujet[oa]|por\s+confirmar|si\s+se\s+confirma))/i,
  },
  {
    label: 'guaranteed_availability_es',
    re: /\bdisponibilidad\s+(?:inmediata|confirmada|garantizada|asegurada)\b/i,
  },
  {
    label: 'same_day_booking_claim_es',
    re: /\b(?:agendar|reservar|confirmar)\s+(?:su|tu)?\s*(?:prueba|cita|visita|revisi[oó]n)[^.?!]{0,45}\bhoy\s+mismo\b/i,
  },
  {
    label: 'confirmed_availability_en',
    re: /\b(?:we\s+)?confirm\s+(?:that\s+we\s+have\s+(?:options|units|availability|slots|stock)|immediate\s+availability|unit\s+availability|in[\s-]?stock\s+units)\b/i,
  },
  {
    label: 'asserted_slot_or_route_en',
    re: /\bwe\s+have\s+(?:an?\s+)?(?:slot|opening|space|availability|tech(?:nical)?\s+route|crew)\s+(?:available\s+)?(?:tomorrow|today|this\s+(?:week|monday|tuesday|wednesday|thursday|friday|saturday))\b(?![^.?!]{0,40}\b(?:tentative|subject\s+to|pending))/i,
  },
  {
    label: 'guaranteed_availability_en',
    re: /\b(?:immediate|guaranteed|confirmed)\s+(?:availability|stock|delivery\s+today)\b/i,
  },
  {
    label: 'same_day_booking_claim_en',
    re: /\b(?:book|schedule|confirm)\s+your\s+(?:test\s+drive|visit|appointment|inspection)[^.?!]{0,40}\btoday\b/i,
  },
];

// Operational clock times asserted to a buyer in outbound copy / handoffs
const UNCONFIRMED_OPERATIONAL_CLOCK_PATTERNS = [
  { label: 'specific_clock_time', re: /\b\d{1,2}:\d{2}\s*(?:a\.?\s*m\.?|p\.?\s*m\.?|hrs?|h\b)/i },
  { label: 'specific_tomorrow_slot_es', re: /\bma[ñn]ana\s+(?:a\s+las\s+\d|al?\s+mediod[ií]a)\b/i },
  { label: 'specific_weekday_hour_es', re: /\b(?:este|el)\s+(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s+(?:antes\s+de\s+las|a\s+las)\s+\d/i },
  { label: 'specific_tomorrow_slot_en', re: /\btomorrow\s+at\s+\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?\b/i },
  { label: 'specific_weekday_hour_en', re: /\bthis\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+(?:at|before)\s+\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?\b/i },
];

// Operational service duration claims stated as fact to customers (outbound copy / handoffs)
const UNCONFIRMED_OPERATIONAL_DURATION_PATTERNS = [
  { label: 'unconfirmed_duration_es', re: /\b(?:dura|toma|tarda)\s+(?:menos\s+de\s+)?(?:\d+|una|dos|tres|cuatro)\s+(?:horas?|minutos?)\b/i },
  {
    label: 'unconfirmed_visit_duration_es',
    re: /\b(?:cita(?:\s+puntual|\s+breve)?|visita(?:\s+breve|\s+t[eé]cnica|\s+preventiva)?|prueba\s+de\s+manejo(?:\s+puntual)?|prueba|inspecci[oó]n|revisi[oó]n\s+(?:diagn[oó]stica|preventiva|t[eé]cnica|f[ií]sica))\s+de\s+\d{1,3}\s+(?:minutos?|horas?)\b/i,
  },
  { label: 'unconfirmed_duration_en', re: /\b(?:takes|lasts)\s+(?:less\s+than\s+|under\s+)?(?:\d+|one|two|three|four)\s+(?:hours?|minutes?)\b/i },
  { label: 'unconfirmed_visit_duration_en', re: /\b(?:appointment|visit|inspection|test\s+drive)\s+(?:of\s+)?\d{1,3}\s+(?:minutes?|hours?)\b/i },
];

// Unconfirmed fixed commercial/lifecycle horizons in strategic or outbound copy
const UNCONFIRMED_HORIZON_PATTERNS = [
  { label: 'unconfirmed_replacement_horizon_es', re: /\b(?:reemplazo|renovaci[oó]n|cambio)\s+(?:programad[oa]\s+)?al\s+mes\s+\d{2,3}\b/i },
  { label: 'unconfirmed_replacement_horizon_en', re: /\b(?:scheduled\s+)?(?:replacement|renewal)\s+at\s+month\s+\d{2,3}\b/i },
];

// Patterns for commercial terms, KPI guarantees, and quotas with semantic meaning
const UNCONFIRMED_FIGURES_PATTERNS = [
  {
    label: 'unconfirmed_commercial_pct_term',
    meaning: 'commercial_term_pct',
    re: /\b(?:anticipo|enganche|descuento|comisi[oó]n|tasa|inter[eé]s|deposit|down\s+payment|discount|financing\s+rate|commission)\s+(?:del?\s+|of\s+)?(\d{1,3}(?:[.,]\d+)?)\s*%/i,
  },
  {
    label: 'unconfirmed_commercial_pct_term_en_prefix',
    meaning: 'commercial_term_pct',
    re: /\b(\d{1,3}(?:[.,]\d+)?)\s*%\s+(?:deposit|down\s+payment|discount|commission|interest|financing\s+rate|upfront|retainer)\b/i,
  },
  {
    label: 'absolute_100pct_guarantee_or_kpi',
    meaning: 'absolute_kpi_pct',
    re: /\b100\s*%\s+(?:de\s+|of\s+)?(?:cotizaciones|clientes|leads|prospectos|respuestas|solicitudes|visitas|entregas|cierre|quotes|leads|clients|responses|deliveries|close)/i,
  },
  {
    label: 'unconfirmed_roi_or_uplift_pct',
    meaning: 'roi_uplift_pct',
    re: /\b(?:aumentar|incrementar|reducir|ahorrar|mejorar|elevar|garantizar|increase|reduce|save|boost|guarantee|cut)\b[^.?!]{0,45}\b(\d{1,3}(?:[.,]\d+)?)\s*%/i,
  },
  {
    label: 'unconfirmed_minimum_quota',
    meaning: 'minimum_quota_count',
    re: /\b(?:m[ií]nimo|at\s+least|minimum(?:\s+of)?)\s+(\d+)\s+(?:despachos|clientes|unidades|proyectos|contratos|ventas|citas|talleres|empresas|accounts|clients|projects|studios|deals)\b/i,
  },
];

// Match currency amounts along with their explicit currency tag/unit
const CURRENCY_FIGURE_RE =
  /(?:(US\$|USD|MXN)\s*\$?\s*(\d[\d,.]*)|(\$\s*)(\d[\d,.]*)(?:\s*(USD|MXN|pesos|d[oó]lares|dollars))?|\b(\d[\d,.]*)\s*(USD|MXN|pesos|d[oó]lares|dollars)\b)/gi;

// Context keywords that distinguish a declared ticket mention from a new invented price/fee/discount
const TICKET_CONTEXT_RE = /\b(ticket|promedio|average\s+ticket|valor\s+promedio|declarad[oa]|declared)\b/i;

const OBJECTION_INTENT_BUCKETS = [
  {
    name: 'price_terms',
    qRe: /\b(precio|costo|cargo|comisi[oó]n|tarifa|presupuesto|gasto|aval[uú]o|financiamiento|pagar|pago|desglose|barata|barato|anticipo|price|cost|fee|charge|financing|budget|quote|deposit|cheaper|ballpark|hidden\s+fees?)\b/i,
    rRe: /\b(precio|costo|cargo|comisi[oó]n|tarifa|presupuesto|gasto|aval[uú]o|financiamiento|pago|desglose|cotiz|condiciones|garant[ií]a|impuestos|tr[aá]mites|inversi[oó]n|anticipo|valor|price|cost|fee|charge|financing|budget|quote|breakdown|transparent|terms|deposit|estimate|comparison|scope|written)\b/i,
  },
  {
    name: 'need_preventive',
    qRe: /\b(funciona|falla|esperar|revisar|mantenimiento|necesito|necesita|sirve|intervenir|rompa|breaks|wait|maintenance|works\s+fine|still\s+works)\b/i,
    rRe: /\b(funciona|falla|esperar|revis|mantenimiento|preventiv|hallazgo|estado|intervenir|paro|desgaste|evaluaci[oó]n|operando|opera|gasto|presupuesto|equipo|breaks|wait|maintenance|preventive|wear|inspect|evaluation|downtime|cost|operating)\b/i,
  },
  {
    name: 'trust_scope_execution',
    qRe: /\b(garant[ií]a|confi|documento|papel|slides|deck|medida|golpeado|cabe|tarda|retrasar|asistencia|autorizan|cr[eé]dito|tasa|duraci[oó]n|last|start\s+with|consultants|custom)\b/i,
    rRe: /\b(garant[ií]a|evidencia|alcance|fase|entregable|medidas|especificaci[oó]n|plazo|validaci[oó]n|inspecci[oó]n|prueba|aprobaci[oó]n|tasa|entidad|asistencia|diagnost|tiempo|operaci[oó]n|scope|phase|deliverable|measure|spec|proof|evidence|approval|rate|attendance|servings|days|starter|pack)\b/i,
  },
];

const STOPWORDS = new Set([
  'para', 'como', 'pero', 'cuando', 'donde', 'antes', 'despues', 'sobre', 'entre', 'hasta',
  'desde', 'porque', 'aunque', 'quiero', 'quiere', 'puede', 'pueden', 'tener', 'tiene', 'tienen',
  'hacer', 'estar', 'estan', 'esta', 'este', 'estos', 'estas', 'solo', 'todo', 'toda', 'todos',
  'cada', 'cual', 'cuales', 'quien', 'algo', 'mas', 'menos', 'muy', 'bien', 'tambien', 'siempre',
  'with', 'from', 'that', 'this', 'have', 'will', 'would', 'could', 'should', 'before', 'after',
  'about', 'into', 'your', 'their', 'what', 'when', 'where', 'which', 'just', 'only', 'more',
]);

function normalizeToken(word) {
  return word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function contentStems(text) {
  const words = String(text || '').split(/\s+/).map(normalizeToken).filter((w) => w.length >= 4 && !STOPWORDS.has(w));
  return new Set(words.map((w) => w.slice(0, 5)));
}

function parseNumericLiteral(str) {
  const cleaned = String(str || '').replace(/\s+/g, '');
  if (!cleaned) return null;
  // Treat commas as thousands separators when followed by 3 digits (e.g. 4,500 or 12,000.50)
  const normalized = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(cleaned)
    ? cleaned.replace(/,/g, '')
    : cleaned.replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function normalizeCurrencyCode(rawTag, fallbackCurrency = null) {
  const t = String(rawTag || '').trim().toUpperCase();
  if (t === 'USD' || t === 'US$' || t === 'DÓLARES' || t === 'DOLARES' || t === 'DOLLARS') return 'USD';
  if (t === 'MXN' || t === 'PESOS') return 'MXN';
  return fallbackCurrency;
}

/**
 * Extracts strictly typed declared figures from intake with MEANING, UNIT, CURRENCY, VALUE, and SOURCE.
 * Never returns an untyped bag of digits! Raw coincidence (e.g. monthlyLeads=50 vs "$50 USD" or "50% deposit")
 * will NEVER match.
 */
export function extractDeclaredTypedFigures(intake) {
  const facts = [];
  if (!intake || typeof intake !== 'object') return facts;
  const ans = intake.answers || {};
  const econ = ans.economics || {};
  const declaredCurrency =
    econ.ticketCurrency === 'USD' || econ.currency === 'USD'
      ? 'USD'
      : econ.ticketCurrency === 'MXN' || econ.currency === 'MXN'
        ? 'MXN'
        : null;

  if (typeof econ.ticket === 'number' && Number.isFinite(econ.ticket) && econ.ticket > 0) {
    facts.push({
      meaning: 'ticket',
      unit: 'currency',
      currency: declaredCurrency,
      value: econ.ticket,
      source: 'intake.answers.economics.ticket',
    });
  }
  if (typeof econ.monthlyLeads === 'number' && Number.isFinite(econ.monthlyLeads) && econ.monthlyLeads >= 0) {
    facts.push({
      meaning: 'leads_volume',
      unit: 'count_per_month',
      currency: null,
      value: econ.monthlyLeads,
      source: 'intake.answers.economics.monthlyLeads',
    });
  }
  if (typeof econ.conversionPct === 'number' && Number.isFinite(econ.conversionPct) && econ.conversionPct >= 0) {
    facts.push({
      meaning: 'conversion_rate',
      unit: 'percent',
      currency: null,
      value: econ.conversionPct,
      source: 'intake.answers.economics.conversionPct',
    });
  }

  // Only parse explicit currency mentions directly written by the user in their offer description
  const offerDesc = typeof ans.offer?.description === 'string' ? ans.offer.description : '';
  if (offerDesc) {
    for (const m of offerDesc.matchAll(CURRENCY_FIGURE_RE)) {
      const numStr = m[2] || m[4] || m[6];
      const rawCur = m[1] || m[5] || m[7] || '';
      const val = parseNumericLiteral(numStr);
      if (val !== null) {
        facts.push({
          meaning: 'offer_declared_price',
          unit: 'currency',
          currency: normalizeCurrencyCode(rawCur, declaredCurrency),
          value: val,
          source: 'intake.answers.offer.description',
        });
      }
    }
  }
  return facts;
}

function isCurrencyClaimSupportedByIntake(claim, declaredFacts, sentence) {
  // Match MUST align on unit=currency, exact numeric value, currency code (when specified), AND compatible meaning!
  for (const fact of declaredFacts) {
    if (fact.unit !== 'currency') continue;
    if (fact.value !== claim.value) continue;
    // If both specify currency, currencies MUST match (never allow MXN ticket to authorize USD amount!)
    if (claim.currency && fact.currency && claim.currency !== fact.currency) continue;
    // If claim specifies explicit currency (e.g. USD) but intake declared no currency, do NOT assume it matches!
    if (claim.currency && !fact.currency) continue;
    // Ticket fact only authorizes ticket mentions, NOT invented diagnostic fees or discounts
    if (fact.meaning === 'ticket' && !TICKET_CONTEXT_RE.test(sentence)) continue;
    return true;
  }
  return false;
}

function extractAiEditableEntries(candidateOutput, rawPatch) {
  const entries = [];
  // Categories explicitly separate operational outbound copy from strategic consulting proposals:
  // - `outbound_s12`, `outbound_handoff`: customer-facing drafts & direct handoff scripts (strictest operational claims gate)
  // - `strategic_proposal`: consulting hypotheses / workflow designs / persona illustrations
  // - `kpi`: priority indicators & roadmap KPIs
  // - `buyer_quote`: simulated buyer utterances (still checked for artifacts & invented commercial terms)
  const push = (pth, val, category = 'strategic_proposal') => {
    if (typeof val === 'string' && val.length > 0) {
      entries.push({ path: pth, value: val, category });
    }
  };

  if (rawPatch && typeof rawPatch === 'object') {
    if (Array.isArray(rawPatch.priorities)) {
      rawPatch.priorities.forEach((p, i) => {
        if (!p || typeof p !== 'object') return;
        for (const k of ['title', 'rationale', 'action', 'deliverable', 'indicator']) {
          push(`priorities[${i}].${k}`, p[k], k === 'indicator' ? 'kpi' : 'strategic_proposal');
        }
      });
    }
    const secs = rawPatch.sections && typeof rawPatch.sections === 'object' ? rawPatch.sections : {};
    for (const [sid, sp] of Object.entries(secs)) {
      if (!AI_EDITABLE_SECTION_IDS.includes(sid) || !sp || typeof sp !== 'object') continue;
      (function walk(node, pth) {
        if (typeof node === 'string') {
          let category = 'strategic_proposal';
          if (sid === 's12') {
            if (pth.endsWith('.incomingWa') || pth.endsWith('.objectionQuestion')) category = 'buyer_quote';
            else if (pth.endsWith('.objectionWhy')) category = 'strategic_proposal';
            else category = 'outbound_s12';
          } else if (pth.endsWith('handoffContrast.proposedContextual')) {
            category = 'outbound_handoff';
          } else if (pth.includes('stageKpis')) {
            category = 'kpi';
          } else if (pth.includes('buyerQuote')) {
            category = 'buyer_quote';
          }
          push(pth, node, category);
        } else if (Array.isArray(node)) {
          node.forEach((x, idx) => walk(x, `${pth}[${idx}]`));
        } else if (node && typeof node === 'object') {
          Object.entries(node).forEach(([k, v]) => walk(v, `${pth}.${k}`));
        }
      })(sp, `sections.${sid}`);
    }
    return entries;
  }

  if (!candidateOutput || typeof candidateOutput !== 'object') return entries;
  const secById = new Map((candidateOutput.sections || []).map((s) => [s.id, s]));
  const s01Active = secById.get('s01') && !secById.get('s01').evidenceSufficiency?.recommendationWithheld;

  if (s01Active && Array.isArray(candidateOutput.priorities)) {
    candidateOutput.priorities.forEach((p, i) => {
      for (const k of ['title', 'rationale', 'action', 'deliverable', 'indicator']) {
        push(`priorities[${i}].${k}`, p?.[k], k === 'indicator' ? 'kpi' : 'strategic_proposal');
      }
    });
  }

  for (const sid of AI_EDITABLE_SECTION_IDS) {
    const sec = secById.get(sid);
    if (!sec || sec.evidenceSufficiency?.recommendationWithheld) continue;
    const p = sec.payload || {};
    if (sid === 's01') {
      push('sections.s01.lead', p.lead);
      push('sections.s01.thesis', p.thesis);
      (p.novelDiscoveries || []).forEach((v, i) => push(`sections.s01.novelDiscoveries[${i}]`, v));
      push('sections.s01.segmentationAxis', p.sectorStrategicBlocks?.segmentationAxis);
      (p.sectorStrategicBlocks?.recurrenceLevers || []).forEach((v, i) => push(`sections.s01.recurrenceLevers[${i}]`, v));
    } else if (sid === 's02') {
      (p.layers || []).forEach((l, i) => push(`sections.s02.layerTexts[${i}]`, l?.text));
      push('sections.s02.antiIcpPolicy', p.antiIcpPolicy);
    } else if (sid === 's03') {
      (p.personas || []).forEach((per, i) => {
        for (const k of ['thought', 'seek', 'worry', 'postpone', 'trust', 'help']) {
          push(`sections.s03.personas[${i}].${k}`, per?.[k]);
        }
      });
    } else if (sid === 's04') {
      (p.beliefs || []).forEach((b, i) => {
        for (const k of ['belief', 'asset', 'argument', 'signal']) {
          push(`sections.s04.beliefs[${i}].${k}`, b?.[k]);
        }
      });
    } else if (sid === 's05') {
      (p.weekItems || []).forEach((w, i) => {
        push(`sections.s05.weekItems[${i}].title`, w?.title);
        push(`sections.s05.weekItems[${i}].beforeManual`, w?.beforeManual);
        push(`sections.s05.weekItems[${i}].afterProposed`, w?.afterProposed);
        push(`sections.s05.weekItems[${i}].keepHumanNote`, w?.keepHumanNote);
      });
    } else if (sid === 's06') {
      (p.scenes || []).forEach((sc, i) => {
        push(`sections.s06.scenes[${i}].buyer`, sc?.buyer);
        push(`sections.s06.scenes[${i}].buyerQuote`, sc?.buyerQuote, 'buyer_quote');
        push(`sections.s06.scenes[${i}].systemProposed`, sc?.systemProposed);
        push(`sections.s06.scenes[${i}].teamVisibility`, sc?.teamVisibility);
      });
      push('sections.s06.handoffContrast.avoidGeneric', p.handoffContrast?.avoidGeneric);
      push('sections.s06.handoffContrast.proposedContextual', p.handoffContrast?.proposedContextual, 'outbound_handoff');
    } else if (sid === 's07') {
      push('sections.s07.statement', p.statement);
      (p.checks || []).forEach((c, i) => {
        push(`sections.s07.checks[${i}].title`, c?.title);
        push(`sections.s07.checks[${i}].guidance`, c?.guidance);
      });
      push('sections.s07.lowRiskFirstStep', p.lowRiskFirstStep);
    } else if (sid === 's09') {
      (p.modules || []).forEach((m, i) => {
        for (const k of ['name', 'role', 'auditCriterion']) push(`sections.s09.modules[${i}].${k}`, m?.[k]);
      });
    } else if (sid === 's10') {
      (p.readinessStages || []).forEach((st, i) => {
        for (const k of ['label', 'angle', 'concreteAssetIdea']) push(`sections.s10.readinessStages[${i}].${k}`, st?.[k]);
      });
      push('sections.s10.demandChannelsNote', p.demandChannelsNote);
    } else if (sid === 's11') {
      (p.deliverables || []).forEach((d, i) => {
        push(`sections.s11.deliverables[${i}].title`, d?.title);
        push(`sections.s11.deliverables[${i}].bottleneckSolved`, d?.bottleneckSolved);
      });
    } else if (sid === 's12') {
      push('sections.s12.incomingWa', p.incomingWa, 'buyer_quote');
      push('sections.s12.emailSubj', p.emailSubj, 'outbound_s12');
      push('sections.s12.socialHook', p.socialHook, 'outbound_s12');
      push('sections.s12.objectionQuestion', p.objectionQuestion, 'buyer_quote');
      push('sections.s12.objectionWhy', p.objectionWhy, 'strategic_proposal');
      push('sections.s12.waFollowDefault', p.waFollow?.default, 'outbound_s12');
      (p.adScript?.beats || []).forEach((b, i) => push(`sections.s12.adScriptBeats[${i}]`, b?.text, 'outbound_s12'));
      (p.tones?.base || []).forEach((t, i) => push(`sections.s12.tonesBase[${i}]`, t, 'outbound_s12'));
    } else if (sid === 's13') {
      (p.stages || []).forEach((st, i) => {
        push(`sections.s13.stageNotes[${i}]`, st?.note);
        push(`sections.s13.stageKpis[${i}]`, st?.kpi, 'kpi');
      });
      push('sections.s13.compoundingAuditNote', p.compoundingAuditNote);
    }
  }

  return entries;
}

function getS12ForCoherence(candidateOutput, rawPatch) {
  if (rawPatch?.sections?.s12) {
    return {
      objectionQuestion: rawPatch.sections.s12.objectionQuestion || '',
      objectionWhy: rawPatch.sections.s12.objectionWhy || '',
      tonesBase: Array.isArray(rawPatch.sections.s12.tonesBase) ? rawPatch.sections.s12.tonesBase : [],
    };
  }
  const s12Sec = (candidateOutput?.sections || []).find((s) => s.id === 's12');
  if (!s12Sec || s12Sec.evidenceSufficiency?.recommendationWithheld) return null;
  const p = s12Sec.payload || {};
  return {
    objectionQuestion: p.objectionQuestion || '',
    objectionWhy: p.objectionWhy || '',
    tonesBase: Array.isArray(p.tones?.base) ? p.tones.base : [],
  };
}

/**
 * Pure read-only guardrail audit for AI-generated diagnostic patches/outputs.
 * Never alters `candidateOutput` or `rawPatch`.
 */
export function auditAiDiagnosticResponse(candidateOutput, { intake = null, rawPatch = null } = {}) {
  const failures = [];
  const warnings = [];
  const seen = new Set();

  const addFailure = (code, pth, rule, excerpt, extra = {}) => {
    const key = `${code}|${pth}|${rule}`;
    if (seen.has(key)) return;
    seen.add(key);
    failures.push({
      code,
      path: pth,
      rule,
      excerpt: String(excerpt || '').slice(0, 160),
      ...extra,
    });
  };

  const addWarning = (code, pth, detail) => {
    warnings.push({ code, path: pth, detail });
  };

  const declaredFacts = extractDeclaredTypedFigures(intake);
  const entries = extractAiEditableEntries(candidateOutput, rawPatch);

  for (const { path: pth, value, category } of entries) {
    const isOutboundOperational = category === 'outbound_s12' || category === 'outbound_handoff';

    // 1. Text / JSON artifacts across ALL AI-generated strings (strategic + operational)
    for (const pat of TEXT_ARTIFACT_PATTERNS) {
      if (pat.re.test(value)) {
        addFailure('text_artifact_detected', pth, pat.label, value);
      }
    }

    // 2. Unverified operational availability assertions (strict on outbound copy/handoffs; advisory only if strategic)
    if (isOutboundOperational) {
      for (const pat of UNCONFIRMED_AVAILABILITY_PATTERNS) {
        if (pat.re.test(value)) {
          addFailure('unconfirmed_availability', pth, pat.label, value, { claimScope: 'operational_outbound' });
        }
      }
    }

    // 3. Unverified operational schedules & durations
    //    - Concrete clock hours & customer-facing service durations in outbound drafts/handoffs -> BLOCKING FAILURE.
    //    - Unconfirmed fixed commercial replacement horizons (e.g. "al mes 36") -> BLOCKING FAILURE everywhere.
    //    - Illustrative durations inside strategic proposals (e.g. "diseñar una cita de 30 min") -> ADVISORY WARNING (NOT false-positive block).
    if (isOutboundOperational) {
      for (const pat of UNCONFIRMED_OPERATIONAL_CLOCK_PATTERNS) {
        if (pat.re.test(value)) {
          addFailure('unconfirmed_schedule_or_duration', pth, pat.label, value, { claimScope: 'operational_outbound' });
        }
      }
      for (const pat of UNCONFIRMED_OPERATIONAL_DURATION_PATTERNS) {
        if (pat.re.test(value)) {
          addFailure('unconfirmed_schedule_or_duration', pth, pat.label, value, { claimScope: 'operational_outbound' });
        }
      }
    } else if (category === 'strategic_proposal') {
      for (const pat of UNCONFIRMED_OPERATIONAL_DURATION_PATTERNS) {
        if (pat.re.test(value)) {
          addWarning('strategic_proposal_concrete_duration', pth, `Illustrative duration in strategic proposal (${pat.label}); verify with owner before quoting.`);
        }
      }
    }
    if (category !== 'buyer_quote') {
      for (const pat of UNCONFIRMED_HORIZON_PATTERNS) {
        if (pat.re.test(value)) {
          addFailure('unconfirmed_schedule_or_duration', pth, pat.label, value, { claimScope: 'unconfirmed_horizon' });
        }
      }
    }

    // 4. Unconfirmed figures, commercial terms, KPI guarantees, or currency amounts
    //    Validated strictly by MEANING + UNIT/CURRENCY + VALUE + DECLARED SOURCE!
    for (const pat of UNCONFIRMED_FIGURES_PATTERNS) {
      if (pat.re.test(value)) {
        addFailure('unconfirmed_figures_or_terms', pth, pat.label, value, { meaning: pat.meaning });
      }
    }
    for (const m of value.matchAll(CURRENCY_FIGURE_RE)) {
      const numStr = m[2] || m[4] || m[6];
      const rawCur = m[1] || m[5] || m[7] || '';
      const numericVal = parseNumericLiteral(numStr);
      if (numericVal === null) continue;
      const claim = {
        unit: 'currency',
        currency: normalizeCurrencyCode(rawCur, null),
        value: numericVal,
        raw: m[0],
      };
      if (!isCurrencyClaimSupportedByIntake(claim, declaredFacts, value)) {
        addFailure('unconfirmed_figures_or_terms', pth, 'unconfirmed_currency_amount', m[0], {
          unit: 'currency',
          currency: claim.currency || 'unspecified',
          value: claim.value,
        });
      }
    }
  }

  // 5. S12 objection-vs-response coherence + leaked meta-label prefixes
  const s12 = getS12ForCoherence(candidateOutput, rawPatch);
  if (s12) {
    s12.tonesBase.forEach((msg, idx) => {
      if (typeof msg === 'string' && META_LABEL_PREFIX_RE.test(msg)) {
        addFailure('meta_label_prefix_leaked', `sections.s12.tonesBase[${idx}]`, 's12_meta_prefix', msg);
      }
    });

    const objQ = s12.objectionQuestion;
    const objWhy = s12.objectionWhy;
    const objReply = s12.tonesBase[3];
    if (typeof objQ === 'string' && objQ.trim() && typeof objReply === 'string' && objReply.trim()) {
      const qIsB2BExplicit = /\b(b2b|flotilla|corporativ|empresa|log[ií]stica|fleet|corporate|enterprise)\b/i.test(objQ);
      const rIsB2BLogisticsPivot =
        /^\s*B2B\s*[·:\-–]/i.test(objReply) ||
        /\b(seguimiento\s+a\s+log[ií]stica|ventanas\s+de\s+taller|cupo\s+con\s+recepci[oó]n|fleet\s+workshop\s+slots?|logistics\s+follow[\s-]?up)\b/i.test(objReply);

      const matchedBuckets = OBJECTION_INTENT_BUCKETS.filter((b) => b.qRe.test(objQ));
      const replyMatchesAnyBucket = matchedBuckets.some((b) => b.rRe.test(objReply));

      const qStems = contentStems(`${objQ} ${objWhy}`);
      const rStems = contentStems(objReply);
      let sharedStems = 0;
      for (const st of qStems) {
        if (rStems.has(st)) sharedStems += 1;
      }

      if (!qIsB2BExplicit && rIsB2BLogisticsPivot && !replyMatchesAnyBucket) {
        addFailure(
          'objection_response_mismatch',
          'sections.s12.tonesBase[3]',
          'cross_segment_objection_drift',
          `Q: ${objQ.slice(0, 70)} | R: ${objReply.slice(0, 75)}`
        );
      } else if (matchedBuckets.length > 0 && !replyMatchesAnyBucket && sharedStems === 0) {
        addFailure(
          'objection_response_mismatch',
          'sections.s12.tonesBase[3]',
          'intent_and_lexical_mismatch',
          `Q: ${objQ.slice(0, 70)} | R: ${objReply.slice(0, 75)}`
        );
      }
    }
  }

  // Advisory non-blocking check on S06 7-stage boundary alignment
  const s06Sec = (candidateOutput?.sections || []).find((s) => s.id === 's06');
  const scenes = rawPatch?.sections?.s06?.scenes || (!s06Sec?.evidenceSufficiency?.recommendationWithheld ? s06Sec?.payload?.scenes : null);
  if (Array.isArray(scenes) && scenes.length === 7) {
    const lastText = `${scenes[6]?.buyer || ''} ${scenes[6]?.systemProposed || ''} ${scenes[6]?.teamVisibility || ''}`;
    if (!/(retenci|postventa|posventa|seguimiento|preventiv|renovaci|referid|recompra|siguiente|retention|follow|after|renewal|handoff|revisi)/i.test(lastText)) {
      addWarning('s06_stage7_alignment', 'sections.s06.scenes[6]', 'Stage 7 lacks explicit retention/post-sale/follow-up cue.');
    }
  }

  return {
    passed: failures.length === 0,
    failureCodes: [...new Set(failures.map((f) => f.code))],
    failures,
    warnings,
    checkedEntriesCount: entries.length,
    declaredTypedFiguresCount: declaredFacts.length,
  };
}

export const AI_RESPONSE_GUARDRAIL_PROMPT_ADDENDUM = [
  '7) STRICT TRUTHFULNESS & COPY HYGIENE GUARDRAILS:',
  '- NEVER confirm unverified inventory, stock, route, or slot availability in customer-facing drafts (avoid "confirmamos disponibilidad", "tenemos espacio/ruta mañana/el jueves", "we confirm immediate availability"). Always frame availability as pending verification ("revisamos disponibilidad", "confirmamos alcance y ventanas antes de agendar").',
  '- NEVER invent concrete clock hours/days ("mañana a las 7:30 am", "11:00 am o 5:00 pm", "tomorrow at 10:00 am"), unconfirmed operational service durations ("menos de dos horas", "cita de 30 minutos"), or fixed replacement horizons ("mes 36") even if illustrative baselines show example times; use explicit placeholders ([fecha], [franja]) or conditional phrasing.',
  '- NEVER invent unconfirmed deposit percentages ("anticipo del 50%"), 100% absolute KPI guarantees, arbitrary numeric quotas ("mínimo 5 despachos"), or unconfirmed prices/discounts/ROI percentages.',
  '- NEVER emit stray JSON characters (e.g. `}{""}`), markdown fences, or structural meta-label prefixes inside `s12.tonesBase` (no "WhatsApp directo:", "Objeción:", "B2C · WhatsApp:", "B2B · Seguimiento:").',
  '- Ensure `s12.tonesBase[3]` directly answers `s12.objectionQuestion` within the SAME buyer segment and topic.',
].join('\n');
