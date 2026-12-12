/**
 * P1.1 Compositional 14-Section Synthesizer (`dv-output/1.1`).
 *
 * Dynamically composes all 14 non-overlapping consulting sections (ES & EN) from:
 *  - Compact vertical knowledge cards (`sector-cards-v1.1.0.json`)
 *  - Commercial-model modifiers (B2B / B2C / Mixed / Freelancer / Mixed Automotive Fleet)
 *  - Progressive intelligence levels (Level 1 minimal vs Level 2 personalized declared vs Insufficient Offer Orientation)
 *  - Offer-anchored uncataloged archetypes (zero simulated sector sources!)
 *
 * Also serves as the high-value deterministic fallback ($0 AI cost) ensuring even without an LLM
 * the user experiences senior-consultant sector intelligence rather than a generic template.
 */

function fillBiz(text, biz) {
  return String(text || '').replace(/\{BIZ\}/g, biz);
}

function buildToneVariants(v, biz, locale) {
  const isEn = locale === 'en';
  const email = fillBiz(v.emailBody, biz);
  const social = fillBiz(v.socialBody, biz);
  const wa1 = fillBiz(v.waFollowDefault, biz);
  const waFormal = fillBiz(v.waFollowFormal, biz);
  const objAns = fillBiz(v.primaryObjAnswer, biz);

  if (isEn) {
    return {
      base: [wa1, email, social, objAns],
      direct: [
        `Thanks for messaging ${biz}. ${wa1.split('. ').slice(0, 2).join('. ')}. Reply with your key detail to lock next steps today.`,
        `Hello,\n\nQuick summary from ${biz}: ${email.split('\n\n')[1] || email}\n\nReply with your priority need and we will confirm exact scope.`,
        `${social.split('\n').slice(0, 4).join('\n')}\n\nDM ${biz} for the checklist.`,
        `${objAns.split('. ').slice(0, 2).join('. ')}.`
      ],
      warm: [
        `Hi there! Great to hear from you at ${biz}. ${wa1}`,
        `Hi,\n\nGlad you connected with ${biz}. ${email.replace(/^Hello,\n\n/, '')}`,
        `Quick practical tip from ${biz}: ${social}`,
        `Completely fair question—${objAns.charAt(0).toLowerCase()}${objAns.slice(1)}`
      ],
      formal: [
        waFormal,
        `Hello,\n\nThank you for your inquiry with ${biz}. ${email.replace(/^Hello,\n\n/, '')}`,
        `Operational guidance from ${biz}:\n${social}`,
        `Your concern is well placed. ${objAns}`
      ]
    };
  }

  return {
    base: [wa1, email, social, objAns],
    direct: [
      `Gracias por escribir a ${biz}. ${wa1.split('. ').slice(0, 2).join('. ')}. Compártenos ese dato y confirmamos siguiente paso hoy.`,
      `Hola,\n\nResumen directo de ${biz}: ${email.split('\n\n')[1] || email}\n\nRespóndenos con tu prioridad para confirmar alcance.`,
      `${social.split('\n').slice(0, 4).join('\n')}\n\nEscríbenos a ${biz} para recibir la guía.`,
      `${objAns.split('. ').slice(0, 2).join('. ')}.`
    ],
    warm: [
      `¡Hola! Qué gusto saludarte en ${biz}. ${wa1}`,
      `Hola,\n\nQué bueno que nos escribiste a ${biz}. ${email.replace(/^Hola,\n\n/, '')}`,
      `Un consejo práctico desde ${biz}: ${social}`,
      `Totalmente comprensible tu duda: ${objAns.charAt(0).toLowerCase()}${objAns.slice(1)}`
    ],
    formal: [
      waFormal,
      `Estimado(a),\n\nAgradecemos su contacto con ${biz}. ${email.replace(/^Hola,\n\n/, '')}`,
      `Criterio práctico de ${biz}:\n${social}`,
      `Su inquietud es completamente válida. ${objAns}`
    ]
  };
}

function resolveInitialFocusIdx(sanitized, priorities) {
  const a = sanitized.answers;
  if (a.buyer.profile === 'Mixed' || a.obstacle === 'mixed_journey') return 0;
  if (a.goal === 'retention' || a.obstacle === 'followup') {
    const idx = priorities.findIndex((p) => /(recordatorio|retenci|preventiv|posventa|seguimiento|recompra|retention|reminder|follow|reorder|renewal|phase 2)/i.test(`${p.title} ${p.rationale}`));
    return idx >= 0 ? idx : 0;
  }
  if (a.goal === 'leads' || a.obstacle === 'demand') {
    const idx = priorities.findIndex((p) => /(prospect|alianz|referid|demanda|visibilidad|outreach|partner|referral|pipeline)/i.test(`${p.title} ${p.rationale}`));
    return idx >= 0 ? idx : 0;
  }
  return 0;
}

