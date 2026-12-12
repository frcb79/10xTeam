/**
 * P1.1 Offer-to-Sector & Commercial-Model Classifier.
 *
 * Key rules:
 * 1. If offerSufficiency.sufficient === false -> returns honest `insufficient_offer` mode (never fakes a vertical).
 * 2. Matches compact curated sector cards using weighted strong/support domain signals + commercial model disambiguation.
 * 3. When `answers.offer.industry` is null (or doesn't explicitly name the matched card), EVERY inferred classification
 *    carries `classificationProvenance: 'inferred_from_offer_hypothesis'` (explicitly hypothesis pending confirmation).
 * 4. When no curated card matches a concrete offer (e.g. bespoke acoustic panels), resolves an offer-grounded
 *    uncataloged operating archetype with ZERO simulated sector sources (`verifiedSources: []`).
 */

import { normalizeText } from './sanitizer-v1.1.mjs';

function scoreCard(card, textNorm) {
  let score = 0;
  const matched = [];
  for (const kw of card.matchSignals.strong || []) {
    const k = normalizeText(kw);
    if (k && textNorm.includes(k)) {
      score += 5;
      matched.push(kw);
    }
  }
  for (const kw of card.matchSignals.support || []) {
    const k = normalizeText(kw);
    if (k && textNorm.includes(k)) {
      score += 2;
      matched.push(kw);
    }
  }
  return { score, matched };
}

function resolveUncatalogedArchetype(offerNorm, buyerProfile) {
  if (/(acustic|panel|carpinter|fabricac|taller|madera|mueble|instalac|dise[nñ]o a medida|custom|studio|wood|acoustic|craft|fabrication|lighting|signage)/.test(offerNorm)) {
    return {
      archetypeId: 'uncataloged_custom_fabrication',
      commercialModelKey: 'uncataloged_bespoke_project_fabrication',
      labelEs: 'Fabricación e instalación a medida (subsector no catalogado — hipótesis operativa)',
      labelEn: 'Custom fabrication & project installation (uncataloged subsector — operating hypothesis)'
    };
  }
  if (/(mantenimiento|reparacion|instalacion|calibracion|tecnico|soporte en sitio|plomeria|electric|climatizacion|hvac|refrigeracion|repair|field service|maintenance)/.test(offerNorm)) {
    return {
      archetypeId: 'uncataloged_field_service',
      commercialModelKey: 'uncataloged_field_service_maintenance',
      labelEs: 'Servicio técnico en sitio y mantenimiento (subsector no catalogado — hipótesis operativa)',
      labelEn: 'On-site technical service & maintenance (uncataloged subsector — operating hypothesis)'
    };
  }
  return {
    archetypeId: 'uncataloged_general_offer',
    commercialModelKey: buyerProfile === 'B2B' ? 'uncataloged_b2b_offer' : buyerProfile === 'Mixed' ? 'uncataloged_mixed_offer' : 'uncataloged_commercial_offer',
    labelEs: 'Actividad comercial no catalogada aún (hipótesis operativa basada en tu oferta)',
    labelEn: 'Uncataloged commercial vertical (operating hypothesis grounded in your offer)'
  };
}

