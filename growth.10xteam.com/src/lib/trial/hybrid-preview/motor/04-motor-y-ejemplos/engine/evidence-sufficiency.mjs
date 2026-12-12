/**
 * P1.1-RC Local Evidence-Sufficiency Gate + Priority Question Triage (3-5 Initial Visible Max).
 *
 * CORE PRINCIPLE:
 * "A senior consultant does not just know what to ask—they know what to ask FIRST."
 * - Retains the full deep diagnostic question library internally (`clientVisible: false`).
 * - Surfaces INITIALLY ONLY the 3-5 highest-impact questions across the entire 14-section diagnostic,
 *   ranked deterministically by: dependencies, missing critical info, profitability, and sections unlocked.
 * - Remaining questions unlock progressively ONLY when pertinent (`unlockProgressiveQuestions()`).
 * - ZERO invented AI confidence percentages (`inventedConfidencePctUsed: false`).
 */

export const SUFFICIENCY_OUTCOMES = Object.freeze({
  SUPPORTED: 'supported_personalized_recommendation',
  SECTOR_HYPOTHESIS: 'sector_hypothesis_recommendation',
  STRATEGIC_QUESTIONS: 'strategic_questions_with_purpose',
  CONTRADICTION: 'clarification_requested_contradiction',
  HUMAN_ESCALATION: 'human_consultative_escalation'
});

export const MAX_INITIAL_VISIBLE_QUESTIONS = 5;