function buildCuratedBlueprint(sanitized, classification, levelInfo) {
  const isEn = sanitized.locale === 'en';
  const biz = sanitized.businessName;
  const a = sanitized.answers;
  const card = classification.card;
  const dv = card.domainVoice[sanitized.locale];
  const isLevel1 = levelInfo.currentLevelShort === 'level_1';
  const isInferred = classification.classificationProvenance === 'inferred_from_offer_hypothesis';
  const isMixed = a.buyer.profile === 'Mixed' || Boolean(card.segments) || classification.isMixedAutomotiveFleet;

  // Clone priorities so model modifiers never mutate the loaded JSON card
  const priorities = dv.priorities.map((p) => ({ ...p }));

  // Apply Mixed Automotive Fleet commercial-model modifier (same industry, genuinely different business model!)
  if (classification.isMixedAutomotiveFleet) {
    if (isEn) {
      priorities[0] = {
        id: 'prio-01',
        title: 'Separate individual retail shoppers (B2C) from corporate fleet buyers (B2B) on touch one',
        rationale: 'Mixed-dealership commercial hypothesis: routing retail test-drive leads separately from multi-unit corporate fleet RFPs stops B2B accounts from receiving casual retail scripts and isolates unit economics.',
        action: 'Place one opening routing check (“Personal vehicle or corporate fleet 3+ units?”) feeding separate pipelines, advisors, and total-cost fleet proposal templates.',
        deliverable: 'Dual-track retail/fleet router + corporate fleet total-cost proposal sheet',
        indicator: 'Share of retail and fleet inquiries routed accurately on touch one',
        weekTitle: 'Retail B2C vs Corporate Fleet B2B routing',
        beforeManual: 'Showroom floor handles individual test drives and 10-van corporate RFPs in the same queue with mixed metrics.',
        afterProposed: 'Immediate split: punctual 30-minute test drive for B2C; structured duty-cycle & lease/fleet brief for B2B.',
        keepHuman: 'Fleet contract negotiation, financing/leasing terms, and physical appraisals remain strictly human.'
      };
      priorities[2] = {
        id: 'prio-03',
        title: 'Build priority fleet service-bay retention and scheduled multi-unit replacement cycles',
        rationale: 'Fleet profitability hypothesis: corporate buyers value minimizing vehicle downtime above tiny sticker discounts; priority maintenance slots secure recurring bay revenue and next-cycle replacements.',
        action: 'Tie every delivered fleet contract to scheduled preventive bay windows and semi-annual account reviews with Operations/Procurement.',
        deliverable: 'Corporate fleet priority maintenance calendar & renewal review',
        indicator: 'Fleet service-bay retention rate and repeat fleet orders (isolated B2B cohort)',
        weekTitle: 'Fleet priority bay maintenance & replacement cycle',
        beforeManual: 'Fleet accounts scatter across independent workshops after vehicle handover.',
        afterProposed: 'Proactive preventive service schedule per delivered fleet protecting uptime and renewal.',
        keepHuman: 'Fleet service-bay agreements and trade-in replacement pricing stay with fleet managers.'
      };
    } else {
      priorities[0] = {
        id: 'prio-01',
        title: 'Separar desde el primer contacto compradores particulares (B2C) de flotillas corporativas (B2B)',
        rationale: 'Hipótesis de modelo Mixto automotriz: enrutar particulares hacia prueba de manejo y empresas de 3+ unidades hacia propuestas de costo total evita guiones inadecuados y protege el cálculo económico por cohorte.',
        action: 'Instalar una pregunta inicial de enrutamiento («¿Buscas vehículo particular o flotilla empresarial?») conectada a dos pipelines, responsables y cotizadores independientes.',
        deliverable: 'Enrutador Retail/Flotillas + propuesta comparativa de costo total para flotilla B2B',
        indicator: 'Porcentaje de leads particulares y corporativos enrutados correctamente al primer toque',
        weekTitle: 'Enrutamiento Retail B2C vs Flotillas B2B',
        beforeManual: 'Consultas de autos familiares y solicitudes corporativas de camionetas llegan al mismo piso y se miden en una sola hoja.',
        afterProposed: 'Separación inmediata: prueba de manejo de 30 min para B2C; levantamiento de uso, equipamiento y mantenimiento para B2B.',
        keepHuman: 'Negociación de flotillas, esquemas de arrendamiento y avalúos físicos siempre son humanos.'
      };
      priorities[2] = {
        id: 'prio-03',
        title: 'Amarrar retención de flotillas con taller prioritario y calendario de renovación por unidades',
        rationale: 'Hipótesis de rentabilidad B2B: a una empresa le cuesta más una camioneta parada días en taller que una pequeña diferencia de precio; el servicio preventivo prioritario asegura posventa y recompra de flotilla.',
        action: 'Vincular cada flotilla entregada a ventanas programadas de taller preventivo y revisiones semestrales de desgaste con Operaciones/Compras.',
        deliverable: 'Programa de taller prioritario para flotillas y seguimiento de renovación B2B',
        indicator: 'Retención de flotillas en taller y renovaciones corporativas (cohorte B2B aislada)',
        weekTitle: 'Taller prioritario de flotillas y renovaciones B2B',
        beforeManual: 'Tras entregar la flotilla, la empresa lleva sus unidades a talleres externos y vuelve a licitar de cero al renovar.',
        afterProposed: 'Calendario preventivo por kilometraje y revisión semestral de continuidad con Compras.',
        keepHuman: 'Convenios de servicio corporativo y cotizaciones de renovación los lidera el ejecutivo de flotillas.'
      };
    }
  }

  // Segment breakdown (for Mixed verticals)
  const rawSegments = classification.isMixedAutomotiveFleet
    ? card.mixedFleetExtension[sanitized.locale]
    : (card.segments ? card.segments[sanitized.locale] : null);

  const segmentBreakdown = isMixed && rawSegments
    ? {
        B2C: rawSegments.B2C,
        B2B: rawSegments.B2B
      }
    : null;

  // Contextual Level 1 vs Level 2 Lead & Thesis
  const channelsSummary = Array.isArray(a.channels)
    ? (a.channels.length ? a.channels.join(', ') : (isEn ? 'no active channels declared' : 'ningún canal activo declarado'))
    : (isEn ? 'channels not declared yet' : 'canales aún no declarados');

  const handlingLabel = a.handling === 'unknown'
    ? (isEn ? 'handling mode pending confirmation' : 'modo de atención por confirmar')
    : a.handling;

  const stripDot = (s) => String(s || '').replace(/\.+\s*$/, '');
  let lead;
  let thesis;
  if (isLevel1) {
    lead = isEn
      ? `${biz} shared minimal initial inputs${!sanitized.websiteUrl ? ' and no website' : ''}, yet your declared offer clearly points to ${dv.sectorNoun}${isInferred ? ' (inferred working hypothesis—confirm with you)' : ''}. Rather than handing you generic tips, this Level 1 diagnostic surfaces concrete sector hypotheses on buyers, recurring revenue, objections, and operational process so you can verify what fits your business.`
      : `${biz} compartió información inicial mínima${!sanitized.websiteUrl ? ' y sin sitio web' : ''}, pero tu oferta declarada apunta con claridad a ${dv.sectorNoun}${isInferred ? ' (hipótesis inferida desde tu oferta — por confirmar contigo)' : ''}. En lugar de consejos genéricos, este diagnóstico Nivel 1 pone sobre la mesa hipótesis consultivas concretas de tu sector sobre compradores, recurrencia, objeciones y operación para validar contigo.`;
    thesis = isEn
      ? `In ${dv.sectorNoun}, durable growth is built around ${dv.unitOfEconomics} rather than isolated campaigns. Even from minimal inputs, testing a focused 30-day pilot on your first priority unlocks higher clarity and margin before scaling spend.`
      : `En ${dv.sectorNoun}, el crecimiento rentable se construye ordenando ${dv.unitOfEconomics} y no mediante acciones dispersas. Incluso con datos iniciales mínimos, correr una prueba acotada de 30 días sobre la primera palanca destraba foco comercial antes de ampliar presupuesto.`;
  } else {
    lead = isEn
      ? `Built for ${biz} at Level 2 (personalized from your declared ${a.buyer.profile} profile, channels [${channelsSummary}], and ${handlingLabel} workflow), this diagnostic combines verified ${dv.sectorNoun} dynamics with your declared bottleneck (${a.obstacle}) and goal (${a.goal}) across 14 actionable sections.`
      : `Diseñado para ${biz} en Nivel 2 (personalizado con tu perfil ${a.buyer.profile}, canales declarados [${channelsSummary}] y atención «${handlingLabel}»), este diagnóstico cruza la dinámica real de ${dv.sectorNoun} con tu freno declarado (${a.obstacle}) y objetivo (${a.goal}) en 14 secciones accionables.`;
    thesis = isEn
      ? `With your current ${handlingLabel} flow and declared focus on ${a.goal}, ${biz} can lift performance per ${dv.unitOfEconomics} by sequencing «${stripDot(priorities[0].title)}» ahead of broader channel expansion.`
      : `Con tu atención actual (${handlingLabel}) y foco declarado en ${a.goal}, ${biz} puede elevar el rendimiento por ${dv.unitOfEconomics} resolviendo primero «${stripDot(priorities[0].title)}» antes de abrir más frentes.`;
  }

  // Hero headlines (3 distinct angles aligned to the 3 priorities)
  const heroHeadlines = priorities.map((p, idx) => {
    const words = p.title.split(' ');
    const splitAt = Math.max(3, Math.ceil(words.length / 2));
    return [words.slice(0, splitAt).join(' ') + ' ', words.slice(splitAt).join(' ') || (idx === 0 ? biz : dv.sectorNoun.slice(0, 36))];
  });

  const heroFlows = [
    [dv.journeyStages[0][0], dv.journeyStages[2][0], dv.journeyStages[4][0]],
    [dv.journeyStages[1][0], dv.journeyStages[3][0], dv.journeyStages[5][0]],
    [dv.journeyStages[2][0], dv.journeyStages[5][0], dv.journeyStages[6][0]]
  ];

  // 5-Layer ICP grounded in sector (structural decision criteria — distinct from S03 narrative dossier!)
  const icpLayers = [
    {
      index: 1,
      name: isEn ? 'Situational' : 'Situacional',
      subtitle: isEn ? 'What triggers the search' : 'Qué detona la búsqueda',
      text: `${dv.triggers[0]} ${dv.triggers[1]}`,
      chips: [dv.triggers[0].slice(0, 34), isLevel1 ? (isEn ? 'Sector hypothesis' : 'Hipótesis sectorial') : (isEn ? 'Tailored trigger' : 'Detonador ajustado')],
      provenanceTag: 'hypothesis'
    },
    {
      index: 2,
      name: isEn ? 'Descriptive' : 'Descriptiva',
      subtitle: isEn ? 'Decision authority & influencers' : 'Autoridad de decisión e influenciadores',
      text: `${isEn ? 'Declared buyer context' : 'Contexto declarado'}: ${a.buyer.description || a.buyer.profile}. ${isEn ? 'Internal/family influencer to map' : 'Influenciador a mapear'}: ${dv.buyers.influencer}`,
      chips: [a.buyer.profile === 'unknown' ? (isEn ? 'Profile TBD' : 'Perfil por confirmar') : a.buyer.profile, isEn ? 'Authority map' : 'Mapa de autoridad'],
      provenanceTag: a.buyer.description ? 'declared' : 'hypothesis'
    },
    {
      index: 3,
      name: isEn ? 'Psychographic' : 'Psicográfica',
      subtitle: isEn ? 'Decision criteria & risk lens' : 'Criterio de valor y percepción de riesgo',
      text: isEn
        ? `Evaluation centers on verifiable proof (${dv.proofBeliefs[0].asset.toLowerCase()}) and avoiding hidden operational surprises or unverified promises.`
        : `La evaluación gira en torno a pruebas comprobables (${dv.proofBeliefs[0].asset.toLowerCase()}) y evitar sorpresas operativas o promesas sin sustento.`,
      chips: [isEn ? 'Risk perception' : 'Percepción de riesgo', isEn ? 'Hypothesis to confirm' : 'Hipótesis a validar'],
      provenanceTag: 'hypothesis'
    },
    {
      index: 4,
      name: isEn ? 'Behavioral' : 'Conductual',
      subtitle: isEn ? 'How they research and compare' : 'Cómo investiga y compara',
      text: isEn
        ? `Declared inflow channels: ${channelsSummary}. Typical buying habit in this vertical: compares 2–3 providers before committing, prioritizing transparent written scope over vague quotes.`
        : `Canales de entrada declarados: ${channelsSummary}. Hábito típico de evaluación en este giro: compara 2–3 alternativas antes de decidir, priorizando alcance claro por escrito sobre cotizaciones vagas.`,
      chips: [isEn ? 'Channels & comparison' : 'Canales y evaluación', 'partial_validate'],
      provenanceTag: 'partial_validate'
    },
    {
      index: 5,
      name: isEn ? 'Economic' : 'Económica',
      subtitle: isEn ? 'Value unit and budget lens' : 'Unidad económica y criterio de pago',
      text: isEn
        ? `Economic value centers on ${dv.unitOfEconomics}. Real average ticket, payment terms, gross margin, and repeat interval remain pending confirmation before projecting numbers.`
        : `El valor económico se concentra en ${dv.unitOfEconomics}. El ticket promedio real, condiciones de pago, margen bruto y frecuencia de repetición quedan pendientes de confirmar contigo antes de proyectar cifras.`,
      chips: [isEn ? 'Unit economics hypothesis' : 'Hipótesis económica', isEn ? 'Real ticket TBD' : 'Ticket real TBD'],
      provenanceTag: 'hypothesis'
    }
  ];

  // Buyer personas (2 isolated personas when Mixed, 1 deep persona otherwise — zero duplicated sentences from S02!)
  const personas = (isMixed && segmentBreakdown)
    ? [
        {
          id: `per-${card.sectorId.slice(0, 8)}-b2c`,
          segmentKind: 'B2C',
          name: isEn ? `Individual buyer (B2C) — ${card.labels.en.split('—')[0].trim()}` : `Comprador particular (B2C) — ${card.labels.es.split('—')[0].trim()}`,
          role: isEn ? 'Individual / household consumer choosing for personal need' : 'Particular o familia decidiendo para uso personal',
          thought: `“${segmentBreakdown.B2C.keyObjections[0].replace(/[«»“”]/g, '')}”`,
          seek: dv.buyers.buyerSeek,
          worry: dv.buyers.buyerWorry,
          postpone: dv.buyers.buyerPostpone,
          trust: dv.buyers.buyerTrust,
          help: dv.buyers.buyerHelp,
          isHypothesis: true
        },
        {
          id: `per-${card.sectorId.slice(0, 8)}-b2b`,
          segmentKind: 'B2B',
          name: isEn ? `Corporate decision-maker (B2B) — ${card.labels.en.split('—')[0].trim()}` : `Decisor corporativo (B2B) — ${card.labels.es.split('—')[0].trim()}`,
          role: isEn ? 'Corporate manager accountable to Finance and Operations' : 'Responsable empresarial que rinde cuentas a Dirección y Finanzas',
          thought: `“${segmentBreakdown.B2B.keyObjections[0].replace(/[«»“”]/g, '')}”`,
          seek: isEn ? `Predictable turnaround, formal reporting, and clear SLA for ${segmentBreakdown.B2B.metricsIsolated.cohortUnit}.` : `Cumplimiento puntual, reportes claros y acuerdos formales para ${segmentBreakdown.B2B.metricsIsolated.cohortUnit}.`,
          worry: isEn ? 'Operational disruption, slow vendor execution, or lack of measurable evidence to justify renewal.' : 'Interrupciones operativas, retrasos del proveedor o falta de evidencia medible para justificar renovación.',
          postpone: isEn ? 'Delays when corporate inquiries get routed through casual retail scripts without clear SLAs or reports.' : 'Posterga cuando una solicitud empresarial recibe trato informal minorista sin tiempos ni reportes claros.',
          trust: isEn ? 'Dedicated B2B intake, clear written turnaround/reporting terms, and isolated corporate coordination.' : 'Atención corporativa separada, tiempos/reportes claros por escrito y coordinación dedicada.',
          help: isEn ? 'Route immediately to B2B coordination with a 1-page corporate scope and turnaround summary.' : 'Enrutar de inmediato a coordinación B2B con ficha corporativa de 1 página sobre alcance y tiempos.',
          isHypothesis: true
        }
      ]
    : [
        {
          id: `per-${card.sectorId.slice(0, 8)}-01`,
          segmentKind: 'single',
          name: isEn ? `Primary buyer — ${card.labels.en.split('—')[0].trim()}` : `Comprador principal — ${card.labels.es.split('—')[0].trim()}`,
          role: dv.buyers.primary,
          thought: dv.buyers.buyerThought,
          seek: dv.buyers.buyerSeek,
          worry: dv.buyers.buyerWorry,
          postpone: dv.buyers.buyerPostpone,
          trust: dv.buyers.buyerTrust,
          help: dv.buyers.buyerHelp,
          isHypothesis: true
        }
      ];

  // Week items (4 distinct operational moments: 3 from priorities + 1 capacity/governance moment)
  const weekItems = [
    ...priorities.map((p, i) => ({
      id: `wk-0${i + 1}`,
      title: p.weekTitle,
      beforeManual: p.beforeManual,
      afterProposed: p.afterProposed,
      status: 'proposed_inactive',
      keepHumanNote: p.keepHuman
    })),
    {
      id: 'wk-04',
      title: isEn ? 'Capacity guardrails & weekly evidence review' : 'Cuidado de capacidad y revisión semanal con evidencia',
      beforeManual: isEn
        ? 'Commercial improvements rely on gut feel while busy delivery weeks erase consistency.'
        : 'Las decisiones comerciales dependen de intuición y se pierden cuando se carga el trabajo operativo.',
      afterProposed: isEn
        ? `15-minute weekly scorecard checking ${dv.kpis[0].toLowerCase()} while respecting real bandwidth.`
        : `Revisión semanal de 15 minutos midiendo «${dv.kpis[0].toLowerCase()}» dentro de tu capacidad real.`,
      status: 'proposed_inactive',
      keepHumanNote: dv.capacityAndRegulatoryLimits.capacityWarning
    }
  ];

  // 7 Journey Scenes
  const scenes = dv.journeyStages.map((st, idx) => ({
    stepNum: idx + 1,
    shortTitle: st[0],
    status: isEn ? `Proposed · Stage ${idx + 1}` : `Propuesta · Etapa ${idx + 1}`,
    buyer: st[1],
    buyerQuote: st[2],
    systemProposed: st[3],
    teamVisibility: st[4]
  }));

  // 5 Concrete Deliverables mapped cleanly to the 3 priorities + 2 sector proof/recurrence assets (distinct wording, zero verbatim copy of s01 rationale!)
  const kitDeliverables = [
    { id: 'kit-01', title: priorities[0].deliverable, bottleneckSolved: isEn ? `Operationalizes Priority #1 into a concrete 30-day pilot piece tracked via: ${priorities[0].indicator}.` : `Convierte la Prioridad #1 en una pieza operable para piloto de 30 días, medida por: ${priorities[0].indicator}.`, alignedPriorityId: 'prio-01' },
    { id: 'kit-02', title: priorities[1].deliverable, bottleneckSolved: isEn ? `Supports Priority #2 with repeatable team execution measured via: ${priorities[1].indicator}.` : `Sostiene la Prioridad #2 con ejecución repetible para el equipo, medida por: ${priorities[1].indicator}.`, alignedPriorityId: 'prio-02' },
    { id: 'kit-03', title: priorities[2].deliverable, bottleneckSolved: isEn ? `Activates Priority #3 within realistic team capacity tracked via: ${priorities[2].indicator}.` : `Activa la Prioridad #3 dentro de tu capacidad operativa real, medida por: ${priorities[2].indicator}.`, alignedPriorityId: 'prio-03' },
    { id: 'kit-04', title: dv.proofBeliefs[0].asset, bottleneckSolved: isEn ? `Addresses initial buyer skepticism before quoting by demonstrating concrete process rigor.` : `Resuelve el escepticismo inicial antes de cotizar demostrando criterio verificable del proceso.`, alignedPriorityId: null },
    { id: 'kit-05', title: isEn ? `30-day sector scorecard (${dv.kpis[0]})` : `Tablero base de 30 días (${dv.kpis[0]})`, bottleneckSolved: isEn ? `Captures real baseline counts across your first 30 days to validate which sector hypotheses hold.` : `Registra conteos base reales durante 30 días para comprobar con evidencia qué hipótesis del sector se cumplen.`, alignedPriorityId: null }
  ];

  // Voice Studio (5 formats, 4 tones, zero author/theory names, zero {BIZ} leaks)
  const vs = dv.voiceSamples;
  const primaryObj = dv.objections[0];
  const voice = {
    incomingWa: fillBiz(vs.incomingWa, biz),
    emailSubj: fillBiz(vs.emailSubj, biz),
    socialHook: fillBiz(vs.socialHook, biz),
    objectionQuestion: primaryObj.question,
    objectionWhy: primaryObj.why,
    waFollow: {
      buyer: vs.waFollowBuyer,
      default: fillBiz(vs.waFollowDefault, biz),
      formal: fillBiz(vs.waFollowFormal, biz)
    },
    socialArtwork: {
      kicker: vs.socialArtworkKicker,
      headline: vs.socialArtworkHeadline,
      steps: vs.socialArtworkSteps,
      footer: `${biz} · ${isEn ? 'Sector guide' : 'Guía del sector'}`,
      disclaimer: isEn ? 'Illustrative graphic draft · Review before publishing' : 'Borrador gráfico ilustrativo · Revisar antes de publicar'
    },
    adScript: {
      title: isEn ? 'Short direct video / audio script (30s) · Editable draft' : 'Guion breve de mensaje o video (30 s) · Borrador revisable',
      beats: vs.adBeats.map((b) => ({ ...b, text: fillBiz(b.text, biz) }))
    },
    tones: buildToneVariants({ ...vs, primaryObjAnswer: primaryObj.answer }, biz, sanitized.locale)
  };

  return {
    focusToWeek: [0, 1, 2],
    focusToKit: [0, 1, 2],
    kitOptToFocus: [0, 1, 2],
    q1FocusMap: [0, 1, 2, 0],
    initialFocusIdx: resolveInitialFocusIdx(sanitized, priorities),
    heroHeadlines,
    heroFlows,
    lead,
    thesis,
    novelDiscoveries: dv.novelDiscoveries,
    sectorStrategicBlocks: {
      recurrenceLevers: dv.recurrenceLevers,
      prospectingSources: dv.prospectingSources,
      segmentationAxis: dv.segmentationAxis,
      regulatoryLimits: dv.capacityAndRegulatoryLimits.regulatory,
      capacityGuardrail: dv.capacityAndRegulatoryLimits.capacityWarning
    },
    priorities: priorities.map((p) => ({
      id: p.id,
      title: p.title,
      rationale: p.rationale,
      action: p.action,
      deliverable: p.deliverable,
      indicator: p.indicator
    })),
    icpLayers,
    antiIcpPolicy: isEn
      ? `Filter strictly by objective scope, service area, regulatory eligibility, and real delivery capacity in ${dv.sectorNoun}—never by sensitive personal traits.`
      : `Filtrar únicamente por alcance objetivo, zona de cobertura, viabilidad técnica/regulatoria y capacidad real en ${dv.sectorNoun}; jamás por atributos personales protegidos.`,
    highRiskSignals: dv.capacityAndRegulatoryLimits.regulatory,
    segmentBreakdown,
    personas,
    beliefs: dv.proofBeliefs.map((b, idx) => ({ id: `bel-0${idx + 1}`, ...b })),
    weekItems,
    scenes,
    handoffContrast: {
      avoidGeneric: fillBiz(dv.handoffAvoid, biz),
      proposedContextual: fillBiz(dv.handoffBetter, biz)
    },
    mechanism: fillBiz(dv.differentiator.statement, biz),
    lowRiskFirstStep: fillBiz(dv.differentiator.lowRiskFirstStep, biz),
    proofChecks: dv.differentiator.proofChecks,
    stackModules: dv.stackModules,
    readinessStages: dv.readinessAssets,
    kitDeliverables,
    voice,
    q1: {
      prompt: isEn ? 'Which priority would unlock the biggest improvement first?' : '¿Cuál de estas prioridades destraba primero mayor valor en tu operación?',
      options: [priorities[0].title.slice(0, 58), priorities[1].title.slice(0, 58), priorities[2].title.slice(0, 58), isEn ? 'Validate all three in 14 days' : 'Validar las tres en 14 días'],
      effects: [
        `${isEn ? 'Focuses roadmap and assets on' : 'Enfoca hoja de ruta y activos en'}: ${priorities[0].title}`,
        `${isEn ? 'Focuses roadmap and assets on' : 'Enfoca hoja de ruta y activos en'}: ${priorities[1].title}`,
        `${isEn ? 'Focuses roadmap and assets on' : 'Enfoca hoja de ruta y activos en'}: ${priorities[2].title}`,
        isEn ? 'Starts with a 30-day minimal test on Priority #1 before expanding.' : 'Arranca con prueba mínima de 30 días en Prioridad #1 antes de ampliar.'
      ]
    },
    kpiLongTerm: classification.isMixedAutomotiveFleet
      ? (isEn ? 'Isolated retail test-drive conversion (B2C) and recurring corporate fleet contracts & bay retention (B2B)' : 'Conversión aislada de pruebas particulares (B2C) y contratos corporativos con retención de flotillas en taller (B2B)')
      : dv.kpiLongTerm,
    verifiedSources: card.verifiedSources || [],
    localApplicabilityNote: card.localApplicabilityNote[sanitized.locale]
  };
}

/**
 * Offer-anchored synthesizer for genuinely uncataloged verticals (NOT in sector-cards-v1.1.0.json).
 * ZERO fabricated sector sources (`verifiedSources: []`), yet deeply anchored to the user's real trade/craft!
 */