export function classifyBusinessOffer(sanitized, offerSufficiency, sectorCards) {
  const a = sanitized.answers;
  const locale = sanitized.locale;

  if (!offerSufficiency.sufficient) {
    return {
      mode: 'insufficient_offer',
      card: null,
      sectorId: 'insufficient_offer_orientation',
      commercialModelKey: 'insufficient_offer_orientation',
      classificationProvenance: 'insufficient_offer',
      researchStatus: 'insufficient_offer_no_sector_research',
      snapshotRefId: 'snapref-uncataloged-lean-core',
      industryDisplay: locale === 'en'
        ? 'Offer pending specification (initial orientation)'
        : 'Oferta pendiente de precisar (orientación inicial)',
      inferredSignals: [],
      isMixedAutomotiveFleet: false
    };
  }

  const industryNorm = normalizeText(a.offer.industry || '');
  const offerNorm = normalizeText(a.offer.description || '');
  const buyerDescNorm = normalizeText(`${a.buyer.description || ''} ${(a.buyer.segments || []).map((s) => s.description || '').join(' ')}`);
  const fullNorm = `${industryNorm} ${offerNorm} ${buyerDescNorm}`.trim();

  const scored = sectorCards.map((card) => {
    const indScore = industryNorm ? scoreCard(card, industryNorm) : { score: 0, matched: [] };
    const fullScore = scoreCard(card, fullNorm);
    let adjusted = fullScore.score + indScore.score;

    // Smart same-industry commercial-model disambiguation
    if (card.sectorId === 'independent_commercial_consulting') {
      if (a.buyer.profile === 'Freelancer' || /(independiente|solo|freelancer|solopreneur)/.test(fullNorm)) adjusted += 4;
      if (a.buyer.profile === 'B2B' && /(firma|despacho|comite|equipo|operations consulting|advisory firm|consulting firm)/.test(fullNorm)) adjusted -= 5;
    }
    if (card.sectorId === 'b2b_advisory_consulting_firm') {
      if (a.buyer.profile === 'B2B' && /(consultor|advisory|consulting|operaciones|procesos|revenue)/.test(fullNorm) && !/(independiente|solo|freelancer)/.test(fullNorm)) adjusted += 4;
      if (a.buyer.profile === 'Freelancer') adjusted -= 6;
    }
    if (card.sectorId === 'preventive_and_occupational_clinic') {
      if (a.buyer.profile === 'Mixed' && /(clinica|clínica|medic|salud|clinic|health)/.test(fullNorm) && !/(dental|odont|implante)/.test(fullNorm)) adjusted += 5;
    }
    if (card.sectorId === 'dentistry_implants_rehab') {
      if (/(ocupacional|occupational|examenes de ingreso|pre-employment)/.test(fullNorm)) adjusted -= 6;
    }
    if (card.sectorId === 'ecommerce_high_ticket_durable') {
      if (/(ecommerce|e-commerce|tienda en linea|tienda en línea|online store)/.test(fullNorm) && /(mobiliario|escritorio|silla|ergonom|equipo|ticket alto|durable|standing desk|studio|furniture|high-ticket)/.test(fullNorm)) adjusted += 5;
    }
    if (card.sectorId === 'ecommerce_consumable_repeat') {
      if (/(ecommerce|e-commerce|tienda en linea|tienda en línea|online store)/.test(fullNorm) && /(consumible|recompra|suscrip|suplemento|cafe|café|skincare|mascota|consumable|repeat|replenish|subscription|coffee)/.test(fullNorm)) adjusted += 5;
      // Avoid misclassifying espresso machine maintenance as coffee ecommerce
      if (/(mantenimiento|calibracion|calibración|reparacion|maquinas de cafe|máquinas de café|espresso machine|maintenance)/.test(fullNorm)) adjusted -= 8;
    }

    return { card, score: adjusted, indScore: indScore.score, matched: [...new Set([...indScore.matched, ...fullScore.matched])] };
  });

  // Detect ambiguous multi-vertical offers BEFORE picking a single vertical blindly!
  const ambiguousPattern = /(soluciones integrales|multiples servicios|múltiples servicios|asesoria.*distribucion|asesoría.*distribución|tecnologia.*gestion.*equipamiento|tecnología.*gestión.*equipamiento|consulting.*and.*equipment|integrated business solutions|varios rubros|distintas industrias)/i;
  const distinctStrongMatches = scored.filter((s) => s.score >= 4);
  const top = [...scored].sort((x, y) => y.score - x.score)[0];
  const second = [...scored].sort((x, y) => y.score - x.score)[1];
  const isCloseTieAcrossUnrelated = top && second && top.score >= 4 && second.score >= 4 &&
    Math.abs(top.score - second.score) <= 2 &&
    top.card.parentCategory !== second.card.parentCategory &&
    !a.offer.industry;

  if ((ambiguousPattern.test(fullNorm) && !a.offer.industry && (!top || top.score < 9)) || isCloseTieAcrossUnrelated) {
    return {
      mode: 'ambiguous_industry',
      card: null,
      sectorId: 'ambiguous_industry_clarification',
      commercialModelKey: 'ambiguous_pending_clarification',
      classificationProvenance: 'ambiguous_industry_clarification',
      researchStatus: 'ambiguous_offer_pending_clarification',
      snapshotRefId: 'snapref-uncataloged-lean-core',
      industryDisplay: locale === 'en'
        ? 'Ambiguous multi-line offer (clarification required before vertical diagnosis)'
        : 'Oferta ambigua o multi-giro (aclaración requerida antes de diagnosticar sector)',
      candidateSectors: distinctStrongMatches.slice(0, 3).map((x) => x.card.sectorId),
      inferredSignals: offerSufficiency.matchedSignals,
      isMixedAutomotiveFleet: false
    };
  }

  scored.sort((x, y) => y.score - x.score);

  // Require at least 4 points (e.g. 1 strong keyword or 2 support keywords) to prevent false vertical matches!
  if (top && top.score >= 4) {
    const declaredMatch = Boolean(a.offer.industry) && top.indScore >= 2;
    const isMixedAutomotiveFleet = top.card.sectorId === 'automotive_dealership' &&
      (a.buyer.profile === 'Mixed' || /(flotilla|flotillas|fleet|fleets)/.test(fullNorm));

    const commercialModelKey = isMixedAutomotiveFleet
      ? 'automotive_mixed_retail_and_fleet'
      : top.card.commercialModelKey;

    const industryDisplay = declaredMatch
      ? a.offer.industry
      : `${top.card.labels[locale]} (${locale === 'en' ? 'inferred hypothesis — confirm' : 'hipótesis inferida — confirmar'})`;

    return {
      mode: 'curated_card',
      card: top.card,
      sectorId: top.card.sectorId,
      commercialModelKey,
      classificationProvenance: declaredMatch ? 'declared_catalog_match' : 'inferred_from_offer_hypothesis',
      researchStatus: top.card.researchStatus,
      snapshotRefId: top.card.snapshotRefId,
      industryDisplay,
      inferredSignals: top.matched,
      isMixedAutomotiveFleet
    };
  }

  // Truly uncataloged sector -> offer-grounded operating archetype with ZERO simulated sector sources
  const arch = resolveUncatalogedArchetype(fullNorm, a.buyer.profile);
  return {
    mode: 'uncataloged_archetype',
    card: null,
    archetype: arch,
    sectorId: arch.archetypeId,
    commercialModelKey: arch.commercialModelKey,
    classificationProvenance: 'uncataloged_archetype_hypothesis',
    researchStatus: 'not_cataloged_archetype_hypothesis',
    snapshotRefId: 'snapref-uncataloged-lean-core',
    industryDisplay: a.offer.industry
      ? `${a.offer.industry} (${locale === 'en' ? 'not yet cataloged — provisional' : 'aún no catalogado — provisional'})`
      : (locale === 'en' ? arch.labelEn : arch.labelEs),
    inferredSignals: offerSufficiency.matchedSignals,
    isMixedAutomotiveFleet: false
  };
}

