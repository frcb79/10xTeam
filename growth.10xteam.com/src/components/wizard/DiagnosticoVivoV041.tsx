"use client";

import { useEffect, useMemo, useState } from "react";
import "./diagnostico-vivo-v041.css";

export type V041Priority = {
  id: string;
  title: string;
  rationale: string;
  action: string;
  deliverable: string;
  indicator: string;
  basisIds: string[];
};

export type V041SectionMeta = {
  id: string;
  order: number;
  title: string;
  summary: string;
  provenanceLabel: string;
  whyRecommendedBusiness: string;
  outcome: string;
  recommendationWithheld: boolean;
  rationale: string;
  strategicQuestions: Array<{
    questionId: string;
    dimension: string;
    question: string;
    whatItUnlocks: string;
  }>;
};

export type V041ViewModel = {
  schemaVersion: string;
  sourceVersion: number;
  revision: number;
  locale: "es" | "en";
  requestedPlan: "growth" | "scale" | null;
  intelligenceLevel: string;
  certaintyLevel: string;
  generationMode: string;
  engineMaturityNotice: string;
  labControlsRemoved: true;
  serverPdfStatus: "pending_not_implemented";
  chrome: {
    s2Method: string;
    s4Method: string;
    s6Method: string;
    s10Method: string;
    s12Lead: string;
    s12AdSub: string;
    s12SocialFoot: string;
    s12EmailFoot: string;
    whyRecommendedToggle: string;
  };
  diagnosticSufficiency: {
    outcome: string;
    hybridDiagnostic: boolean;
    withheldSectionsCount: number;
    credibilityPrincipleNote: string;
    initialPriorityQuestions: Array<{
      priorityRank: number;
      questionId: string;
      primarySectionId: string;
      dimension: string;
      question: string;
      whatItUnlocks: string;
      unlocksSections: string[];
    }>;
    questionGovernance: {
      maxInitialVisibleQuestions: number;
      initialVisibleQuestionsCount: number;
      questionsAreMandatory: false;
      demonstrationPurposeNote: string;
    } | null;
    commercialAlternatives: Array<{
      alternativeId: string;
      label: string;
      description: string;
      requiresCompletingQuestions: false;
      activatesTrialOrAutomation: false;
    }>;
  } | null;
  sectionsMetaById: Record<string, V041SectionMeta>;
  facts: Array<{ id: string; key: string; label: string; value: string | null; status: string }>;
  strategicFocusState: {
    focusIdx: number;
    activePriorityId: string;
    userPicked: boolean;
    focusToWeek: number[];
    focusToKit: number[];
    kitOptToFocus: number[];
    syncedWeekIdx: number;
    syncedKitIdx: number;
    orderedPriorityIds: string[];
    orderedPriorities: V041Priority[];
    prioritiesById: Record<string, V041Priority>;
  };
  components: {
    DiscoveryHeroBlock: {
      businessName: string;
      buyerProfile: string;
      industryDisplay: string;
      classificationProvenance: string;
      heroHeadlines: string[][];
      heroFlows: string[][];
      lead: string;
    };
    ExecutiveSummarySplit: {
      thesis: string;
      novelDiscoveries: string[];
      declaredFacts: Array<{ key: string; label: string; value: string | null; status: string }>;
      sectorBrief: string;
      sources: Array<{ id: string; sourceRef: string; region: string; summary: string; url: string | null }>;
      publicCompanyInfoStatus: string;
      publicCompanyNote: string;
      contradictions: Array<{ code: string; fields: string[]; note: string; clarificationQuestion: string }>;
      clarificationGuide: string | null;
    };
    IcpFiveLayerStack: {
      layers: Array<{
        index: number;
        name: string;
        subtitle: string;
        text: string;
        provenanceTag: string;
        chips: string[];
      }>;
      antiIcpPolicy: string;
      highRiskSignals: string[];
      segmentBreakdown: {
        note: string;
        segments: Array<{ kind: string; description: string | null }>;
      } | null;
    };
    BuyerPortraitDossier: {
      personas: Array<{
        id: string;
        segmentKind: string;
        name: string;
        role: string;
        thought: string;
        seek: string;
        worry: string;
        postpone: string;
        trust: string;
        help: string;
        isHypothesis: boolean;
      }>;
    };
    BeliefProgressionLadder: {
      beliefs: Array<{
        id: string;
        belief: string;
        asset: string;
        argument: string;
        signal: string;
        isolatedSignalNote: string | null;
      }>;
    };
    WeekBeforeAfterCards: {
      items: Array<{
        id: string;
        title: string;
        beforeManual: string;
        afterProposed: string;
        keepHumanNote: string | null;
        status: string;
      }>;
    };
    OpsSimulator7Stage: {
      scenes: Array<{
        stepNum: number;
        shortTitle: string;
        status: string;
        buyer: string;
        buyerQuote: string;
        systemProposed: string;
        teamVisibility: string;
      }>;
      printSummary: Array<{ stepNum: number; title: string; summary: string }>;
      handoffContrast: { avoidGeneric: string; proposedContextual: string } | null;
      dualTrackNote: string | null;
    };
    UniqueMechanismStage: {
      statement: string;
      checks: Array<{ title: string; guidance: string }>;
      lowRiskFirstStep: string | null;
    };
    EditableEconomicCalculator: {
      scenario: {
        status: string;
        hasDeclaredEconomics: boolean;
        currency: "MXN" | "USD";
        ticketCurrency: "MXN" | "USD";
        cohortScope: string;
        segmentIsolationRequired: boolean;
        activeSegment: string;
        inputs: {
          monthlyLeads: number | null;
          ticket: number | null;
          conversionPct: number | null;
          upliftPp: number | null;
          grossMarginBand: string | null;
        };
        computed: {
          effectiveUpliftPp: number;
          simulatedConversionPct: number;
          clampedAtCeiling: boolean;
          baseSalesMonthly: number;
          additionalSalesMonthly: number;
          baseRevenueMonthly: number;
          incrementalRevenueMonthly: number;
          incrementalRevenueAnnualized: number;
          grossContributionMonthly: { low: number; high: number } | null;
        } | null;
        disclaimer: string;
        invalidPrintNotice: string;
      } | null;
      baselineGuide: string[];
      isMixedModel: boolean;
      mixedSegmentWarning: string | null;
    };
    FunctionalStackGrid: {
      modules: Array<{ id: string; name: string; role: string; auditCriterion: string }>;
      costDisclaimer: string;
    };
    LargerMarketFormulaBar: {
      segments: Array<{
        stageKey: string;
        illustrativePct: number;
        label: string;
        angle: string;
        concreteAssetIdea: string;
      }>;
      demandChannelsNote: string | null;
      illustrativeDisclaimer: string;
    };
    GrowthKitBlueprintGrid: {
      deliverables: Array<{
        id: string;
        title: string;
        bottleneckSolved: string;
        alignedPriorityId: string | null;
        status: string;
      }>;
    };
    VoiceStudio5Format: {
      incomingWa: string;
      emailSubj: string;
      socialHook: string;
      objectionQuestion: string;
      objectionWhy: string;
      waFollow: { buyer: string; default: string; formal: string } | null;
      socialCreative: {
        kicker: string;
        headline: string;
        footer: string;
        steps: string[][];
      } | null;
      adScript: {
        title: string;
        beats: Array<{ time: string; label: string; text: string }>;
      } | null;
      tones: Record<string, string[]>;
      draftStatus: string;
    };
    EvolutionPath12m: {
      stages: Array<{
        stage: string;
        label: string;
        horizon: string;
        focus: string;
        deliverable: string;
        note: string;
        kpi: string;
      }>;
      selectedCadence: string | null;
      compoundingAuditNote: string | null;
    };
    PlansAndClosingStage: {
      growthFeatures: string[];
      scaleFeatures: string[];
      scaleProposalNote: string;
      closingTitle: string;
      closingBody: string;
      primaryCta: string;
      secondaryCta: string;
      gates: string[];
    };
  };
};

type Props = {
  model: V041ViewModel;
  onOpenPreparation?: () => void;
};

const SECTION_IDS = [
  "s01", "s02", "s03", "s04", "s05", "s06", "s07",
  "s08", "s09", "s10", "s11", "s12", "s13", "s14",
] as const;

const EXEC_SECTIONS = new Set(["s01", "s06", "s08", "s12", "s14"]);
const CALC_LIMITS = [1_000_000, 1_000_000_000, 100, 100] as const;

function HeroFlowSvg({ nodes, labels }: { nodes: string[]; labels: [string, string, string] }) {
  const safeNodes = [
    nodes[0] || labels[0],
    nodes[1] || labels[1],
    nodes[2] || labels[2],
  ];
  return (
    <svg
      className="dv-hero-flow-svg"
      viewBox="0 0 360 62"
      role="img"
      aria-label={safeNodes.join(" -> ")}
    >
      <rect x="2" y="8" width="98" height="46" rx="8" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.3)" />
      <text x="51" y="25" textAnchor="middle" fill="#EFEAFF" fontSize="8.6" fontWeight="600">{labels[0]}</text>
      <text x="51" y="42" textAnchor="middle" fill="#FFFFFF" fontSize="10.2" fontWeight="700">{safeNodes[0].slice(0, 17)}</text>
      <path d="M104 31 L125 31" stroke="#3DDC97" strokeWidth="2" strokeDasharray="3 2" />
      <polygon points="123,27 130,31 123,35" fill="#3DDC97" />
      <rect x="131" y="8" width="98" height="46" rx="8" fill="rgba(255,255,255,0.18)" stroke="#3DDC97" strokeWidth="1.4" />
      <text x="180" y="25" textAnchor="middle" fill="#D1FAE5" fontSize="8.6" fontWeight="600">{labels[1]}</text>
      <text x="180" y="42" textAnchor="middle" fill="#FFFFFF" fontSize="10.2" fontWeight="700">{safeNodes[1].slice(0, 17)}</text>
      <path d="M233 31 L254 31" stroke="#3DDC97" strokeWidth="2" />
      <polygon points="252,27 259,31 252,35" fill="#3DDC97" />
      <rect x="260" y="8" width="98" height="46" rx="8" fill="#077A4E" stroke="#3DDC97" strokeWidth="1.2" />
      <text x="309" y="25" textAnchor="middle" fill="#D1FAE5" fontSize="8.6" fontWeight="600">{labels[2]}</text>
      <text x="309" y="42" textAnchor="middle" fill="#FFFFFF" fontSize="10.2" fontWeight="700">{safeNodes[2].slice(0, 17)}</text>
    </svg>
  );
}