function buildUncatalogedArchetypeBlueprint(sanitized, classification, levelInfo) {
  const isEn = sanitized.locale === 'en';
  const biz = sanitized.businessName;
  const offer = sanitized.answers.offer.description;
  const trimWords = (str, max) => {
    if (str.length <= max) return str;
    const cut = str.slice(0, max);
    const sp = cut.lastIndexOf(' ');
    return `${(sp > 18 ? cut.slice(0, sp) : cut).trim()}…`;
  };
  const offerShort = trimWords(offer, 54);
  const archId = classification.sectorId;
  const isCustomFab = archId === 'uncataloged_custom_fabrication';
  const isField = archId === 'uncataloged_field_service';
  const isLevel1 = levelInfo.currentLevelShort === 'level_1';

  const tradeLensEs = isCustomFab
    ? 'fabricación e instalación a medida por proyecto'
    : isField
      ? 'servicio técnico en sitio con potencial de mantenimiento recurrente'
      : 'servicio o producto especializado por confirmar';
  const tradeLensEn = isCustomFab
    ? 'custom project fabrication and installation'
    : isField
      ? 'on-site technical service with recurring maintenance potential'
      : 'specialized commercial offer pending subsector confirmation';

  if (isEn) {
    const p1Title = isCustomFab
      ? `Standardize technical site-scoping & material sample step for ${offerShort}`
      : isField
        ? `Separate urgent site calls from recurring preventive care for ${offerShort}`
        : `Build a 3-question scoping intake & tracked pipeline for ${offerShort}`;
    const p2Title = isCustomFab
      ? `Partner with specifiers (architects, designers, or installers) who influence ${offerShort}`
      : isField
        ? `Launch permissioned maintenance reminders & dormant-client win-back`
        : `Clarify verifiable scope, lead times, and first step in writing`;
    const p3Title = isCustomFab
      ? `Follow up methodically on sent project quotes across multi-week build schedules`
      : `Validate buyer profile, repeat cycle, and unit profitability across 10 real conversations`;

    const priorities = [
      { id: 'prio-01', title: p1Title, rationale: `Provisional ${tradeLensEn} hypothesis: because your subsector is not yet cataloged, anchoring upfront scoping on real project measurements, usage, and boundaries prevents underquoted jobs and speeds buyer confidence.`, action: `Collect 3 concrete technical parameters (dimensions/setup, desired outcome, timeline) before quoting ${offer.toLowerCase()} and log every inquiry with an owner.`, deliverable: `3-parameter project scoping sheet for ${offerShort}`, indicator: 'Share of inquiries scoped with complete technical specs before quoting' },
      { id: 'prio-02', title: p2Title, rationale: `Provisional growth hypothesis for ${tradeLensEn}: rather than guessing ad channels in an uncataloged niche, ${isCustomFab ? 'specifiers and finished-space photographs (with client permission) plus tangible material samples shorten trust cycles dramatically.' : 'structured check-ins with prior accounts and clear upfront scope drive profitable repeat demand.'}`, action: isCustomFab ? `Prepare a concise specifier kit (finish samples, mounting specs, realistic lead times) for 15 local architects, designers, or venue operators needing ${offer.toLowerCase()}.` : `Contact prior buyers with permission to check performance and invite feedback on repeat or referral needs.`, deliverable: isCustomFab ? 'Specifier & sample kit (finishes, specs, lead times)' : 'Written scope overview & permissioned check-in list', indicator: isCustomFab ? 'Qualified project introductions from specifiers per quarter' : 'Prior buyers re-engaged or inquiries advancing to quote' },
      { id: 'prio-03', title: p3Title, rationale: `Provisional conversion hypothesis: custom projects around ${offer.toLowerCase()} typically span weeks of internal approval; dated helpful follow-ups protect quotes from going cold while confirming your real subsector.`, action: 'Track every open quote with a scheduled follow-up tied to the client’s build or budget calendar and log the top 5 buyer objections verbatim.', deliverable: 'Project quote follow-up rhythm & 10-call niche validation log', indicator: 'Quote-to-approved-project rate and confirmed subsector hypotheses' }
    ];

    const vs = {
      incomingWa: `Hi, we saw your work on ${offer.toLowerCase()} and want to know how quoting and lead times work for our space.`,
      waFollowBuyer: `We are upgrading a commercial room and want to confirm specs, mounting requirements, and approximate lead time before moving forward.`,
      waFollowDefault: `Thanks for reaching out to ${biz}. Because ${offer.toLowerCase()} depends closely on room dimensions, mounting conditions, and finish choice, we start with three quick scoping details (space size, main goal, and target installation window) so we can give you realistic options and lead times—never guesswork. Want to share rough dimensions here?`,
      waFollowFormal: `Thank you for contacting ${biz}. Since ${offer.toLowerCase()} varies by site dimensions, mounting requirements, and finish selection, sharing three baseline details (dimensions, objective, and target date) enables us to prepare accurate written options and realistic lead times.`,
      emailSubj: `How ${biz} scopes ${offerShort} — dimensions, samples & realistic lead times`,
      emailBody: `Hello,\n\nThank you for inquiring about ${offer.toLowerCase()} with ${biz}. To prevent surprises during fabrication or installation, we verify exact dimensions, mounting conditions, and finish expectations before issuing a written quote.\n\nReply with your rough dimensions and target window so we can confirm the cleanest first step—and remember this provisional workflow is tailored to your project with zero fabricated benchmarks.`,
      socialHook: `The costliest mistake in ${offer.toLowerCase()} rarely happens during installation—it happens when dimensions, finishes, and site constraints go unverified before fabrication starts.`,
      socialBody: `Three practical checks before ordering ${offer.toLowerCase()}:\n1. Confirm exact site measurements and mounting clearance before quoting.\n2. Inspect real finish/material specs so expectations match the finished space.\n3. Lock realistic fabrication and installation windows in writing.\n\nMessage ${biz} to walk through your project specs calmly.`,
      socialArtworkKicker: 'CUSTOM CRAFT · CLEAR SPECS',
      socialArtworkHeadline: `3 checks before commissioning ${offer.slice(0, 38)}.`,
      socialArtworkSteps: [['01', 'Site specs'], ['02', 'Samples'], ['03', 'Clear timeline']],
      primaryObjAnswer: `That is a fair concern with custom work. Before asking for a fabrication deposit, we verify your site measurements, share clear material/finish expectations, and put exact scope and turnaround windows in writing so you decide with full visibility.`
    };

    return {
      focusToWeek: [0, 1, 2],
      focusToKit: [0, 1, 2],
      kitOptToFocus: [0, 1, 2],
      q1FocusMap: [0, 1, 2, 0],
      initialFocusIdx: 0,
      heroHeadlines: [
        ['Turn technical scoping of ', `${offerShort} into margin-safe projects.`],
        ['Let samples, specs, and referral allies ', 'build trust without guessing market data.'],
        ['Follow project timelines calmly ', 'so custom quotes do not cool off.']
      ],
      heroFlows: [
        ['Project inquiry', '3-spec check', 'Accurate quote'],
        ['Spec doubt', 'Sample & scope', 'Signed project'],
        ['Quote sent', 'Build-date check', 'Approved work']
      ],
      lead: `${biz} operates in an uncataloged subsector (${offer})${!sanitized.websiteUrl ? ' with no website provided' : ''}. Zero external sector sources were fabricated. Instead, this ${isLevel1 ? 'Level 1' : 'Level 2'} diagnostic applies a tailored ${tradeLensEn} operating archetype grounded directly in your declared offer—clearly marking every assumption to confirm with you.`,
      thesis: `Even without a pre-built industry card, ${tradeLensEn} around ${offer.toLowerCase()} wins on disciplined technical scoping, tangible proof of finish/execution before deposit, and steady follow-up aligned to the buyer’s real schedule.`,
      novelDiscoveries: [
        `In ${tradeLensEn} like «${offerShort}», quoting fast from vague messages creates costly rework and price haggling; asking 3 technical site/use parameters upfront immediately signals craftsmanship and protects your margin.`,
        isCustomFab
          ? `Specifiers (architects, interior designers, acoustic/space planners, or contractors) often influence multiple projects a year—building a simple finish-and-spec kit for 15 local allies can outperform cold ads without needing a huge budget.`
          : `Logging the exact repeat or maintenance trigger across your next 10 jobs will reveal whether recurring service agreements or complementary projects can stabilize monthly cash flow.`,
        `Because this subsector is genuinely uncataloged in our library, zero external benchmarks were invented—confirming your typical ticket, lead time, and any local installation permits unlocks sharp Level 2 precision.`
      ],
      sectorStrategicBlocks: {
        recurrenceLevers: [
          isCustomFab ? 'Post-installation check-in for multi-room expansion, complementary panels/pieces, and specifier referrals.' : 'Document repeat service interval and follow up with permission before wear or urgency returns.',
          'Structured follow-up on sent custom quotes across multi-week renovation or budget windows.'
        ],
        prospectingSources: [
          isCustomFab ? 'Local architects, interior studios, venues, and project contractors specifying custom elements.' : 'Direct outreach to repeat buyers and permissioned referral partners in your service area.'
        ],
        segmentationAxis: `Provisional ${tradeLensEn} segmentation: separate custom high-margin installations from undersized or out-of-area requests early.`,
        regulatoryLimits: ['Verify any local building, fire-retardancy, safety, or municipal installation norms applicable to your craft before publishing claims.'],
        capacityGuardrail: 'Align custom fabrication/delivery promises strictly to workshop capacity and material lead times.'
      },
      priorities,
      icpLayers: [
        { index: 1, name: 'Situational', subtitle: 'What triggers the project', text: `Working hypothesis for ${tradeLensEn}: a space upgrade, renovation deadline, or specific functional problem triggers buyers to search for ${offer.toLowerCase()}.`, chips: ['Project trigger', 'Uncataloged hypothesis'], provenanceTag: 'hypothesis' },
        { index: 2, name: 'Descriptive', subtitle: 'Who decides and influences', text: `Declared offer: ${offer}. ${sanitized.answers.buyer.description ? `Declared buyer: ${sanitized.answers.buyer.description}. ` : ''}Validate whether the end owner decides alone or relies on a designer, architect, or operations lead.`, chips: ['Offer declared', 'Specifier role TBD'], provenanceTag: sanitized.answers.buyer.description ? 'declared' : 'hypothesis' },
        { index: 3, name: 'Psychographic', subtitle: 'What they want and fear', text: `Working hypothesis: buyers commissioning ${offer.toLowerCase()} want reliable craftsmanship matching visual/functional expectations and fear missed deadlines or poor on-site fit.`, chips: ['Craft & fit focus', 'Deadline anxiety'], provenanceTag: 'hypothesis' },
        { index: 4, name: 'Behavioral', subtitle: 'How they evaluate', text: `Channels: ${Array.isArray(sanitized.answers.channels) ? sanitized.answers.channels.join(', ') || 'none declared' : 'unconfirmed'}. Custom project buyers typically inspect tangible samples, prior work (with client consent), and clear written timelines.`, chips: ['Samples & specs', 'partial_validate'], provenanceTag: 'partial_validate' },
        { index: 5, name: 'Economic', subtitle: 'How they weigh value', text: `Real project ticket, deposit norms, and margin remain unconfirmed; protect margin by tying price transparently to materials, dimensions, and installation complexity.`, chips: ['Real ticket TBD', 'Custom scope pricing'], provenanceTag: 'hypothesis' }
      ],
      antiIcpPolicy: `Filter strictly by technical feasibility, minimum viable project scope, service geography, and workshop capacity for ${offerShort}—never by sensitive personal traits.`,
      highRiskSignals: ['Rush installation deadlines shorter than real material/fabrication lead time', 'Undefined site conditions or expectations requiring unpriced rework'],
      segmentBreakdown: null,
      personas: [
        {
          id: 'per-uncat-01',
          segmentKind: 'single',
          name: `Provisional project buyer — ${trimWords(offer, 44)}`,
          role: sanitized.answers.buyer.description || 'Space owner, operations lead, or project specifier (to confirm)',
          thought: `“I want ${offer.toLowerCase()} to look and perform right in our space, yet I worry about sizing errors, unclear installation timing, or paying a deposit before seeing specs.”`,
          seek: `Dependable craftsmanship for ${offer.toLowerCase()} with clear measurements, realistic lead time, and smooth installation.`,
          worry: 'Poor fit on site, missed opening/project deadlines, or surprise installation add-ons.',
          postpone: 'Stalls when quotes feel vague or lack tangible proof of materials and process.',
          trust: 'Sharp technical measurement questions, real material/finish specs, and transparent written milestones.',
          help: 'Ask 3 crisp site/use questions upfront and walk through exact options, samples, and realistic turnaround before requesting a deposit.',
          isHypothesis: true
        }
      ],
      beliefs: [
        { id: 'bel-01', belief: `${biz} understands the real technical constraints of ${offerShort}`, asset: '3-parameter site & specification checklist', argument: 'Asking exact measurement and usage questions upfront builds specialist credibility.', signal: 'Shares space dimensions, photos, or project timing' },
        { id: 'bel-02', belief: 'Materials, finish, and execution will match expectations on site', asset: 'Material/finish specification sheet (and physical sample option where viable)', argument: 'Replaces vague promises with inspectable detail.', signal: 'Asks for finish samples or technical tolerances' },
        { id: 'bel-03', belief: 'Scope, deposit milestones, and installation timing are transparent', asset: 'Written milestone proposal separating fabrication, delivery, and installation', argument: 'Removes fear of hidden site charges or open-ended delays.', signal: 'Confirms project calendar or requests formal quote' },
        { id: 'bel-04', belief: 'Communication will stay steady through fabrication and handover', asset: 'Scheduled milestone updates and post-installation quality check', argument: 'Shows operational care beyond closing the deposit.', signal: 'Approves project kickoff or introduces partner/architect' }
      ],
      weekItems: [
        { id: 'wk-01', title: 'Technical project intake', beforeManual: 'Inquiries arrive with incomplete dimensions or vague ideas requiring endless messages.', afterProposed: '3-parameter scoping form logging dimensions, intended use, and target installation date.', status: 'proposed_inactive', keepHumanNote: 'Site measurement verification and bespoke engineering stay strictly human.' },
        { id: 'wk-02', title: 'Quote follow-up on build timelines', beforeManual: 'Custom quotes go silent while buyers coordinate contractors or room schedules.', afterProposed: 'Dated follow-up tasks aligned to the buyer’s real renovation or opening window.', status: 'proposed_inactive', keepHumanNote: 'Keep follow-ups consultative and human—never aggressive.' },
        { id: 'wk-03', title: 'Specifier & sample kit outreach', beforeManual: 'Reliance solely on sporadic word of mouth without structured partner visibility.', afterProposed: 'Compact weekly outreach to 2–3 local architects, designers, or venue managers with a crisp spec kit.', status: 'proposed_inactive', keepHumanNote: 'Confirm every material rating or fire/safety spec before sharing.' },
        { id: 'wk-04', title: 'Workshop load & niche validation log', beforeManual: 'Unrecorded buyer objections and ad-hoc workshop scheduling.', afterProposed: '15-minute weekly review of quote wins, objections, and workshop capacity.', status: 'proposed_inactive', keepHumanNote: 'Never promise lead times that exceed real fabrication capacity.' }
      ],
      scenes: [
        { stepNum: 1, shortTitle: 'Project inquiry', status: 'Proposed · Stage 1', buyer: `Reaches out asking how ${biz} quotes ${offer.toLowerCase()}.`, buyerQuote: `“Hi, we are outfitting a space and need ${offer.toLowerCase()}—how do you quote?”`, systemProposed: 'Logs project inquiry with source, space type, and assigned owner.', teamVisibility: 'Every bespoke lead tracked from message one.' },
        { stepNum: 2, shortTitle: '3-spec scoping', status: 'Proposed · Stage 2', buyer: 'Shares rough dimensions, room goal, and target installation window.', buyerQuote: '“The main room is 40 m² and we open in six weeks.”', systemProposed: 'Saves site specs and flags realistic workshop slot compatibility.', teamVisibility: 'Prevents quoting blind or taking impossible rush jobs.' },
        { stepNum: 3, shortTitle: 'Samples & scope', status: 'Proposed · Stage 3', buyer: 'Reviews finish/spec guide and understands exactly what installation requires.', buyerQuote: '“Seeing the mounting details and lead time in writing really clarifies it.”', systemProposed: 'Tracks sent spec sheet and schedules quote review.', teamVisibility: 'Less price haggling, higher technical authority.' },
        { stepNum: 4, shortTitle: 'Quote tracking', status: 'Proposed · Stage 4', buyer: 'Needs a few days to align with their partner or contractor.', buyerQuote: '“Reviewing with our contractor Thursday and will confirm Friday.”', systemProposed: 'Sets dated Friday follow-up tied to contractor review.', teamVisibility: 'Zero custom quotes quietly forgotten.' },
        { stepNum: 5, shortTitle: 'Milestone sign-off', status: 'Proposed · Stage 5', buyer: 'Approves written scope, deposit milestone, and installation window.', buyerQuote: '“All clear—let’s lock fabrication for next week.”', systemProposed: 'Logs confirmed project and blocks workshop calendar.', teamVisibility: 'Clean handoff from sales to workshop production.' },
        { stepNum: 6, shortTitle: 'Post-install check', status: 'Proposed · Stage 6', buyer: 'Receives check-in after installation confirming performance and finish.', buyerQuote: '“The room sounds and looks great—our clients noticed right away.”', systemProposed: 'Prompts permissioned photo/review request and future-phase note.', teamVisibility: 'Builds authentic visual proof and warm referrals.' },
        { stepNum: 7, shortTitle: 'Human handoff', status: 'Proposed · Stage 7', buyer: 'An architect asks to specify your work across three upcoming venue projects.', buyerQuote: '“We have three restaurants next quarter—can we review custom specs?”', systemProposed: 'Pauses standard tasks and alerts owner with full project history.', teamVisibility: 'Owner negotiates multi-project partnership personally.' }
      ],
      handoffContrast: {
        avoidGeneric: `“Hi, checking if you still want a quote from ${biz}.”`,
        proposedContextual: `“Hi [Name], following up after Thursday’s contractor review on ${offerShort}. If any question came up on mounting specs, finish options, or realistic fabrication lead time for your opening window, happy to clarify in 5 minutes.”`
      },
      mechanism: `Disciplined ${tradeLensEn} for ${offer.toLowerCase()} backed by upfront technical scoping, verifiable material/finish clarity, and realistic milestone commitments—grounded strictly in what you can deliver without inventing unverified claims.`,
      lowRiskFirstStep: `A structured 3-parameter technical assessment and written spec/timeline breakdown for ${offerShort} before any fabrication deposit.`,
      proofChecks: [
        { title: 'What you can verify upfront', guidance: 'Show exact material specs, installation prerequisites, and realistic turnaround rather than generic claims.' },
        { title: 'How to validate your uncataloged niche', guidance: 'Confirm real buyer triggers, decision roles, and ticket bands across your next 10 quotes.' },
        { title: 'Compliance & capacity boundaries', guidance: 'Confirm any local safety/fire/building standards relevant to your installations and guard workshop capacity.' }
      ],
      stackModules: [
        { id: 'stk-01', name: 'Project scoping & quote pipeline', role: 'Track inquiry, specs verified, sample/quote sent, approved, and post-install.', auditCriterion: 'Review current notes/spreadsheets before adding software.' },
        { id: 'stk-02', name: '3-parameter technical intake sheet', role: 'Capture dimensions, site conditions, and target date upfront.', auditCriterion: 'Keep fields short so buyers actually fill them.' },
        { id: 'stk-03', name: 'Dated quote follow-up & post-install check', role: 'Protect multi-week quotes and earn consented portfolio photos.', auditCriterion: 'Always get written permission before photographing client spaces.' },
        { id: 'stk-04', name: 'Niche validation & workshop capacity log', role: 'Record real conversion, lead times, and profitable project types over 30–60 days.', auditCriterion: 'Measure real projects—never guess sector benchmarks.' }
      ],
      readinessStages: [
        { stageKey: 'ready_now', illustrativePct: 3, label: 'Ready to scope now', angle: 'Technical intake', concreteAssetIdea: `3-parameter project scoping guide for ${offerShort} clarifying dimensions, lead time, and installation.` },
        { stageKey: 'comparing', illustrativePct: 17, label: 'Comparing custom shops', angle: 'Spec checklist', concreteAssetIdea: `Three technical checks to compare proposals for ${offer.toLowerCase()} apples-to-apples.` },
        { stageKey: 'problem_aware', illustrativePct: 20, label: 'Feeling space friction', angle: 'Avoidable pitfalls', concreteAssetIdea: `Common site mistakes that undermine results when commissioning ${offer.toLowerCase()}.` },
        { stageKey: 'early_awareness', illustrativePct: 60, label: 'Planning future spaces', angle: 'Design inspiration', concreteAssetIdea: `Early planning checklist for architects and owners budgeting ${offer.toLowerCase()} into upcoming builds.` }
      ],
      kitDeliverables: [
        { id: 'kit-01', title: priorities[0].deliverable, bottleneckSolved: `Turns Priority #1 into a repeatable 30-day pilot piece measured by: ${priorities[0].indicator}.`, alignedPriorityId: 'prio-01' },
        { id: 'kit-02', title: priorities[1].deliverable, bottleneckSolved: `Supports Priority #2 outreach and proof tracked via: ${priorities[1].indicator}.`, alignedPriorityId: 'prio-02' },
        { id: 'kit-03', title: priorities[2].deliverable, bottleneckSolved: `Protects Priority #3 execution cadence measured via: ${priorities[2].indicator}.`, alignedPriorityId: 'prio-03' },
        { id: 'kit-04', title: 'Written milestone & installation scope template', bottleneckSolved: 'Prevents scope creep and hidden site surprises before fabrication.', alignedPriorityId: null },
        { id: 'kit-05', title: '30-day niche & profitability baseline log', bottleneckSolved: 'Replaces uncataloged sector assumptions with real company evidence.', alignedPriorityId: null }
      ],
      voice: {
        incomingWa: vs.incomingWa,
        emailSubj: vs.emailSubj,
        socialHook: vs.socialHook,
        objectionQuestion: `“How do I know ${offer.toLowerCase()} will fit our exact space and timeline before paying a deposit?”`,
        objectionWhy: 'Directly removes custom-fabrication risk through upfront spec verification and written milestones without exaggerating.',
        waFollow: { buyer: vs.waFollowBuyer, default: vs.waFollowDefault, formal: vs.waFollowFormal },
        socialArtwork: { kicker: vs.socialArtworkKicker, headline: vs.socialArtworkHeadline, steps: vs.socialArtworkSteps, footer: `${biz} · Custom spec guide`, disclaimer: 'Illustrative draft · Uncataloged subsector provisional' },
        adScript: {
          title: 'Short direct script (30s) · Provisional draft',
          beats: [
            { timeLabel: '0–4s', beatLabel: 'Opening', text: `“Commissioning ${offer.toLowerCase()} without verifying exact specs first is how projects run late and over budget.”` },
            { timeLabel: '5–15s', beatLabel: 'Practical tip', text: '“Lock three things before requesting quotes: real dimensions, mounting conditions, and inspectable finish specs.”' },
            { timeLabel: '16–24s', beatLabel: 'Our craft', text: `“At ${biz}, we verify site parameters upfront and put fabrication and installation milestones in plain writing.”` },
            { timeLabel: '25–30s', beatLabel: 'Next step', text: '“Message us your rough dimensions and target window for our 3-parameter scoping checklist.”' }
          ]
        },
        tones: buildToneVariants(vs, biz, 'en')
      },
      q1: {
        prompt: 'Which provisional lever should we test first in your uncataloged niche?',
        options: ['3-parameter technical scoping', 'Specifier / partner outreach kit', 'Structured quote follow-up', 'Validate all three in 14 days'],
        effects: [
          'Focuses immediately on technical scoping and margin-safe quoting.',
          'Prioritizes specifier partnerships and tangible sample/spec proof.',
          'Prioritizes multi-week quote tracking and niche validation.',
          'Runs a 30-day minimal test on technical scoping first.'
        ]
      },
      kpiLongTerm: 'Confirmed subsector profile, reliable quote-to-project rate, and steady referral flow',
      verifiedSources: [],
      localApplicabilityNote: 'Subsector genuinely not cataloged yet: ZERO external sector sources were simulated. Hypotheses are grounded strictly in your declared offer and operating archetype; confirm local norms, ticket, and niche nuances with real clients.'
    };
  }

  // Spanish uncataloged archetype (e.g. Taller Acústico Senda!)
  const p1Title = isCustomFab
    ? `Estandarizar levantamiento técnico y muestras previas para ${offerShort}`
    : isField
      ? `Separar urgencias en sitio de revisiones preventivas para ${offerShort}`
      : `Instalar levantamiento de 3 datos técnicos y pipeline para ${offerShort}`;
  const p2Title = isCustomFab
    ? `Activar alianzas con prescriptores (arquitectos, interioristas o integradores) para ${offerShort}`
    : isField
      ? `Activar recordatorios de mantenimiento y recuperación de clientes previos`
      : `Aclarar alcance verificable, tiempos de entrega y primer paso por escrito`;
  const p3Title = isCustomFab
    ? `Dar seguimiento fechado a cotizaciones de proyecto durante ventanas de obra`
    : `Validar subsector exacto, frecuencia de recompra y rentabilidad por trabajo en 10 charlas`;

  const priorities = [
    { id: 'prio-01', title: p1Title, rationale: `Hipótesis operativa provisional de ${tradeLensEs}: al no existir aún ficha catalogada de este subsector, capturar medidas, condiciones de sitio y uso real antes de cotizar evita subcotizar y eleva confianza técnica.`, action: `Solicitar 3 parámetros técnicos concretos (dimensiones/espacio, objetivo funcional y fecha meta) antes de cotizar ${offer.toLowerCase()} y registrar cada proyecto con dueño.`, deliverable: `Ficha de levantamiento técnico en 3 parámetros para ${offerShort}`, indicator: 'Porcentaje de cotizaciones emitidas con especificaciones técnicas completas' },
    { id: 'prio-02', title: p2Title, rationale: `Hipótesis comercial provisional para ${tradeLensEs}: en un oficio especializado no catalogado, ${isCustomFab ? 'los prescriptores (arquitectos, diseñadores, integradores de espacios) y muestras reales de acabado acortan la decisión mucho más que anuncios fríos.' : 'el seguimiento ordenado a clientes previos y alianzas locales genera oportunidades de mayor margen.'}`, action: isCustomFab ? `Preparar un kit breve para prescriptores (especificaciones de materiales, montaje y tiempos reales de fabricación) dirigido a 15 despachos, estudios o locales que requieren ${offer.toLowerCase()}.` : `Contactar con permiso a clientes anteriores para validar desempeño y detectar necesidades recurrentes o referidos.`, deliverable: isCustomFab ? 'Kit técnico y de acabados para 15 prescriptores locales' : 'Guía de alcance y lista consentida de seguimiento a base previa', indicator: isCustomFab ? 'Proyectos calificados referidos por prescriptores por trimestre' : 'Clientes anteriores reactivados o consultas que avanzan a cotización' },
    { id: 'prio-03', title: p3Title, rationale: `Hipótesis de conversión: los proyectos a medida alrededor de ${offer.toLowerCase()} suelen requerir semanas de coordinación con socios u obra; dar seguimiento útil fechado evita que cotizaciones buenas mueran en silencio.`, action: 'Colocar cada cotización abierta en pipeline con seguimiento ligado a la fecha real de obra o apertura del cliente y registrar las 5 objeciones literales más repetidas.', deliverable: 'Cadencia de seguimiento de proyectos y bitácora de validación de subsector', indicator: 'Tasa de cierre de cotizaciones de proyecto e hipótesis confirmadas en 10 conversaciones' }
  ];

  const vs = {
    incomingWa: `Hola, vimos su trabajo en ${offer.toLowerCase()} y queremos saber cómo cotizan y qué tiempos manejan para nuestro espacio.`,
    waFollowBuyer: 'Estamos adecuando un local comercial y queremos validar especificaciones, montaje y tiempo aproximado de fabricación antes de decidir.',
    waFollowDefault: `Gracias por escribir a ${biz}. Como ${offer.toLowerCase()} depende directamente de medidas reales, condiciones de montaje y acabado elegido, empezamos revisando tres datos rápidos (dimensiones aproximadas, uso del espacio y fecha objetivo) para darte opciones realistas y no precios al tanteo. ¿Nos compartes medidas aproximadas por aquí?`,
    waFollowFormal: `Agradecemos su contacto con ${biz}. Dado que ${offer.toLowerCase()} requiere precisión en dimensiones, montaje y acabados, compartir tres datos base (medidas aproximadas, objetivo técnico y fecha prevista) nos permite preparar una propuesta escrita realista y tiempos confiables.`,
    emailSubj: `Cómo cotiza ${biz} ${offerShort} — especificaciones, acabados y tiempos reales`,
    emailBody: `Hola,\n\nGracias por consultar sobre ${offer.toLowerCase()} con ${biz}. Para evitar contratiempos en fabricación o montaje, verificamos primero medidas, condiciones de instalación y acabados antes de emitir una cotización formal.\n\nResponde con tus dimensiones aproximadas y ventana deseada para proponerte el primer paso más práctico.`,
    socialHook: `El error más caro al encargar ${offer.toLowerCase()} casi nunca ocurre el día de la instalación: ocurre cuando se cotiza sin verificar medidas, fijación y tiempos reales de fabricación.`,
    socialBody: `Tres comprobaciones útiles antes de encargar ${offer.toLowerCase()}:\n1. Validar medidas reales y condiciones de montaje del espacio antes de fabricar.\n2. Revisar ficha de materiales y acabados para alinear expectativa con resultado.\n3. Pactar tiempos realistas de entrega e instalación por escrito.\n\nEscríbenos a ${biz} para revisar las especificaciones de tu espacio.`,
    socialArtworkKicker: 'FABRICACIÓN A MEDIDA · PRECISIÓN',
    socialArtworkHeadline: `3 puntos antes de encargar ${offer.slice(0, 38)}.`,
    socialArtworkSteps: [['01', 'Medidas reales'], ['02', 'Acabados'], ['03', 'Plazos claros']],
    primaryObjAnswer: `Es una precaución totalmente lógica en trabajo a medida. Antes de pedir anticipo verificamos contigo dimensiones y condiciones de montaje, mostramos especificaciones claras de materiales/acabados y ponemos plazos y entregables por escrito.`
  };

  return {
    focusToWeek: [0, 1, 2],
    focusToKit: [0, 1, 2],
    kitOptToFocus: [0, 1, 2],
    q1FocusMap: [0, 1, 2, 0],
    initialFocusIdx: 0,
    heroHeadlines: [
      ['Convierte el levantamiento técnico de ', `${offerShort} en proyectos rentables.`],
      ['Muestras, especificaciones y prescriptores ', 'cierran sin improvisar datos del sector.'],
      ['Acompaña el calendario de obra ', 'para que tus cotizaciones no se enfríen.']
    ],
    heroFlows: [
      ['Consulta', '3 parámetros', 'Cotización clara'],
      ['Duda técnica', 'Muestra y alcance', 'Proyecto firmado'],
      ['Cotizado', 'Seguimiento obra', 'Instalado']
    ],
    lead: `${biz} opera en un subsector genuinamente aún no catalogado (${offer})${!sanitized.websiteUrl ? ' y sin sitio web proporcionado' : ''}. Cero fuentes sectoriales externas fueron simuladas. Este diagnóstico ${isLevel1 ? 'Nivel 1' : 'Nivel 2'} aplica un arquetipo operativo de ${tradeLensEs} anclado directamente a tu oferta declarada, marcando explícitamente cada supuesto a confirmar contigo.`,
    thesis: `Incluso sin una ficha sectorial preexistente, un negocio de ${tradeLensEs} alrededor de ${offer.toLowerCase()} gana ordenando el levantamiento técnico inicial, demostrando acabados/especificaciones verificables antes del anticipo y dando seguimiento ligado al calendario real del proyecto.`,
    novelDiscoveries: [
      `En ${tradeLensEs} como «${offerShort}», cotizar rápido sobre mensajes incompletos genera reprocesos y regateo; pedir 3 parámetros de espacio, uso y montaje desde el inicio demuestra oficio técnico y protege tu margen.`,
      isCustomFab
        ? `Quienes prescriben espacios (arquitectos, interioristas, ingenieros de audio o contratistas) mueven varios proyectos al año: preparar un kit técnico y de acabados para 15 aliados locales suele ser mucho más rentable que pauta masiva fría.`
        : `Documentar durante tus próximos 10 trabajos qué detona la recompra o recomendación te revelará si conviene empaquetar mantenimiento periódico o servicios complementarios.`,
      `Al tratarse de un subsector no catalogado aún en nuestra biblioteca, no inventamos benchmarks ni fuentes externas: confirmar contigo ticket habitual, tiempo de entrega y normas locales de instalación desbloquea personalización plena.`
    ],
    sectorStrategicBlocks: {
      recurrenceLevers: [
        isCustomFab ? 'Revisión posinstalación para ampliaciones a otras áreas, piezas complementarias y referidos de prescriptores.' : 'Registrar ventana de mantenimiento o recompra con permiso del cliente.',
        'Seguimiento estructurado de cotizaciones a medida durante ciclos de remodelación u obra.'
      ],
      prospectingSources: [
        isCustomFab ? 'Arquitectos, despachos de interiorismo, contratistas y dueños de estudios/locales en tu zona.' : 'Alianzas locales y recomendación estructurada de clientes atendidos.'
      ],
      segmentationAxis: `Segmentación provisional de ${tradeLensEs}: distinguir proyectos rentables dentro de alcance técnico y zona frente a encargos demasiado pequeños o urgencias imposibles.`,
      regulatoryLimits: ['Confirmar normas locales de seguridad, retardo al fuego, obra civil o permisos aplicables a tus instalaciones antes de publicar promesas técnicas.'],
      capacityGuardrail: 'Ajustar compromisos de fabricación e instalación a la capacidad real de taller y tiempos de proveeduría de materiales.'
    },
    priorities,
    icpLayers: [
      { index: 1, name: 'Situacional', subtitle: 'Qué detona el proyecto', text: `Hipótesis operativa (${tradeLensEs}): una adecuación de espacio, fecha de apertura o problema funcional concreto lleva al cliente a buscar ${offer.toLowerCase()}.`, chips: ['Detonador de proyecto', 'Hipótesis no catalogada'], provenanceTag: 'hypothesis' },
      { index: 2, name: 'Descriptiva', subtitle: 'Quién decide e influye', text: `Oferta declarada: ${offer}. ${sanitized.answers.buyer.description ? `Comprador declarado: ${sanitized.answers.buyer.description}. ` : ''}Confirmar si decide el dueño directo o influye un arquitecto, diseñador o responsable de obra.`, chips: ['Oferta declarada', 'Rol prescriptor TBD'], provenanceTag: sanitized.answers.buyer.description ? 'declared' : 'hypothesis' },
      { index: 3, name: 'Psicográfica', subtitle: 'Qué busca y qué teme', text: `Hipótesis operativa: quien encarga ${offer.toLowerCase()} busca desempeño y acabado confiables y teme errores de medida, retrasos de obra o sobrecostos al instalar.`, chips: ['Busca precisión y acabado', 'Teme retraso en obra'], provenanceTag: 'hypothesis' },
      { index: 4, name: 'Conductual', subtitle: 'Cómo investiga y compara', text: `Canales declarados: ${Array.isArray(sanitized.answers.channels) ? sanitized.answers.channels.join(', ') || 'ninguno declarado' : 'por confirmar'}. En proyectos a medida el comprador valida muestras, trabajos previos autorizados y claridad de plazos.`, chips: ['Muestras y ficha técnica', 'partial_validate'], provenanceTag: 'partial_validate' },
      { index: 5, name: 'Económica', subtitle: 'Cómo evalúa el valor', text: 'Ticket promedio, esquema de anticipos y margen siguen pendientes de confirmar; ligar precio a medidas, materiales y montaje evita discusiones genéricas.', chips: ['Ticket real TBD', 'Precio por especificación'], provenanceTag: 'hypothesis' }
    ],
    antiIcpPolicy: `Filtrar únicamente por viabilidad técnica, alcance mínimo rentable, zona geográfica y capacidad real de taller para ${offerShort}; jamás por atributos personales protegidos.`,
    highRiskSignals: ['Fechas límite de instalación menores al tiempo real de insumos y fabricación', 'Espacios con condiciones no verificadas que generan retrabajos no cotizados'],
    segmentBreakdown: null,
    personas: [
      {
        id: 'per-uncat-01',
        segmentKind: 'single',
        name: `Comprador provisional de proyecto — ${trimWords(offer, 44)}`,
        role: sanitized.answers.buyer.description || 'Dueño de espacio, responsable de obra o prescriptor (por confirmar)',
        thought: `«Necesito que ${offer.toLowerCase()} quede exacto en acabados y desempeño, pero me preocupa dar un anticipo sin certeza de medidas, fijación ni fecha real de entrega.»`,
        seek: `Ejecución confiable para ${offer.toLowerCase()} con medidas exactas, acabados claros y montaje puntual.`,
        worry: 'Errores de ajuste en sitio, incumplimiento frente a fecha de apertura o cargos extras inesperados.',
        postpone: 'Detiene la compra cuando las cotizaciones son vagas o no muestran especificaciones claras de materiales.',
        trust: 'Preguntas técnicas precisas de levantamiento, muestra/ficha de materiales y hitos claros por escrito.',
        help: 'Solicitar 3 datos claros del espacio y presentar opciones, materiales y tiempos realistas antes de hablar de anticipo.',
        isHypothesis: true
      }
    ],
    beliefs: [
      { id: 'bel-01', belief: `${biz} domina los detalles técnicos reales de ${offerShort}`, asset: 'Checklist de levantamiento de 3 parámetros del espacio', argument: 'Hacer las preguntas exactas de dimensiones y montaje demuestra oficio técnico.', signal: 'Comparte medidas, planos o fotos de su espacio' },
      { id: 'bel-02', belief: 'Los materiales y acabados cumplirán visual y funcionalmente', asset: 'Ficha de materiales y acabados (y muestra física cuando sea viable)', argument: 'Sustituye promesas vagas por especificaciones verificables.', signal: 'Pide ver muestras o detalles de instalación' },
      { id: 'bel-03', belief: 'Alcance, anticipos y plazos de instalación son transparentes', asset: 'Propuesta por hitos separando fabricación, traslado y montaje', argument: 'Elimina miedo a sobrecostos de obra o retrasos abiertos.', signal: 'Comparte fecha de obra o solicita cotización formal' },
      { id: 'bel-04', belief: 'Habrá seguimiento ordenado durante fabricación y entrega', asset: 'Hitos de avance y verificación posinstalación', argument: 'Transmite disciplina profesional hasta el cierre final.', signal: 'Aprueba inicio o presenta al arquitecto/contratista' }
    ],
    weekItems: [
      { id: 'wk-01', title: 'Levantamiento técnico de entrada', beforeManual: 'Consultas llegan sin medidas ni uso claro generando mensajes interminables.', afterProposed: 'Formulario de 3 parámetros registrando espacio, objetivo y fecha meta.', status: 'proposed_inactive', keepHumanNote: 'Rectificación de medidas en sitio y criterios constructivos siempre son humanos.' },
      { id: 'wk-02', title: 'Seguimiento de cotizaciones en obra', beforeManual: 'Cotizaciones a medida se pierden mientras el cliente coordina remodelación.', afterProposed: 'Tareas fechadas alineadas al calendario real de obra o apertura.', status: 'proposed_inactive', keepHumanNote: 'Seguimiento consultivo y humano, sin presiones artificiales.' },
      { id: 'wk-03', title: 'Acercamiento a prescriptores locales', beforeManual: 'Dependencia total de recomendaciones ocasionales sin visibilidad ante despachos.', afterProposed: 'Bloque ligero semanal presentando ficha técnica/acabados a 2–3 arquitectos o estudios.', status: 'proposed_inactive', keepHumanNote: 'Validar cualquier especificación de seguridad o norma técnica antes de compartirla.' },
      { id: 'wk-04', title: 'Control de carga de taller y validación', beforeManual: 'Objeciones y tiempos reales de proyecto sin registro histórico.', afterProposed: 'Revisión semanal de 15 minutos de cierre, tiempos y capacidad de taller.', status: 'proposed_inactive', keepHumanNote: 'Jamás prometer entregas que rebasen tu capacidad real de producción.' }
    ],
    scenes: [
      { stepNum: 1, shortTitle: 'Llega proyecto', status: 'Propuesta · Etapa 1', buyer: `Escribe preguntando cómo cotiza ${biz} ${offer.toLowerCase()}.`, buyerQuote: `«Hola, estamos adecuando un espacio y necesitamos ${offer.toLowerCase()}; ¿cómo trabajan?»`, systemProposed: 'Registra consulta con tipo de espacio, origen y responsable.', teamVisibility: 'Ningún proyecto a medida se pierde entre chats.' },
      { stepNum: 2, shortTitle: '3 parámetros', status: 'Propuesta · Etapa 2', buyer: 'Comparte medidas aproximadas, objetivo y fecha deseada de montaje.', buyerQuote: '«El salón mide 40 m² y abrimos en seis semanas.»', systemProposed: 'Guarda ficha técnica y valida compatibilidad con agenda de taller.', teamVisibility: 'Evita cotizar a ciegas o aceptar urgencias inviables.' },
      { stepNum: 3, shortTitle: 'Ficha y muestra', status: 'Propuesta · Etapa 3', buyer: 'Revisa acabados y requisitos previos de montaje con claridad.', buyerQuote: '«Ver las especificaciones y plazos por escrito nos da mucha tranquilidad.»', systemProposed: 'Registra ficha compartida y prepara cotización comparable.', teamVisibility: 'Menos regateo y mayor autoridad técnica.' },
      { stepNum: 4, shortTitle: 'Control cotización', status: 'Propuesta · Etapa 4', buyer: 'Pide unos días para validarlo con su socio o contratista de obra.', buyerQuote: '«Lo vemos con el contratista el jueves y te confirmo el viernes.»', systemProposed: 'Asigna seguimiento fechado para el viernes ligado a la junta de obra.', teamVisibility: 'Cero propuestas olvidadas en obra.' },
      { stepNum: 5, shortTitle: 'Aprobación hitos', status: 'Propuesta · Etapa 5', buyer: 'Aprueba propuesta por hitos, anticipo y ventana de instalación.', buyerQuote: '«Todo claro, apartemos fabricación para la próxima semana.»', systemProposed: 'Registra proyecto confirmado y reserva capacidad en taller.', teamVisibility: 'Traspaso limpio de ventas a producción.' },
      { stepNum: 6, shortTitle: 'Posinstalación', status: 'Propuesta · Etapa 6', buyer: 'Recibe verificación breve tras instalar confirmando acabado y desempeño.', buyerQuote: '«Quedó impecable, los clientes lo notaron desde el primer día.»', systemProposed: 'Solicita autorización para fotografía de portafolio y registra posible fase 2.', teamVisibility: 'Construye evidencia visual real y referidos.' },
      { stepNum: 7, shortTitle: 'Traspaso humano', status: 'Propuesta · Etapa 7', buyer: 'Un arquitecto pide especificar tus piezas para tres próximos proyectos.', buyerQuote: '«Tenemos tres locales el próximo trimestre; ¿revisamos especificaciones?»', systemProposed: 'Detiene tareas estándar y escala al titular con historial completo.', teamVisibility: 'Negociación personal de alianza de alto valor.' }
    ],
    handoffContrast: {
      avoidGeneric: `«Hola, ¿todavía le interesa la cotización de ${biz}?»`,
      proposedContextual: `«Hola [Nombre], dando seguimiento tras tu junta del jueves con el contratista sobre ${offerShort}. Si quedó alguna duda sobre fijación, acabados o tiempos reales de fabricación para tu apertura, con gusto lo revisamos en 5 minutos.»`
    },
    mechanism: `Ejecución disciplinada en ${tradeLensEs} para ${offer.toLowerCase()} respaldada por levantamiento técnico previo, especificaciones claras de materiales y cumplimiento por hitos escritos —sin promesas exageradas.`,
    lowRiskFirstStep: `Levantamiento técnico de 3 parámetros y propuesta escrita de especificaciones y plazos para ${offerShort} antes de solicitar anticipo.`,
    proofChecks: [
      { title: 'Qué puedes demostrar antes de fabricar', guidance: 'Comparte fichas reales de materiales, requisitos de montaje y tiempos realistas en lugar de adjetivos genéricos.' },
      { title: 'Cómo confirmar tu subsector no catalogado', guidance: 'Registra detonadores reales, decisores y tickets en tus próximas 10 cotizaciones.' },
      { title: 'Normativa y capacidad de taller', guidance: 'Confirma normas locales aplicables (seguridad, retardo al fuego o permisos) y protege la carga real de fabricación.' }
    ],
    stackModules: [
      { id: 'stk-01', name: 'Pipeline de proyectos y cotizaciones a medida', role: 'Trazar consulta, especificaciones, muestra/cotización, fabricación y posinstalación.', auditCriterion: 'Revisar hojas o notas actuales antes de sumar herramientas.' },
      { id: 'stk-02', name: 'Ficha de levantamiento técnico (3 parámetros)', role: 'Capturar dimensiones, condiciones de sitio y fecha objetivo desde el inicio.', auditCriterion: 'Mantener campos breves que el cliente responda fácil.' },
      { id: 'stk-03', name: 'Seguimiento de obra y verificación posinstalación', role: 'Proteger cotizaciones abiertas y solicitar permiso para portafolio real.', auditCriterion: 'Nunca fotografiar ni publicar proyectos sin permiso escrito del cliente.' },
      { id: 'stk-04', name: 'Registro de validación de subsector y carga de taller', role: 'Medir cierre, tiempos reales y tipos de proyecto más rentables en 30–60 días.', auditCriterion: 'Partir de datos reales; cero benchmarks inventados.' }
    ],
    readinessStages: [
      { stageKey: 'ready_now', illustrativePct: 3, label: 'Listo para cotizar proyecto', angle: 'Levantamiento 3 datos', concreteAssetIdea: `Guía de 3 parámetros técnicos para cotizar ${offerShort} con plazos realistas.` },
      { stageKey: 'comparing', illustrativePct: 17, label: 'Comparando talleres', angle: 'Criterio técnico', concreteAssetIdea: `Tres puntos técnicos para comparar propuestas de ${offer.toLowerCase()} sin sorpresas en sitio.` },
      { stageKey: 'problem_aware', illustrativePct: 20, label: 'Con problema en su espacio', angle: 'Errores evitables', concreteAssetIdea: `Errores frecuentes de planeación al encargar ${offer.toLowerCase()} y cómo prevenirlos.` },
      { stageKey: 'early_awareness', illustrativePct: 60, label: 'Planeando remodelación', angle: 'Guía previa', concreteAssetIdea: `Checklist previo para dueños y arquitectos que planean integrar ${offer.toLowerCase()} en obra futura.` }
    ],
    kitDeliverables: [
      { id: 'kit-01', title: priorities[0].deliverable, bottleneckSolved: `Convierte la Prioridad #1 en pieza operable de 30 días medida por: ${priorities[0].indicator}.`, alignedPriorityId: 'prio-01' },
      { id: 'kit-02', title: priorities[1].deliverable, bottleneckSolved: `Apoya la Prioridad #2 con demostración tangible medida por: ${priorities[1].indicator}.`, alignedPriorityId: 'prio-02' },
      { id: 'kit-03', title: priorities[2].deliverable, bottleneckSolved: `Sostiene el seguimiento de Prioridad #3 medido por: ${priorities[2].indicator}.`, alignedPriorityId: 'prio-03' },
      { id: 'kit-04', title: 'Propuesta escrita por hitos (fabricación y montaje)', bottleneckSolved: 'Evita ambigüedades de alcance y cargos ocultos antes de producir.', alignedPriorityId: null },
      { id: 'kit-05', title: 'Bitácora de 30 días de subsector y rentabilidad', bottleneckSolved: 'Sustituye supuestos no catalogados por evidencia real de tus trabajos.', alignedPriorityId: null }
    ],
    voice: {
      incomingWa: vs.incomingWa,
      emailSubj: vs.emailSubj,
      socialHook: vs.socialHook,
      objectionQuestion: `«¿Cómo sé que ${offer.toLowerCase()} quedará bien en mi espacio y a tiempo antes de dar anticipo?»`,
      objectionWhy: 'Reduce el miedo natural al trabajo a medida mediante verificación previa de especificaciones y hitos escritos.',
      waFollow: { buyer: vs.waFollowBuyer, default: vs.waFollowDefault, formal: vs.waFollowFormal },
      socialArtwork: { kicker: vs.socialArtworkKicker, headline: vs.socialArtworkHeadline, steps: vs.socialArtworkSteps, footer: `${biz} · Guía técnica`, disclaimer: 'Borrador ilustrativo · Subsector no catalogado provisional' },
      adScript: {
        title: 'Guion breve (30 s) · Borrador provisional',
        beats: [
          { timeLabel: '0–4s', beatLabel: 'Apertura', text: `«Encargar ${offer.toLowerCase()} sin validar medidas ni montaje antes es la causa principal de retrasos y sobrecostos.»` },
          { timeLabel: '5–15s', beatLabel: 'Consejo útil', text: '«Antes de cotizar confirma tres cosas: dimensiones reales, condiciones de instalación y ficha de acabados.»' },
          { timeLabel: '16–24s', beatLabel: 'Cómo trabajamos', text: `«En ${biz} verificamos parámetros técnicos desde el inicio y pactamos hitos claros de fabricación y entrega por escrito.»` },
          { timeLabel: '25–30s', beatLabel: 'Siguiente paso', text: '«Envíanos dimensiones aproximadas y fecha objetivo para compartirte nuestra ficha de levantamiento.»' }
        ]
      },
      tones: buildToneVariants(vs, biz, 'es')
    },
    q1: {
      prompt: '¿Qué palanca provisional conviene probar primero en tu subsector?',
      options: ['Levantamiento en 3 parámetros', 'Kit técnico para prescriptores', 'Seguimiento fechado de obra', 'Validar las tres en 14 días'],
      effects: [
        'Enfoca los primeros 30 días en levantamiento técnico y cotización precisa.',
        'Prioriza alianzas con prescriptores y demostración de acabados.',
        'Prioriza seguimiento de cotizaciones durante calendarios de obra.',
        'Inicia prueba mínima de 30 días sobre el levantamiento técnico.'
      ]
    },
    kpiLongTerm: 'Subsector validado, cierre consistente de cotizaciones y referidos de prescriptores',
    verifiedSources: [],
    localApplicabilityNote: 'Subsector genuinamente aún no catalogado: CERO fuentes sectoriales simuladas. Las hipótesis parten estrictamente de tu oferta declarada y arquetipo operativo; confirmar normas locales, ticket y subnicho contigo.'
  };
}