/**
 * Determines progressive intelligence level (Level 1 minimal vs Level 2 personalized declared vs Orientation).
 * Keeps 14 sections in ALL levels while differentiating depth, provenance, and certainty.
 */
export function determineIntelligenceLevel(sanitized, classification, hasEnrichment = false) {
  if (classification.mode === 'insufficient_offer') {
    return {
      intelligenceLevel: 'insufficient_offer_orientation',
      certaintyLevel: 'orientation_pending_offer_clarity',
      currentLevelShort: 'orientation',
      status: 'orientation_needed'
    };
  }

  const a = sanitized.answers;
  let declaredRichness = 0;
  if (a.offer.industry) declaredRichness += 1;
  if (a.buyer.profile !== 'unknown') declaredRichness += 1;
  if (a.buyer.description || (a.buyer.segments && a.buyer.segments.length === 2)) declaredRichness += 1;
  if (a.motivation) declaredRichness += 1;
  if (a.goal !== 'unknown') declaredRichness += 1;
  if (a.obstacle !== 'unknown') declaredRichness += 1;
  if (Array.isArray(a.channels) && a.channels.length > 0) declaredRichness += 1;
  if (a.handling !== 'unknown') declaredRichness += 1;

  // Level 2 requires substantial declared business context (6+ of 8 context signals) or active enrichment
  const isLevel2 = hasEnrichment || declaredRichness >= 6;
  return isLevel2
    ? {
        intelligenceLevel: 'level_2_personalized_declared',
        certaintyLevel: 'declared_tailored_hypothesis',
        currentLevelShort: 'level_2',
        status: hasEnrichment ? 'enriched' : 'preliminary'
      }
    : {
        intelligenceLevel: 'level_1_sector_intelligence',
        certaintyLevel: 'exploratory_sector_hypothesis',
        currentLevelShort: 'level_1',
        status: 'preliminary'
      };
}