function PersonaGlyphSvg({ profile, segmentKind }: { profile: string; segmentKind: string }) {
  if (profile === "B2B" || segmentKind === "B2B") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M7 8h4M7 12h10M7 16h6" />
      </svg>
    );
  }
  if (profile === "Freelancer") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M5 20a7 7 0 0 1 14 0" />
        <path d="M18 4l2 2-2 2" />
      </svg>
    );
  }
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20a8 8 0 0 1 16 0" />
    </svg>
  );
}

function SocialArtSvg({ steps }: { steps: string[][] }) {
  const safeSteps = steps.slice(0, 3);
  return (
    <svg
      viewBox="0 0 320 76"
      width="100%"
      height="70"
      role="img"
      aria-label={safeSteps.map((s) => `${s[0] || ""} ${s[1] || ""}`.trim()).join(", ")}
    >
      {safeSteps.map((st, i) => {
        const x = 4 + i * 106;
        const fill = i === 2 ? "#077A4E" : "rgba(255,255,255,0.14)";
        const stroke = i === 2 ? "#3DDC97" : "rgba(255,255,255,0.28)";
        return (
          <g key={`art-step-${i}`}>
            <rect x={x} y={8} width={94} height={60} rx={8} fill={fill} stroke={stroke} strokeWidth={1.2} />
            <text x={x + 47} y={29} textAnchor="middle" fill="#3DDC97" fontSize="10" fontWeight="700">
              {(st[0] || `0${i + 1}`).slice(0, 12)}
            </text>
            <text x={x + 47} y={49} textAnchor="middle" fill="#FFFFFF" fontSize="9.8" fontWeight="600">
              {(st[1] || "").slice(0, 15)}
            </text>
            {i < safeSteps.length - 1 ? (
              <path d={`M${x + 96} 38 L${x + 104} 38`} stroke="#3DDC97" strokeWidth={1.8} />
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function SimComparisonSvg({
  baseRev,
  incRev,
  baseConv,
  simConv,
  fmt,
  en,
}: {
  baseRev: number;
  incRev: number;
  baseConv: number;
  simConv: number;
  fmt: (n: number) => string;
  en: boolean;
}) {
  const simRev = baseRev + incRev;
  const maxVal = Math.max(simRev, 1);
  const baseW = Math.max(4, Math.round((baseRev / maxVal) * 330));
  const deltaW = incRev > 0 ? Math.max(6, Math.round((incRev / maxVal) * 330)) : 0;
  const baseLbl = en ? "Current cohort" : "Escenario actual";
  const simLbl = en ? "Simulated" : "Simulado";
  return (
    <svg
      viewBox="0 0 600 84"
      width="100%"
      height="78"
      role="img"
      aria-label={`${baseLbl} ${fmt(baseRev)} vs ${simLbl} ${fmt(simRev)}`}
    >
      <text x="0" y="22" fill="#525D73" fontSize="11.5" fontWeight="600">
        {baseLbl} ({baseConv.toFixed(1)}%)
      </text>
      <rect x="176" y="10" width="330" height="16" rx="8" fill="#E2E7F0" />
      <rect x="176" y="10" width={baseW} height="16" rx="8" fill="#64748B" />
      <text x="516" y="22" fill="#0B0D12" fontSize="11.5" fontWeight="700">{fmt(baseRev)}</text>

      <text x="0" y="60" fill="#5238D6" fontSize="11.5" fontWeight="700">
        {simLbl} ({simConv.toFixed(1)}%)
      </text>
      <rect x="176" y="48" width="330" height="16" rx="8" fill="#E2E7F0" />
      <rect x="176" y="48" width={baseW} height="16" rx="8" fill="#5238D6" />
      {deltaW > 0 ? (
        <rect
          x={176 + Math.max(0, baseW - 4)}
          y="48"
          width={Math.min(deltaW + 4, 330 - Math.max(0, baseW - 4))}
          height="16"
          rx="6"
          fill="#077A4E"
        />
      ) : null}
      <text x="516" y="60" fill="#077A4E" fontSize="11.5" fontWeight="700">{fmt(simRev)}</text>
    </svg>
  );
}

function truncateWords(text: string, maxLen = 44): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 16 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function DiagnosticoVivoV041({ model, onOpenPreparation }: Props) {
  const en = model.locale === "en";
  const t = (es: string, english: string) => (en ? english : es);

  // Unified StrategicFocusEngine state (strictly React memory — zero browser storage).
  const [focusIdx, setFocusIdx] = useState<number>(model.strategicFocusState.focusIdx || 0);
  const [userPickedFocus, setUserPickedFocus] = useState<boolean>(model.strategicFocusState.userPicked);
  const [viewMode, setViewMode] = useState<"full" | "exec">("full");
  const [activeScene, setActiveScene] = useState<number>(0);
  const [activeLmf, setActiveLmf] = useState<number>(-1);
  const [activeVoiceTab, setActiveVoiceTab] = useState<"all" | "wa" | "email" | "social" | "obj" | "ad">("all");
  const [activeTone, setActiveTone] = useState<string>("base");
  const [activeNavSec, setActiveNavSec] = useState<string>("s01");
  const [sourcesOpen, setSourcesOpen] = useState<boolean>(false);
  const [recoveryInfoOpen, setRecoveryInfoOpen] = useState<boolean>(false);
  const [copyStatus, setCopyStatus] = useState<{ msg: string; warn: boolean } | null>(null);

  // S08 Calculator state: NEVER fabricates prospect figures when contract lacks declared numbers!
  const econ = model.components.EditableEconomicCalculator.scenario;
  const initialCalcStrings = useMemo<[string, string, string, string]>(() => {
    if (econ?.hasDeclaredEconomics && econ.inputs) {
      return [
        econ.inputs.monthlyLeads !== null ? String(econ.inputs.monthlyLeads) : "",
        econ.inputs.ticket !== null ? String(econ.inputs.ticket) : "",
        econ.inputs.conversionPct !== null ? String(econ.inputs.conversionPct) : "",
        econ.inputs.upliftPp !== null ? String(econ.inputs.upliftPp) : "2",
      ];
    }
    return ["", "", "", "2"];
  }, [econ]);

  const [calcInputs, setCalcInputs] = useState<[string, string, string, string]>(initialCalcStrings);
  const [calcMode, setCalcMode] = useState<"pending" | "declared" | "user_entered" | "illustrative_opt_in">(
    econ?.hasDeclaredEconomics ? "declared" : "pending"
  );

  // Reset transient view state when the underlying model version/business changes.
  useEffect(() => {
    setFocusIdx(model.strategicFocusState.focusIdx || 0);
    setUserPickedFocus(model.strategicFocusState.userPicked);
    setActiveScene(0);
    setActiveTone("base");
    setCalcInputs(initialCalcStrings);
    setCalcMode(econ?.hasDeclaredEconomics ? "declared" : "pending");
  }, [model, initialCalcStrings, econ?.hasDeclaredEconomics]);

  const prioritiesById = model.strategicFocusState.prioritiesById;
  const basePriorityIds = model.strategicFocusState.orderedPriorityIds;
  const orderedPriorities = useMemo(() => {
    const validIds = basePriorityIds.filter((id) => Boolean(prioritiesById[id]));
    if (!validIds.length) return [];
    const safeIdx = focusIdx >= 0 && focusIdx < validIds.length ? focusIdx : 0;
    const primaryId = validIds[safeIdx];
    const reordered = [primaryId, ...validIds.filter((id) => id !== primaryId)];
    return reordered.map((id) => prioritiesById[id]);
  }, [basePriorityIds, prioritiesById, focusIdx]);

  const mainPriority = orderedPriorities[0] || null;
  const secondaryPriorities = orderedPriorities.slice(1);
  const syncedWeekIdx = model.strategicFocusState.focusToWeek[focusIdx] ?? 0;
  const syncedKitIdx = model.strategicFocusState.focusToKit[focusIdx] ?? 0;

  const hero = model.components.DiscoveryHeroBlock;
  const s01 = model.components.ExecutiveSummarySplit;
  const s02 = model.components.IcpFiveLayerStack;
  const s03 = model.components.BuyerPortraitDossier;
  const s04 = model.components.BeliefProgressionLadder;
  const s05 = model.components.WeekBeforeAfterCards;
  const s06 = model.components.OpsSimulator7Stage;
  const s07 = model.components.UniqueMechanismStage;
  const s08 = model.components.EditableEconomicCalculator;
  const s09 = model.components.FunctionalStackGrid;
  const s10 = model.components.LargerMarketFormulaBar;
  const s11 = model.components.GrowthKitBlueprintGrid;
  const s12 = model.components.VoiceStudio5Format;
  const s13 = model.components.EvolutionPath12m;
  const s14 = model.components.PlansAndClosingStage;

  const headlinePair = hero.heroHeadlines[focusIdx] || hero.heroHeadlines[0] || [hero.businessName || t("Diagnóstico Growth OS", "Growth OS Diagnostic"), ""];
  const heroFlowNodes = hero.heroFlows[focusIdx] || hero.heroFlows[0] || [];
  const availableTones = Object.keys(s12.tones).filter((k) => Array.isArray(s12.tones[k]) && s12.tones[k].length >= 4);
  const effectiveTone = availableTones.includes(activeTone) ? activeTone : availableTones[0] || "base";
  const voiceDrafts = s12.tones[effectiveTone] || [];
  const waReply2 = effectiveTone === "formal" ? s12.waFollow?.formal : s12.waFollow?.default;

  // Deterministic S08 calculator evaluation (never fabricates numbers!).
  const calcState = useMemo(() => {
    const currency = econ?.currency || "MXN";
    const numLocale = en ? "en-US" : "es-MX";
    const fmt = (n: number) =>
      n.toLocaleString(numLocale, { style: "currency", currency, maximumFractionDigits: 0 });

    if (econ?.status === "currency_mismatch") {
      return { status: "currency_mismatch" as const, currency, fmt };
    }
    const allBlankCore = calcInputs[0].trim() === "" && calcInputs[1].trim() === "" && calcInputs[2].trim() === "";
    if (allBlankCore) {
      return { status: "pending" as const, currency, fmt };
    }
    if (calcInputs.some((raw) => raw.trim() === "")) {
      return { status: "incomplete" as const, currency, fmt };
    }
    const parsed = calcInputs.map((raw) => Number(raw));
    if (parsed.some((n, i) => !Number.isFinite(n) || n < 0 || n > CALC_LIMITS[i])) {
      return { status: "invalid" as const, currency, fmt };
    }
    const [leads, ticket, convPct, upliftRaw] = parsed;
    const effectiveUplift = Math.min(upliftRaw, 100 - convPct);
    const clamped = effectiveUplift < upliftRaw;
    const baseSales = (leads * convPct) / 100;
    const addSales = (leads * effectiveUplift) / 100;
    const baseRev = baseSales * ticket;
    const incRev = addSales * ticket;
    return {
      status: "computed" as const,
      currency,
      fmt,
      leads,
      ticket,
      convPct,
      upliftRaw,
      effectiveUplift,
      clamped,
      baseSales,
      addSales,
      baseRev,
      incRev,
      annualRev: incRev * 12,
    };
  }, [calcInputs, econ?.currency, econ?.status, en]);

  // Honest clipboard helper: NEVER claims copied when clipboard API fails!
  async function copyTextSafe(text: string) {
    if (!text) return;
    let copied = false;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopyStatus({
        msg: t("Borrador copiado al portapapeles (no se ha enviado nada).", "Draft copied to clipboard (nothing was sent)."),
        warn: false,
      });
    } else {
      setCopyStatus({
        msg: t(
          "No se pudo copiar automáticamente en este navegador. Selecciona y copia el texto manualmente.",
          "Could not copy automatically in this browser. Please select and copy the text manually."
        ),
        warn: true,
      });
    }
  }

  function renderOriginTag(meta: V041SectionMeta) {
    if (meta.recommendationWithheld) {
      return (
        <span className="dv-origin-tag t-hypothesis">
          {t("Pendiente / Retenida sin relleno", "Pending / Withheld without filler")}
        </span>
      );
    }
    const label = meta.provenanceLabel || meta.outcome;
    const cls =
      meta.outcome === "supported_personalized_recommendation"
        ? "t-declared"
        : meta.outcome === "sector_hypothesis_recommendation"
          ? "t-sector"
          : "t-proposal";
    return <span className={`dv-origin-tag ${cls}`}>{label}</span>;
  }

  function renderWithheldPanel(meta: V041SectionMeta) {
    return (
      <div className="dv-withheld-box" data-withheld-section={meta.id}>
        <h3>
          {t(
            "Sección pendiente de confirmación (sin suposiciones ni texto de relleno)",
            "Section pending confirmation (no assumptions or filler copy)"
          )}
        </h3>
        <p>{meta.rationale || t("Faltan datos confirmados para emitir una recomendación específica en esta sección.", "Confirmed data is required before issuing a specific recommendation in this section.")}</p>
        {meta.strategicQuestions.length > 0 ? (
          <div className="dv-sq-list">
            {meta.strategicQuestions.map((q) => (
              <div key={q.questionId} className="dv-sq-card">
                <strong>{q.question}</strong>
                <span>{t("Qué desbloquea:", "What it unlocks:")} {q.whatItUnlocks}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  function sectionClass(id: string) {
    const hidden = viewMode === "exec" && !EXEC_SECTIONS.has(id);
    return `dv-chapter${hidden ? " is-hidden-in-exec" : ""}`;
  }

  function jumpToSection(id: string) {
    setActiveNavSec(id);
    if (viewMode === "exec" && !EXEC_SECTIONS.has(id)) {
      setViewMode("full");
    }
    const target = document.getElementById(`dv-${id}`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const s01Meta = model.sectionsMetaById.s01;
  const s02Meta = model.sectionsMetaById.s02;
  const s03Meta = model.sectionsMetaById.s03;
  const s04Meta = model.sectionsMetaById.s04;
  const s05Meta = model.sectionsMetaById.s05;
  const s06Meta = model.sectionsMetaById.s06;
  const s07Meta = model.sectionsMetaById.s07;
  const s08Meta = model.sectionsMetaById.s08;
  const s09Meta = model.sectionsMetaById.s09;
  const s10Meta = model.sectionsMetaById.s10;
  const s11Meta = model.sectionsMetaById.s11;
  const s12Meta = model.sectionsMetaById.s12;
  const s13Meta = model.sectionsMetaById.s13;
  const s14Meta = model.sectionsMetaById.s14;

  const activeSceneObj = s06.scenes[activeScene] || s06.scenes[0] || null;
  const adPlainText = s12.adScript?.beats
    ? s12.adScript.beats.map((b) => `${b.time}: ${b.label ? `${b.label} — ` : ""}${b.text}`).join("\n")
    : "";

  const evoPrioritizedStages = useMemo(() => {
    return s13.stages.map((st, idx) => {
      if (idx === 1 && orderedPriorities[0]) {
        return { ...st, focus: orderedPriorities[0].title, kpi: orderedPriorities[0].indicator };
      }
      if (idx === 2 && orderedPriorities[1]) {
        return { ...st, focus: orderedPriorities[1].title, kpi: orderedPriorities[1].indicator };
      }
      if (idx === 3 && orderedPriorities[2]) {
        return { ...st, focus: orderedPriorities[2].title, kpi: orderedPriorities[2].indicator };
      }
      return st;
    });
  }, [s13.stages, orderedPriorities]);

  return (
    <section
      className="dv041-root"
      lang={model.locale}
      aria-label={t("Diagnóstico Vivo 10x Growth OS", "10x Growth OS Live Diagnostic")}
      data-dv041-version="v0.4.1-react"
      data-dv041-contract={model.schemaVersion}
    >
      {/* Top private workspace header — ZERO LAB-only selectors, plan switchers, or demo reset */}
      <header className="dv-topbar">
        <div className="dv-topbar-in">
          <div className="dv-brand">
            {/* Official unmodified Logo_10xteam.png */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/Logo_10xteam.png" alt="10xteam" className="dv-brand-logo" />
            <span className="dv-brand-pill">Growth OS</span>
          </div>
          <div className="dv-topbar-actions">
            <button
              type="button"
              className="dv-btn dv-btn-soft dv-btn-sm"
              onClick={() => setSourcesOpen(true)}
            >
              {t("Fuentes sectoriales", "Sector sources")}
            </button>
            <button
              type="button"
              className="dv-btn dv-btn-soft dv-btn-sm"
              onClick={() => window.print()}
            >
              {t("Imprimir / PDF navegador", "Print / browser PDF")}
            </button>
            {onOpenPreparation ? (
              <button
                type="button"
                className="dv-btn dv-btn-primary dv-btn-sm"
                onClick={onOpenPreparation}
              >
                {t("Preparar mi cuenta", "Prepare my account")}
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Private verified-session bar (zero tokens/secrets/LAB demo copy) */}
      <div className="dv-privacy-bar">
        <span>
          <strong>{t("Espacio privado verificado por correo:", "Private email-verified workspace:")}</strong>{" "}
          {t(
            `Versión confirmada v${model.sourceVersion} · Sin activaciones ni cargos · PDF de servidor: pendiente.`,
            `Confirmed version v${model.sourceVersion} · No activations or charges · Server PDF: pending.`
          )}
        </span>
        <div className="dv-privacy-links">
          <button type="button" className="dv-text-link" onClick={() => setRecoveryInfoOpen(true)}>
            {t("Cómo retomar sin contraseña", "How to resume passwordless")}
          </button>
        </div>
      </div>

      {/* Print-only cover banner (zero secrets, zero auth URLs, zero LAB badges) */}
      <div className="dv-print-banner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/Logo_10xteam.png" alt="10xteam" />
        <div style={{ textAlign: "right", fontSize: "9pt", color: "#525D73" }}>
          <strong style={{ color: "#0B0D12" }}>{hero.businessName || t("Negocio pendiente", "Business pending")}</strong>
          {" · "}{hero.buyerProfile} · {hero.industryDisplay}
          <br />
          {t(
            "Diagnóstico Vivo 10x Growth OS · Borrador privado (sin credenciales ni enlaces de autenticación)",
            "10x Growth OS Live Diagnostic · Private draft (no credentials or auth links)"
          )}
        </div>
      </div>

      <div className="dv-workspace">
        {/* Desktop 14-section index sidebar */}
        <aside className="dv-sidebar" aria-label={t("Índice de 14 secciones", "14-section index")}>
          <div className="dv-sidebar-head">{t("14 secciones del diagnóstico", "14 diagnostic sections")}</div>
          <nav className="dv-nav-list">
            {SECTION_IDS.map((id) => {
              const meta = model.sectionsMetaById[id];
              return (
                <button
                  key={id}
                  type="button"
                  className={`dv-nav-link${activeNavSec === id ? " is-active" : ""}`}
                  onClick={() => jumpToSection(id)}
                >
                  <span>
                    <span className="dv-nav-num">{String(meta.order).padStart(2, "0")}</span>
                    {meta.title || id.toUpperCase()}
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="dv-sidebar-ctas">
            {onOpenPreparation ? (
              <button type="button" className="dv-btn dv-btn-primary dv-btn-sm" onClick={onOpenPreparation}>
                {t("Preparar mi cuenta", "Prepare my account")}
              </button>
            ) : null}
            <button type="button" className="dv-btn dv-btn-soft dv-btn-sm" onClick={() => window.print()}>
              {t("Imprimir / PDF navegador", "Print / browser PDF")}
            </button>
          </div>
        </aside>

        <div className="dv-main">
          {/* MOMENT 1 — DISCOVERY HERO BLOCK */}
          <section className="dv-hero" id="dv-top" aria-label={t("Portada del diagnóstico", "Diagnostic overview")}>
            <div className="dv-hero-context">
              <strong>{hero.businessName || t("Nombre pendiente", "Pending name")}</strong>
              <span aria-hidden="true">·</span>
              <span>
                {hero.buyerProfile} · {hero.industryDisplay || t("Industria pendiente", "Industry pending")}
              </span>
              <span className="dv-brief-tag">
                {t("Propuesta determinista · Sin IA pagada", "Deterministic proposal · No paid AI")}
              </span>
            </div>

            <div className="dv-hero-grid">
              <div className="dv-hero-main">
                <h1>
                  {headlinePair[0]}
                  {headlinePair[1] ? <span className="dv-hl">{headlinePair[1]}</span> : null}
                </h1>
                <p className="dv-hero-lead">
                  {hero.lead || t("Resumen pendiente de oferta confirmada.", "Summary pending confirmed offer.")}
                </p>
                <div className="dv-actions-row">
                  {onOpenPreparation ? (
                    <button type="button" className="dv-btn dv-btn-primary" onClick={onOpenPreparation}>
                      {t("Preparar mi cuenta", "Prepare my account")}
                    </button>
                  ) : null}
                  <button type="button" className="dv-btn" onClick={() => jumpToSection("s02")}>
                    {t("Ver perfil de comprador", "Explore buyer profile")}
                  </button>
                </div>
                <p className="dv-hero-note">
                  {t(
                    "Explora libremente las 14 secciones o pasa directo a preparar tu cuenta. Ningún servicio, cobro ni trial está activo.",
                    "Explore all 14 sections freely or jump straight to account preparation. No service, charge, or trial is active."
                  )}
                </p>
              </div>

              {/* Signature Brand Violet Discovery Card — Opportunity #1 visible above fold at 390x844 */}
              <aside className="dv-first-opp" aria-label={t("Primera oportunidad prioritaria", "Top priority opportunity")}>
                <div>
                  <div className="dv-first-opp-kicker">
                    <span className="dv-sig-dot" aria-hidden="true" />
                    {t("Primera oportunidad", "First opportunity")}
                    {userPickedFocus ? ` · ${t("Tu foco", "Your focus")}` : ""}
                  </div>
                  <h2>{mainPriority?.title || t("Prioridad pendiente de confirmación", "Priority pending confirmation")}</h2>
                  <p className="dv-first-opp-action">
                    <strong>{t("Propuesta:", "Proposal:")}</strong>{" "}
                    {mainPriority?.action || t("Confirma tu oferta para ver una acción concreta.", "Confirm your offer to see a concrete action.")}
                  </p>
                  <div className="dv-hero-flow-box">
                    <HeroFlowSvg
                      nodes={heroFlowNodes}
                      labels={en ? ["Inquiry", "Growth OS", "Outcome"] : ["Consulta", "Growth OS", "Resultado"]}
                    />
                  </div>
                </div>
                <div className="dv-first-opp-kpi">
                  <strong>{t("Indicador propuesto:", "Proposed metric:")}</strong>{" "}
                  {mainPriority?.indicator || t("Pendiente", "Pending")}
                </div>
              </aside>
            </div>

            {/* Unified StrategicFocusEngine control — syncs Hero, S05, S11, S13 and print */}
            {basePriorityIds.length > 1 ? (
              <div className="dv-focus-strip" role="group" aria-label={t("Elegir prioridad principal de lectura", "Choose primary reading focus")}>
                <span className="dv-focus-lbl">
                  {t("Foco estratégico sincronizado (Portada · S05 · S11 · S13):", "Synchronized strategic focus (Hero · S05 · S11 · S13):")}
                </span>
                <div className="dv-pill-row">
                  {basePriorityIds.map((pid, idx) => {
                    const pr = prioritiesById[pid];
                    if (!pr) return null;
                    return (
                      <button
                        key={pid}
                        type="button"
                        className="dv-opt-pill"
                        aria-pressed={focusIdx === idx}
                        onClick={() => {
                          setFocusIdx(idx);
                          setUserPickedFocus(true);
                        }}
                      >
                        #{idx + 1} {truncateWords(pr.title, 44)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Secondary priorities */}
            {secondaryPriorities.length > 0 ? (
              <div className="dv-secondary-prios">
                {secondaryPriorities.map((pr, idx) => (
                  <article key={pr.id} className="dv-sec-prio">
                    <div className="dv-sec-prio-lbl">
                      {t(`Prioridad #${idx + 2}`, `Priority #${idx + 2}`)}
                    </div>
                    <h3>{pr.title}</h3>
                    <p>{pr.action}</p>
                    <div className="dv-sec-prio-metric">
                      {t("Indicador propuesto:", "Proposed metric:")} {pr.indicator}
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
          </section>

          {/* Reading mode switch + provenance guide */}
          <div className="dv-reading-bar" role="region" aria-label={t("Opciones de lectura", "Reading options")}>
            <div className="dv-view-switch" role="group" aria-label={t("Nivel de detalle", "Detail level")}>
              <button
                type="button"
                className="dv-view-btn"
                aria-pressed={viewMode === "full"}
                onClick={() => setViewMode("full")}
              >
                {t("Completo (14 secciones)", "Full (14 sections)")}
              </button>
              <button
                type="button"
                className="dv-view-btn"
                aria-pressed={viewMode === "exec"}
                onClick={() => setViewMode("exec")}
              >
                {t("Lectura ejecutiva (5 clave)", "Executive view (5 key)")}
              </button>
            </div>
            <span className="dv-quiet-note" style={{ margin: 0 }}>
              {t(
                "Separación explícita: Declarado · Contexto sectorial · Hipótesis por validar · Propuesta inactiva · Pendiente.",
                "Explicit separation: Declared · Sector context · Hypothesis to validate · Inactive proposal · Pending."
              )}
            </span>
          </div>

          {/* 3 Owner-Approved Non-Mandatory Commercial Paths when sufficiency provides them */}
          {model.diagnosticSufficiency?.commercialAlternatives?.length ? (
            <div className="dv-focus-strip" style={{ marginBottom: 14 }}>
              <span className="dv-focus-lbl">
                {t("Caminos opcionales (sin preguntas obligatorias ni activación):", "Optional paths (no mandatory questions or activation):")}
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {model.diagnosticSufficiency.commercialAlternatives.map((alt) => (
                  <span key={alt.alternativeId} className="dv-icp-chip" title={alt.description}>
                    {alt.label}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {/* S01 — EXECUTIVE SUMMARY SPLIT */}
          <section className={sectionClass("s01")} id="dv-s01">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">01 / 14</span>
                {renderOriginTag(s01Meta)}
              </div>
              <h2>{s01Meta.title}</h2>
              <p className="dv-chapter-lead">{s01Meta.summary}</p>
            </div>

            {s01.contradictions.length > 0 ? (
              <div className="dv-withheld-box" style={{ marginBottom: 16 }}>
                <h3>{t("Aclaración antes de prescribir", "Clarification before prescribing")}</h3>
                {s01.contradictions.map((c) => (
                  <div key={c.code} className="dv-sq-card">
                    <strong>{c.note}</strong>
                    <span>{c.clarificationQuestion}</span>
                  </div>
                ))}
              </div>
            ) : null}

            {s01Meta.recommendationWithheld ? (
              renderWithheldPanel(s01Meta)
            ) : (
              <>
                {s01.thesis ? <div className="dv-thesis">{s01.thesis}</div> : null}
                <div className="dv-s1-grid">
                  <div className="dv-fact-card">
                    <h3>{t("Hechos declarados confirmados", "Confirmed declared facts")}</h3>
                    <table className="dv-fact-table">
                      <tbody>
                        {s01.declaredFacts.map((row) => (
                          <tr key={row.key}>
                            <th>{row.label}</th>
                            <td>
                              {row.value && row.status !== "unknown"
                                ? row.value
                                : t("Pendiente de confirmar", "Pending confirmation")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="dv-sector-brief">
                    <h3>{t("Contexto sectorial de referencia", "Reference sector context")} · {hero.industryDisplay}</h3>
                    <p style={{ fontSize: "13.8px" }}>{s01.sectorBrief || t("Pendiente de clasificación sectorial.", "Pending sector classification.")}</p>
                    <div className="dv-public-status">
                      {s01.publicCompanyNote || t("Información pública de tu sitio web no consultada en este borrador local.", "Public website information was not queried in this local draft.")}
                    </div>
                    {s01.sources.length > 0 ? (
                      <div className="dv-source-list">
                        {s01.sources.map((src) =>
                          src.url ? (
                            <a key={src.id} className="dv-source-link" href={src.url} target="_blank" rel="noopener noreferrer">
                              {src.sourceRef}
                            </a>
                          ) : (
                            <span key={src.id} className="dv-source-link">{src.sourceRef}</span>
                          )
                        )}
                      </div>
                    ) : null}
                    <button type="button" className="dv-text-link dv-print-hide" onClick={() => setSourcesOpen(true)}>
                      {t("Ver detalle de fuentes y procedencia", "View source and provenance details")}
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* S02 — ICP 5-LAYER STACK */}
          <section className={sectionClass("s02")} id="dv-s02">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">02 / 14</span>
                {renderOriginTag(s02Meta)}
              </div>
              <h2>{s02Meta.title}</h2>
              <p className="dv-chapter-lead">{s02Meta.summary}</p>
              <p className="dv-method-sub">{model.chrome.s2Method}</p>
            </div>
            {s02Meta.recommendationWithheld ? (
              renderWithheldPanel(s02Meta)
            ) : (
              <>
                <div className="dv-icp-stack">
                  {s02.layers.map((layer, idx) => {
                    const isDeclared = layer.provenanceTag === "declared";
                    return (
                      <div key={`icp-layer-${layer.index || idx}`} className="dv-icp-layer">
                        <div className={`dv-icp-rail icp-r${idx % 5}`}>{String(layer.index || idx + 1).padStart(2, "0")}</div>
                        <div className="dv-icp-content">
                          <div className="dv-icp-top">
                            <div>
                              <span className="dv-icp-name">{layer.name}</span>
                              {layer.subtitle ? <span className="dv-icp-sub">· {layer.subtitle}</span> : null}
                            </div>
                            <span className={`dv-origin-tag ${isDeclared ? "t-declared" : "t-hypothesis"}`}>
                              {isDeclared
                                ? t("Declarado", "Declared")
                                : idx === 3
                                  ? t("Parcial · validar conducta", "Partial · validate behavior")
                                  : t("Hipótesis por validar", "Hypothesis to validate")}
                            </span>
                          </div>
                          <p className="dv-icp-text">{layer.text}</p>
                          {layer.chips.length > 0 ? (
                            <div className="dv-icp-chips">
                              {layer.chips.map((ch, ci) => (
                                <span key={`${layer.index}-chip-${ci}`} className="dv-icp-chip">{ch}</span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {s02.segmentBreakdown ? (
                  <div className="dv-anti-box" style={{ borderLeftColor: "#5238D6" }}>
                    <strong>{t("Separación obligatoria de segmentos (perfil Mixto)", "Mandatory segment separation (Mixed profile)")}</strong>
                    <p>{s02.segmentBreakdown.note}</p>
                    <div className="dv-icp-chips" style={{ marginTop: 8 }}>
                      {s02.segmentBreakdown.segments.map((sg) => (
                        <span key={sg.kind} className="dv-icp-chip">
                          {sg.kind}: {sg.description || t("Pendiente de confirmar", "Pending confirmation")}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {s02.antiIcpPolicy ? (
                  <div className="dv-anti-box">
                    <strong>{t("Filtro Anti-ICP propuesto (requiere validación antes de automatizar)", "Proposed Anti-ICP filter (validate before automating)")}</strong>
                    <span>{s02.antiIcpPolicy}</span>
                  </div>
                ) : null}
              </>
            )}
          </section>

          {/* S03 — BUYER PORTRAIT DOSSIER */}
          <section className={sectionClass("s03")} id="dv-s03">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">03 / 14</span>
                {renderOriginTag(s03Meta)}
              </div>
              <h2>{s03Meta.title}</h2>
              <p className="dv-chapter-lead">{s03Meta.summary}</p>
            </div>
            {s03Meta.recommendationWithheld ? (
              renderWithheldPanel(s03Meta)
            ) : (
              <div className={`dv-persona-wrap${s03.personas.length > 1 ? " two-col" : ""}`}>
                {s03.personas.map((p) => (
                  <article key={p.id} className="dv-persona-dossier">
                    <div className="dv-persona-banner">
                      <div className="dv-persona-glyph">
                        <PersonaGlyphSvg profile={hero.buyerProfile} segmentKind={p.segmentKind} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                          <h3 style={{ fontSize: 17 }}>{p.name}</h3>
                          <span className="dv-origin-tag t-hypothesis">{t("Arquetipo hipotético", "Hypothetical archetype")}</span>
                        </div>
                        <div style={{ fontSize: 12.5, color: "#525D73", marginTop: 2 }}>{p.role}</div>
                      </div>
                    </div>
                    <div className="dv-persona-thought">
                      <small>{t("Monólogo ilustrativo (hipótesis, no entrevista real)", "Illustrative thought (hypothesis, not a real interview)")}</small>
                      {p.thought}
                    </div>
                    <dl className="dv-persona-tension">
                      <div className="dv-pt-cell"><dt>{t("Qué busca resolver", "What they seek")}</dt><dd>{p.seek}</dd></div>
                      <div className="dv-pt-cell is-warn"><dt>{t("Qué le preocupa", "What worries them")}</dt><dd>{p.worry}</dd></div>
                      <div className="dv-pt-cell is-warn"><dt>{t("Por qué pospone", "Why they postpone")}</dt><dd>{p.postpone}</dd></div>
                      <div className="dv-pt-cell"><dt>{t("Qué genera confianza", "What builds trust")}</dt><dd>{p.trust}</dd></div>
                    </dl>
                    <dl className="dv-persona-help">
                      <dt>{t("Cómo ayudarle primero", "How to help first")}</dt>
                      <dd>{p.help}</dd>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* S04 — BELIEF PROGRESSION LADDER */}
          <section className={sectionClass("s04")} id="dv-s04">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">04 / 14</span>
                {renderOriginTag(s04Meta)}
              </div>
              <h2>{s04Meta.title}</h2>
              <p className="dv-chapter-lead">{s04Meta.summary}</p>
              <p className="dv-method-sub">{model.chrome.s4Method}</p>
            </div>
            {s04Meta.recommendationWithheld ? (
              renderWithheldPanel(s04Meta)
            ) : (
              <div className="dv-belief-ladder">
                {s04.beliefs.map((b, i) => (
                  <article key={b.id} className="dv-belief-card">
                    <div className="dv-belief-idx">0{i + 1}</div>
                    <div>
                      <div className="dv-col-lbl">{t("Creencia a confirmar", "Belief to confirm")}</div>
                      <div className="dv-belief-main">{b.belief}</div>
                    </div>
                    <div>
                      <div className="dv-col-lbl">{t("Activo y argumento propuestos", "Proposed asset & proof")}</div>
                      <div className="dv-belief-asset">{b.asset}</div>
                      <div className="dv-belief-arg">{b.argument}</div>
                    </div>
                    <div>
                      <div className="dv-col-lbl">{t("Señal observable", "Observable signal")}</div>
                      <div className="dv-belief-sig">{b.signal}</div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* S05 — WEEK BEFORE/AFTER (SYNCED WITH FOCUS) */}
          <section className={sectionClass("s05")} id="dv-s05">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">05 / 14</span>
                {renderOriginTag(s05Meta)}
              </div>
              <h2>{s05Meta.title}</h2>
              <p className="dv-chapter-lead">{s05Meta.summary}</p>
            </div>
            {s05Meta.recommendationWithheld ? (
              renderWithheldPanel(s05Meta)
            ) : (
              <div className="dv-week-cards">
                {s05.items.map((item, idx) => {
                  const isSynced = idx === syncedWeekIdx;
                  return (
                    <article key={item.id} className={`dv-week-card${isSynced ? " is-focus" : ""}`}>
                      <div className="dv-week-head">
                        <span className="dv-week-title">{item.title}</span>
                        <span className={`dv-origin-tag ${isSynced ? "t-declared" : "t-proposal"}`}>
                          {isSynced ? t("Alineado a tu foco #1", "Aligned with focus #1") : t("Propuesta inactiva", "Inactive proposal")}
                        </span>
                      </div>
                      <div className="dv-week-split">
                        <div className="dv-week-side dv-week-before">
                          <span className="dv-week-lbl">{t("Hoy (operación actual)", "Today (current operation)")}</span>
                          {item.beforeManual}
                        </div>
                        <div className="dv-week-arrow" aria-hidden="true">→</div>
                        <div className="dv-week-side dv-week-after">
                          <span className="dv-week-lbl">{t("Propuesta Growth OS (no activa)", "Growth OS proposal (inactive)")}</span>
                          {item.afterProposed}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* S06 — INTERACTIVE 7-STAGE BUSINESS OPERATION SIMULATOR */}
          <section className={sectionClass("s06")} id="dv-s06">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">06 / 14</span>
                {renderOriginTag(s06Meta)}
              </div>
              <h2>{s06Meta.title}</h2>
              <p className="dv-chapter-lead">{s06Meta.summary}</p>
              <p className="dv-method-sub">{model.chrome.s6Method}</p>
            </div>
            {s06Meta.recommendationWithheld ? (
              renderWithheldPanel(s06Meta)
            ) : (
              <>
                <div className="dv-sim-ops">
                  <div className="dv-sim-ops-bar">
                    <span style={{ fontSize: 13, color: "#525D73", fontWeight: 600 }}>
                      {t("Simulador operativo de 7 etapas · Propuesta inactiva", "7-stage operating simulator · Inactive proposal")}
                    </span>
                    <div className="dv-actions-row dv-print-hide">
                      <button
                        type="button"
                        className="dv-btn dv-btn-soft dv-btn-sm"
                        onClick={() => setActiveScene((prev) => (prev + s06.scenes.length - 1) % Math.max(1, s06.scenes.length))}
                      >
                        {t("Anterior", "Previous")}
                      </button>
                      <button
                        type="button"
                        className="dv-btn dv-btn-primary dv-btn-sm"
                        onClick={() => setActiveScene((prev) => (prev + 1) % Math.max(1, s06.scenes.length))}
                      >
                        {t("Siguiente", "Next")}
                      </button>
                    </div>
                  </div>

                  <div className="dv-stage-rail" role="tablist" aria-label={t("7 etapas operativas", "7 operating stages")}>
                    {s06.scenes.map((sc, idx) => (
                      <button
                        key={`scene-tab-${sc.stepNum}`}
                        type="button"
                        role="tab"
                        aria-selected={activeScene === idx}
                        className="dv-stage-btn"
                        onClick={() => setActiveScene(idx)}
                      >
                        <span className="dv-stage-n">0{sc.stepNum}</span>
                        <span className="dv-stage-lbl">{sc.shortTitle}</span>
                      </button>
                    ))}
                  </div>

                  {activeSceneObj ? (
                    <div className="dv-scene-stage" role="tabpanel">
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                        <h3 style={{ fontSize: 18 }}>
                          0{activeSceneObj.stepNum} · {activeSceneObj.shortTitle}
                        </h3>
                        <span className="dv-origin-tag t-declared">{activeSceneObj.status}</span>
                      </div>
                      <div className="dv-scene-grid">
                        <div className="dv-scene-col">
                          <span className="dv-scene-lbl">{t("Qué hace el comprador", "What the buyer does")}</span>
                          <div>{activeSceneObj.buyer}</div>
                          {activeSceneObj.buyerQuote ? <div className="dv-scene-quote">{activeSceneObj.buyerQuote}</div> : null}
                        </div>
                        <div className="dv-scene-col is-system">
                          <span className="dv-scene-lbl">{t("Qué propone Growth OS (inactivo)", "What Growth OS proposes (inactive)")}</span>
                          <div>{activeSceneObj.systemProposed}</div>
                        </div>
                        <div className="dv-scene-col is-team">
                          <span className="dv-scene-lbl">{t("Qué ve tu equipo", "What your team sees")}</span>
                          <div>{activeSceneObj.teamVisibility}</div>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Print-only static 7-stage grid */}
                  <div className="dv-print-journey-grid">
                    {s06.printSummary.map((ps) => (
                      <div key={`pj-${ps.stepNum}`} className="dv-pj-step">
                        <small style={{ display: "block", fontSize: "7.5pt", fontWeight: 700, color: "#525D73" }}>0{ps.stepNum}</small>
                        <strong style={{ display: "block", fontSize: "8.5pt", color: "#0B0D12" }}>{ps.title}</strong>
                        <span style={{ display: "block", fontSize: "7.8pt", color: "#077A4E" }}>{ps.summary}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {s06.handoffContrast ? (
                  <div className="dv-handoff-contrast">
                    <div className="dv-handoff-col dv-handoff-bad">
                      <strong>{t("Evitar (traspaso sin contexto)", "Avoid (context-free handoff)")}</strong>
                      {s06.handoffContrast.avoidGeneric}
                    </div>
                    <div className="dv-handoff-col dv-handoff-good">
                      <strong>{t("Propuesta (traspaso humano con contexto)", "Proposal (contextual human handoff)")}</strong>
                      {s06.handoffContrast.proposedContextual}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </section>

          {/* S07 — UNIQUE MECHANISM STAGE */}
          <section className={sectionClass("s07")} id="dv-s07">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">07 / 14</span>
                {renderOriginTag(s07Meta)}
              </div>
              <h2>{s07Meta.title}</h2>
              <p className="dv-chapter-lead">{s07Meta.summary}</p>
            </div>
            {s07Meta.recommendationWithheld ? (
              renderWithheldPanel(s07Meta)
            ) : (
              <div className="dv-mech-stage">
                <div className="dv-mech-kicker">{t("Diferenciador demostrable (sin promesas sin prueba)", "Demonstrable differentiator (no unproven claims)")}</div>
                <div className="dv-mech-stmt">{s07.statement}</div>
                <div className="dv-mech-checks">
                  {s07.checks.map((ch, idx) => (
                    <div key={`mech-${idx}`} className="dv-mech-check">
                      <h3>{ch.title}</h3>
                      <p>{ch.guidance}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* S08 — EDITABLE ECONOMIC CALCULATOR (ZERO INVENTED PROSPECT FIGURES!) */}
          <section className={sectionClass("s08")} id="dv-s08">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">08 / 14</span>
                {renderOriginTag(s08Meta)}
              </div>
              <h2>{s08Meta.title}</h2>
              <p className="dv-chapter-lead">{s08Meta.summary}</p>
            </div>
            {s08Meta.recommendationWithheld ? (
              renderWithheldPanel(s08Meta)
            ) : (
              <>
                {s08.isMixedModel && s08.mixedSegmentWarning ? (
                  <div className="dv-public-status" style={{ marginBottom: 12 }}>
                    {s08.mixedSegmentWarning}
                  </div>
                ) : null}

                <div className="dv-sim-box">
                  <div className="dv-sim-stage">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "#525D73" }}>
                        {calcMode === "declared"
                          ? t("Simulador sobre datos declarados del contrato", "Simulator using declared contract figures")
                          : calcMode === "illustrative_opt_in"
                            ? t("Ejemplo ilustrativo editable (NO son datos medidos de tu negocio)", "Editable illustrative example (NOT your business's measured data)")
                            : calcMode === "user_entered"
                              ? t("Simulación interactiva con cifras ingresadas en pantalla", "Interactive simulation with on-screen entered figures")
                              : t("Pendiente de datos reales del negocio (no inventamos cifras)", "Pending real business figures (no numbers fabricated)")}
                      </span>
                      <span className="dv-origin-tag t-hypothesis">
                        {calcState.status === "computed"
                          ? `${t("Moneda", "Currency")}: ${calcState.currency}`
                          : t("Pendiente", "Pending")}
                      </span>
                    </div>

                    <div className="dv-sim-results">
                      <div className="dv-sim-stat">
                        <div className="dv-sim-lbl">{t("Ingreso base mensual", "Monthly base revenue")}</div>
                        <div className="dv-sim-val" data-calc-out="baseRev">
                          {calcState.status === "computed" ? calcState.fmt(calcState.baseRev) : "—"}
                        </div>
                        <div className="dv-sim-sub">
                          {calcState.status === "computed"
                            ? `${calcState.baseSales.toFixed(1)} ${t("ventas/mes", "sales/mo")}`
                            : t("Pendiente de datos", "Pending data")}
                        </div>
                      </div>
                      <div className="dv-sim-stat is-sales">
                        <div className="dv-sim-lbl">{t("Ventas adicionales / mes", "Additional sales / mo")}</div>
                        <div className="dv-sim-val" data-calc-out="extraSales">
                          {calcState.status === "computed" ? `+${calcState.addSales.toFixed(1)}` : "—"}
                        </div>
                        <div className="dv-sim-sub">{t("Misma cohorte", "Same cohort")}</div>
                      </div>
                      <div className="dv-sim-stat is-inc">
                        <div className="dv-sim-lbl">{t("Ingreso incremental mensual", "Monthly incremental")}</div>
                        <div className="dv-sim-val" data-calc-out="monthly">
                          {calcState.status === "computed" ? calcState.fmt(calcState.incRev) : "—"}
                        </div>
                        <div className="dv-sim-sub">{t("Escenario hipotético", "Hypothetical scenario")}</div>
                      </div>
                      <div className="dv-sim-stat is-ann">
                        <div className="dv-sim-lbl">{t("Anualizado (12 meses)", "Annualized (12 months)")}</div>
                        <div className="dv-sim-val" data-calc-out="annual">
                          {calcState.status === "computed" ? calcState.fmt(calcState.annualRev) : "—"}
                        </div>
                        <div className="dv-sim-sub">{t("No es garantía ni ROI", "Not a guarantee or ROI")}</div>
                      </div>
                    </div>

                    {calcState.status === "computed" ? (
                      <div className="dv-sim-svg-wrap">
                        <SimComparisonSvg
                          baseRev={calcState.baseRev}
                          incRev={calcState.incRev}
                          baseConv={calcState.convPct}
                          simConv={calcState.convPct + calcState.effectiveUplift}
                          fmt={calcState.fmt}
                          en={en}
                        />
                      </div>
                    ) : null}
                  </div>

                  {/* Print summary with V0.4.1 invalid-state guardrail */}
                  <div
                    className={`dv-sim-print-summary${calcState.status === "invalid" ? " is-invalid" : ""}`}
                    data-calc-print-summary="true"
                  >
                    {calcState.status === "invalid" ? (
                      <span>{econ?.invalidPrintNotice || t("Escenario económico no calculado: valores fuera de rango.", "Economic scenario not calculated: values out of valid range.")}</span>
                    ) : calcState.status === "computed" ? (
                      <>
                        <span><strong>{t("Parámetros:", "Parameters:")}</strong></span>
                        <span>{t("Prospectos/mes", "Leads/mo")}: <strong>{calcState.leads}</strong></span>
                        <span>{t("Ticket", "Ticket")}: <strong>{calcState.fmt(calcState.ticket)}</strong></span>
                        <span>{t("Conversión", "Conversion")}: <strong>{calcState.convPct.toFixed(1)}%</strong></span>
                        <span>{t("Incremento", "Uplift")}: <strong>+{calcState.effectiveUplift.toFixed(1)} pp</strong></span>
                      </>
                    ) : (
                      <span>{t("Escenario económico pendiente: sin datos reales confirmados.", "Economic scenario pending: no confirmed real figures.")}</span>
                    )}
                  </div>

                  <div className="dv-sim-controls">
                    <div className="dv-actions-row">
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: "#525D73" }}>
                        {t("Ajustar incremento (puntos porcentuales):", "Adjust uplift (percentage points):")}
                      </span>
                      {[1, 2, 4].map((pp) => (
                        <button
                          key={pp}
                          type="button"
                          className="dv-btn dv-btn-soft dv-btn-sm"
                          onClick={() => setCalcInputs(([a, b, c]) => [a, b, c, String(pp)])}
                        >
                          +{pp} pp
                        </button>
                      ))}
                      {calcMode === "pending" ? (
                        <button
                          type="button"
                          className="dv-btn dv-btn-soft dv-btn-sm"
                          onClick={() => {
                            setCalcInputs(["100", "10000", "10", "2"]);
                            setCalcMode("illustrative_opt_in");
                          }}
                        >
                          {t("Probar ejemplo ilustrativo editable", "Try editable illustrative example")}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="dv-btn dv-btn-soft dv-btn-sm"
                          onClick={() => {
                            setCalcInputs(["", "", "", "2"]);
                            setCalcMode("pending");
                          }}
                        >
                          {t("Limpiar (volver a pendiente)", "Clear (back to pending)")}
                        </button>
                      )}
                    </div>

                    <div className="dv-sim-inputs">
                      {[
                        { idx: 0, id: "dv-calc-leads", label: t("Prospectos / mes", "Leads / month"), max: CALC_LIMITS[0], step: "1" },
                        { idx: 1, id: "dv-calc-ticket", label: `${t("Ticket promedio", "Average ticket")} (${calcState.currency})`, max: CALC_LIMITS[1], step: "1" },
                        { idx: 2, id: "dv-calc-conv", label: t("Conversión actual (%)", "Current conversion (%)"), max: CALC_LIMITS[2], step: "0.5" },
                        { idx: 3, id: "dv-calc-pp", label: t("Incremento (+pp)", "Uplift (+pp)"), max: CALC_LIMITS[3], step: "0.5" },
                      ].map((cfg) => (
                        <div key={cfg.id} className="dv-sim-field">
                          <label htmlFor={cfg.id}>{cfg.label}</label>
                          <input
                            id={cfg.id}
                            type="number"
                            min={0}
                            max={cfg.max}
                            step={cfg.step}
                            inputMode="decimal"
                            placeholder={t("Pendiente", "Pending")}
                            className="dv-sim-num"
                            value={calcInputs[cfg.idx]}
                            onChange={(e) => {
                              const next: [string, string, string, string] = [...calcInputs] as [string, string, string, string];
                              next[cfg.idx] = e.target.value;
                              setCalcInputs(next);
                              setCalcMode("user_entered");
                            }}
                          />
                        </div>
                      ))}
                    </div>

                    {calcState.status === "invalid" ? (
                      <div role="alert" className="dv-sim-error">
                        {econ?.invalidPrintNotice || t("Revisa los valores: deben ser números positivos dentro de los límites permitidos.", "Check inputs: values must be non-negative numbers within allowed limits.")}
                      </div>
                    ) : null}
                    {calcState.status === "currency_mismatch" ? (
                      <div role="alert" className="dv-sim-error">
                        {t("La moneda del ticket y la moneda confirmada difieren; no realizamos conversión automática.", "Ticket currency and confirmed currency differ; no automatic currency conversion is performed.")}
                      </div>
                    ) : null}
                    {calcState.status === "computed" && calcState.clamped ? (
                      <p className="dv-quiet-note" role="status">
                        {t(
                          `Techo matemático aplicado: la conversión simulada no supera 100% (incremento efectivo +${calcState.effectiveUplift.toFixed(1)} pp).`,
                          `Mathematical ceiling applied: simulated conversion cannot exceed 100% (effective uplift +${calcState.effectiveUplift.toFixed(1)} pp).`
                        )}
                      </p>
                    ) : null}
                    <p className="dv-quiet-note">
                      {econ?.disclaimer || t("Escenario matemático editable: no es dato medido, utilidad neta, ahorro ni garantía.", "Editable math scenario: not measured data, net profit, savings, or guarantee.")}
                    </p>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* S09 — FUNCTIONAL STACK GRID */}
          <section className={sectionClass("s09")} id="dv-s09">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">09 / 14</span>
                {renderOriginTag(s09Meta)}
              </div>
              <h2>{s09Meta.title}</h2>
              <p className="dv-chapter-lead">{s09Meta.summary}</p>
            </div>
            {s09Meta.recommendationWithheld ? (
              renderWithheldPanel(s09Meta)
            ) : (
              <>
                <div className="dv-two-col-grid">
                  {s09.modules.map((m, idx) => (
                    <article key={m.id} className="dv-stack-card">
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                        <h3 style={{ fontSize: 15 }}>{m.name}</h3>
                        <span className="dv-origin-tag t-proposal">0{idx + 1}</span>
                      </div>
                      <p style={{ fontSize: 13.5 }}>{m.role}</p>
                      <div style={{ fontSize: 12, color: "#525D73", paddingTop: 6, borderTop: "1px solid #E2E7F0", marginTop: "auto" }}>
                        {m.auditCriterion}
                      </div>
                    </article>
                  ))}
                </div>
                {s09.costDisclaimer ? <p className="dv-quiet-note">{s09.costDisclaimer}</p> : null}
              </>
            )}
          </section>

          {/* S10 — LARGER MARKET FORMULA (ILLUSTRATIVE) */}
          <section className={sectionClass("s10")} id="dv-s10">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">10 / 14</span>
                {renderOriginTag(s10Meta)}
              </div>
              <h2>{s10Meta.title}</h2>
              <p className="dv-chapter-lead">{s10Meta.summary}</p>
              <p className="dv-method-sub">{model.chrome.s10Method}</p>
            </div>
            {s10Meta.recommendationWithheld ? (
              renderWithheldPanel(s10Meta)
            ) : (
              <>
                <div className="dv-lmf-bar" role="group" aria-label={t("Distribución ilustrativa 3%, 17%, 20%, 60%", "Illustrative distribution 3%, 17%, 20%, 60%")}>
                  {s10.segments.map((seg, i) => (
                    <button
                      key={seg.stageKey}
                      type="button"
                      className={`dv-lmf-seg lmf-s${i % 4}`}
                      aria-pressed={activeLmf === i}
                      onClick={() => setActiveLmf((prev) => (prev === i ? -1 : i))}
                    >
                      {seg.illustrativePct}%
                    </button>
                  ))}
                </div>
                <div className="dv-two-col-grid">
                  {s10.segments.map((seg, i) => (
                    <article key={seg.stageKey} className={`dv-lmf-item${activeLmf === i ? " is-active" : ""}`}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#5238D6" }}>
                        {seg.illustrativePct}% · {seg.label}
                      </div>
                      <p style={{ fontSize: 13, fontWeight: 600, color: "#0B0D12" }}>{seg.angle}</p>
                      <p style={{ fontSize: 13 }}>{seg.concreteAssetIdea}</p>
                    </article>
                  ))}
                </div>
                {s10.illustrativeDisclaimer ? <p className="dv-quiet-note">{s10.illustrativeDisclaimer}</p> : null}
              </>
            )}
          </section>

          {/* S11 — GROWTH KIT BLUEPRINT GRID (SYNCED WITH FOCUS) */}
          <section className={sectionClass("s11")} id="dv-s11">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">11 / 14</span>
                {renderOriginTag(s11Meta)}
              </div>
              <h2>{s11Meta.title}</h2>
              <p className="dv-chapter-lead">{s11Meta.summary}</p>
            </div>
            {s11Meta.recommendationWithheld ? (
              renderWithheldPanel(s11Meta)
            ) : (
              <div className="dv-two-col-grid">
                {s11.deliverables.map((del, idx) => {
                  const isAligned =
                    (mainPriority && del.alignedPriorityId === mainPriority.id) || idx === syncedKitIdx;
                  return (
                    <article key={del.id} className={`dv-kit-card${isAligned ? " is-focus" : ""}`}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                        <h3 style={{ fontSize: 15 }}>{del.title}</h3>
                        <span className={`dv-origin-tag ${isAligned ? "t-declared" : "t-proposal"}`}>
                          {isAligned ? "#1" : `0${idx + 1}`}
                        </span>
                      </div>
                      <p style={{ fontSize: 13.3 }}>{del.bottleneckSolved}</p>
                      <div style={{ fontSize: 12, color: isAligned ? "#5238D6" : "#525D73", paddingTop: 6, borderTop: "1px solid #E2E7F0", marginTop: "auto", fontWeight: isAligned ? 600 : 400 }}>
                        {isAligned
                          ? t("Alineado a tu foco #1 · Propuesto (no activado)", "Aligned to focus #1 · Proposed (inactive)")
                          : t("Propuesto · No activado", "Proposed · Inactive")}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* S12 — 5-FORMAT VOICE STUDIO */}
          <section className={sectionClass("s12")} id="dv-s12">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">12 / 14</span>
                {renderOriginTag(s12Meta)}
              </div>
              <h2>{s12Meta.title}</h2>
              <p className="dv-chapter-lead">{model.chrome.s12Lead}</p>
            </div>
            {s12Meta.recommendationWithheld ? (
              renderWithheldPanel(s12Meta)
            ) : (
              <>
                <div className="dv-voice-tabs dv-print-hide" role="group" aria-label={t("Filtrar formatos de comunicación", "Filter voice formats")}>
                  {(
                    [
                      ["all", t("Todos (5)", "All (5)")],
                      ["wa", "WhatsApp"],
                      ["email", t("Correo", "Email")],
                      ["social", "Social"],
                      ["obj", t("Objeción", "Objection")],
                      ["ad", t("Guion 30s", "30s Script")],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className="dv-opt-pill"
                      aria-pressed={activeVoiceTab === key}
                      onClick={() => setActiveVoiceTab(key)}
                    >
                      {label}
                    </button>
                  ))}
                  {availableTones.length > 1 ? (
                    <span style={{ display: "inline-flex", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
                      {availableTones.map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          className="dv-opt-pill"
                          aria-pressed={effectiveTone === tone}
                          onClick={() => setActiveTone(tone)}
                        >
                          {t("Tono:", "Tone:")} {tone}
                        </button>
                      ))}
                    </span>
                  ) : null}
                </div>

                {copyStatus ? (
                  <div role="status" className={`dv-toast${copyStatus.warn ? " is-warn" : ""}`} style={{ marginBottom: 12 }}>
                    {copyStatus.msg}
                  </div>
                ) : null}

                <div className="dv-voice-grid">
                  {/* 1. WhatsApp */}
                  <article className={`dv-voice-piece${activeVoiceTab === "all" || activeVoiceTab === "wa" ? "" : " is-hidden-tab"}`}>
                    <div className="dv-voice-top">
                      <span>WhatsApp</span>
                      <span style={{ fontSize: 11.5, color: "#525D73" }}>{t("Borrador revisable", "Editable draft")}</span>
                    </div>
                    <div className="dv-voice-canvas">
                      <div className="dv-wa-screen">
                        <div className="dv-wa-bar">
                          <span>{hero.businessName || "Growth OS"}</span>
                          <small>WhatsApp</small>
                        </div>
                        <div className="dv-wa-chat">
                          <div className="dv-wa-in">{s12.incomingWa}</div>
                          <div className="dv-wa-out">{voiceDrafts[0] || t("Borrador pendiente", "Draft pending")}</div>
                          {s12.waFollow?.buyer ? <div className="dv-wa-in">{s12.waFollow.buyer}</div> : null}
                          {waReply2 ? <div className="dv-wa-out">{waReply2}</div> : null}
                        </div>
                      </div>
                    </div>
                    <div className="dv-voice-foot">
                      <span>{t("Sin envío automático", "Zero automatic sending")}</span>
                      <button type="button" className="dv-btn dv-btn-soft dv-btn-sm" onClick={() => void copyTextSafe(voiceDrafts[0] || "")}>
                        {t("Copiar borrador", "Copy draft")}
                      </button>
                    </div>
                  </article>

                  {/* 2. Email */}
                  <article className={`dv-voice-piece${activeVoiceTab === "all" || activeVoiceTab === "email" ? "" : " is-hidden-tab"}`}>
                    <div className="dv-voice-top">
                      <span>{t("Correo electrónico", "Email")}</span>
                      <span style={{ fontSize: 11.5, color: "#525D73" }}>{model.chrome.s12EmailFoot}</span>
                    </div>
                    <div className="dv-voice-canvas">
                      <div className="dv-email-screen">
                        <div className="dv-email-meta">
                          <div>{t("De:", "From:")} {hero.businessName || "Growth OS"}</div>
                          <div style={{ color: "#0B0D12", fontWeight: 700, marginTop: 2 }}>
                            {t("Asunto:", "Subject:")} {s12.emailSubj}
                          </div>
                        </div>
                        <div className="dv-email-body">{voiceDrafts[1] || t("Borrador pendiente", "Draft pending")}</div>
                      </div>
                    </div>
                    <div className="dv-voice-foot">
                      <span>{model.chrome.s12EmailFoot}</span>
                      <button type="button" className="dv-btn dv-btn-soft dv-btn-sm" onClick={() => void copyTextSafe(voiceDrafts[1] || "")}>
                        {t("Copiar borrador", "Copy draft")}
                      </button>
                    </div>
                  </article>

                  {/* 3. Social Graphic Post Composition */}
                  <article className={`dv-voice-piece is-wide${activeVoiceTab === "all" || activeVoiceTab === "social" ? "" : " is-hidden-tab"}`}>
                    <div className="dv-voice-top">
                      <span>{t("Publicación social editorial", "Editorial social post")}</span>
                      <span style={{ fontSize: 11.5, color: "#525D73" }}>{model.chrome.s12SocialFoot}</span>
                    </div>
                    <div className="dv-voice-canvas">
                      <div className="dv-social-split">
                        <div className="dv-social-art">
                          <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: "#EFEAFF" }}>
                              {s12.socialCreative?.kicker || hero.industryDisplay}
                            </div>
                            <div className="dv-art-headline">
                              {s12.socialCreative?.headline || s12.socialHook}
                            </div>
                          </div>
                          {s12.socialCreative?.steps?.length ? (
                            <div className="dv-art-diagram">
                              <SocialArtSvg steps={s12.socialCreative.steps} />
                            </div>
                          ) : null}
                          <div style={{ fontSize: 11, color: "#EFEAFF", marginTop: 8, paddingTop: 6, borderTop: "1px solid rgba(255,255,255,0.22)" }}>
                            {s12.socialCreative?.footer || hero.businessName}
                          </div>
                        </div>
                        <div className="dv-social-caption">
                          <div style={{ fontWeight: 700, fontSize: 14, color: "#0B0D12", marginBottom: 6 }}>{s12.socialHook}</div>
                          <div style={{ fontSize: 13.2, color: "#363E4F", whiteSpace: "pre-line" }}>
                            {voiceDrafts[2] || t("Borrador pendiente", "Draft pending")}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="dv-voice-foot">
                      <span>{model.chrome.s12SocialFoot}</span>
                      <button type="button" className="dv-btn dv-btn-soft dv-btn-sm" onClick={() => void copyTextSafe(voiceDrafts[2] || "")}>
                        {t("Copiar borrador", "Copy draft")}
                      </button>
                    </div>
                  </article>

                  {/* 4. Objection Handling */}
                  <article className={`dv-voice-piece${activeVoiceTab === "all" || activeVoiceTab === "obj" ? "" : " is-hidden-tab"}`}>
                    <div className="dv-voice-top">
                      <span>{t("Manejo de objeción", "Objection handling")}</span>
                      <span style={{ fontSize: 11.5, color: "#525D73" }}>{t("Borrador revisable", "Editable draft")}</span>
                    </div>
                    <div className="dv-voice-canvas">
                      <div className="dv-obj-screen">
                        <div style={{ fontSize: 13, fontStyle: "italic", color: "#525D73", paddingLeft: 10, borderLeft: "3px solid #CBD3E1" }}>
                          {s12.objectionQuestion}
                        </div>
                        <div style={{ fontSize: 13.5, color: "#0B0D12" }}>
                          {voiceDrafts[3] || t("Borrador pendiente", "Draft pending")}
                        </div>
                        {s12.objectionWhy ? (
                          <div style={{ fontSize: 12, color: "#077A4E", fontWeight: 600, paddingTop: 6, borderTop: "1px solid #E2E7F0", marginTop: "auto" }}>
                            {t("Por qué funciona:", "Why it works:")} {s12.objectionWhy}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="dv-voice-foot">
                      <span>{t("Sin promesas no verificadas", "No unverified promises")}</span>
                      <button type="button" className="dv-btn dv-btn-soft dv-btn-sm" onClick={() => void copyTextSafe(voiceDrafts[3] || "")}>
                        {t("Copiar borrador", "Copy draft")}
                      </button>
                    </div>
                  </article>

                  {/* 5. 30s Timed Script (strictly safe React nodes — ZERO raw HTML) */}
                  <article className={`dv-voice-piece${activeVoiceTab === "all" || activeVoiceTab === "ad" ? "" : " is-hidden-tab"}`}>
                    <div className="dv-voice-top">
                      <span>{t("Guion breve (30s)", "Short script (30s)")}</span>
                      <span style={{ fontSize: 11.5, color: "#525D73" }}>{model.chrome.s12AdSub}</span>
                    </div>
                    <div className="dv-voice-canvas">
                      <div style={{ fontWeight: 700, fontSize: 14, color: "#0B0D12", marginBottom: 8 }}>
                        {s12.adScript?.title || t("Guion sugerido", "Suggested script")}
                      </div>
                      <div className="dv-script-beats">
                        {(s12.adScript?.beats || []).map((b, bi) => (
                          <div key={`beat-${bi}`} className="dv-script-beat">
                            <span className="dv-beat-time">{b.time}</span>
                            <div>
                              {b.label ? <strong>{b.label}: </strong> : null}
                              {b.text}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="dv-voice-foot">
                      <span>{model.chrome.s12AdSub}</span>
                      <button type="button" className="dv-btn dv-btn-soft dv-btn-sm" onClick={() => void copyTextSafe(adPlainText)}>
                        {t("Copiar guion", "Copy script")}
                      </button>
                    </div>
                  </article>
                </div>
              </>
            )}
          </section>

          {/* S13 — 5-STAGE EVOLUTION PATH (SYNCED WITH FOCUS) */}
          <section className={sectionClass("s13")} id="dv-s13">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">13 / 14</span>
                {renderOriginTag(s13Meta)}
              </div>
              <h2>{s13Meta.title}</h2>
              <p className="dv-chapter-lead">{s13Meta.summary}</p>
            </div>
            {s13Meta.recommendationWithheld ? (
              renderWithheldPanel(s13Meta)
            ) : (
              <div className="dv-evo-track">
                {evoPrioritizedStages.map((st, idx) => (
                  <article key={st.stage} className={`dv-rm-node rn-${idx % 5}`}>
                    <div>
                      <span className="dv-rm-when">{st.horizon}</span>
                      <h3>{st.label}</h3>
                    </div>
                    <p>{st.focus}</p>
                    <div className="dv-rm-kpi">{st.kpi}</div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* S14 — GROWTH VS SCALE (NO LAB PLAN SIMULATOR) + SIGNATURE CLOSING INVITATION */}
          <section className={sectionClass("s14")} id="dv-s14">
            <div className="dv-sec-head">
              <div className="dv-chapter-meta">
                <span className="dv-chapter-num">14 / 14</span>
                {renderOriginTag(s14Meta)}
              </div>
              <h2>{s14Meta.title}</h2>
              <p className="dv-chapter-lead">{s14Meta.summary}</p>
            </div>

            <div className="dv-plans-grid">
              <article className="dv-plan-card is-growth">
                <div className="dv-plan-head">
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#5238D6" }}>
                    {t("Operación comercial esencial", "Essential commercial operation")}
                  </div>
                  <h3 style={{ fontSize: 22 }}>10x Growth</h3>
                </div>
                <div className="dv-plan-body">
                  <ul className="dv-plan-list">
                    {s14.growthFeatures.map((feat, i) => (
                      <li key={`gf-${i}`}>
                        <span style={{ color: "#5238D6", fontWeight: 700 }} aria-hidden="true">✓</span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>

              <article className="dv-plan-card is-scale">
                <div className="dv-plan-head">
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#077A4E" }}>
                    {t("Escalamiento y propuesta continua", "Scaling & continuous intelligence proposal")}
                  </div>
                  <h3 style={{ fontSize: 22 }}>10x Scale</h3>
                </div>
                <div className="dv-plan-body">
                  <ul className="dv-plan-list">
                    {s14.scaleFeatures.map((feat, i) => (
                      <li key={`sf-${i}`}>
                        <span style={{ color: "#077A4E", fontWeight: 700 }} aria-hidden="true">✓</span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </div>

            {s14.scaleProposalNote ? <p className="dv-quiet-note">{s14.scaleProposalNote}</p> : null}

            <div className="dv-closing-invite">
              <div>
                <h3>{s14.closingTitle}</h3>
                <p>{s14.closingBody}</p>
              </div>
              <div className="dv-closing-actions">
                {onOpenPreparation ? (
                  <button type="button" className="dv-btn dv-btn-white" onClick={onOpenPreparation}>
                    {s14.primaryCta || t("Preparar mi cuenta", "Prepare my account")}
                  </button>
                ) : null}
                <button type="button" className="dv-btn dv-btn-ghost-inv" onClick={() => window.print()}>
                  {t("Imprimir / PDF navegador", "Print / browser PDF")}
                </button>
              </div>
            </div>

            <p className="dv-quiet-note">
              {t(
                "Exportación: puedes imprimir o guardar PDF desde tu navegador sin secretos ni enlaces de autenticación. La generación automática de PDF en servidor permanece pendiente (no prometida en esta versión).",
                "Export: you can print or save PDF from your browser with zero secrets or auth links. Automated server-side PDF generation remains pending (not promised in this version)."
              )}
            </p>
          </section>

          {/* Print-only closing reference strip */}
          <aside className="dv-print-closing-ref">
            <h4 style={{ fontSize: "8.5pt", marginBottom: 3 }}>
              {t("Referencias, supuestos y 5 compuertas antes del trial de 14 días", "References, assumptions, and 5 pre-trial gates")}
            </h4>
            <p>{model.engineMaturityNotice}</p>
            <p>
              <strong>{t("Compuertas previas (todas pendientes):", "Pre-trial gates (all pending):")}</strong>{" "}
              {s14.gates.join(" · ")}
            </p>
            <p>
              {t(
                "Documento privado de revisión. No incluye contraseñas, tokens, credenciales ni enlaces que omitan autenticación.",
                "Private review document. Contains zero passwords, tokens, credentials, or auth-bypass links."
              )}
            </p>
          </aside>
        </div>
      </div>

      {/* Sources modal */}
      {sourcesOpen ? (
        <div
          className="dv-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t("Fuentes sectoriales verificadas", "Verified sector sources")}
        >
          <div className="dv-modal">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 10 }}>
              <h2 style={{ fontSize: 20 }}>{t("Fuentes sectoriales y procedencia", "Sector sources & provenance")}</h2>
              <button type="button" className="dv-btn dv-btn-soft dv-btn-sm" onClick={() => setSourcesOpen(false)}>
                {t("Cerrar", "Close")}
              </button>
            </div>
            <p style={{ fontSize: 13.8, marginBottom: 10 }}>{s01.sectorBrief}</p>
            <div className="dv-public-status" style={{ marginBottom: 12 }}>
              {s01.publicCompanyNote}
            </div>
            {s01.sources.length > 0 ? (
              <ul style={{ paddingLeft: 18, margin: "0 0 12px", fontSize: 13.5 }}>
                {s01.sources.map((src) => (
                  <li key={src.id} style={{ marginBottom: 6 }}>
                    <strong>{src.sourceRef}</strong> ({src.region}): {src.summary}{" "}
                    {src.url ? (
                      <a href={src.url} target="_blank" rel="noopener noreferrer">{src.url}</a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dv-quiet-note">{t("Sin fuentes sectoriales curadas para este caso (hipótesis genérica).", "No curated sector sources for this case (generic hypothesis).")}</p>
            )}
          </div>
        </div>
      ) : null}

      {/* Private passwordless recovery info modal */}
      {recoveryInfoOpen ? (
        <div
          className="dv-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t("Acceso privado recuperable", "Recoverable private access")}
        >
          <div className="dv-modal">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 10 }}>
              <h2 style={{ fontSize: 20 }}>{t("Tu espacio privado se recupera por correo verificado", "Your private workspace recovers via verified email")}</h2>
              <button type="button" className="dv-btn dv-btn-soft dv-btn-sm" onClick={() => setRecoveryInfoOpen(false)}>
                {t("Cerrar", "Close")}
              </button>
            </div>
            <p style={{ fontSize: 13.8, marginBottom: 10 }}>
              {t(
                "No guardamos datos personales ni borradores en almacenamiento local del navegador ni generamos enlaces públicos con tu información. Para retomar después, ingresa a la pantalla de acceso con tu correo verificado y un código temporal de 6 dígitos.",
                "We never store personal data or drafts in browser storage or generate public links with your data. To resume later, return to the access screen with your verified email and a 6-digit temporary code."
              )}
            </p>
            <p className="dv-quiet-note">
              {t(
                "Ningún servicio externo ni periodo de prueba se ha activado.",
                "No external service or trial period has started."
              )}
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