/**
 * Honest initial orientation mode when `offer.description` is too vague (e.g. "servicios generales").
 * NEVER fakes a personalized industry or persona; guides the user cleanly across all 14 sections.
 */
function buildInsufficientOfferBlueprint(sanitized) {
  const isEn = sanitized.locale === 'en';
  const biz = sanitized.businessName;
  const rawOffer = sanitized.answers.offer.description;

  const priorities = isEn
    ? [
        { id: 'prio-01', title: 'Define one concrete product or service in plain English', rationale: `Your current offer description ("${rawOffer}") is too broad to identify a real industry; pretending to personalize on vague words would mislead you.`, action: 'Write one crisp sentence naming the exact product/service you deliver, who buys it, and what problem triggers the purchase.', deliverable: 'Clear 1-sentence commercial offer definition', indicator: 'Offer description passes specificity check (activity + buyer + problem)' },
        { id: 'prio-02', title: 'Confirm your primary buyer type (individuals, companies, or both)', rationale: 'Consumer and business sales use completely different pipelines, scripts, and economics; confirming this unlocks tailored recommendations immediately.', action: 'State whether your highest-margin revenue comes from individual consumers (B2C), companies (B2B), or two distinct Mixed segments.', deliverable: 'Confirmed buyer profile and decision-maker note', indicator: 'Buyer profile confirmed without ambiguity' },
        { id: 'prio-03', title: 'Record your last 5 real inquiries to pinpoint your main bottleneck', rationale: 'Before selecting tools or campaigns, seeing what actual prospects asked over the past two weeks reveals whether your priority is demand, qualification, or follow-up.', action: 'List the last 5 real inquiries noting what they requested, how they contacted you, and why they bought or stalled.', deliverable: '5-inquiry baseline log', indicator: '5 real inquiries documented with trigger and outcome' }
      ]
    : [
        { id: 'prio-01', title: 'Precisar en una frase concreta qué producto o servicio entregas', rationale: `La descripción actual de tu oferta («${rawOffer}») es demasiado general para identificar una industria real; fingir un diagnóstico sectorial sobre palabras vagas sería improvisar.`, action: 'Redactar una frase clara con: 1) qué producto o servicio exacto entregas, 2) a quién se lo vendes y 3) qué problema concreto resuelve.', deliverable: 'Definición concreta de oferta en una frase (3 elementos)', indicator: 'Oferta precisada con actividad comercial y comprador identificables' },
        { id: 'prio-02', title: 'Confirmar si vendes a particulares (B2C), empresas (B2B) o ambos', rationale: 'La forma de atraer, cotizar y dar seguimiento cambia por completo entre consumidores y empresas; confirmar esto activa inteligencia sectorial real de inmediato.', action: 'Definir qué tipo de comprador concentra hoy tus ingresos principales o si atiendes dos carriles separados.', deliverable: 'Confirmación de tipo de comprador y decisor principal', indicator: 'Perfil de comprador confirmado sin ambigüedad' },
        { id: 'prio-03', title: 'Anotar tus últimas 5 consultas reales para detectar tu freno principal', rationale: 'Antes de elegir canales o automatizaciones, revisar cinco solicitudes reales muestra con evidencia si tu prioridad es demanda, calificación o seguimiento.', action: 'Listar tus últimas 5 conversaciones reales anotando qué pidieron, por qué medio llegaron y qué pasó después.', deliverable: 'Registro base de últimas 5 consultas reales', indicator: '5 consultas reales documentadas con motivo y resultado' }
      ];

  const vs = isEn
    ? {
        incomingWa: `Hi, I heard about ${biz}—what services do you offer exactly?`,
        waFollowBuyer: 'I need help solving a specific problem and want to know if you cover it.',
        waFollowDefault: `Thanks for reaching out to ${biz}. Once you clarify your exact offer in Group 1, this draft will adapt to your specific industry and buyer questions. Right now, reply with one concrete line on what you deliver and ask the buyer what outcome they need.`,
        waFollowFormal: `Thank you for contacting ${biz}. Please refine your exact product or service description to unlock sector-tailored communication drafts.`,
        emailSubj: `[Orientation draft] Clarify ${biz}’s exact offer to unlock tailored outreach`,
        emailBody: `Hello,\n\nThis is an orientation placeholder because the current offer description ("${rawOffer}") is still too general to write authentic sector copy.\n\nUpdate Group 1 with your specific product/service, primary buyer, and concrete problem solved to regenerate full Level 1 or Level 2 drafts.`,
        socialHook: '[Orientation mode] Specific commercial copy starts by naming one concrete buyer problem—never "general services."',
        socialBody: `Orientation step for ${biz}:\n1. Name the exact product or service you deliver.\n2. Name who buys it.\n3. Name the real trigger that makes them call you.\n\nUpdate Group 1 to unlock full sector drafts.`,
        socialArtworkKicker: 'INITIAL ORIENTATION · CLARIFY OFFER',
        socialArtworkHeadline: 'Clarify your exact offer in 3 details to unlock sector strategy.',
        socialArtworkSteps: [['01', 'Exact service'], ['02', 'Real buyer'], ['03', 'Core problem']],
        primaryObjAnswer: 'Once your concrete product or service is specified, we will draft a realistic, verifiable answer to the top objection in your specific industry.'
      }
    : {
        incomingWa: `Hola, escuché de ${biz}; ¿qué servicios ofrecen exactamente?`,
        waFollowBuyer: 'Busco resolver un problema puntual y quiero saber si ustedes lo atienden.',
        waFollowDefault: `Gracias por escribir a ${biz}. En cuanto precises tu oferta concreta en el Grupo 1, este borrador se adaptará al lenguaje y preguntas reales de tu sector. Mientras tanto, explica en una línea exacta qué entregas y pregunta qué situación concreta busca resolver tu cliente.`,
        waFollowFormal: `Agradecemos su contacto con ${biz}. Al precisar la descripción exacta de su producto o servicio se desbloquearán borradores comerciales a la medida de su sector.`,
        emailSubj: `[Borrador de orientación] Precisa la oferta de ${biz} para activar mensajes sectoriales`,
        emailBody: `Hola,\n\nEste bloque funciona como orientación honesta porque la descripción actual («${rawOffer}») aún es demasiado amplia para redactar mensajes sectoriales reales.\n\nActualiza el Grupo 1 con tu producto o servicio exacto, tipo de comprador y problema concreto para regenerar el diagnóstico completo en Nivel 1 o Nivel 2.`,
        socialHook: '[Modo orientación] Un mensaje comercial creíble siempre nombra un problema específico del comprador, nunca «servicios generales».',
        socialBody: `Paso de orientación para ${biz}:\n1. Nombra el producto o servicio exacto que entregas.\n2. Nombra quién te compra.\n3. Nombra el detonador real por el que te buscan.\n\nActualiza tu oferta para desbloquear borradores sectoriales reales.`,
        socialArtworkKicker: 'ORIENTACIÓN INICIAL · PRECISAR OFERTA',
        socialArtworkHeadline: 'Precisa tu oferta en 3 datos para activar inteligencia sectorial.',
        socialArtworkSteps: [['01', 'Qué entregas'], ['02', 'Quién compra'], ['03', 'Qué resuelve']],
        primaryObjAnswer: 'En cuanto precises qué producto o servicio entregas, aquí aparecerá una respuesta verificable a la objeción real más frecuente de tu industria.'
      };

  return {
    focusToWeek: [0, 1, 2],
    focusToKit: [0, 1, 2],
    kitOptToFocus: [0, 1, 2],
    q1FocusMap: [0, 1, 2, 0],
    initialFocusIdx: 0,
    heroHeadlines: isEn
      ? [
          ['Clarify your exact offer first ', 'so your strategy is real, not generic.'],
          ['Name who buys from you ', 'to unlock sector-specific guidance.'],
          ['Five real inquiries reveal ', 'where your growth actually starts.']
        ]
      : [
          ['Precisa tu oferta primero ', 'para recibir estrategia real, no relleno.'],
          ['Define a quién le vendes ', 'para activar inteligencia de tu sector.'],
          ['Cinco consultas reales muestran ', 'dónde empieza tu crecimiento.']
        ],
    heroFlows: isEn
      ? [['Vague offer', '3-detail clarity', 'Level 1/2 strategy'], ['Buyer type', 'Sector match', 'Tailored plan'], ['5 real leads', 'Real bottleneck', 'Focused action']]
      : [['Oferta amplia', '3 datos claros', 'Estrategia Nivel 1/2'], ['Comprador', 'Cruce sectorial', 'Plan real'], ['5 consultas', 'Freno real', 'Acción enfocada']],
    lead: isEn
      ? `Honest orientation mode for ${biz}: your current offer entry ("${rawOffer}") does not yet identify a specific trade, product, or service. Rather than fabricating a fake industry or generic strategy, these 14 orientation blocks show the exact 3 details needed to unlock full Level 1 or Level 2 sector intelligence.`
      : `Modo de orientación inicial honesta para ${biz}: la descripción actual («${rawOffer}») todavía no permite identificar un producto, servicio o giro específico. En lugar de fingir una industria o inventar estrategia personalizada, estas 14 secciones muestran los 3 datos concretos que desbloquean inteligencia sectorial real en Nivel 1 o Nivel 2.`,
    thesis: isEn
      ? `Strong consulting starts with honesty: we never invent an industry when an offer is still vague. Adding one clear sentence stating what ${biz} delivers, to whom, and why immediately upgrades this orientation into a deep sector diagnostic.`
      : `Una buena consultoría empieza con honestidad: nunca inventamos una industria ni fingimos personalización cuando la oferta es demasiado amplia. Añadir una frase concreta indicando qué entrega ${biz}, a quién y qué resuelve convierte esta orientación en un diagnóstico sectorial profundo.`,
    novelDiscoveries: isEn
      ? [
          `Describing your business as "${rawOffer}" also causes buyers to hesitate—when prospects cannot tell in 5 seconds what you specifically solve, they compare purely on price or scroll past.`,
          `You do not need a full business plan to unlock tailored strategy: just naming your core deliverable, buyer type, and typical trigger is enough for Level 1 sector intelligence.`
        ]
      : [
          `Describir tu negocio como «${rawOffer}» también frena a tus propios compradores: cuando alguien no entiende en 5 segundos qué problema concreto resuelves, compara solo por precio o pasa de largo.`,
          `No necesitas llenar cuestionarios largos para activar inteligencia sectorial: basta una frase con tu servicio/producto exacto, tipo de comprador y situación que detona la compra.`
        ],
    sectorStrategicBlocks: {
      recurrenceLevers: [isEn ? 'Pending offer specification to determine whether your model is transactional, repeat consumable, preventive contract, or project-based.' : 'Pendiente de precisar tu oferta para identificar si tu modelo es transaccional, recompra, póliza preventiva o por proyecto.'],
      prospectingSources: [isEn ? 'Pending buyer confirmation before recommending specific acquisition channels.' : 'Pendiente de confirmar tipo de comprador antes de recomendar canales concretos.'],
      segmentationAxis: isEn ? 'Orientation mode: offer must be specified before vertical segmentation.' : 'Modo orientación: precisar oferta antes de segmentar verticalmente.',
      regulatoryLimits: [isEn ? 'Confirm whether your eventual activity falls under regulated sectors (health, finance, food, legal, minors).' : 'Verificar si tu actividad real cae en un rubro regulado (salud, finanzas, alimentos, legal o menores).'],
      capacityGuardrail: isEn ? 'Do not invest in ads or automation until the core offer and target buyer are clearly defined.' : 'No invertir en publicidad ni automatizaciones hasta definir con claridad oferta y comprador.'
    },
    priorities,
    icpLayers: [1, 2, 3, 4, 5].map((i) => ({
      index: i,
      name: (isEn ? ['Situational', 'Descriptive', 'Psychographic', 'Behavioral', 'Economic'] : ['Situacional', 'Descriptiva', 'Psicográfica', 'Conductual', 'Económica'])[i - 1],
      subtitle: (isEn ? ['Trigger pending offer clarity', 'Buyer role pending', 'Tension pending', 'Channels pending', 'Economic unit pending'] : ['Detonador por precisar', 'Decisor por confirmar', 'Tensión por confirmar', 'Canales por confirmar', 'Unidad económica por confirmar'])[i - 1],
      text: isEn
        ? `Orientation slot ${i}/5: intentionally left unfabricated until you specify the concrete product or service behind "${rawOffer}".`
        : `Espacio de orientación ${i}/5: se mantiene intencionalmente sin inventar supuestos hasta que precises qué producto o servicio concreto hay detrás de «${rawOffer}».`,
      chips: [isEn ? 'Pending offer clarity' : 'Oferta por precisar'],
      provenanceTag: 'hypothesis'
    })),
    antiIcpPolicy: isEn ? 'Once your concrete offer is defined, objective scope and capacity filters will replace this orientation placeholder (never sensitive personal traits).' : 'Al precisar tu oferta concreta, aquí se definirán criterios objetivos de alcance y capacidad (nunca atributos personales protegidos).',
    highRiskSignals: [isEn ? 'Launching campaigns or quoting before defining exact offer boundaries' : 'Lanzar anuncios o cotizar antes de delimitar exactamente qué incluye tu oferta'],
    segmentBreakdown: null,
    personas: [
      {
        id: 'per-orient-01',
        segmentKind: 'single',
        name: isEn ? 'Buyer portrait pending offer specification' : 'Retrato de comprador pendiente de precisar oferta',
        role: isEn ? 'Not fabricated—awaiting concrete product/service description' : 'No fabricado — esperando descripción concreta de oferta',
        thought: isEn ? '“I need to understand clearly what you deliver and whether it solves my exact problem.”' : '«Necesito entender con claridad qué entregas exactamente y si resuelve mi problema concreto.»',
        seek: isEn ? 'Clear offer scope and verifiable relevance.' : 'Claridad de oferta y relevancia comprobable.',
        worry: isEn ? 'Wasting time on vague, generic promises.' : 'Perder tiempo con promesas vagas o genéricas.',
        postpone: isEn ? 'Moves on immediately when an offer sounds like "general services."' : 'Pasa de largo cuando la oferta suena demasiado general.',
        trust: isEn ? 'Specific language naming their exact situation and deliverable.' : 'Lenguaje concreto nombrando su situación y tu entregable exacto.',
        help: isEn ? 'Rewrite your offer in one sharp sentence naming deliverable + buyer + problem.' : 'Reescribir tu oferta en una frase clara con entregable + comprador + problema.',
        isHypothesis: true
      }
    ],
    beliefs: [
      { id: 'bel-01', belief: isEn ? 'I can tell in 5 seconds what this business actually delivers' : 'Entiendo en 5 segundos qué entrega exactamente este negocio', asset: isEn ? '1-sentence concrete offer statement' : 'Definición concreta de oferta en 1 frase', argument: isEn ? 'Clarity beats cleverness before any campaign.' : 'La claridad siempre precede a cualquier campaña.', signal: isEn ? 'Buyer immediately recognizes their own need' : 'El comprador reconoce de inmediato su necesidad' },
      { id: 'bel-02', belief: isEn ? 'This offer is built for someone like me (B2C or B2B)' : 'Esta oferta está pensada para mi tipo de situación (particular o empresa)', asset: isEn ? 'Confirmed buyer profile and trigger note' : 'Nota clara de comprador y detonador', argument: isEn ? 'Removes ambiguity on fit.' : 'Elimina ambigüedad de encaje.', signal: isEn ? 'Shares concrete context about their case' : 'Comparte contexto real de su caso' },
      { id: 'bel-03', belief: isEn ? 'There is a transparent, low-risk starting step' : 'Existe un primer paso transparente y acotado', asset: isEn ? 'Written entry-step definition' : 'Definición escrita del primer paso', argument: isEn ? 'Lowers hesitation to engage.' : 'Reduce la fricción inicial.', signal: isEn ? 'Asks how to start or quote' : 'Pregunta cómo iniciar o cotizar' },
      { id: 'bel-04', belief: isEn ? 'My inquiry will be tracked reliably' : 'Mi consulta recibirá seguimiento ordenado', asset: isEn ? 'Simple 5-inquiry log with owner and date' : 'Registro simple de consultas con dueño y fecha', argument: isEn ? 'Basic discipline sustains trust.' : 'El orden básico sostiene la confianza.', signal: isEn ? 'Confirms next step' : 'Confirma siguiente paso' }
    ],
    weekItems: [
      { id: 'wk-01', title: isEn ? 'Offer clarification sprint (15 min)' : 'Precisión de oferta (15 min)', beforeManual: isEn ? `Using broad phrasing ("${rawOffer}") that forces long explanations.` : `Usar frases amplias («${rawOffer}») que obligan a explicar todo desde cero.`, afterProposed: isEn ? 'One sharp sentence naming deliverable, buyer, and problem to unlock Level 1/2.' : 'Una frase concreta con entregable, comprador y problema para activar Nivel 1/2.', status: 'proposed_inactive', keepHumanNote: isEn ? 'Only the business owner can define real commercial scope.' : 'Solo el titular del negocio puede definir el alcance real de su oferta.' },
      { id: 'wk-02', title: isEn ? 'Buyer-type confirmation' : 'Confirmación de tipo de comprador', beforeManual: isEn ? 'Unclear whether messaging speaks to consumers or businesses.' : 'Sin definir si el mensaje habla a particulares o a empresas.', afterProposed: isEn ? 'Explicit B2C, B2B, or isolated Mixed classification.' : 'Clasificación clara B2C, B2B o Mixta aislada.', status: 'proposed_inactive', keepHumanNote: isEn ? 'Avoid blending distinct segments.' : 'Evitar mezclar segmentos distintos.' },
      { id: 'wk-03', title: isEn ? 'Log last 5 real conversations' : 'Documentar últimas 5 consultas reales', beforeManual: isEn ? 'Relying on memory to guess what prospects ask.' : 'Suponer de memoria qué preguntan los clientes.', afterProposed: isEn ? '5-row log of real questions, sources, and outcomes.' : 'Tabla breve de 5 filas con dudas reales, origen y resultado.', status: 'proposed_inactive', keepHumanNote: isEn ? 'Use verbatim client wording.' : 'Usar palabras literales de clientes reales.' },
      { id: 'wk-04', title: isEn ? 'Re-run diagnostic at Level 1/2' : 'Regenerar diagnóstico en Nivel 1/2', beforeManual: isEn ? 'Working without vertical hypotheses.' : 'Operar sin hipótesis sectoriales específicas.', afterProposed: isEn ? 'Re-submit refined Group 1 to unlock full vertical intelligence.' : 'Actualizar Grupo 1 para recibir las 14 secciones con inteligencia sectorial completa.', status: 'proposed_inactive', keepHumanNote: isEn ? 'Zero extra mandatory questions required.' : 'Sin preguntas obligatorias nuevas: solo precisar el Grupo 1.' }
    ],
    scenes: [1, 2, 3, 4, 5, 6, 7].map((n) => ({
      stepNum: n,
      shortTitle: (isEn ? ['Clarify offer', 'Name buyer', 'Log 5 leads', 'Pick 1st step', 'Re-run plan', 'Review drafts', 'Human check'] : ['Precisar oferta', 'Definir comprador', 'Anotar 5 casos', 'Fijar 1er paso', 'Regenerar plan', 'Revisar textos', 'Validar humano'])[n - 1],
      status: isEn ? `Orientation · Step ${n}` : `Orientación · Paso ${n}`,
      buyer: isEn ? `Orientation step ${n} guiding ${biz} from "${rawOffer}" to verifiable sector clarity.` : `Paso de orientación ${n} llevando a ${biz} desde «${rawOffer}» hacia claridad sectorial verificable.`,
      buyerQuote: isEn ? '“Once you tell me specifically what you deliver, I know immediately if it fits.”' : '«Cuando me dices exactamente qué entregas, sé de inmediato si es para mí.»',
      systemProposed: isEn ? 'Holds automation off until offer scope is confirmed.' : 'Mantiene toda automatización apagada hasta confirmar oferta real.',
      teamVisibility: isEn ? 'Prevents building workflows on vague assumptions.' : 'Evita construir flujos sobre supuestos vacíos.'
    })),
    handoffContrast: {
      avoidGeneric: isEn ? `“Hi, we offer ${rawOffer}. Let us know what you need.”` : `«Hola, ofrecemos ${rawOffer}. Díganos qué necesita.»`,
      proposedContextual: isEn ? `“Hi—we specialize in [your exact service] for [your exact buyer] facing [specific problem]. Share two quick details and we will outline clear options.”` : `«Hola, nos enfocamos en [tu servicio exacto] para [tu comprador exacto] cuando enfrentan [problema concreto]. Cuéntanos dos detalles y te orientamos con claridad.»`
    },
    mechanism: isEn
      ? `Orientation notice: we intentionally avoided fabricating a differentiator from "${rawOffer}". State your concrete deliverable and how you deliver it reliably to generate a verifiable differentiator.`
      : `Nota de orientación: evitamos intencionalmente inventar un diferenciador sobre «${rawOffer}». Indica tu entregable concreto y cómo lo ejecutas para construir un diferenciador verificable.`,
    lowRiskFirstStep: isEn ? 'Complete the 3-detail offer sentence and re-generate this diagnostic (takes 60 seconds, zero cost).' : 'Completar la frase de oferta en 3 datos y regenerar este diagnóstico (toma 60 segundos, sin costo).',
    proofChecks: isEn
      ? [
          { title: '1. Exact deliverable', guidance: 'Name the concrete service or product instead of "general services."' },
          { title: '2. Primary buyer', guidance: 'Clarify whether you serve consumers (B2C), businesses (B2B), or both.' },
          { title: '3. Concrete trigger', guidance: 'Name the real situation that prompts buyers to reach out.' }
        ]
      : [
          { title: '1. Entregable exacto', guidance: 'Nombra el producto o servicio concreto en lugar de «servicios generales».' },
          { title: '2. Comprador principal', guidance: 'Indica si atiendes particulares (B2C), empresas (B2B) o ambos.' },
          { title: '3. Detonador concreto', guidance: 'Describe la situación real por la que te buscan tus clientes.' }
        ],
    stackModules: [
      { id: 'stk-01', name: isEn ? 'Offer clarity worksheet (prerequisite)' : 'Hoja de precisión de oferta (requisito previo)', role: isEn ? 'Define exact offer before picking software.' : 'Definir oferta concreta antes de elegir herramientas.', auditCriterion: isEn ? 'Do not buy or configure tools on vague scope.' : 'No contratar ni configurar herramientas con oferta ambigua.' },
      { id: 'stk-02', name: isEn ? '5-inquiry manual log' : 'Registro manual de 5 consultas', role: isEn ? 'Capture real buyer wording first.' : 'Capturar palabras reales de clientes primero.', auditCriterion: isEn ? 'Simple notebook or spreadsheet is enough at orientation stage.' : 'Basta una hoja sencilla en esta etapa.' },
      { id: 'stk-03', name: isEn ? 'Sector library unlock' : 'Desbloqueo de inteligencia sectorial', role: isEn ? 'Matches your refined offer to curated sector intelligence.' : 'Conecta tu oferta precisada con la biblioteca sectorial.', auditCriterion: isEn ? 'Re-validate after updating Group 1.' : 'Volver a validar tras actualizar Grupo 1.' },
      { id: 'stk-04', name: isEn ? 'Baseline tracker (future)' : 'Control base (siguiente paso)', role: isEn ? 'Starts once offer and buyer cohort are confirmed.' : 'Se activa al confirmar oferta y cohorte de comprador.', auditCriterion: isEn ? 'Never invent baseline numbers.' : 'Nunca inventar métricas base.' }
    ],
    readinessStages: [
      { stageKey: 'ready_now', illustrativePct: 3, label: isEn ? 'Ready once offer is clear' : 'Listo al aclarar oferta', angle: isEn ? 'Offer clarity' : 'Claridad inicial', concreteAssetIdea: isEn ? '1-sentence concrete offer statement.' : 'Frase concreta de oferta en 3 datos.' },
      { stageKey: 'comparing', illustrativePct: 17, label: isEn ? 'Comparing specialists' : 'Comparando especialistas', angle: isEn ? 'Specificity wins' : 'Especificidad', concreteAssetIdea: isEn ? 'Clear comparison of what is included once scope is named.' : 'Alcance claro de qué incluye en cuanto definas el servicio.' },
      { stageKey: 'problem_aware', illustrativePct: 20, label: isEn ? 'Feeling a problem' : 'Sintiendo un problema', angle: isEn ? 'Named pain' : 'Problema nombrado', concreteAssetIdea: isEn ? 'Short checklist naming the exact trigger your offer resolves.' : 'Checklist breve nombrando el detonador exacto que resuelves.' },
      { stageKey: 'early_awareness', illustrativePct: 60, label: 'Orientación', angle: isEn ? 'Practical clarity' : 'Claridad práctica', concreteAssetIdea: isEn ? 'Educational note unlocked after specifying your vertical.' : 'Guía educativa desbloqueada al precisar tu giro.' }
    ],
    kitDeliverables: priorities.map((p, idx) => ({ id: `kit-0${idx + 1}`, title: p.deliverable, bottleneckSolved: p.rationale, alignedPriorityId: p.id })).concat([
      { id: 'kit-04', title: isEn ? 'Re-generation guide (Orientation → Level 1/2)' : 'Guía de regeneración (Orientación → Nivel 1/2)', bottleneckSolved: isEn ? 'Unlocks full sector intelligence in 60 seconds.' : 'Desbloquea inteligencia sectorial completa en 60 segundos.', alignedPriorityId: null },
      { id: 'kit-05', title: isEn ? 'Regulatory check reminder' : 'Recordatorio de revisión regulatoria', bottleneckSolved: isEn ? 'Flags whether your real vertical has advertising or permit rules.' : 'Verifica si tu rubro real tiene normas regulatorias.', alignedPriorityId: null }
    ]),
    voice: {
      incomingWa: vs.incomingWa,
      emailSubj: vs.emailSubj,
      socialHook: vs.socialHook,
      objectionQuestion: isEn ? '“What do you actually specialize in?”' : '«¿En qué se especializan exactamente?»',
      objectionWhy: isEn ? 'Honest orientation highlights why sharpening your offer comes before writing persuasive scripts.' : 'La orientación honesta muestra por qué afinar la oferta precede a redactar guiones persuasivos.',
      waFollow: { buyer: vs.waFollowBuyer, default: vs.waFollowDefault, formal: vs.waFollowFormal },
      socialArtwork: { kicker: vs.socialArtworkKicker, headline: vs.socialArtworkHeadline, steps: vs.socialArtworkSteps, footer: `${biz} · ${isEn ? 'Orientation' : 'Orientación'}`, disclaimer: isEn ? 'Orientation placeholder · Update offer to generate vertical artwork' : 'Orientación inicial · Precisa tu oferta para generar pieza sectorial' },
      adScript: {
        title: isEn ? 'Orientation placeholder script (30s)' : 'Guion de orientación inicial (30 s)',
        beats: [
          { timeLabel: '0–4s', beatLabel: isEn ? 'Step 1' : 'Paso 1', text: isEn ? '“Replace generic words like general services with the exact problem you solve.”' : '«Sustituye frases amplias como servicios generales por el problema exacto que resuelves.»' },
          { timeLabel: '5–15s', beatLabel: isEn ? 'Step 2' : 'Paso 2', text: isEn ? '“Name your real buyer and what happens when they delay fixing it.”' : '«Nombra a tu comprador real y qué ocurre si posterga resolverlo.»' },
          { timeLabel: '16–24s', beatLabel: isEn ? 'Step 3' : 'Paso 3', text: isEn ? '“Describe your clear, verifiable first step.”' : '«Describe tu primer paso claro y verificable.»' },
          { timeLabel: '25–30s', beatLabel: isEn ? 'Unlock' : 'Activar', text: isEn ? '“Update Group 1 to generate tailored scripts for your sector.”' : '«Actualiza el Grupo 1 para generar guiones reales de tu sector.»' }
        ]
      },
      tones: buildToneVariants(vs, biz, sanitized.locale)
    },
    q1: {
      prompt: isEn ? 'Which orientation detail will you clarify first?' : '¿Qué dato de orientación vas a precisar primero?',
      options: isEn ? ['Exact product or service', 'Primary buyer type', 'Log last 5 real inquiries', 'Clarify all three'] : ['Producto o servicio exacto', 'Tipo de comprador principal', 'Anotar últimas 5 consultas', 'Aclarar los tres datos'],
      effects: isEn
        ? ['Unlocks sector classification immediately.', 'Separates B2C, B2B, or Mixed strategy.', 'Captures real bottleneck evidence.', 'Upgrades cleanly to Level 1/2 sector intelligence.']
        : ['Desbloquea clasificación sectorial de inmediato.', 'Separa estrategia B2C, B2B o Mixta.', 'Captura evidencia real de tu freno.', 'Escala directo a inteligencia sectorial Nivel 1/2.']
    },
    kpiLongTerm: isEn ? 'Clear offer defined and upgraded to Level 1/2 sector diagnostic' : 'Oferta precisada y diagnóstico actualizado a Nivel 1/2 sectorial',
    verifiedSources: [],
    localApplicabilityNote: isEn
      ? 'Insufficient offer description for sector classification: zero sector sources or assumptions were simulated. Specify your concrete product/service to activate Level 1/2 intelligence.'
      : 'Descripción de oferta insuficiente para clasificación sectorial: cero fuentes ni supuestos sectoriales simulados. Precisa tu producto o servicio concreto para activar inteligencia Nivel 1/2.'
  };
}

