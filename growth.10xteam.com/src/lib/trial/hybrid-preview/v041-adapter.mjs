// Pure, read-only ID & provenance adapter projecting real `dv-output/1.1` payloads
// into sanitized V0.4.1 React component props.
// - Adapts strictly by section ID (`s01`..`s14`), priority ID (`prio-01`..`prio-03`), and provenance — never by fragile position.
// - Strips ALL "Solo LAB" controls, internalTrace, diagnosticId, snapshotReferenceMapping, and internalQuestionLibrary.
// - Never converts engine text into raw unescaped HTML.
// - Preserves economicScenario status truthfully (`declared` vs `illustrative` vs `insufficient`) so UI never invents real metrics.

export const CLEAN_PRODUCTION_CHROME = Object.freeze({
  es: Object.freeze({
    s2Method: 'Cinco ángulos prácticos para reconocer a quién atender primero y qué solicitudes filtrar.',
    s4Method: 'Cuatro comprobaciones concretas antes de decidir (una señal aislada no prueba certeza).',
    s6Method: 'Recorrido operativo propuesto en siete etapas con retención y traspaso humano contextual.',
    s10Method: 'Referencia ilustrativa de cuatro momentos de compra (no es una medición de tu mercado local).',
    s12Lead: 'Cinco borradores concretos escritos para un comprador real con hechos verificables. Son borradores revisables: no se han enviado.',
    s12AdSub: 'Guion breve · Borrador revisable',
    s12SocialFoot: 'Publicación editorial · Borrador revisable',
    s12EmailFoot: 'Correo útil · Borrador revisable',
    whyRecommendedToggle: 'Por qué te lo recomendamos',
  }),
  en: Object.freeze({
    s2Method: 'Five practical lenses to recognize whom to prioritize and which inquiries to filter out.',
    s4Method: 'Four concrete checks buyers verify before committing (one isolated signal does not prove certainty).',
    s6Method: 'Proposed seven-stage operating journey with retention loop and contextual human handoff.',
    s10Method: 'Illustrative split across four buyer readiness stages (not a measurement of your local market).',
    s12Lead: 'Five tailored drafts written for one real buyer using verifiable facts. Sample drafts only—never sent.',
    s12AdSub: 'Short script · Editable draft',
    s12SocialFoot: 'Editorial post · Editable draft',
    s12EmailFoot: 'Helpful email · Editable draft',
    whyRecommendedToggle: 'Why we recommend this',
  }),
});

function redactText(val) {
  return String(val ?? '')
    .replace(/snapref-[a-z0-9-]+/gi, '[referencia-interna-no-publica]')
    .replace(/\binternalTrace\b/gi, '[redacted]')
    .replace(/\bdiagnosticId\b/gi, '[redacted]')
    .replace(/\bdv_[a-z0-9]{12,32}\b/gi, '[redacted]')
    .replace(/\bconfirmedHashes\b/gi, '[redacted]');
}

function stripHtmlTags(val) {
  return redactText(val).replace(/<[^>]*>/g, '');
}

function sanitizeArray(arr, mapFn) {
  return Array.isArray(arr) ? arr.map(mapFn) : [];
}