function trimWords(str, max) {
  const s = String(str || '');
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > 16 ? cut.slice(0, sp) : cut).trim()}…`;
}

function isFieldAlreadyAnswered(sanitized, fieldKey) {
  const a = sanitized.answers;
  switch (fieldKey) {
    case 'answers.offer.industry':
      return Boolean(a.offer.industry);
    case 'answers.buyer.profile':
      return a.buyer.profile !== 'unknown';
    case 'answers.buyer.description':
      return Boolean(a.buyer.description) || (Array.isArray(a.buyer.segments) && a.buyer.segments.some((s) => Boolean(s.description)));
    case 'answers.motivation':
      return Boolean(a.motivation);
    case 'answers.goal':
      return a.goal !== 'unknown';
    case 'answers.obstacle':
      return a.obstacle !== 'unknown';
    case 'answers.channels':
      return Array.isArray(a.channels) && a.channels.length > 0;
    case 'answers.handling':
      return a.handling !== 'unknown';
    default:
      return false;
  }
}

function buildFullQuestionLibrary(sanitized, contradictions, locale) {
  const isEn = locale === 'en';
  const offerTrim = trimWords(sanitized.answers.offer.description, 56);

  const contradictionQuestions = contradictions.map((c, idx) => {
    const isBuyer = /profile_|mixed_goal/.test(c.code);
    const isChan = /channels_/.test(c.code);
    const primarySectionId = isBuyer ? 's02' : isChan ? 's05' : 's06';
    const unlocksSections = isBuyer
      ? ['s01', 's02', 's03', 's08', 's12']
      : isChan
        ? ['s01', 's05', 's06', 's09', 's10']
        : ['s05', 's06', 's09', 's11', 's13'];
    return {
      questionId: `sq_contra_${idx + 1}`,
      primarySectionId,
      dimension: 'contradiction_resolution',
      question: c.clarificationQuestion,
      whatItUnlocks: isEn
        ? `Resolves the detected tension (${c.code}) before designing pipelines, messaging, or unit economics that could contradict your real commercial model.`
        : `Resuelve la tensión detectada (${c.code}) antes de proponer embudos, mensajes o cuentas económicas incompatibles con tu modelo comercial real.`,
      avoidsAnsweredField: `contradiction:${c.code}`,
      unlocksSections,
      criticalAnchor: true
    };
  });

  const baseLibrary = isEn
    ? [
        { questionId: 'sq_s01_line', primarySectionId: 's01', dimension: 'profitability', question: `Which single product or service line inside "${offerTrim}" generates the highest real gross margin today?`, whatItUnlocks: 'Pinpoints your true economic core so we rank priorities around profitable revenue instead of noisy low-margin work.', avoidsAnsweredField: 'unit_economics_margin', unlocksSections: ['s01', 's02', 's04', 's07', 's08', 's10', 's11', 's12'], criticalAnchor: true },
        { questionId: 'sq_s01_ind', primarySectionId: 's01', dimension: 'priority', question: 'Which specific vertical or customer problem accounts for most of your repeatable deals?', whatItUnlocks: 'Eliminates industry ambiguity so buyer triggers, objections, and demand channels match your real market.', avoidsAnsweredField: 'answers.offer.industry', unlocksSections: ['s01', 's02', 's03', 's04', 's07', 's10', 's12'], criticalAnchor: true },
        { questionId: 'sq_s01_cap', primarySectionId: 's01', dimension: 'capacity', question: 'How many new clients or projects can your team deliver per month without hurting quality?', whatItUnlocks: 'Prevents recommending acquisition or outreach campaigns that would overload delivery capacity.', avoidsAnsweredField: 'delivery_capacity', unlocksSections: ['s05', 's10', 's11', 's13'], criticalAnchor: false },
        { questionId: 'sq_s02_prof', primarySectionId: 's02', dimension: 'opportunity', question: 'Who actually signs the check: individual consumers (B2C), companies (B2B), or two distinct segments?', whatItUnlocks: 'Separates B2C and B2B buying dynamics so qualification criteria and pricing logic never collide.', avoidsAnsweredField: 'answers.buyer.profile', unlocksSections: ['s02', 's03', 's06', 's08', 's12'], criticalAnchor: true },
        { questionId: 'sq_s02_role', primarySectionId: 's02', dimension: 'cause', question: 'When a deal stalls right before closing, which specific stakeholder or internal approver usually slows it down?', whatItUnlocks: 'Identifies hidden decision-makers or influencers so qualification and proof assets target the real blocker.', avoidsAnsweredField: 'decision_committee', unlocksSections: ['s02', 's03', 's04', 's12'], criticalAnchor: false },
        { questionId: 'sq_s02_badfit', primarySectionId: 's02', dimension: 'profitability', question: 'Which type of inquiry consumes the most quoting time today yet rarely closes or leaves thin margin?', whatItUnlocks: 'Defines objective fit filters that protect your team’s time without excluding viable buyers.', avoidsAnsweredField: 'anti_icp_reality', unlocksSections: ['s02', 's05', 's11'], criticalAnchor: false },
        { questionId: 'sq_s03_trig', primarySectionId: 's03', dimension: 'cause', question: 'In your last 5 closed sales, what exact event made the buyer stop postponing and decide to act?', whatItUnlocks: 'Replaces guessed triggers with the real catalyst that turns passive curiosity into commercial urgency.', avoidsAnsweredField: 'answers.motivation', unlocksSections: ['s03', 's04', 's10', 's12'], criticalAnchor: true },
        { questionId: 'sq_s03_fear', primarySectionId: 's03', dimension: 'consequence', question: 'What is the worst consequence your buyer fears if they hire the wrong provider for this?', whatItUnlocks: 'Reveals the core risk anxiety your messaging and entry offer must neutralize before quoting.', avoidsAnsweredField: 'primary_buyer_fear', unlocksSections: ['s03', 's04', 's07', 's12'], criticalAnchor: false },
        { questionId: 'sq_s04_obj', primarySectionId: 's04', dimension: 'cause', question: 'What is the single most skeptical question prospects ask right before approving a quote or appointment?', whatItUnlocks: 'Lets us design one concrete proof asset that answers real buyer doubt instead of generic brochures.', avoidsAnsweredField: 'primary_objection', unlocksSections: ['s04', 's07', 's12'], criticalAnchor: false },
        { questionId: 'sq_s04_proof', primarySectionId: 's04', dimension: 'opportunity', question: 'What verifiable artifact of your process (sample, diagnostic sheet, SLA, or credential) builds trust fastest today?', whatItUnlocks: 'Anchors buyer conviction in real verifiable strengths rather than empty adjectives.', avoidsAnsweredField: 'verifiable_proof_asset', unlocksSections: ['s04', 's07', 's11'], criticalAnchor: false },
        { questionId: 'sq_s05_hand', primarySectionId: 's05', dimension: 'capacity', question: 'How are incoming inquiries currently tracked from first touch to close (chats, spreadsheets, or CRM)?', whatItUnlocks: 'Shows where follow-up leaks weekly and ensures proposed habits fit your real workflow without adding bloat.', avoidsAnsweredField: 'answers.handling', unlocksSections: ['s05', 's06', 's09'], criticalAnchor: true },
        { questionId: 'sq_s05_ch', primarySectionId: 's05', dimension: 'cause', question: 'Through which 1–2 channels do your most profitable inquiries actually arrive today?', whatItUnlocks: 'Concentrates weekly discipline on proven channels before opening new acquisition fronts.', avoidsAnsweredField: 'answers.channels', unlocksSections: ['s05', 's06', 's10'], criticalAnchor: true },
        { questionId: 'sq_s05_time', primarySectionId: 's05', dimension: 'capacity', question: 'Which recurring commercial task eats the most hours each week (quoting, chasing replies, or unqualified calls)?', whatItUnlocks: 'Identifies the exact mechanical step to simplify first while keeping human judgment intact.', avoidsAnsweredField: 'weekly_time_leak', unlocksSections: ['s05', 's09', 's11'], criticalAnchor: false },
        { questionId: 'sq_s06_cycle', primarySectionId: 's06', dimension: 'consequence', question: 'How many days typically pass between first inquiry and signed sale, and at which step do most prospects go silent?', whatItUnlocks: 'Calibrates follow-up spacing and human handoff moments to your actual sales cycle instead of guessing.', avoidsAnsweredField: 'sales_cycle_dropoff', unlocksSections: ['s06', 's11', 's13'], criticalAnchor: false },
        { questionId: 'sq_s06_rep', primarySectionId: 's06', dimension: 'profitability', question: 'Do satisfied clients naturally reorder, renew, or refer peers—and after roughly how many weeks or months?', whatItUnlocks: 'Determines whether your growth engine should prioritize recurring retention loops or referral/accessory follow-ups.', avoidsAnsweredField: 'repeat_cycle_truth', unlocksSections: ['s06', 's10', 's13'], criticalAnchor: false },
        { questionId: 'sq_s07_diff', primarySectionId: 's07', dimension: 'opportunity', question: 'What concrete operational step do you execute more reliably than typical competitors that clients verify firsthand?', whatItUnlocks: 'Builds a verifiable differentiator grounded in real execution—never unsubstantiated superlatives.', avoidsAnsweredField: 'operational_differentiator', unlocksSections: ['s07', 's12'], criticalAnchor: false },
        { questionId: 'sq_s07_step', primarySectionId: 's07', dimension: 'profitability', question: 'What small, bounded first step (inspection, sample, scoping check) can a cautious buyer try without straining your margin?', whatItUnlocks: 'Designs a low-risk entry offer that accelerates trust while protecting delivery economics.', avoidsAnsweredField: 'low_risk_entry_step', unlocksSections: ['s07', 's11', 's12'], criticalAnchor: false },
        { questionId: 'sq_s08_unit', primarySectionId: 's08', dimension: 'profitability', question: 'For ONE isolated buyer segment, roughly how many qualified inquiries, closed sales, and average ticket occur in a normal month?', whatItUnlocks: 'Replaces illustrative calculator numbers with your real cohort math in your actual billing currency.', avoidsAnsweredField: 'cohort_baseline_numbers', unlocksSections: ['s08', 's13'], criticalAnchor: true },
        { questionId: 'sq_s08_margin', primarySectionId: 's08', dimension: 'profitability', question: 'Roughly what gross margin band (after direct delivery costs) does that offer leave per sale?', whatItUnlocks: 'Avoids chasing top-line sales that shrink cash flow or exceed acquisition payback.', avoidsAnsweredField: 'gross_margin_band', unlocksSections: ['s08', 's10'], criticalAnchor: false },
        { questionId: 'sq_s09_tools', primarySectionId: 's09', dimension: 'capacity', question: 'Which tools or spreadsheets does your team already pay for and actively use every week?', whatItUnlocks: 'Prevents recommending redundant software or inventing tool savings before auditing what already works.', avoidsAnsweredField: 'current_stack_reality', unlocksSections: ['s09', 's11'], criticalAnchor: false },
        { questionId: 'sq_s09_own', primarySectionId: 's09', dimension: 'capacity', question: 'Who on your team would realistically own daily pipeline updates without creating an operational bottleneck?', whatItUnlocks: 'Ensures proposed functional modules stay lean enough to be adopted consistently.', avoidsAnsweredField: 'crm_owner_capacity', unlocksSections: ['s09', 's13'], criticalAnchor: false },
        { questionId: 'sq_s10_ally', primarySectionId: 's10', dimension: 'opportunity', question: 'Which non-competing businesses or professionals already serve your ideal buyer right before they need you?', whatItUnlocks: 'Uncovers high-trust referral partnerships that often outperform cold advertising.', avoidsAnsweredField: 'referral_allies', unlocksSections: ['s10', 's11'], criticalAnchor: false },
        { questionId: 'sq_s11_goal', primarySectionId: 's11', dimension: 'priority', question: 'Over the next 30 days, is your higher-leverage need closing open conversations, lifting repeat business, or creating new demand?', whatItUnlocks: 'Selects which single commercial asset to build first instead of overwhelming your team with five drafts.', avoidsAnsweredField: 'answers.goal', unlocksSections: ['s11', 's13'], criticalAnchor: false },
        { questionId: 'sq_s11_cap', primarySectionId: 's11', dimension: 'capacity', question: 'Which single commercial piece could your team realistically review and put in front of buyers within 7 days?', whatItUnlocks: 'Aligns proposed deliverables to real execution velocity.', avoidsAnsweredField: 'asset_execution_speed', unlocksSections: ['s11', 's13'], criticalAnchor: false },
        { questionId: 'sq_s12_words', primarySectionId: 's12', dimension: 'cause', question: 'What exact phrases do your best clients use when describing the problem you solved for them?', whatItUnlocks: 'Replaces generic marketing copy with real buyer language that earns immediate replies.', avoidsAnsweredField: 'verbatim_buyer_language', unlocksSections: ['s12'], criticalAnchor: false },
        { questionId: 'sq_s12_reg', primarySectionId: 's12', dimension: 'consequence', question: 'Are there industry norms, warranties, or disclosure rules we must respect in every public message?', whatItUnlocks: 'Prevents drafting communication that violates sector compliance or creates liability.', avoidsAnsweredField: 'regulatory_copy_bounds', unlocksSections: ['s12', 's07'], criticalAnchor: false },
        { questionId: 'sq_s13_obs', primarySectionId: 's13', dimension: 'priority', question: 'If we fix only ONE bottleneck over the next 30 days, which fix would relieve the biggest pressure on revenue or margin?', whatItUnlocks: 'Anchors the 30-day minimal validation test on the single constraint with highest economic payoff.', avoidsAnsweredField: 'answers.obstacle', unlocksSections: ['s13', 's01'], criticalAnchor: false },
        { questionId: 'sq_s13_cad', primarySectionId: 's13', dimension: 'capacity', question: 'Can leadership realistically protect 15–30 minutes weekly to inspect real conversion counts during the 30-day pilot?', whatItUnlocks: 'Verifies execution governance before sequencing 60- and 90-day milestones.', avoidsAnsweredField: 'review_cadence_capacity', unlocksSections: ['s13'], criticalAnchor: false }
      ]
    : [
        { questionId: 'sq_s01_line', primarySectionId: 's01', dimension: 'profitability', question: `Dentro de «${offerTrim}», ¿qué producto o servicio específico deja hoy mayor margen bruto y menor desgaste operativo?`, whatItUnlocks: 'Identifica el verdadero núcleo rentable del negocio para priorizar donde realmente hay retorno y no solo volumen.', avoidsAnsweredField: 'unit_economics_margin', unlocksSections: ['s01', 's02', 's04', 's07', 's08', 's10', 's11', 's12'], criticalAnchor: true },
        { questionId: 'sq_s01_ind', primarySectionId: 's01', dimension: 'priority', question: '¿Qué giro o problema específico concentra la mayoría de tus ventas repetibles?', whatItUnlocks: 'Elimina la ambigüedad sectorial para ajustar detonadores, objeciones y canales a tu mercado real.', avoidsAnsweredField: 'answers.offer.industry', unlocksSections: ['s01', 's02', 's03', 's04', 's07', 's10', 's12'], criticalAnchor: true },
        { questionId: 'sq_s01_cap', primarySectionId: 's01', dimension: 'capacity', question: '¿Cuántos clientes o proyectos nuevos puede entregar realmente tu operación al mes sin degradar calidad?', whatItUnlocks: 'Evita recomendar campañas o metas de captación que superen tu capacidad real de entrega.', avoidsAnsweredField: 'delivery_capacity', unlocksSections: ['s05', 's10', 's11', 's13'], criticalAnchor: false },
        { questionId: 'sq_s02_prof', primarySectionId: 's02', dimension: 'opportunity', question: '¿Quién aprueba y paga realmente: personas particulares (B2C), empresas (B2B) o dos segmentos distintos?', whatItUnlocks: 'Separa dinámicas de compra B2C y B2B para no mezclar embudos, guiones ni criterios de calificación.', avoidsAnsweredField: 'answers.buyer.profile', unlocksSections: ['s02', 's03', 's06', 's08', 's12'], criticalAnchor: true },
        { questionId: 'sq_s02_role', primarySectionId: 's02', dimension: 'cause', question: 'Cuando una oportunidad se detiene antes de cerrar, ¿qué persona o área adicional suele frenar la autorización?', whatItUnlocks: 'Revela decisores ocultos o influenciadores clave para preparar pruebas que destraben el cierre.', avoidsAnsweredField: 'decision_committee', unlocksSections: ['s02', 's03', 's04', 's12'], criticalAnchor: false },
        { questionId: 'sq_s02_badfit', primarySectionId: 's02', dimension: 'profitability', question: '¿Qué tipo de solicitud te quita hoy más horas de cotización pero casi nunca cierra o deja muy poco margen?', whatItUnlocks: 'Permite diseñar filtros objetivos de encaje que protegen tu tiempo comercial.', avoidsAnsweredField: 'anti_icp_reality', unlocksSections: ['s02', 's05', 's11'], criticalAnchor: false },
        { questionId: 'sq_s03_trig', primarySectionId: 's03', dimension: 'cause', question: 'En tus últimas 5 ventas cerradas, ¿qué evento concreto hizo que el comprador dejara de postergar y decidiera contratar?', whatItUnlocks: 'Sustituye supuestos teóricos por el detonador real que convierte interés tibio en urgencia de compra.', avoidsAnsweredField: 'answers.motivation', unlocksSections: ['s03', 's04', 's10', 's12'], criticalAnchor: true },
        { questionId: 'sq_s03_fear', primarySectionId: 's03', dimension: 'consequence', question: '¿Qué consecuencia concreta teme sufrir tu cliente si elige al proveedor equivocado?', whatItUnlocks: 'Descubre el riesgo real que tu primer paso y tus mensajes deben neutralizar antes de cotizar.', avoidsAnsweredField: 'primary_buyer_fear', unlocksSections: ['s03', 's04', 's07', 's12'], criticalAnchor: false },
        { questionId: 'sq_s04_obj', primarySectionId: 's04', dimension: 'cause', question: '¿Cuál es la duda o reclamo más frecuente que frena a tus prospectos justo antes de aceptar una cotización o cita?', whatItUnlocks: 'Permite crear un activo de prueba puntual que desarme la objeción real en vez de folletos genéricos.', avoidsAnsweredField: 'primary_objection', unlocksSections: ['s04', 's07', 's12'], criticalAnchor: false },
        { questionId: 'sq_s04_proof', primarySectionId: 's04', dimension: 'opportunity', question: '¿Qué evidencia comprobable de tu trabajo (muestra, reporte técnico, garantía escrita o proceso) genera confianza más rápido hoy?', whatItUnlocks: 'Ancla la persuasión en pruebas reales verificables y elimina adjetivos vacíos.', avoidsAnsweredField: 'verifiable_proof_asset', unlocksSections: ['s04', 's07', 's11'], criticalAnchor: false },
        { questionId: 'sq_s05_hand', primarySectionId: 's05', dimension: 'capacity', question: '¿Cómo registras y das seguimiento hoy a cada consulta desde el primer contacto hasta el cierre (chats, hojas o CRM)?', whatItUnlocks: 'Muestra dónde se enfrían oportunidades cada semana y asegura proponer hábitos compatibles con tu operación real.', avoidsAnsweredField: 'answers.handling', unlocksSections: ['s05', 's06', 's09'], criticalAnchor: true },
        { questionId: 'sq_s05_ch', primarySectionId: 's05', dimension: 'cause', question: '¿Por cuáles 1 o 2 canales llegan hoy tus solicitudes más rentables?', whatItUnlocks: 'Enfoca el orden semanal en las fuentes que ya generan negocio antes de abrir canales nuevos.', avoidsAnsweredField: 'answers.channels', unlocksSections: ['s05', 's06', 's10'], criticalAnchor: true },
        { questionId: 'sq_s05_time', primarySectionId: 's05', dimension: 'capacity', question: '¿Qué tarea comercial repetitiva consume hoy más horas cada semana (cotizar, perseguir respuestas o llamadas sin encaje)?', whatItUnlocks: 'Identifica el paso mecánico exacto que conviene simplificar primero sin perder trato humano.', avoidsAnsweredField: 'weekly_time_leak', unlocksSections: ['s05', 's09', 's11'], criticalAnchor: false },
        { questionId: 'sq_s06_cycle', primarySectionId: 's06', dimension: 'consequence', question: '¿Cuántos días pasan normalmente entre la primera consulta y el cierre, y en qué paso se enfrían más prospectos?', whatItUnlocks: 'Ajusta el ritmo de seguimiento y traspaso humano a tu ciclo comercial real en vez de imponer plazos genéricos.', avoidsAnsweredField: 'sales_cycle_dropoff', unlocksSections: ['s06', 's11', 's13'], criticalAnchor: false },
        { questionId: 'sq_s06_rep', primarySectionId: 's06', dimension: 'profitability', question: '¿Tus clientes actuales vuelven a comprar, renuevan o recomiendan, y cada cuánto tiempo aproximadamente?', whatItUnlocks: 'Define si tu mayor palanca económica está en recurrencia/reposición o en referidos y compras complementarias.', avoidsAnsweredField: 'repeat_cycle_truth', unlocksSections: ['s06', 's10', 's13'], criticalAnchor: false },
        { questionId: 'sq_s07_diff', primarySectionId: 's07', dimension: 'opportunity', question: '¿Qué paso concreto de tu operación cumples mejor que el promedio y el cliente puede comprobar por sí mismo?', whatItUnlocks: 'Construye un diferenciador creíble basado en hechos verificables y no en superlativos vacíos.', avoidsAnsweredField: 'operational_differentiator', unlocksSections: ['s07', 's12'], criticalAnchor: false },
        { questionId: 'sq_s07_step', primarySectionId: 's07', dimension: 'profitability', question: '¿Qué primer paso pequeño y acotado (revisión, muestra o diagnóstico) puede probar un cliente cauteloso sin afectar tu margen?', whatItUnlocks: 'Diseña una oferta de entrada segura que acelera confianza y protege la rentabilidad.', avoidsAnsweredField: 'low_risk_entry_step', unlocksSections: ['s07', 's11', 's12'], criticalAnchor: false },
        { questionId: 'sq_s08_unit', primarySectionId: 's08', dimension: 'profitability', question: 'Para UN solo segmento aislado, ¿cuántas consultas calificadas, ventas cerradas y ticket promedio tienes en un mes normal?', whatItUnlocks: 'Sustituye el ejemplo ilustrativo por tus números reales en tu moneda de cobro sin mezclar cohortes.', avoidsAnsweredField: 'cohort_baseline_numbers', unlocksSections: ['s08', 's13'], criticalAnchor: true },
        { questionId: 'sq_s08_margin', primarySectionId: 's08', dimension: 'profitability', question: '¿En qué banda aproximada de margen bruto (tras costos directos de entrega) opera esa línea?', whatItUnlocks: 'Evita impulsar ventas que deterioren flujo de caja o no paguen su costo comercial.', avoidsAnsweredField: 'gross_margin_band', unlocksSections: ['s08', 's10'], criticalAnchor: false },
        { questionId: 'sq_s09_tools', primarySectionId: 's09', dimension: 'capacity', question: '¿Qué herramientas, hojas o software ya paga y usa activamente tu equipo cada semana?', whatItUnlocks: 'Evita recomendar herramientas duplicadas o inventar ahorros antes de auditar lo que ya funciona.', avoidsAnsweredField: 'current_stack_reality', unlocksSections: ['s09', 's11'], criticalAnchor: false },
        { questionId: 'sq_s09_own', primarySectionId: 's09', dimension: 'capacity', question: '¿Quién en tu equipo podría actualizar el seguimiento diariamente sin frenar la entrega operativa?', whatItUnlocks: 'Asegura que los módulos propuestos sean sostenibles en la práctica.', avoidsAnsweredField: 'crm_owner_capacity', unlocksSections: ['s09', 's13'], criticalAnchor: false },
        { questionId: 'sq_s10_ally', primarySectionId: 's10', dimension: 'opportunity', question: '¿Qué negocios o profesionales no competidores atienden a tu mismo comprador justo antes de que te necesite?', whatItUnlocks: 'Descubre alianzas referenciales de alta confianza que suelen superar a la publicidad fría.', avoidsAnsweredField: 'referral_allies', unlocksSections: ['s10', 's11'], criticalAnchor: false },
        { questionId: 'sq_s11_goal', primarySectionId: 's11', dimension: 'priority', question: 'En los próximos 30 días, ¿qué te genera mayor impacto económico: cerrar consultas abiertas, reactivar clientes previos o atraer nuevos?', whatItUnlocks: 'Define el único activo comercial prioritario a construir primero sin saturar al equipo.', avoidsAnsweredField: 'answers.goal', unlocksSections: ['s11', 's13'], criticalAnchor: false },
        { questionId: 'sq_s11_cap', primarySectionId: 's11', dimension: 'capacity', question: '¿Qué pieza comercial concreta podría revisar tu equipo y usar frente a clientes en los próximos 7 días?', whatItUnlocks: 'Alinea los entregables a tu velocidad real de ejecución.', avoidsAnsweredField: 'asset_execution_speed', unlocksSections: ['s11', 's13'], criticalAnchor: false },
        { questionId: 'sq_s12_words', primarySectionId: 's12', dimension: 'cause', question: '¿Con qué palabras exactas describen tus mejores clientes el problema que les resolviste?', whatItUnlocks: 'Permite redactar mensajes auténticos en el lenguaje real del comprador en lugar de textos genéricos.', avoidsAnsweredField: 'verbatim_buyer_language', unlocksSections: ['s12'], criticalAnchor: false },
        { questionId: 'sq_s12_reg', primarySectionId: 's12', dimension: 'consequence', question: '¿Existen normas sectoriales, permisos o límites de garantía que debamos respetar en toda comunicación pública?', whatItUnlocks: 'Evita borradores que incumplan regulación local o comprometan legalmente al negocio.', avoidsAnsweredField: 'regulatory_copy_bounds', unlocksSections: ['s12', 's07'], criticalAnchor: false },
        { questionId: 'sq_s13_obs', primarySectionId: 's13', dimension: 'priority', question: 'Si solo pudieras destrabar UN cuello de botella en 30 días, ¿cuál aliviaría más tu ingreso o tu carga operativa?', whatItUnlocks: 'Fija la prueba mínima de 30 días sobre la restricción con mayor impacto económico.', avoidsAnsweredField: 'answers.obstacle', unlocksSections: ['s13', 's01'], criticalAnchor: false },
        { questionId: 'sq_s13_cad', primarySectionId: 's13', dimension: 'capacity', question: '¿Puede el titular dedicar 15–30 minutos semanales a revisar conteos reales durante el piloto de 30 días?', whatItUnlocks: 'Confirma disciplina mínima de ejecución antes de planear hitos a 60 y 90 días.', avoidsAnsweredField: 'review_cadence_capacity', unlocksSections: ['s13'], criticalAnchor: false }
      ];

  // Combine contradiction questions + unanswered domain library (strictly filtering already-answered fields!)
  const allEligible = [...contradictionQuestions, ...baseLibrary].filter((q) => !isFieldAlreadyAnswered(sanitized, q.avoidsAnsweredField));
  return allEligible;
}

export function buildCommercialAlternatives(locale) {
  const isEn = locale === 'en';
  return [
    {
      alternativeId: 'explore_consultative_capability',
      label: isEn
        ? 'Explore our consultative capability without completing the Wizard'
        : 'Conocer nuestra capacidad consultiva sin completar el Wizard',
      description: isEn
        ? 'Review how 10xteam analyzes your sector, buyers, and commercial priorities without filling forms or answering mandatory questions (zero trial or automation activated).'
        : 'Conoce cómo analizamos tu sector, compradores y prioridades comerciales sin llenar formularios ni responder preguntas obligatorias (sin activar trial ni automatizaciones).',
      requiresCompletingQuestions: false,
      activatesTrialOrAutomation: false
    },
    {
      alternativeId: 'complete_wizard_personalized',
      label: isEn
        ? 'Complete the Wizard to receive your personalized diagnostic'
        : 'Completar el Wizard para obtener tu diagnóstico personalizado',
      description: isEn
        ? 'Optionally complete the 7 base groups or share 3–5 priority details progressively so recommendations adapt specifically to your commercial model (never mandatory).'
        : 'Completa opcionalmente los 7 grupos base o responde 3–5 datos prioritarios de forma progresiva para personalizar recomendaciones a tu modelo comercial (nunca obligatorio).',
      requiresCompletingQuestions: false,
      activatesTrialOrAutomation: false
    },
    {
      alternativeId: 'assisted_discovery_meeting',
      label: isEn
        ? 'Book a meeting where a 10xteam specialist captures the information for you'
        : 'Realizar una reunión donde un especialista de 10xteam capture la información por ti',
      description: isEn
        ? 'Speak directly with a 10xteam specialist who conducts the discovery conversation, resolves tensions, and structures your personalized diagnostic without forms (zero trial or automation activated).'
        : 'Conversa directamente con un especialista de 10xteam que realiza el levantamiento consultivo, aclara tensiones y captura la información por ti sin llenar formularios (sin activar trial ni automatizaciones).',
      requiresCompletingQuestions: false,
      activatesTrialOrAutomation: false
    }
  ];
}

function rankQuestionCandidates(candidates, bySection, classification) {
  const withheldSet = new Set(Object.keys(bySection).filter((id) => bySection[id].recommendationWithheld || bySection[id].outcome === SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS));
  const isInsufficientOrAmbig = classification.mode === 'insufficient_offer' || classification.mode === 'ambiguous_industry';

  return candidates
    .map((q) => {
      const unlockedWithheldCount = q.unlocksSections.filter((sid) => withheldSet.has(sid)).length;
      const isContra = q.dimension === 'contradiction_resolution';
      const isProfit = q.dimension === 'profitability';
      const isCap = q.dimension === 'capacity';
      const isAnchor = Boolean(q.criticalAnchor);

      // Deterministic ordinal impact rank (NOT a confidence percentage!)
      let impactWeight = 0;
      if (isContra) {
        impactWeight += 60;
        if (q.primarySectionId === 's02') impactWeight += 8; // Buyer-model conflict resolves downstream ICP/persona/copy/math first
      }
      if (isAnchor) impactWeight += 25;
      if (isProfit) impactWeight += 18;
      if (isCap) impactWeight += 10;
      if (isInsufficientOrAmbig && (q.questionId === 'sq_s01_line' || q.questionId === 'sq_s01_ind' || q.questionId === 'sq_s02_prof')) {
        impactWeight += 22;
      }
      impactWeight += unlockedWithheldCount * 5;

      const reasonParts = [];
      if (isContra) reasonParts.push('blocking_contradiction');
      if (isAnchor) reasonParts.push('missing_critical_anchor');
      if (isProfit) reasonParts.push('profitability_leverage');
      if (unlockedWithheldCount >= 2) reasonParts.push(`unlocks_${unlockedWithheldCount}_pending_sections`);
      if (isCap) reasonParts.push('execution_capacity_guardrail');

      return { ...q, _weight: impactWeight, priorityReason: reasonParts.join(' + ') || 'progressive_refinement' };
    })
    .sort((a, b) => b._weight - a._weight);
}

/**
 * Selects AT MOST 3-5 initial visible priority questions across the entire diagnostic,
 * ensuring balanced coverage (contradiction/dependency + buyer/offer + profitability + ops/capacity)
 * while retaining every other unanswered question in the internal progressive library.
 */
function triageInitialVsDeferredQuestions(ranked, bySection, classification, locale) {
  const isEn = locale === 'en';
  const withheldIds = Object.keys(bySection).filter((id) => bySection[id].recommendationWithheld);
  const pendingIds = Object.keys(bySection).filter((id) => bySection[id].recommendationWithheld || bySection[id].outcome === SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS);

  // Target count:
  // - Severely withheld / ambiguous / uncataloged / insufficient / contradictory -> 4-5 highest-impact initial questions
  // - Minimal Level 1 curated with 2-3 pending sections -> 3 initial questions
  // - Full Level 2 curated (only s08 illustrative cohort pending) -> 1-2 optional cohort questions (0-2)
  let targetCap;
  if (withheldIds.length >= 6) targetCap = 4;
  else if (withheldIds.length >= 2) targetCap = 3;
  else if (pendingIds.length >= 1) targetCap = 2;
  else targetCap = 0;
  targetCap = Math.min(targetCap, MAX_INITIAL_VISIBLE_QUESTIONS);

  // Only prioritize questions that actually unlock at least one pending/withheld section (or s08)
  const pendingSet = new Set(pendingIds);
  const relevantNow = ranked.filter((q) => pendingSet.has(q.primarySectionId) || q.unlocksSections.some((sid) => pendingSet.has(sid)));

  const selected = [];
  const usedIds = new Set();
  const sectionPickedCount = {};

  // Pass 1: maximize cross-pillar breadth (strictly max 1 per primarySectionId first so buyer,
  // channels, automation, profitability, and unit-economics pillars never crowd each other out)
  for (const q of relevantNow) {
    if (selected.length >= targetCap) break;
    if (usedIds.has(q.questionId)) continue;
    const secCount = sectionPickedCount[q.primarySectionId] || 0;
    if (secCount >= 1) continue;
    selected.push(q);
    usedIds.add(q.questionId);
    sectionPickedCount[q.primarySectionId] = secCount + 1;
  }

  // Pass 2: if still under targetCap, fill with highest-impact remaining relevant questions (max 2/section)
  for (const q of relevantNow) {
    if (selected.length >= targetCap) break;
    if (usedIds.has(q.questionId)) continue;
    const secCount = sectionPickedCount[q.primarySectionId] || 0;
    if (secCount >= 2) continue;
    selected.push(q);
    usedIds.add(q.questionId);
    sectionPickedCount[q.primarySectionId] = secCount + 1;
  }

  // Build final client-visible top 3-5 list (strictly formatted to schema)
  const initialPriorityQuestions = selected.map((q, idx) => ({
    priorityRank: idx + 1,
    questionId: q.questionId,
    primarySectionId: q.primarySectionId,
    dimension: q.dimension,
    question: q.question,
    whatItUnlocks: q.whatItUnlocks,
    unlocksSections: q.unlocksSections,
    priorityReason: q.priorityReason,
    avoidsAnsweredField: q.avoidsAnsweredField
  }));

  // All remaining unanswered questions stay in the internal progressive library (`clientVisible: false`)
  const deferredQuestions = ranked
    .filter((q) => !usedIds.has(q.questionId))
    .map((q, idx) => ({
      libraryRank: idx + 1,
      questionId: q.questionId,
      primarySectionId: q.primarySectionId,
      dimension: q.dimension,
      question: q.question,
      whatItUnlocks: q.whatItUnlocks,
      unlocksSections: q.unlocksSections,
      unlockStage: 'progressive_after_initial_3_to_5',
      avoidsAnsweredField: q.avoidsAnsweredField
    }));

  // Attach initial questions ONCE to their single primary owning section;
  // all other withheld sections point cleanly to the initial priority question IDs that unlock them!
  const byPrimarySec = {};
  for (const q of initialPriorityQuestions) {
    if (!byPrimarySec[q.primarySectionId]) byPrimarySec[q.primarySectionId] = [];
    byPrimarySec[q.primarySectionId].push({
      questionId: q.questionId,
      dimension: q.dimension,
      question: q.question,
      whatItUnlocks: q.whatItUnlocks,
      avoidsAnsweredField: q.avoidsAnsweredField
    });
  }

  for (const secId of Object.keys(bySection)) {
    const sec = bySection[secId];
    sec.strategicQuestions = (byPrimarySec[secId] || []).slice(0, 3);
    if (sec.recommendationWithheld || sec.outcome === SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS) {
      const unlockingInitialIds = initialPriorityQuestions
        .filter((q) => q.primarySectionId === secId || q.unlocksSections.includes(secId))
        .map((q) => q.questionId);
      sec.deferredByPriorityQuestions = unlockingInitialIds.length
        ? unlockingInitialIds
        : initialPriorityQuestions.slice(0, 2).map((q) => q.questionId);

      // Update withheld rationale cleanly when questions are deferred to avoid form fatigue
      if (sec.recommendationWithheld && sec.strategicQuestions.length === 0 && sec.deferredByPriorityQuestions.length > 0) {
        const refs = sec.deferredByPriorityQuestions
          .map((qid) => {
            const found = initialPriorityQuestions.find((x) => x.questionId === qid);
            return found ? `#${found.priorityRank}` : qid;
          })
          .join(', ');
        sec.rationale = isEn
          ? `Recommendation withheld for credibility without adding extra questions now: answering initial priority question(s) ${refs} unlocks this section progressively.`
          : `Recomendación retenida por credibilidad sin agregarte más preguntas ahora: responder las preguntas iniciales prioritarias (${refs}) desbloqueará esta sección progresivamente.`;
      }
    } else {
      sec.deferredByPriorityQuestions = [];
    }
  }

  const questionGovernance = {
    maxInitialVisibleQuestions: MAX_INITIAL_VISIBLE_QUESTIONS,
    initialVisibleQuestionsCount: initialPriorityQuestions.length,
    totalLibraryQuestionsCount: ranked.length,
    deferredLibraryCount: deferredQuestions.length,
    progressiveUnlockEnabled: true,
    questionsAreMandatory: false,
    demonstrationPurposeNote: isEn
      ? 'These 3–5 strategic questions are optional—they demonstrate how a senior consultant would diagnose your business. They never add a mandatory step; you may explore our capability without completing the Wizard, complete the Wizard for a personalized diagnostic, or book a meeting where we capture the details for you.'
      : 'Estas 3–5 preguntas estratégicas no son obligatorias: demuestran cómo analizaríamos tu negocio. Nunca añaden una etapa obligatoria; puedes conocer nuestra capacidad consultiva sin completar el Wizard, completar el Wizard para un diagnóstico personalizado o realizar una reunión donde nosotros capturemos la información.',
    prioritizationCriteria: ['dependencies', 'missing_critical_info', 'profitability', 'sections_unlocked'],
    internalQuestionLibrary: {
      clientVisible: false,
      deferredQuestions
    }
  };

  return { initialPriorityQuestions, questionGovernance };
}