function buildAmbiguousIndustryBlueprint(sanitized, classification) {
  const isEn = sanitized.locale === 'en';
  const biz = sanitized.businessName;
  const offer = sanitized.answers.offer.description;
  const chList = Array.isArray(sanitized.answers.channels) && sanitized.answers.channels.length ? sanitized.answers.channels.join(', ') : (isEn ? 'declared channels' : 'canales declarados');
  const hand = sanitized.answers.handling === 'unknown' ? (isEn ? 'current handling' : 'atención actual') : sanitized.answers.handling;
  const base = buildInsufficientOfferBlueprint(sanitized);

  const ambigWeekItems = isEn
    ? [
        { id: 'wk-01', title: 'Tag inquiries by commercial line', beforeManual: `Requests across ${chList} mix distinct lines under one inbox (${hand}).`, afterProposed: 'Add one internal tag per line of business so profitability and close rate can be compared cleanly.', status: 'proposed_inactive', keepHumanNote: 'Owner decides which line is the anchor offer.' },
        { id: 'wk-02', title: 'Separate quoting hours per line', beforeManual: 'Quoting time gets spent equally on high-margin work and low-fit side requests.', afterProposed: 'Track which requests consume quoting hours without closing over 14 days.', status: 'proposed_inactive', keepHumanNote: 'Never automate pricing across distinct business lines.' },
        { id: 'wk-03', title: 'Preserve dated follow-up on active deals', beforeManual: 'Open opportunities cool off during busy weeks.', afterProposed: 'Assign one owner and next dated action per open deal across your declared channels.', status: 'proposed_inactive', keepHumanNote: 'Keep replies personal until positioning is focused.' },
        { id: 'wk-04', title: '15-minute Friday margin review', beforeManual: 'All revenue lines blend together with unclear gross contribution.', afterProposed: 'Review last 5 closed deals by margin, repeat potential, and delivery ease.', status: 'proposed_inactive', keepHumanNote: 'Ground strategy in real margins before adding channels.' }
      ]
    : [
        { id: 'wk-01', title: 'Etiquetar consultas por línea de negocio', beforeManual: `Las solicitudes en ${chList} mezclan líneas distintas en una sola bandeja (${hand}).`, afterProposed: 'Agregar una etiqueta interna por línea para comparar margen y tasa de cierre sin mezclarlas.', status: 'proposed_inactive', keepHumanNote: 'Solo el titular define cuál es la línea ancla.' },
        { id: 'wk-02', title: 'Medir horas de cotización por tipo de encargo', beforeManual: 'Se dedican las mismas horas a cotizar líneas rentables que solicitudes accesorias sin cierre.', afterProposed: 'Registrar durante 14 días qué consultas consumen más tiempo comercial frente a cuáles cierran.', status: 'proposed_inactive', keepHumanNote: 'Nunca automatizar cotizaciones entre líneas incompatibles.' },
        { id: 'wk-03', title: 'Asegurar siguiente acción fechada en oportunidades abiertas', beforeManual: 'Cotizaciones enviadas por correo o referidos se enfrían sin responsable ni fecha.', afterProposed: 'Asignar dueño y fecha de seguimiento a cada oportunidad abierta en tus canales actuales.', status: 'proposed_inactive', keepHumanNote: 'Mantener trato humano hasta confirmar el foco sectorial.' },
        { id: 'wk-04', title: 'Revisión de 15 minutos de margen por línea', beforeManual: 'Los ingresos de distintas líneas se evalúan juntos sin ver rentabilidad real.', afterProposed: 'Revisar las últimas 5 ventas cerradas por margen bruto, repetición y facilidad de entrega.', status: 'proposed_inactive', keepHumanNote: 'Decidir enfoque con evidencia propia antes de invertir en pauta.' }
      ];

  const ambigScenes = isEn
    ? [
        { stepNum: 1, shortTitle: 'Line intake', status: 'Proposed · Stage 1', buyer: `Reaches out via ${chList} asking about one part of ${biz}’s multi-line offer.`, buyerQuote: '“Hi, can you help us with consulting and also quote equipment?”', systemProposed: 'Logs inquiry and tags the specific commercial line requested.', teamVisibility: 'Separates distinct business lines from touch one.' },
        { stepNum: 2, shortTitle: 'Fit check', status: 'Proposed · Stage 2', buyer: 'Clarifies primary goal, decision role, and approximate scope.', buyerQuote: '“Our priority right now is solving the advisory bottleneck first.”', systemProposed: 'Records primary need and flags whether it matches your anchor line.', teamVisibility: 'Prevents bloated hybrid quotes.' },
        { stepNum: 3, shortTitle: 'Scoped reply', status: 'Proposed · Stage 3', buyer: 'Receives focused scope for ONE clear line rather than a confusing menu.', buyerQuote: '“Much clearer focusing on one phase first.”', systemProposed: 'Tracks quote under the isolated commercial line.', teamVisibility: 'Cleaner conversion tracking per line.' },
        { stepNum: 4, shortTitle: 'Dated follow-up', status: 'Proposed · Stage 4', buyer: 'Reviews internally for a few days.', buyerQuote: '“Checking with my partner and replying Thursday.”', systemProposed: 'Schedules dated human follow-up task.', teamVisibility: 'Zero active conversations dropped.' },
        { stepNum: 5, shortTitle: 'Win/loss log', status: 'Proposed · Stage 5', buyer: 'Approves or declines with real feedback.', buyerQuote: '“We approved the focused scope.”', systemProposed: 'Records outcome and real reason by line.', teamVisibility: 'Reveals which line actually converts best.' },
        { stepNum: 6, shortTitle: 'Margin check', status: 'Proposed · Stage 6', buyer: 'Delivery completes smoothly within team bandwidth.', buyerQuote: '“Smooth delivery—thanks.”', systemProposed: 'Logs delivery effort vs gross margin by line.', teamVisibility: 'Identifies true economic anchor line.' },
        { stepNum: 7, shortTitle: 'Vertical unlock', status: 'Proposed · Stage 7', buyer: 'Owner confirms primary commercial line for full vertical diagnostic.', buyerQuote: '“Line A clearly drives most of our margin—let’s focus there.”', systemProposed: 'Upgrades cleanly from hybrid decomposition to full Level 2 sector strategy.', teamVisibility: 'Zero guesswork, 100% aligned model.' }
      ]
    : [
        { stepNum: 1, shortTitle: 'Entrada por línea', status: 'Propuesta · Etapa 1', buyer: `Contacta por ${chList} preguntando por una parte de la oferta multi-giro de ${biz}.`, buyerQuote: '«Hola, ¿nos pueden apoyar con asesoría y también cotizar equipamiento?»', systemProposed: 'Registra la consulta y etiqueta exactamente a qué línea comercial corresponde.', teamVisibility: 'Evita revolver líneas distintas desde el primer mensaje.' },
        { stepNum: 2, shortTitle: 'Aclaración foco', status: 'Propuesta · Etapa 2', buyer: 'Confirma cuál es su prioridad inmediata y quién autoriza.', buyerQuote: '«Lo urgente ahora es resolver primero la parte de gestión y luego ver equipo.»', systemProposed: 'Guarda la necesidad principal y verifica si coincide con tu línea más rentable.', teamVisibility: 'Evita cotizaciones híbridas interminables.' },
        { stepNum: 3, shortTitle: 'Alcance aislado', status: 'Propuesta · Etapa 3', buyer: 'Recibe propuesta clara para UNA sola línea en vez de un menú confuso.', buyerQuote: '«Se entiende mucho mejor empezar por un solo frente claro.»', systemProposed: 'Trazabilidad de cotización dentro de su línea correspondiente.', teamVisibility: 'Métricas limpias por línea comercial.' },
        { stepNum: 4, shortTitle: 'Seguimiento real', status: 'Propuesta · Etapa 4', buyer: 'Pide unos días para validarlo internamente.', buyerQuote: '«Lo reviso con mi socio y confirmo el jueves.»', systemProposed: 'Asigna tarea humana fechada sin automatizaciones invasivas.', teamVisibility: 'Ninguna oportunidad se enfría por olvido.' },
        { stepNum: 5, shortTitle: 'Registro cierre', status: 'Propuesta · Etapa 5', buyer: 'Aprueba o comenta el motivo real si pausa.', buyerQuote: '«Aprobamos la primera etapa enfocada.»', systemProposed: 'Documenta resultado y motivo real por línea.', teamVisibility: 'Muestra con evidencia qué línea sí cierra.' },
        { stepNum: 6, shortTitle: 'Control margen', status: 'Propuesta · Etapa 6', buyer: 'Recibe entrega ordenada dentro de la capacidad real del equipo.', buyerQuote: '«Todo fluyó ordenado y puntual.»', systemProposed: 'Compara esfuerzo operativo frente a margen bruto por línea.', teamVisibility: 'Confirma cuál es tu línea ancla real.' },
        { stepNum: 7, shortTitle: 'Foco Nivel 2', status: 'Propuesta · Etapa 7', buyer: 'El titular confirma la línea prioritaria para regenerar estrategia sectorial completa.', buyerQuote: '«Confirmado: nuestra línea principal es la que deja margen y repetición.»', systemProposed: 'Desbloquea estrategia sectorial Nivel 2 sin suposiciones.', teamVisibility: 'Estrategia 100 % compatible con tu negocio.' }
      ];

  const ambigStack = isEn
    ? [
        { id: 'stk-01', name: 'Multi-line inquiry tagging (lean CRM view)', role: `Separate incoming ${chList} leads by business line before comparing close rates.`, auditCriterion: 'Audit current spreadsheets/inbox first—zero redundant tools.' },
        { id: 'stk-02', name: 'Dated human follow-up tasks', role: 'Keep open quotes tracked cleanly while ambiguity is resolved.', auditCriterion: 'Keep external messaging strictly human-triggered.' },
        { id: 'stk-03', name: '14-day margin & quoting-time log', role: 'Identify which line yields real gross margin and repeatability.', auditCriterion: 'Use observed counts only—never estimated percentages.' },
        { id: 'stk-04', name: 'Selective diagnostic upgrade path', role: 'Re-run only affected sections once anchor line is selected.', auditCriterion: 'Zero Snapshot assumed installed or certified.' }
      ]
    : [
        { id: 'stk-01', name: 'Etiquetado ligero por línea comercial', role: `Separar consultas de ${chList} por línea de negocio antes de comparar cierres.`, auditCriterion: 'Auditar hojas o bandeja actual antes de incorporar herramientas.' },
        { id: 'stk-02', name: 'Tareas humanas fechadas de seguimiento', role: 'Mantener ordenadas las cotizaciones abiertas mientras se confirma la línea ancla.', auditCriterion: 'Todo mensaje externo permanece 100 % humano.' },
        { id: 'stk-03', name: 'Bitácora de 14 días de margen y horas de cotización', role: 'Detectar con evidencia qué línea deja mayor margen bruto y repetibilidad.', auditCriterion: 'Usar solo conteos reales; cero porcentajes supuestos.' },
        { id: 'stk-04', name: 'Actualización selectiva al confirmar foco', role: 'Recalcular solo las secciones retenidas en cuanto elijas línea ancla.', auditCriterion: 'Ningún Snapshot se asume instalado ni certificado.' }
      ];

  if (isEn) {
    return {
      ...base,
      weekItems: ambigWeekItems,
      scenes: ambigScenes,
      stackModules: ambigStack,
      heroHeadlines: [
        ['Decompose your offer lines first ', 'so we never prescribe the wrong vertical plan.'],
        ['Isolate your highest-margin revenue line ', 'before designing funnels or copy.'],
        ['Sharp diagnostic questions beat ', 'generic advice on multi-line businesses.']
      ],
      lead: `${biz} described a multi-line or cross-industry offer ("${offer}") without a single confirmed vertical. Because credibility comes before completeness, we intentionally withheld industry-specific guesses and structured a hybrid diagnostic combining targeted strategic questions with operational decomposition—zero simulated sector sources.`,
      thesis: `When one business combines several commercial lines (${offer}), guessing a single vertical produces incompatible recommendations. Isolating which line carries the highest real gross margin, who signs off, and where execution capacity bottlenecks unlocks sharp strategy fast.`,
      novelDiscoveries: [
        `Multi-line offers like "${offer}" almost always hide one profitable anchor line subsidized by noisy side requests—isolating the anchor line first prevents building mismatched campaigns.`,
        `Refusing to guess an industry protects you from generic templates: answering 3 targeted diagnostic questions about margin, buyer authority, and capacity immediately separates valid opportunities from distractions.`
      ],
      priorities: [
        { id: 'prio-01', title: 'Isolate the single commercial line with highest real margin and repeatability', rationale: 'Multi-vertical descriptions blend incompatible tickets, buying cycles, and objections; focusing on one anchor line first unlocks credible strategy.', action: 'Rank your current lines by gross margin, close consistency, and delivery ease to pick ONE primary line for your next 30-day diagnostic.', deliverable: 'Primary commercial line & profitability focus decision', indicator: 'Single anchor line isolated with distinct buyer and margin clarity' },
        { id: 'prio-02', title: 'Clarify buyer authority, sales cycle, and primary objection per line', rationale: 'Mixing advisory, product, or equipment sales under one pitch creates confused messaging; separating who signs off clarifies qualification immediately.', action: 'Answer the 2–3 strategic buyer questions in Sections 02–04 using your last 5 closed deals.', deliverable: 'Confirmed buyer-authority and objection brief', indicator: 'Core buyer role and top pre-close objection confirmed from real deals' },
        { id: 'prio-03', title: 'Choose progressive completion or a 15-minute specialist scoping call', rationale: 'Rather than filling a long form, either refine 2–3 strategic answers here or walk through your multi-line structure directly with a 10xteam specialist.', action: 'Pick the commercial path that fits your schedule—zero trial or automation is activated until your model is clear.', deliverable: 'Scoped Level 2 diagnostic or specialist scoping summary', indicator: 'Ambiguity resolved into verified vertical/model focus' }
      ],
      mechanism: `Credibility-first notice: a verifiable differentiator cannot be drafted responsibly across an ambiguous multi-line offer ("${offer}"). Isolate your primary revenue line first so differentiation rests on concrete execution proof.`,
      localApplicabilityNote: 'Ambiguous multi-line offer pending clarification: ZERO sector sources were simulated. Complete 2–3 strategic questions progressively or request a specialist call to unlock tailored vertical strategy.'
    };
  }

  return {
    ...base,
    weekItems: ambigWeekItems,
    scenes: ambigScenes,
    stackModules: ambigStack,
    heroHeadlines: [
      ['Separa primero tus líneas de ingreso ', 'para no recetar la estrategia equivocada.'],
      ['Aísla la línea más rentable ', 'antes de diseñar embudos o mensajes.'],
      ['Preguntas estratégicas precisas valen más ', 'que consejos genéricos en un negocio mixto.']
    ],
    lead: `${biz} declaró una oferta amplia o multi-giro («${offer}») sin una industria única confirmada. Como la credibilidad tiene prioridad absoluta sobre llenar texto, retuvimos intencionalmente supuestos sectoriales y estructuramos un diagnóstico híbrido con preguntas estratégicas concretas y cero fuentes sectoriales simuladas.`,
    thesis: `Cuando un negocio agrupa líneas distintas («${offer}»), adivinar un solo giro genera recomendaciones incompatibles con tu operación. Aislar qué línea deja mayor margen bruto real, quién autoriza la compra y dónde está el tope de capacidad destraba una estrategia seria sin relleno.`,
    novelDiscoveries: [
      `Las ofertas multi-giro como «${offer}» casi siempre esconden una línea ancla rentable mezclada con solicitudes accesorias que consumen margen; aislar la línea ancla primero evita campañas desenfocadas.`,
      `No adivinar tu industria protege tu tiempo: responder 2–3 preguntas estratégicas sobre rentabilidad, decisor real y capacidad de entrega aporta mucho más criterio consultivo que una plantilla genérica.`
    ],
    priorities: [
      { id: 'prio-01', title: 'Aislar la línea comercial principal con mayor margen bruto y repetibilidad', rationale: 'Una descripción multi-giro mezcla tickets, ciclos y objeciones incompatibles; enfocar una sola línea ancla primero permite emitir estrategia confiable.', action: 'Ordenar tus líneas actuales por margen neto, facilidad de entrega y repetición para elegir UNA línea prioritaria para el piloto de 30 días.', deliverable: 'Decisión de línea comercial ancla y enfoque de rentabilidad', indicator: 'Línea principal aislada con comprador y margen diferenciados' },
      { id: 'prio-02', title: 'Descomponer decisor real, ciclo de compra y objeción principal de esa línea', rationale: 'Mezclar asesoría, productos o equipamiento bajo un mismo guion diluye la propuesta de valor; aclarar quién firma define cómo calificar.', action: 'Responder las 2–3 preguntas estratégicas de las secciones 02–04 apoyándote en tus últimas 5 ventas cerradas.', deliverable: 'Ficha confirmada de decisor y objeción crítica', indicator: 'Decisor principal y objeción previa al cierre confirmados con casos reales' },
      { id: 'prio-03', title: 'Elegir completado progresivo o llamada breve con un especialista de 10xteam', rationale: 'Sin convertir esto en otro formulario largo, puedes precisar 2–3 datos aquí mismo o descomponer tu modelo multi-línea en llamada directa.', action: 'Seleccionar la alternativa que mejor se ajuste a tu tiempo; nada se activa ni cobra hasta tener claridad real.', deliverable: 'Diagnóstico actualizado a Nivel 2 o resumen de sesión consultiva', indicator: 'Ambigüedad resuelta hacia un modelo comercial verificable' }
    ],
    mechanism: `Criterio de credibilidad: no corresponde redactar un diferenciador sobre una oferta multi-giro ambigua («${offer}»). Al aislar tu línea principal anclaremos el diferenciador en hechos demostrables de tu entrega.`,
    localApplicabilityNote: 'Oferta ambigua o multi-giro pendiente de aclaración: CERO fuentes sectoriales simuladas. Completa 2–3 preguntas estratégicas progresivamente o solicita una llamada con un especialista para activar inteligencia sectorial real.'
  };
}

export function synthesizeBlueprintV11(sanitized, classification, levelInfo) {
  if (classification.mode === 'insufficient_offer') {
    return buildInsufficientOfferBlueprint(sanitized);
  }
  if (classification.mode === 'ambiguous_industry') {
    return buildAmbiguousIndustryBlueprint(sanitized, classification);
  }
  if (classification.mode === 'curated_card') {
    return buildCuratedBlueprint(sanitized, classification, levelInfo);
  }
  return buildUncatalogedArchetypeBlueprint(sanitized, classification, levelInfo);
}