function safeHttpsUrl(url) {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export function toSanitizedV041ViewModel(output, { sourceVersion = 0, requestedPlan = '' } = {}) {
  if (!output || (output.schemaVersion !== 'dv-output/1.1' && output.schemaVersion !== 'dv-output/1.0')) {
    throw new Error('Expected valid dv-output/1.1 or dv-output/1.0 payload');
  }

  const locale = output.locale === 'en' ? 'en' : 'es';
  const sectionsById = new Map((output.sections || []).map((s) => [s.id, s]));
  const prioById = new Map((output.priorities || []).map((p) => [p.id, p]));
  const focus = output.focusState || {};
  const orderedIds = Array.isArray(focus.orderedPriorityIds)
    ? focus.orderedPriorityIds.filter((id) => prioById.has(id))
    : [...prioById.keys()];

  const sanitizePriority = (p) =>
    p
      ? {
          id: p.id,
          title: redactText(p.title),
          rationale: redactText(p.rationale),
          action: redactText(p.action),
          deliverable: redactText(p.deliverable),
          indicator: redactText(p.indicator),
          basisIds: Array.isArray(p.basisIds) ? p.basisIds.map(redactText) : [],
        }
      : null;

  const orderedPriorities = orderedIds.map((id) => sanitizePriority(prioById.get(id))).filter(Boolean);
  const allPrioritiesById = Object.fromEntries(
    [...prioById.entries()].map(([id, p]) => [id, sanitizePriority(p)])
  );

  const getSec = (id) => sectionsById.get(id) || null;
  const secMeta = (id) => {
    const s = getSec(id);
    if (!s) {
      return {
        id,
        order: Number(id.slice(1)) || 0,
        title: '',
        summary: '',
        provenanceLabel: '',
        whyRecommendedBusiness: '',
        outcome: 'strategic_questions_with_purpose',
        recommendationWithheld: true,
        rationale: '',
        strategicQuestions: [],
      };
    }
    const es = s.evidenceSufficiency || {};
    return {
      id: s.id,
      order: s.order,
      title: redactText(s.title),
      summary: redactText(s.summary),
      provenanceLabel: redactText(s.provenanceLabel),
      whyRecommendedBusiness: redactText(s.whyRecommendedBusiness),
      outcome: es.outcome || 'unknown',
      recommendationWithheld: Boolean(es.recommendationWithheld),
      rationale: redactText(es.rationale || ''),
      strategicQuestions: sanitizeArray(es.strategicQuestions, (q) => ({
        questionId: redactText(q.questionId),
        dimension: redactText(q.dimension),
        question: redactText(q.question),
        whatItUnlocks: redactText(q.whatItUnlocks),
      })),
    };
  };

  const s01 = getSec('s01')?.payload || {};
  const s02 = getSec('s02')?.payload || {};
  const s03 = getSec('s03')?.payload || {};
  const s04 = getSec('s04')?.payload || {};
  const s05 = getSec('s05')?.payload || {};
  const s06 = getSec('s06')?.payload || {};
  const s07 = getSec('s07')?.payload || {};
  const s08 = getSec('s08')?.payload || {};
  const s09 = getSec('s09')?.payload || {};
  const s10 = getSec('s10')?.payload || {};
  const s11 = getSec('s11')?.payload || {};
  const s12 = getSec('s12')?.payload || {};
  const s13 = getSec('s13')?.payload || {};
  const s14 = getSec('s14')?.payload || {};

  const sectionOrder = [
    's01', 's02', 's03', 's04', 's05', 's06', 's07',
    's08', 's09', 's10', 's11', 's12', 's13', 's14',
  ];
  const sectionsMetaById = Object.fromEntries(sectionOrder.map((id) => [id, secMeta(id)]));

  const sectorSources = sanitizeArray(
    (output.evidence || []).filter((e) => e.kind === 'sector'),
    (e) => ({
      id: redactText(e.id),
      sourceRef: redactText(e.sourceRef),
      region: redactText(e.region),
      summary: redactText(e.summary),
      url: safeHttpsUrl(e.url),
    })
  );

  const factsByKey = sanitizeArray(output.facts, (f) => ({
    id: redactText(f.id),
    key: redactText(f.key),
    label: redactText(f.label),
    value: Array.isArray(f.value)
      ? f.value.map(redactText).join(', ')
      : f.value === null || f.value === undefined
        ? null
        : redactText(f.value),
    status: f.status || 'unknown',
  }));

  const ds = output.diagnosticSufficiency || null;
  const sanitizedSufficiency = ds
    ? {
        outcome: ds.outcome,
        hybridDiagnostic: Boolean(ds.hybridDiagnostic),
        withheldSectionsCount: Number(ds.withheldSectionsCount || 0),
        credibilityPrincipleNote: redactText(ds.credibilityPrincipleNote),
        initialPriorityQuestions: sanitizeArray(ds.initialPriorityQuestions, (q) => ({
          priorityRank: Number(q.priorityRank || 0),
          questionId: redactText(q.questionId),
          primarySectionId: redactText(q.primarySectionId),
          dimension: redactText(q.dimension),
          question: redactText(q.question),
          whatItUnlocks: redactText(q.whatItUnlocks),
          unlocksSections: sanitizeArray(q.unlocksSections, redactText),
        })),
        questionGovernance: ds.questionGovernance
          ? {
              maxInitialVisibleQuestions: Number(ds.questionGovernance.maxInitialVisibleQuestions || 5),
              initialVisibleQuestionsCount: Number(ds.questionGovernance.initialVisibleQuestionsCount || 0),
              questionsAreMandatory: false,
              demonstrationPurposeNote: redactText(ds.questionGovernance.demonstrationPurposeNote),
            }
          : null,
        commercialAlternatives: sanitizeArray(ds.commercialAlternatives, (a) => ({
          alternativeId: redactText(a.alternativeId),
          label: redactText(a.label),
          description: redactText(a.description),
          requiresCompletingQuestions: false,
          activatesTrialOrAutomation: false,
        })),
      }
    : null;

  const econ = output.economicScenario || null;
  const sanitizedScenario = econ
    ? {
        status: econ.status || 'insufficient',
        hasDeclaredEconomics: econ.status === 'declared',
        currency: econ.currency === 'USD' ? 'USD' : 'MXN',
        ticketCurrency: econ.ticketCurrency === 'USD' ? 'USD' : 'MXN',
        cohortScope: redactText(econ.cohortScope),
        segmentIsolationRequired: Boolean(econ.segmentIsolationRequired),
        activeSegment: econ.activeSegment || 'single',
        inputs: {
          monthlyLeads: typeof econ.inputs?.monthlyLeads === 'number' ? econ.inputs.monthlyLeads : null,
          ticket: typeof econ.inputs?.ticket === 'number' ? econ.inputs.ticket : null,
          conversionPct: typeof econ.inputs?.conversionPct === 'number' ? econ.inputs.conversionPct : null,
          upliftPp: typeof econ.inputs?.upliftPp === 'number' ? econ.inputs.upliftPp : 2,
          grossMarginBand: econ.inputs?.grossMarginBand ?? null,
        },
        computed: econ.computed ? { ...econ.computed } : null,
        disclaimer: redactText(econ.disclaimer),
        invalidPrintNotice: redactText(econ.invalidPrintNotice),
      }
    : null;

  const sanitizeTones = (tonesObj) => {
    if (!tonesObj || typeof tonesObj !== 'object') return { base: [] };
    const out = {};
    for (const key of ['base', 'direct', 'warm', 'formal']) {
      if (Array.isArray(tonesObj[key])) {
        out[key] = tonesObj[key].map(redactText);
      }
    }
    return out;
  };

  return {
    schemaVersion: output.schemaVersion,
    sourceVersion,
    revision: Number(output.revision || 1),
    locale,
    requestedPlan: ['growth', 'scale'].includes(requestedPlan) ? requestedPlan : null,
    intelligenceLevel: output.intelligenceLevel || 'level_1_sector_intelligence',
    certaintyLevel: output.certaintyLevel || 'exploratory_sector_hypothesis',
    generationMode: output.generationMode || 'local_deterministic_compositional',
    engineMaturityNotice: redactText(output.engineMaturityNotice),
    labControlsRemoved: true,
    serverPdfStatus: 'pending_not_implemented',
    chrome: CLEAN_PRODUCTION_CHROME[locale],
    diagnosticSufficiency: sanitizedSufficiency,
    sectionsMetaById,
    facts: factsByKey,
    strategicFocusState: {
      focusIdx: Number.isInteger(focus.focusIdx) ? focus.focusIdx : 0,
      activePriorityId: focus.activePriorityId || orderedPriorities[0]?.id || 'prio-01',
      userPicked: Boolean(focus.userPicked),
      focusToWeek: Array.isArray(focus.focusToWeek) ? focus.focusToWeek.slice(0, 3) : [0, 1, 2],
      focusToKit: Array.isArray(focus.focusToKit) ? focus.focusToKit.slice(0, 3) : [0, 1, 2],
      kitOptToFocus: Array.isArray(focus.kitOptToFocus) ? focus.kitOptToFocus.slice(0, 3) : [0, 1, 2],
      syncedWeekIdx: Number.isInteger(focus.syncedWeekIdx) ? focus.syncedWeekIdx : 0,
      syncedKitIdx: Number.isInteger(focus.syncedKitIdx) ? focus.syncedKitIdx : 0,
      orderedPriorityIds: orderedIds,
      orderedPriorities,
      prioritiesById: allPrioritiesById,
    },
    components: {
      DiscoveryHeroBlock: {
        businessName: redactText(output.businessContext?.businessName || ''),
        buyerProfile: redactText(output.businessContext?.buyerProfile || 'unknown'),
        industryDisplay: redactText(output.businessContext?.industryDisplay || ''),
        classificationProvenance: redactText(output.businessContext?.classificationProvenance || 'unknown'),
        heroHeadlines: sanitizeArray(s01.heroHeadlines, (pair) =>
          Array.isArray(pair) ? pair.map(redactText) : [redactText(pair), '']
        ),
        heroFlows: sanitizeArray(s01.heroFlows, (nodes) =>
          Array.isArray(nodes) ? nodes.map(redactText) : []
        ),
        lead: redactText(s01.lead || ''),
      },
      ExecutiveSummarySplit: {
        thesis: redactText(s01.thesis || ''),
        novelDiscoveries: sanitizeArray(s01.novelDiscoveries, redactText),
        declaredFacts: sanitizeArray(s01.declaredSummary, (row) => ({
          key: redactText(row.key),
          label: redactText(row.label),
          value: row.value === null || row.value === undefined ? null : redactText(row.value),
          status: row.status || 'unknown',
        })),
        sectorBrief: redactText(s01.sectorBrief || ''),
        sources: sectorSources,
        publicCompanyInfoStatus: redactText(output.businessContext?.publicCompanyInfoStatus || 'not_queried'),
        publicCompanyNote: redactText(s01.publicCompanyNote || ''),
        contradictions: sanitizeArray(output.businessContext?.contradictionsDetected, (c) => ({
          code: redactText(c.code),
          fields: sanitizeArray(c.fields, redactText),
          note: redactText(c.note),
          clarificationQuestion: redactText(c.clarificationQuestion),
        })),
        clarificationGuide: s01.clarificationGuide ? redactText(s01.clarificationGuide) : null,
      },
      IcpFiveLayerStack: {
        layers: sanitizeArray(s02.layers, (l) => ({
          index: Number(l.index || 0),
          name: redactText(l.name),
          subtitle: redactText(l.subtitle),
          text: redactText(l.text),
          provenanceTag: redactText(l.provenanceTag || 'hypothesis'),
          chips: sanitizeArray(l.chips, redactText),
        })),
        antiIcpPolicy: redactText(s02.antiIcpPolicy || ''),
        highRiskSignals: sanitizeArray(s02.highRiskSignals, redactText),
        segmentBreakdown: s02.segmentBreakdown
          ? {
              note: redactText(s02.segmentBreakdown.note || ''),
              segments: sanitizeArray(s02.segmentBreakdown.segments, (sg) => ({
                kind: redactText(sg.kind),
                description: sg.description ? redactText(sg.description) : null,
              })),
            }
          : null,
      },
      BuyerPortraitDossier: {
        personas: sanitizeArray(s03.personas, (p) => ({
          id: redactText(p.id),
          segmentKind: redactText(p.segmentKind || 'single'),
          name: redactText(p.name),
          role: redactText(p.role),
          thought: redactText(p.thought),
          seek: redactText(p.seek),
          worry: redactText(p.worry),
          postpone: redactText(p.postpone),
          trust: redactText(p.trust),
          help: redactText(p.help),
          isHypothesis: p.isHypothesis !== false,
        })),
      },
      BeliefProgressionLadder: {
        beliefs: sanitizeArray(s04.beliefs, (b) => ({
          id: redactText(b.id),
          belief: redactText(b.belief),
          asset: redactText(b.asset),
          argument: redactText(b.argument),
          signal: redactText(b.signal),
          isolatedSignalNote: b.isolatedSignalNote ? redactText(b.isolatedSignalNote) : null,
        })),
      },
      WeekBeforeAfterCards: {
        items: sanitizeArray(s05.weekItems, (w) => ({
          id: redactText(w.id),
          title: redactText(w.title),
          beforeManual: redactText(w.beforeManual),
          afterProposed: redactText(w.afterProposed),
          keepHumanNote: w.keepHumanNote ? redactText(w.keepHumanNote) : null,
          status: redactText(w.status || 'proposed_inactive'),
        })),
      },
      OpsSimulator7Stage: {
        scenes: sanitizeArray(s06.scenes, (sc) => ({
          stepNum: Number(sc.stepNum || 0),
          shortTitle: redactText(sc.shortTitle),
          status: redactText(sc.status),
          buyer: redactText(sc.buyer),
          buyerQuote: redactText(sc.buyerQuote),
          systemProposed: redactText(sc.systemProposed),
          teamVisibility: redactText(sc.teamVisibility),
        })),
        printSummary: sanitizeArray(s06.printSummary, (ps) => ({
          stepNum: Number(ps.stepNum || 0),
          title: redactText(ps.title),
          summary: redactText(ps.summary),
        })),
        handoffContrast: s06.handoffContrast
          ? {
              avoidGeneric: redactText(s06.handoffContrast.avoidGeneric),
              proposedContextual: redactText(s06.handoffContrast.proposedContextual),
            }
          : null,
        dualTrackNote: s06.dualTrackNote ? redactText(s06.dualTrackNote) : null,
      },
      UniqueMechanismStage: {
        statement: redactText(s07.statement || ''),
        checks: sanitizeArray(s07.checks, (c) => ({
          title: redactText(c.title),
          guidance: redactText(c.guidance),
        })),
        lowRiskFirstStep: s07.lowRiskFirstStep ? redactText(s07.lowRiskFirstStep) : null,
      },
      EditableEconomicCalculator: {
        scenario: sanitizedScenario,
        baselineGuide: sanitizeArray(s08.baselineGuide, redactText),
        isMixedModel: output.businessContext?.buyerProfile === 'Mixed',
        mixedSegmentWarning: s08.mixedSegmentWarning ? redactText(s08.mixedSegmentWarning) : null,
      },
      FunctionalStackGrid: {
        modules: sanitizeArray(s09.modules, (m) => ({
          id: redactText(m.id),
          name: redactText(m.name),
          role: redactText(m.role),
          auditCriterion: redactText(m.auditCriterion),
        })),
        costDisclaimer: redactText(s09.costDisclaimer || ''),
      },
      LargerMarketFormulaBar: {
        segments: sanitizeArray(s10.readinessStages, (st) => ({
          stageKey: redactText(st.stageKey),
          illustrativePct: Number(st.illustrativePct || 0),
          label: redactText(st.label),
          angle: redactText(st.angle),
          concreteAssetIdea: redactText(st.concreteAssetIdea),
        })),
        demandChannelsNote: s10.demandChannelsNote ? redactText(s10.demandChannelsNote) : null,
        illustrativeDisclaimer: redactText(s10.illustrativeDisclaimer || ''),
      },
      GrowthKitBlueprintGrid: {
        deliverables: sanitizeArray(s11.deliverables, (del) => ({
          id: redactText(del.id),
          title: redactText(del.title),
          bottleneckSolved: redactText(del.bottleneckSolved),
          alignedPriorityId: del.alignedPriorityId ? redactText(del.alignedPriorityId) : null,
          status: redactText(del.status || 'proposed_inactive'),
        })),
      },
      VoiceStudio5Format: {
        incomingWa: redactText(s12.incomingWa || ''),
        emailSubj: redactText(s12.emailSubj || ''),
        socialHook: redactText(s12.socialHook || ''),
        objectionQuestion: redactText(s12.objectionQuestion || ''),
        objectionWhy: redactText(s12.objectionWhy || ''),
        waFollow: s12.waFollow
          ? {
              buyer: redactText(s12.waFollow.buyer || ''),
              default: redactText(s12.waFollow.default || ''),
              formal: redactText(s12.waFollow.formal || s12.waFollow.default || ''),
            }
          : null,
        socialCreative: s12.socialArtwork
          ? {
              kicker: redactText(s12.socialArtwork.kicker || ''),
              headline: redactText(s12.socialArtwork.headline || ''),
              footer: redactText(s12.socialArtwork.footer || ''),
              steps: sanitizeArray(s12.socialArtwork.steps, (st) =>
                Array.isArray(st) ? st.map(redactText) : [redactText(st?.code || ''), redactText(st?.label || '')]
              ),
            }
          : null,
        adScript: s12.adScript
          ? {
              title: redactText(s12.adScript.title || ''),
              beats: sanitizeArray(s12.adScript.beats, (b) => ({
                time: redactText(b.time || ''),
                label: b.label ? stripHtmlTags(b.label) : '',
                text: stripHtmlTags(b.text || ''),
              })),
            }
          : null,
        tones: sanitizeTones(s12.tones),
        draftStatus: redactText(s12.draftStatus || 'unsent_drafts_require_review'),
      },
      EvolutionPath12m: {
        stages: sanitizeArray(s13.stages, (st) => ({
          stage: redactText(st.stage),
          label: redactText(st.label),
          horizon: redactText(st.horizon),
          focus: redactText(st.focus),
          deliverable: redactText(st.deliverable),
          note: redactText(st.note || ''),
          kpi: redactText(st.kpi || ''),
        })),
        selectedCadence: s13.selectedCadence ? redactText(s13.selectedCadence) : null,
        compoundingAuditNote: s13.compoundingAuditNote ? redactText(s13.compoundingAuditNote) : null,
      },
      PlansAndClosingStage: {
        growthFeatures: sanitizeArray(s14.growthFeatures, redactText),
        scaleFeatures: sanitizeArray(s14.scaleFeatures, redactText),
        scaleProposalNote: redactText(s14.scaleProposalNote || ''),
        closingTitle: redactText(s14.closingTitle || ''),
        closingBody: redactText(s14.closingBody || ''),
        primaryCta: redactText(s14.primaryCta || ''),
        secondaryCta: redactText(s14.secondaryCta || ''),
        gates: sanitizeArray(output.preparation?.gates, redactText),
      },
    },
  };
}