/**
 * Progressive unlock helper: once the user answers one or more initial priority questions,
 * surfaces the next 1-3 most pertinent deferred questions from the internal library (never > 5 total).
 */
export function unlockProgressiveQuestions(output, answeredQuestionIds = [], maxNext = 3) {
  const answeredSet = new Set(answeredQuestionIds);
  const lib = output.diagnosticSufficiency?.questionGovernance?.internalQuestionLibrary?.deferredQuestions || [];
  const stillPendingSections = new Set(
    output.sections.filter((s) => s.evidenceSufficiency?.recommendationWithheld || s.evidenceSufficiency?.outcome === SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS).map((s) => s.id)
  );
  const nextBatch = lib
    .filter((q) => !answeredSet.has(q.questionId))
    .filter((q) => stillPendingSections.size === 0 || stillPendingSections.has(q.primarySectionId) || q.unlocksSections.some((sid) => stillPendingSections.has(sid)))
    .slice(0, Math.min(maxNext, MAX_INITIAL_VISIBLE_QUESTIONS));

  return {
    unlockedCount: nextBatch.length,
    remainingInLibrary: Math.max(0, lib.filter((q) => !answeredSet.has(q.questionId)).length - nextBatch.length),
    nextQuestions: nextBatch
  };
}

/**
 * Computes deterministic per-section and diagnostic-level evidence sufficiency + 3-5 priority question triage.
 */
export function evaluateEvidenceSufficiency(sanitized, classification, levelInfo, contradictions, appliedEnrichments = []) {
  const locale = sanitized.locale;
  const isEn = locale === 'en';
  const a = sanitized.answers;

  const contraCodes = new Set(contradictions.map((c) => c.code));
  const hasBuyerContradiction = contraCodes.has('profile_b2c_vs_b2b_description') || contraCodes.has('profile_b2b_vs_b2c_description') || contraCodes.has('mixed_goal_non_mixed_profile');
  const hasOpsContradiction = contraCodes.has('channels_none_vs_followup') || contraCodes.has('channels_none_vs_retention') || contraCodes.has('automated_handling_vs_followup') || contraCodes.has('automated_handling_vs_zero_channels');

  const isInsufficient = classification.mode === 'insufficient_offer';
  const isAmbiguous = classification.mode === 'ambiguous_industry';
  const isUncataloged = classification.mode === 'uncataloged_archetype';
  const isCurated = classification.mode === 'curated_card';
  const isLevel2 = levelInfo.currentLevelShort === 'level_2';
  const opsUndeclared = a.handling === 'unknown' && (a.channels === null || a.channels.length === 0);
  const enrichedQIds = new Set(appliedEnrichments.map((x) => x.questionId));

  const secIds = Array.from({ length: 14 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`);
  const bySection = {};

  for (const id of secIds) {
    let outcome;
    let withheld = false;
    let rationale;
    let basis = { evidence: 'declared_plus_sector', sufficiency: 'adequate', coherence: 'coherent', relevance: 'high' };

    if (id === 's14') {
      if (isInsufficient || (hasBuyerContradiction && hasOpsContradiction)) {
        outcome = SUFFICIENCY_OUTCOMES.HUMAN_ESCALATION;
        withheld = false;
        rationale = isEn
          ? 'Real setup gates remain transparent; before preparing an account, choose progressive completion or a brief specialist call.'
          : 'Las condiciones reales de preparación son transparentes; antes de preparar cuenta elige completado progresivo o llamada con especialista.';
        basis = { evidence: 'policy_facts', sufficiency: 'escalation_recommended', coherence: contradictions.length ? 'contradictions_pending' : 'coherent', relevance: 'high' };
      } else {
        outcome = SUFFICIENCY_OUTCOMES.SUPPORTED;
        withheld = false;
        rationale = isEn
          ? 'Grounded in real commercial setup conditions and the 5 mandatory pre-trial gates.'
          : 'Sustentado en condiciones reales de preparación y las 5 compuertas previas al trial.';
        basis = { evidence: 'policy_facts', sufficiency: 'sufficient', coherence: 'coherent', relevance: 'high' };
      }
      bySection[id] = { outcome, recommendationWithheld: withheld, rationale, basis, strategicQuestions: [], deferredByPriorityQuestions: [] };
      continue;
    }

    const buyerBlocked = hasBuyerContradiction && ['s02', 's03', 's08', 's12'].includes(id);
    const opsBlocked = hasOpsContradiction && ['s05', 's06', 's09', 's10'].includes(id);
    const execBlocked = hasBuyerContradiction && hasOpsContradiction && ['s01', 's07', 's11', 's13'].includes(id);

    if (buyerBlocked || opsBlocked || execBlocked) {
      outcome = SUFFICIENCY_OUTCOMES.CONTRADICTION;
      withheld = true;
      rationale = isEn
        ? 'Recommendation intentionally withheld: declared answers contain a commercial-model contradiction affecting this section; clarify first to avoid incompatible advice.'
        : 'Recomendación retenida intencionalmente: existen respuestas contradictorias que afectan esta sección; conviene aclarar primero para no emitir consejos incompatibles con tu modelo.';
      basis = { evidence: 'conflicting_inputs', sufficiency: 'blocked_by_contradiction', coherence: 'contradiction_detected', relevance: 'high' };
      bySection[id] = { outcome, recommendationWithheld: withheld, rationale, basis, strategicQuestions: [], deferredByPriorityQuestions: [] };
      continue;
    }

    if (isInsufficient) {
      outcome = id === 's01' ? SUFFICIENCY_OUTCOMES.HUMAN_ESCALATION : SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS;
      withheld = true;
      rationale = id === 's01'
        ? (isEn
            ? 'Offer description is too general for automated strategy. Rather than fabricate generic advice, start with the 3–4 highest-impact questions below or request a brief specialist call.'
            : 'La descripción de oferta es demasiado general para emitir estrategia automatizada confiable. En vez de rellenar consejos genéricos, responde primero las 3–4 preguntas de mayor impacto o solicita una llamada con un especialista.')
        : (isEn
            ? 'Analysis structure preserved without forced claims; this section unlocks progressively once the initial priority questions are answered.'
            : 'Estructura de análisis conservada sin rellenar afirmaciones forzadas; esta sección se desbloquea progresivamente al contestar las preguntas iniciales prioritarias.');
      basis = { evidence: 'insufficient_offer_text', sufficiency: id === 's01' ? 'insufficient_for_automated_advice' : 'insufficient_questions_only', coherence: 'coherent', relevance: 'pending_offer_clarity' };
      bySection[id] = { outcome, recommendationWithheld: withheld, rationale, basis, strategicQuestions: [], deferredByPriorityQuestions: [] };
      continue;
    }

    if (isAmbiguous) {
      if (['s01', 's02', 's03', 's04', 's07', 's08', 's10', 's11', 's12'].includes(id)) {
        outcome = SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS;
        withheld = true;
        rationale = id === 's08'
          ? (isEn ? 'Economic simulation requires isolating ONE commercial line first so distinct margins and tickets are never mixed.' : 'La simulación económica requiere aislar primero UNA sola línea comercial para nunca mezclar tickets ni márgenes distintos.')
          : (isEn ? 'Your declared offer spans multiple verticals; answering the initial priority questions isolates your anchor line before prescribing vertical tactics.' : 'Tu oferta declarada cruza varios giros; responder las preguntas iniciales prioritarias aísla tu línea ancla antes de emitir recomendaciones sectoriales.');
        basis = { evidence: 'ambiguous_multi_vertical_offer', sufficiency: 'ambiguous_questions_required', coherence: 'coherent', relevance: 'clarification_needed' };
      } else if (opsUndeclared) {
        outcome = SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS;
        withheld = true;
        rationale = isEn
          ? 'Current channels and handling are still undeclared on an ambiguous offer; clarify priority context first.'
          : 'Canales y atención actual siguen sin declararse en una oferta ambigua; aclara primero el contexto prioritario.';
        basis = { evidence: 'missing_ops_and_vertical', sufficiency: 'insufficient_questions_only', coherence: 'coherent', relevance: 'pending_clarification' };
      } else {
        outcome = SUFFICIENCY_OUTCOMES.SECTOR_HYPOTHESIS;
        withheld = false;
        rationale = isEn
          ? 'Provisional operational discipline grounded in your declared handling and channels, explicitly bounded until primary commercial line is confirmed.'
          : 'Hipótesis operativa acotada basada en tus canales y atención declarados, sujeta a confirmar tu línea comercial principal.';
        basis = { evidence: 'declared_ops_only', sufficiency: 'partial_operational_hypothesis', coherence: 'coherent', relevance: 'moderate_pending_vertical' };
      }
      bySection[id] = { outcome, recommendationWithheld: withheld, rationale, basis, strategicQuestions: [], deferredByPriorityQuestions: [] };
      continue;
    }

    if (isUncataloged) {
      const safeArchetypeSections = isLevel2 ? ['s01', 's02', 's05', 's06', 's10', 's11', 's13'] : ['s01', 's06', 's11', 's13'];
      if (safeArchetypeSections.includes(id)) {
        outcome = SUFFICIENCY_OUTCOMES.SECTOR_HYPOTHESIS;
        withheld = false;
        rationale = isEn
          ? 'Subsector not yet cataloged: offer-anchored operating hypotheses with zero fabricated sector sources.'
          : 'Subsector aún no catalogado: hipótesis operativas ancladas directamente a tu oferta con cero fuentes sectoriales simuladas.';
        basis = { evidence: 'declared_offer_no_sector_card', sufficiency: 'provisional_archetype_hypothesis', coherence: 'coherent', relevance: 'anchored_to_offer' };
      } else {
        outcome = SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS;
        withheld = true;
        rationale = isEn
          ? 'Credibility guardrail for uncataloged vertical: rather than fabricating buyer psychology or copy without a sector card, answer the top initial priority questions first.'
          : 'Candado de credibilidad en subsector no catalogado: en lugar de inventar psicología del comprador o guiones sin ficha sectorial, priorizamos pocas preguntas clave primero.';
        basis = { evidence: 'no_curated_sector_card', sufficiency: 'questions_preferred_over_guesswork', coherence: 'coherent', relevance: 'high' };
      }
      bySection[id] = { outcome, recommendationWithheld: withheld, rationale, basis, strategicQuestions: [], deferredByPriorityQuestions: [] };
      continue;
    }

    if (isCurated) {
      if (id === 's08') {
        outcome = SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS;
        withheld = false;
        rationale = isEn
          ? 'Deterministic editable calculator runs on illustrative inputs until you enter one real isolated monthly cohort and billing currency.'
          : 'Calculadora determinista editable sobre datos ilustrativos hasta ingresar una cohorte mensual real aislada y tu moneda.';
        basis = { evidence: 'illustrative_math_inputs', sufficiency: 'editable_pending_real_cohort', coherence: 'coherent', relevance: 'high' };
      } else if (!isLevel2 && opsUndeclared && (id === 's05' || id === 's09')) {
        outcome = SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS;
        withheld = true;
        rationale = isEn
          ? 'Current handling and active channels were not declared yet: answer the prioritized operating questions before prescribing internal habits or tools.'
          : 'Aún no declaraste cómo atiendes hoy ni tus canales activos: responde las preguntas operativas prioritarias antes de recetar hábitos o herramientas internas.';
        basis = { evidence: 'sector_card_without_internal_ops', sufficiency: 'questions_needed_for_internal_ops', coherence: 'coherent', relevance: 'high' };
      } else if (isLevel2 && (['s01', 's02', 's05', 's06', 's10', 's11', 's13'].includes(id) || enrichedQIds.has(`q${Number(id.slice(1))}`))) {
        outcome = SUFFICIENCY_OUTCOMES.SUPPORTED;
        withheld = false;
        rationale = isEn
          ? 'Supported by your declared business profile, active channels, operating bottleneck, and verified sector card.'
          : 'Sustentado en tu perfil comercial declarado, canales activos, freno operativo y ficha sectorial verificada.';
        basis = { evidence: 'declared_business_plus_curated_sector', sufficiency: 'sufficient', coherence: 'coherent', relevance: 'high' };
      } else {
        outcome = SUFFICIENCY_OUTCOMES.SECTOR_HYPOTHESIS;
        withheld = false;
        rationale = isEn
          ? 'Grounded in verified vertical intelligence; confirm these sector hypotheses against your real conversations.'
          : 'Basado en inteligencia sectorial verificada; confirmar estas hipótesis del giro frente a tus conversaciones reales.';
        basis = { evidence: isLevel2 ? 'declared_plus_sector_hypothesis' : 'offer_plus_curated_sector_card', sufficiency: 'sector_hypothesis_ready', coherence: 'coherent', relevance: 'high' };
      }
      bySection[id] = { outcome, recommendationWithheld: withheld, rationale, basis, strategicQuestions: [], deferredByPriorityQuestions: [] };
    }
  }

  // Build full internal library & select ONLY the 3-5 highest-impact initial visible questions!
  const eligibleLibrary = buildFullQuestionLibrary(sanitized, contradictions, locale);
  const rankedLibrary = rankQuestionCandidates(eligibleLibrary, bySection, classification);
  const { initialPriorityQuestions, questionGovernance } = triageInitialVsDeferredQuestions(rankedLibrary, bySection, classification, locale);

  const counts = {
    [SUFFICIENCY_OUTCOMES.SUPPORTED]: 0,
    [SUFFICIENCY_OUTCOMES.SECTOR_HYPOTHESIS]: 0,
    [SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS]: 0,
    [SUFFICIENCY_OUTCOMES.CONTRADICTION]: 0,
    [SUFFICIENCY_OUTCOMES.HUMAN_ESCALATION]: 0
  };
  let withheldCount = 0;
  for (const id of secIds) {
    counts[bySection[id].outcome] += 1;
    if (bySection[id].recommendationWithheld) withheldCount += 1;
  }

  const hasRecommendations = counts[SUFFICIENCY_OUTCOMES.SUPPORTED] + counts[SUFFICIENCY_OUTCOMES.SECTOR_HYPOTHESIS] > 0;
  const hasQuestionsOrClarifications = counts[SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS] + counts[SUFFICIENCY_OUTCOMES.CONTRADICTION] > 0;
  const hybridDiagnostic = hasRecommendations && hasQuestionsOrClarifications;

  let diagnosticOutcome;
  if (isInsufficient || (hasBuyerContradiction && hasOpsContradiction)) {
    diagnosticOutcome = SUFFICIENCY_OUTCOMES.HUMAN_ESCALATION;
  } else if (counts[SUFFICIENCY_OUTCOMES.CONTRADICTION] > 0) {
    diagnosticOutcome = SUFFICIENCY_OUTCOMES.CONTRADICTION;
  } else if (isAmbiguous || withheldCount >= 7) {
    diagnosticOutcome = SUFFICIENCY_OUTCOMES.STRATEGIC_QUESTIONS;
  } else if (counts[SUFFICIENCY_OUTCOMES.SUPPORTED] >= 6) {
    diagnosticOutcome = SUFFICIENCY_OUTCOMES.SUPPORTED;
  } else {
    diagnosticOutcome = SUFFICIENCY_OUTCOMES.SECTOR_HYPOTHESIS;
  }

  const diagnosticSufficiency = {
    outcome: diagnosticOutcome,
    hybridDiagnostic,
    sectionOutcomeCounts: counts,
    withheldSectionsCount: withheldCount,
    credibilityPrincipleNote: isEn
      ? 'Credibility takes absolute priority over completeness: recommendations are withheld whenever evidence is insufficient, ambiguous, or contradictory, and only the 3–5 highest-impact questions surface first—never generic filler or invented confidence percentages.'
      : 'La credibilidad tiene prioridad absoluta sobre la completitud: las recomendaciones se retienen cuando falta evidencia o hay contradicciones, priorizando solo las 3–5 preguntas de mayor impacto al inicio —jamás relleno genérico ni porcentajes de confianza inventados.',
    decisionBasis: {
      evidenceStatus: isInsufficient ? 'insufficient_offer' : isAmbiguous ? 'ambiguous_multi_vertical' : isUncataloged ? 'declared_offer_uncataloged' : isLevel2 ? 'declared_and_curated_sector' : 'minimal_offer_curated_sector',
      sufficiencyStatus: withheldCount === 0 ? 'sufficient_across_sections' : withheldCount >= 7 ? 'limited_high_withholding' : 'partial_hybrid_sufficiency',
      coherenceStatus: contradictions.length > 0 ? `contradictions_found_${contradictions.length}` : 'internally_coherent',
      relevanceStatus: isInsufficient || isAmbiguous ? 'pending_commercial_focus' : 'verified_business_model_fit',
      inventedConfidencePctUsed: false
    },
    initialPriorityQuestions,
    questionGovernance,
    commercialAlternatives: buildCommercialAlternatives(locale)
  };

  return { diagnosticSufficiency, sectionSufficiencyById: bySection };
}
