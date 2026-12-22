"use client";

import { useEffect, useRef, useState } from "react";
import type { WizardStep } from "@/types/wizard.types";
import { DiagnosticoVivoV041, type V041ViewModel } from "@/components/wizard/DiagnosticoVivoV041";
import {
  CommercialPreparationPanel,
  type PreparationDraftResponse,
} from "@/components/wizard/CommercialPreparationPanel";
import type { StrategyReviewBridgeSummary } from "@/components/wizard/StrategyPreviewPanel";
import {
  createEnrichmentPollingLoop,
  DEFAULT_ENRICHMENT_POLL_POLICY,
  type EnrichmentPollUiState,
} from "@/lib/trial/hybrid-preview/enrichment-polling.mjs";

export type ConfirmableField = {
  id: string;
  label: string;
  value: string | string[];
};

export type OptionalQuestion = {
  id: "goal" | "obstacle" | "handling";
  optional: true;
  prompt: string;
  options: Array<{ value: string; label: string }>;
};

export type PreviewCapability = {
  name: string;
  status: "conditional_or_optional_pending" | "historical_catalog_pending";
  availabilityVerified: false;
  active: false;
};

export type PreviewOpportunity = {
  title: string;
  example: string;
  capabilities: PreviewCapability[];
  status: "proposal_to_validate";
  capacityCaution?: boolean;
};

export type SixElementOpportunity = {
  title: string;
  status: "proposal_to_validate";
  active: false;
  capacityCaution?: boolean;
  sixElements: {
    discovery: string;
    strategy: string;
    growthOsSolution: PreviewCapability[];
    example: string;
    measurableImpact: { proposedKpi: string; disclaimer: string };
    preparation: { prerequisites: string; installed: false; activated: false };
  };
};

export type OperationalFlags = {
  operationalPreparationStarted: false;
  functionalReady: false;
  trialStarted: false;
  automationsActive: false;
};

export type PartialPreviewResponse = {
  sourceVersion: number;
  mode: "offline_lab";
  saved: false;
  flags: OperationalFlags;
  questions: OptionalQuestion[];
  notice: string;
  status: "needs_minimum" | "partial_preview";
  orientation: string;
  opportunities: PreviewOpportunity[];
  opportunitiesSixElements?: SixElementOpportunity[];
  missing?: string[];
  industry?: string;
  classification?: string;
  diagnosticSectionCount?: number;
};

export type FullCandidateSection = {
  id: string;
  index: number;
  title: string;
  provenanceLabel: string;
  evidenceOutcome: string;
  recommendationWithheld: boolean;
  summary: string;
  highlights: string[];
};

export type EnrichmentStateDescriptor = {
  status: "disabled" | "available" | "running" | "completed" | "fallback" | "cancelled" | "superseded" | "failed_timeout";
  eligible: boolean;
  jobId: string | null;
  sourceVersion: number;
  contextRevision: number;
  inputFingerprint?: string;
  recovered?: boolean;
  reason?: string;
  fallbackReason?: string;
};

export type FullCandidateResponse = {
  sourceVersion: number;
  mode: "offline_lab";
  status: "needs_minimum" | "full_candidate_deterministic" | "full_candidate_ai_assisted";
  contractStatus: "candidate_not_frozen";
  aiUsed: boolean;
  enrichment?: EnrichmentStateDescriptor;
  saved: false;
  flags: OperationalFlags;
  businessSummary?: {
    industry: string;
    classification: string;
    buyerProfile: string;
    intelligenceLevel: string;
    certaintyLevel: string;
    withheldSectionsCount: number;
    snapshotAvailabilityAssumed: false;
    snapshotInstalled: false;
    snapshotCertified: false;
  };
  opportunitiesSixElements: SixElementOpportunity[];
  sectionCount: number;
  sections: FullCandidateSection[];
  preTrialGates: Array<{ index: number; label: string; satisfied: false }>;
  v041?: V041ViewModel;
  markdown: string;
  rendererDeltaNotice?: string;
  orientation?: string;
  notice: string;
};

export type OptionalAnswers = Partial<Record<"goal" | "obstacle" | "handling", string>>;

export type PublicPersistedContext = {
  sourceVersion: number;
  confirmed: string[];
  optionalAnswers: OptionalAnswers;
  invalidatedIds: string[];
  invalidatedOptionalIds?: string[];
  newUnconfirmedFields?: string[];
  recommendationsStale: boolean;
  offerOrBuyerChanged?: boolean;
};

export type PersistedPreparationPriorities = {
  found?: boolean;
  sourceVersion: number;
  contextRevision: number;
  priorityRevision: number;
  selectedKeys: string[];
  deferredModules: string[];
  capabilityIds: string[];
  requestedPlan: string;
  stale: boolean;
  executionAllowed: false;
  ghlProvisioned: false;
};

// M1 server-authenticated bootstrap payload (whitelisted fields + reconciled context + persisted priorities; zero persistent HMAC digests).
export type HybridBootstrapPayload = {
  sourceVersion: number;
  fields: ConfirmableField[];
  persistenceStatus: "memory_only_migration_pending" | "server_persisted_candidate";
  revision: number | null;
  syncStatus?: "ok" | "hybrid_recovery_unavailable";
  persistedContext?: PublicPersistedContext;
  prioritiesPersistenceStatus?: "memory_only_migration_pending" | "server_persisted_candidate";
  persistedPriorities?: PersistedPreparationPriorities;
};

// Lifted in-memory session state (strictly React memory; zero browser storage / zero persistent HMAC digests).
export type LiftedHybridSession = {
  ownerScope: string | null;
  loadedVersion: number | null;
  fields: ConfirmableField[] | null;
  confirmed: string[];
  confirmedValues: Record<string, string>;
  invalidatedIds: string[];
  invalidatedOptionalIds: string[];
  appliedOptional: OptionalAnswers;
  preview: PartialPreviewResponse | null;
  fullCandidate: FullCandidateResponse | null;
  persistenceStatus: "memory_only_migration_pending" | "server_persisted_candidate";
  contextRevision: number;
  prioritiesPersistenceStatus: "memory_only_migration_pending" | "server_persisted_candidate";
  priorityRevision: number;
  persistedPriorities: PersistedPreparationPriorities | null;
  syncDegraded: boolean;
  lastSavedSignature: string | null;
  saveNotice: "saved" | "not_saved_error" | null;
  sessionCalls: number;
};

export const INITIAL_HYBRID_SESSION: LiftedHybridSession = {
  ownerScope: null,
  loadedVersion: null,
  fields: null,
  confirmed: [],
  confirmedValues: {},
  invalidatedIds: [],
  invalidatedOptionalIds: [],
  appliedOptional: {},
  preview: null,
  fullCandidate: null,
  persistenceStatus: "memory_only_migration_pending",
  contextRevision: 0,
  prioritiesPersistenceStatus: "memory_only_migration_pending",
  priorityRevision: 0,
  persistedPriorities: null,
  syncDegraded: false,
  lastSavedSignature: null,
  saveNotice: null,
  sessionCalls: 0,
};

type Props = {
  lang: "es" | "en";
  sourceVersion: number;
  currentStep: WizardStep;
  completedSteps: WizardStep[];
  mode?: "progressive" | "final";
  requestedPlan?: string;
  strategySummary?: StrategyReviewBridgeSummary;
  bootstrap?: HybridBootstrapPayload | null;
  session: LiftedHybridSession;
  onSessionChange: (updater: (prev: LiftedHybridSession) => LiftedHybridSession) => void;
};

const CHANNEL_LABELS: Record<string, [string, string]> = {
  whatsapp: ["WhatsApp", "WhatsApp"],
  linkedin: ["LinkedIn", "LinkedIn"],
  instagram: ["Instagram", "Instagram"],
  facebook: ["Facebook", "Facebook"],
  email: ["Correo", "Email"],
  youtube: ["YouTube", "YouTube"],
  tiktok: ["TikTok", "TikTok"],
  twitter: ["X / Twitter", "X / Twitter"],
};

const PROFILE_LABELS: Record<string, [string, string]> = {
  b2b: ["B2B (empresas)", "B2B (businesses)"],
  b2c: ["B2C (consumidor final)", "B2C (consumers)"],
  mixed: ["Mixto (empresas y consumidores)", "Mixed (businesses and consumers)"],
  freelancer: ["Independiente / profesional", "Freelancer / solo"],
};

function formatFieldValue(field: ConfirmableField, en: boolean): string {
  if (Array.isArray(field.value)) {
    return field.value
      .map((item) => {
        const pair = CHANNEL_LABELS[item];
        return pair ? (en ? pair[1] : pair[0]) : item;
      })
      .join(", ");
  }
  if (field.id === "step2.icpType" && Object.hasOwn(PROFILE_LABELS, field.value)) {
    const pair = PROFILE_LABELS[field.value];
    return en ? pair[1] : pair[0];
  }
  return field.value;
}

function canonicalDisplayValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return JSON.stringify([...value].map(String).sort());
  return typeof value === "string" ? value.trim() : JSON.stringify(value ?? null);
}

function buildContextSignature(
  version: number,
  confirmed: string[],
  optionalAnswers: OptionalAnswers
): string {
  const sortedConfirmed = [...confirmed].sort();
  const sortedOptional = Object.keys(optionalAnswers)
    .sort()
    .map((k) => [k, optionalAnswers[k as keyof OptionalAnswers]]);
  return JSON.stringify([version, sortedConfirmed, sortedOptional]);
}

function applyFieldsPayload(
  prev: LiftedHybridSession,
  data: HybridBootstrapPayload,
  versionAtStart: number
): LiftedHybridSession {
  const nextFields = data.fields;
  const nextStatus =
    data.persistenceStatus === "server_persisted_candidate"
      ? "server_persisted_candidate"
      : "memory_only_migration_pending";
  const nextRevision =
    typeof data.revision === "number" && Number.isSafeInteger(data.revision)
      ? data.revision
      : prev.contextRevision;
  const nextPrioritiesStatus =
    data.prioritiesPersistenceStatus === "server_persisted_candidate"
      ? "server_persisted_candidate"
      : prev.prioritiesPersistenceStatus;
  const nextPersistedPriorities = data.persistedPriorities ?? prev.persistedPriorities;
  const nextPriorityRevision =
    data.persistedPriorities && Number.isSafeInteger(data.persistedPriorities.priorityRevision)
      ? data.persistedPriorities.priorityRevision
      : prev.priorityRevision;

  // Draft save/recover succeeded at versionAtStart, but secondary hybrid_context recovery degraded:
  // Keep confirmed draft version, do NOT claim draft rollback, and require explicit refresh before saving hybrid context.
  if (data.syncStatus === "hybrid_recovery_unavailable") {
    return {
      ...prev,
      loadedVersion: data.sourceVersion,
      fields: nextFields,
      preview: null,
      fullCandidate: null,
      persistenceStatus: nextStatus,
      contextRevision: prev.contextRevision,
      prioritiesPersistenceStatus: nextPrioritiesStatus,
      priorityRevision: nextPriorityRevision,
      persistedPriorities: nextPersistedPriorities,
      syncDegraded: true,
      saveNotice: null,
    };
  }

  // When server S3 persistence returned server-reconciled context, trust server reconciliation directly (zero client digests).
  if (nextStatus === "server_persisted_candidate" && data.persistedContext) {
    const pc = data.persistedContext;
    const confirmed = Array.isArray(pc.confirmed) ? pc.confirmed : [];
    const optionalAnswers = pc.optionalAnswers || {};
    const invalidatedIds = Array.isArray(pc.invalidatedIds) ? pc.invalidatedIds : [];
    const invalidatedOptionalIds = Array.isArray(pc.invalidatedOptionalIds)
      ? pc.invalidatedOptionalIds
      : [];
    const confirmedValues: Record<string, string> = {};
    for (const id of confirmed) {
      const f = nextFields.find((x) => x.id === id);
      if (f) confirmedValues[id] = canonicalDisplayValue(f.value);
    }
    const unchanged = !pc.recommendationsStale && invalidatedIds.length === 0 && invalidatedOptionalIds.length === 0;
    const savedSig =
      nextRevision > 0 && unchanged && pc.sourceVersion === versionAtStart
        ? buildContextSignature(versionAtStart, confirmed, optionalAnswers)
        : prev.lastSavedSignature;
    return {
      ...prev,
      loadedVersion: data.sourceVersion,
      fields: nextFields,
      confirmed,
      confirmedValues,
      invalidatedIds,
      invalidatedOptionalIds,
      appliedOptional: optionalAnswers,
      preview: unchanged && prev.preview?.sourceVersion === versionAtStart ? prev.preview : null,
      fullCandidate:
        unchanged && prev.fullCandidate?.sourceVersion === versionAtStart ? prev.fullCandidate : null,
      persistenceStatus: "server_persisted_candidate",
      contextRevision: nextRevision,
      prioritiesPersistenceStatus: nextPrioritiesStatus,
      priorityRevision: nextPriorityRevision,
      persistedPriorities: nextPersistedPriorities,
      syncDegraded: false,
      lastSavedSignature: savedSig,
      saveNotice: nextRevision > 0 && unchanged ? "saved" : null,
    };
  }

  // Memory-only selective invalidation fallback (zero browser storage, zero server hashes).
  const retainedConfirmed: string[] = [];
  const retainedValues: Record<string, string> = {};
  const invalidatedIds: string[] = [];
  for (const f of nextFields) {
    const nextVal = canonicalDisplayValue(f.value);
    if (Object.hasOwn(prev.confirmedValues, f.id)) {
      if (prev.confirmedValues[f.id] === nextVal) {
        retainedConfirmed.push(f.id);
        retainedValues[f.id] = nextVal;
      } else {
        invalidatedIds.push(f.id);
      }
    }
  }
  for (const oldId of Object.keys(prev.confirmedValues)) {
    if (!nextFields.some((f) => f.id === oldId)) {
      invalidatedIds.push(oldId);
    }
  }

  const icpField = nextFields.find((f) => f.id === "step2.icpType");
  const currentProfile = typeof icpField?.value === "string" ? icpField.value : null;
  const bothBizAndOfferChanged =
    invalidatedIds.includes("step2.businessName") && invalidatedIds.includes("step2.oneLiner");
  const nextOptional: OptionalAnswers = {};
  const invalidatedOptionalIds: string[] = [];
  for (const [k, v] of Object.entries(prev.appliedOptional)) {
    if (!v) continue;
    if (bothBizAndOfferChanged && (k === "goal" || k === "obstacle")) {
      invalidatedOptionalIds.push(k);
      continue;
    }
    if (k === "obstacle" && v === "mixed_journey" && currentProfile !== null && currentProfile !== "mixed") {
      invalidatedOptionalIds.push(k);
      continue;
    }
    nextOptional[k as keyof OptionalAnswers] = v;
  }

  const unchanged = invalidatedIds.length === 0 && invalidatedOptionalIds.length === 0;
  return {
    ...prev,
    loadedVersion: data.sourceVersion,
    fields: nextFields,
    confirmed: retainedConfirmed,
    confirmedValues: retainedValues,
    invalidatedIds,
    invalidatedOptionalIds,
    appliedOptional: nextOptional,
    preview: unchanged && prev.preview?.sourceVersion === versionAtStart ? prev.preview : null,
    fullCandidate:
      unchanged && prev.fullCandidate?.sourceVersion === versionAtStart ? prev.fullCandidate : null,
    persistenceStatus: nextStatus,
    contextRevision: nextRevision,
    prioritiesPersistenceStatus: nextPrioritiesStatus,
    priorityRevision: nextPriorityRevision,
    persistedPriorities: nextPersistedPriorities,
    syncDegraded: false,
    saveNotice: nextStatus === "server_persisted_candidate" && nextRevision > 0 && unchanged ? prev.saveNotice : null,
  };
}

export function HybridPreviewPanel({
  lang,
  sourceVersion,
  currentStep,
  completedSteps,
  mode = "progressive",
  requestedPlan = "",
  strategySummary,
  bootstrap = null,
  session,
  onSessionChange,
}: Props) {
  const en = lang === "en";
  const t = (es: string, english: string) => (en ? english : es);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingOptional, setPendingOptional] = useState<OptionalAnswers>({});
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [earlyExitOpen, setEarlyExitOpen] = useState(false);
  const [showMarkdown, setShowMarkdown] = useState(false);
  const [prepOpen, setPrepOpen] = useState(false);
  const [prepDraft, setPrepDraft] = useState<PreparationDraftResponse | null>(null);
  const [prepError, setPrepError] = useState<string | null>(null);
  const [selectedOppKeys, setSelectedOppKeys] = useState<string[]>([]);
  const [deferredModules, setDeferredModules] = useState<string[]>([]);
  const [prioritiesDirty, setPrioritiesDirty] = useState(false);
  const [savingPriorities, setSavingPriorities] = useState(false);
  const [enrichmentLocalStatus, setEnrichmentLocalStatus] = useState<
    EnrichmentStateDescriptor["status"] | null
  >(null);
  const [enrichmentError, setEnrichmentError] = useState<string | null>(null);
  const [enrichmentPollState, setEnrichmentPollState] = useState<EnrichmentPollUiState>("idle");
  const [enrichmentPollReason, setEnrichmentPollReason] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const versionRef = useRef(sourceVersion);
  const enrichmentAbortRef = useRef<AbortController | null>(null);
  const enrichmentPollLoopRef = useRef<ReturnType<typeof createEnrichmentPollingLoop> | null>(null);
  const enrichmentRunActiveRef = useRef(false);
  const enrichmentCancellingRef = useRef(false);

  function stopEnrichmentTasks() {
    if (enrichmentPollLoopRef.current) {
      enrichmentPollLoopRef.current.stop();
      enrichmentPollLoopRef.current = null;
    }
    enrichmentAbortRef.current?.abort();
    enrichmentAbortRef.current = null;
    enrichmentRunActiveRef.current = false;
  }

  useEffect(() => {
    if (versionRef.current !== sourceVersion) {
      versionRef.current = sourceVersion;
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightRef.current = false;
      stopEnrichmentTasks();
      setBusy(false);
      setErrorCode(null);
      setPrepDraft(null);
      setPrepError(null);
      setPrioritiesDirty(false);
      setEnrichmentLocalStatus(null);
      setEnrichmentError(null);
      setEnrichmentPollState("idle");
      setEnrichmentPollReason(null);
      if (!session.persistedPriorities) {
        setSelectedOppKeys([]);
      }
    }
  }, [sourceVersion, session.persistedPriorities]);

  // P0-5 hydration: restore server-persisted commercial preparation priorities on load/reload.
  useEffect(() => {
    if (session.persistedPriorities && !prioritiesDirty) {
      setSelectedOppKeys([...session.persistedPriorities.selectedKeys]);
      setDeferredModules([...session.persistedPriorities.deferredModules]);
    }
  }, [session.persistedPriorities, prioritiesDirty]);

  // M1 hydration: populate confirmable fields and server-reconciled context from the already-authenticated
  // admission-progress response without triggering an extra /api/wizard/partial-preview { action: "fields" } call.
  useEffect(() => {
    if (
      bootstrap &&
      bootstrap.sourceVersion === sourceVersion &&
      Array.isArray(bootstrap.fields) &&
      (session.loadedVersion !== sourceVersion ||
        session.fields === null ||
        (bootstrap.persistenceStatus === "server_persisted_candidate" &&
          session.persistenceStatus !== "server_persisted_candidate") ||
        (bootstrap.prioritiesPersistenceStatus === "server_persisted_candidate" &&
          session.prioritiesPersistenceStatus !== "server_persisted_candidate") ||
        (bootstrap.persistedPriorities &&
          bootstrap.persistedPriorities.priorityRevision !== session.priorityRevision))
    ) {
      onSessionChange((prev) => applyFieldsPayload(prev, bootstrap, sourceVersion));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootstrap, sourceVersion]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopEnrichmentTasks();
    };
  }, []);

  async function requestEndpoint(payload: Record<string, unknown>, expectedVersion: number) {
    if (inFlightRef.current) return null;
    inFlightRef.current = true;
    setBusy(true);
    setErrorCode(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const response = await fetch("/api/wizard/partial-preview", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({ error: "preview_unavailable" }));
      if (controller.signal.aborted || versionRef.current !== expectedVersion) return null;
      onSessionChange((prev) => ({ ...prev, sessionCalls: prev.sessionCalls + 1 }));
      if (!response.ok) {
        const code = typeof data?.error === "string" ? data.error : "preview_unavailable";
        setErrorCode(code);
        return null;
      }
      return data;
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return null;
      setErrorCode("preview_unavailable");
      return null;
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        inFlightRef.current = false;
        setBusy(false);
      }
    }
  }

  async function loadFields() {
    const versionAtStart = sourceVersion;
    const data = await requestEndpoint({ action: "fields" }, versionAtStart);
    if (!data) return;
    if (
      !Number.isSafeInteger(data.sourceVersion) ||
      data.sourceVersion !== versionAtStart ||
      !Array.isArray(data.fields)
    ) {
      setErrorCode("session_conflict");
      return;
    }
    onSessionChange((prev) =>
      applyFieldsPayload(prev, data as HybridBootstrapPayload, versionAtStart)
    );
  }

  async function handleToggleOpen() {
    if (open) {
      setOpen(false);
      setEarlyExitOpen(false);
      return;
    }
    setOpen(true);
    if (session.loadedVersion !== sourceVersion || session.fields === null) {
      if (bootstrap && bootstrap.sourceVersion === sourceVersion && Array.isArray(bootstrap.fields)) {
        onSessionChange((prev) => applyFieldsPayload(prev, bootstrap, sourceVersion));
      } else {
        await loadFields();
      }
    }
  }

  function toggleField(id: string) {
    stopEnrichmentTasks();
    setEnrichmentLocalStatus(null);
    setEnrichmentError(null);
    onSessionChange((prev) => {
      const exists = prev.confirmed.includes(id);
      const nextConfirmed = exists
        ? prev.confirmed.filter((item) => item !== id)
        : [...prev.confirmed, id];
      const nextConfirmedValues = { ...prev.confirmedValues };
      if (exists) {
        delete nextConfirmedValues[id];
      } else {
        const f = prev.fields?.find((x) => x.id === id);
        nextConfirmedValues[id] = canonicalDisplayValue(f?.value);
      }
      return {
        ...prev,
        confirmed: nextConfirmed,
        confirmedValues: nextConfirmedValues,
        invalidatedIds: prev.invalidatedIds.filter((x) => x !== id),
        preview: null,
        fullCandidate: null,
        saveNotice: null,
      };
    });
  }

  function toggleAllFields() {
    if (!session.fields || !session.fields.length) return;
    stopEnrichmentTasks();
    setEnrichmentLocalStatus(null);
    setEnrichmentError(null);
    onSessionChange((prev) => {
      if (!prev.fields || !prev.fields.length) return prev;
      if (prev.confirmed.length === prev.fields.length) {
        return {
          ...prev,
          confirmed: [],
          confirmedValues: {},
          preview: null,
          fullCandidate: null,
          saveNotice: null,
        };
      }
      const nextIds = prev.fields.map((f) => f.id);
      const nextValues: Record<string, string> = {};
      for (const f of prev.fields) {
        nextValues[f.id] = canonicalDisplayValue(f.value);
      }
      return {
        ...prev,
        confirmed: nextIds,
        confirmedValues: nextValues,
        invalidatedIds: [],
        preview: null,
        fullCandidate: null,
        saveNotice: null,
      };
    });
  }

  async function persistContext(
    nextOptional: OptionalAnswers,
    opts: { includePreview?: boolean; includeFullCandidate?: boolean } = {}
  ) {
    if (session.loadedVersion !== sourceVersion) {
      setErrorCode("session_conflict");
      return;
    }
    const versionAtStart = sourceVersion;
    const confirmedSnapshot = [...session.confirmed];
    const payload: Record<string, unknown> = {
      action: "save_context",
      sourceVersion: versionAtStart,
      revision: session.contextRevision,
      confirmed: confirmedSnapshot,
      optionalAnswers: nextOptional,
      ...(opts.includePreview ? { includePreview: true } : {}),
      ...(opts.includeFullCandidate ? { includeFullCandidate: true } : {}),
      ...(versionAtStart === 0 ? { locale: lang } : {}),
    };
    const data = await requestEndpoint(payload, versionAtStart);
    if (!data) {
      onSessionChange((prev) => ({ ...prev, saveNotice: "not_saved_error" }));
      return;
    }
    if (
      data.saved !== true ||
      data.sourceVersion !== versionAtStart ||
      !Number.isSafeInteger(data.revision) ||
      data.revision < 1
    ) {
      setErrorCode("preview_unavailable");
      onSessionChange((prev) => ({ ...prev, saveNotice: "not_saved_error" }));
      return;
    }
    if (opts.includePreview) {
      const p = data.preview;
      if (
        !p ||
        p.sourceVersion !== versionAtStart ||
        p.saved !== false ||
        !p.flags ||
        Object.values(p.flags).some((v) => v !== false)
      ) {
        setErrorCode("preview_unavailable");
        return;
      }
    }
    if (opts.includeFullCandidate) {
      const fc = data.fullCandidate;
      if (
        !fc ||
        fc.sourceVersion !== versionAtStart ||
        fc.saved !== false ||
        typeof fc.aiUsed !== "boolean" ||
        !fc.flags ||
        Object.values(fc.flags).some((v) => v !== false)
      ) {
        setErrorCode("preview_unavailable");
        return;
      }
    }
    const nextSig = buildContextSignature(versionAtStart, confirmedSnapshot, nextOptional);
    setPendingOptional({});
    if (opts.includeFullCandidate || opts.includePreview) {
      setEnrichmentLocalStatus(null);
      setEnrichmentError(null);
      setEnrichmentPollState("idle");
      setEnrichmentPollReason(null);
    }
    onSessionChange((prev) => ({
      ...prev,
      appliedOptional: nextOptional,
      contextRevision: data.revision as number,
      lastSavedSignature: nextSig,
      invalidatedOptionalIds: [],
      persistenceStatus: "server_persisted_candidate",
      saveNotice: "saved",
      preview: opts.includePreview ? (data.preview as PartialPreviewResponse) : prev.preview,
      fullCandidate: opts.includeFullCandidate
        ? (data.fullCandidate as FullCandidateResponse)
        : opts.includePreview
          ? null
          : prev.fullCandidate,
    }));
  }

  async function runPreview(nextOptional: OptionalAnswers = session.appliedOptional) {
    if (session.loadedVersion !== sourceVersion) {
      setErrorCode("session_conflict");
      return;
    }
    const nextSig = buildContextSignature(sourceVersion, session.confirmed, nextOptional);
    const hasExplicitSelection =
      session.confirmed.length > 0 || Object.keys(nextOptional).length > 0 || session.contextRevision > 0;
    const needsServerSave =
      !session.syncDegraded &&
      session.persistenceStatus === "server_persisted_candidate" &&
      hasExplicitSelection &&
      nextSig !== session.lastSavedSignature;
    if (needsServerSave) {
      await persistContext(nextOptional, { includePreview: true });
      return;
    }
    const versionAtStart = sourceVersion;
    const payload: Record<string, unknown> = {
      action: "preview",
      sourceVersion: versionAtStart,
      confirmed: session.confirmed,
      ...(Object.keys(nextOptional).length > 0 ? { optionalAnswers: nextOptional } : {}),
      ...(versionAtStart === 0 ? { locale: lang } : {}),
    };
    const data = await requestEndpoint(payload, versionAtStart);
    if (!data) return;
    if (
      data.sourceVersion !== versionAtStart ||
      data.saved !== false ||
      !data.flags ||
      Object.values(data.flags).some((v) => v !== false)
    ) {
      setErrorCode("preview_unavailable");
      return;
    }
    setPendingOptional({});
    onSessionChange((prev) => ({
      ...prev,
      appliedOptional: nextOptional,
      preview: data as PartialPreviewResponse,
      fullCandidate: null,
    }));
  }

  async function runFullCandidate() {
    if (session.loadedVersion !== sourceVersion) {
      setErrorCode("session_conflict");
      return;
    }
    const nextSig = buildContextSignature(sourceVersion, session.confirmed, session.appliedOptional);
    const hasExplicitSelection =
      session.confirmed.length > 0 || Object.keys(session.appliedOptional).length > 0 || session.contextRevision > 0;
    if (
      !session.syncDegraded &&
      session.persistenceStatus === "server_persisted_candidate" &&
      hasExplicitSelection &&
      nextSig !== session.lastSavedSignature
    ) {
      await persistContext(session.appliedOptional, { includeFullCandidate: true });
      return;
    }
    const versionAtStart = sourceVersion;
    const payload: Record<string, unknown> = {
      action: "full_candidate",
      sourceVersion: versionAtStart,
      confirmed: session.confirmed,
      ...(Object.keys(session.appliedOptional).length > 0
        ? { optionalAnswers: session.appliedOptional }
        : {}),
      ...(versionAtStart === 0 ? { locale: lang } : {}),
    };
    const data = await requestEndpoint(payload, versionAtStart);
    if (!data) return;
    if (
      data.sourceVersion !== versionAtStart ||
      data.saved !== false ||
      typeof data.aiUsed !== "boolean" ||
      !data.flags ||
      Object.values(data.flags).some((v) => v !== false)
    ) {
      setErrorCode("preview_unavailable");
      return;
    }
    setEnrichmentLocalStatus(null);
    setEnrichmentError(null);
    setEnrichmentPollState("idle");
    setEnrichmentPollReason(null);
    onSessionChange((prev) => ({
      ...prev,
      fullCandidate: data as FullCandidateResponse,
    }));
  }

  function isValidFullCandidatePayload(fc: unknown, expectedVersion: number): fc is FullCandidateResponse {
    if (!fc || typeof fc !== "object") return false;
    const c = fc as Record<string, unknown>;
    return (
      c.sourceVersion === expectedVersion &&
      c.saved === false &&
      typeof c.aiUsed === "boolean" &&
      Boolean(c.flags) &&
      typeof c.flags === "object" &&
      !Object.values(c.flags as Record<string, unknown>).some((v) => v !== false)
    );
  }

  // P0-2: Strictly non-blocking decoupled AI enrichment (`enrichment_run`).
  // Never sets `busy` or blocks Wizard navigation, deterministic 14-section reading, or Preparation!
  async function runEnrichment() {
    const fc = session.fullCandidate;
    if (!fc || fc.sourceVersion !== sourceVersion || enrichmentRunActiveRef.current) return;
    if (enrichmentPollLoopRef.current) {
      enrichmentPollLoopRef.current.stop();
      enrichmentPollLoopRef.current = null;
    }
    enrichmentRunActiveRef.current = true;
    enrichmentCancellingRef.current = false;
    setEnrichmentError(null);
    setEnrichmentPollState("idle");
    setEnrichmentPollReason(null);
    setEnrichmentLocalStatus("running");

    const versionAtStart = sourceVersion;
    const ctxRev =
      session.persistenceStatus === "server_persisted_candidate" ? session.contextRevision : 0;
    const controller = new AbortController();
    enrichmentAbortRef.current = controller;

    try {
      const response = await fetch("/api/wizard/partial-preview", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "enrichment_run",
          sourceVersion: versionAtStart,
          contextRevision: ctxRev,
          confirmed: session.confirmed,
          ...(Object.keys(session.appliedOptional).length > 0
            ? { optionalAnswers: session.appliedOptional }
            : {}),
          ...(versionAtStart === 0 ? { locale: lang } : {}),
        }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({ error: "preview_unavailable" }));
      if (controller.signal.aborted || versionRef.current !== versionAtStart || enrichmentCancellingRef.current) {
        return;
      }
      if (!response.ok) {
        const code = typeof data?.error === "string" ? data.error : "preview_unavailable";
        if (response.status === 401) {
          setEnrichmentError(code);
          setEnrichmentPollState("session_required");
          setEnrichmentPollReason(code);
          setEnrichmentLocalStatus("fallback");
          return;
        }
        if (response.status === 409) {
          setEnrichmentError(code);
          setEnrichmentPollState("resync_required");
          setEnrichmentPollReason(code);
          setEnrichmentLocalStatus("fallback");
          return;
        }
        if (response.status >= 500) {
          // Gateway/server timeout or transient 5xx after request was sent: hand off cleanly to read-only
          // `enrichment_status` adaptive polling without ever issuing a duplicate `enrichment_run`.
          enrichmentRunActiveRef.current = false;
          setEnrichmentPollState("backoff_transient");
          setEnrichmentPollReason(code);
          setEnrichmentLocalStatus("running");
          onSessionChange((prev) => {
            if (!prev.fullCandidate || prev.fullCandidate.sourceVersion !== versionAtStart) return prev;
            return {
              ...prev,
              fullCandidate: {
                ...prev.fullCandidate,
                enrichment: {
                  ...(prev.fullCandidate.enrichment ?? {
                    status: "running",
                    eligible: false,
                    jobId: null,
                    sourceVersion: versionAtStart,
                    contextRevision: ctxRev,
                  }),
                  status: "running",
                  eligible: false,
                },
              },
            };
          });
          return;
        }
        setEnrichmentError(code);
        setEnrichmentLocalStatus("fallback");
        return;
      }
      if (data.status === "completed" && isValidFullCandidatePayload(data.fullCandidate, versionAtStart) && data.fullCandidate.aiUsed === true) {
        setEnrichmentLocalStatus("completed");
        setEnrichmentPollState("completed");
        setEnrichmentPollReason(null);
        onSessionChange((prev) => ({
          ...prev,
          fullCandidate: data.fullCandidate as FullCandidateResponse,
        }));
        return;
      }
      if (data.status === "running") {
        enrichmentRunActiveRef.current = false;
        setEnrichmentLocalStatus("running");
        setEnrichmentPollState("polling");
        setEnrichmentPollReason(null);
        onSessionChange((prev) => {
          if (!prev.fullCandidate || prev.fullCandidate.sourceVersion !== versionAtStart) return prev;
          return {
            ...prev,
            fullCandidate: {
              ...prev.fullCandidate,
              enrichment: {
                ...(prev.fullCandidate.enrichment ?? {
                  status: "running",
                  eligible: false,
                  jobId: typeof data.jobId === "string" ? data.jobId : null,
                  sourceVersion: versionAtStart,
                  contextRevision: ctxRev,
                }),
                status: "running",
                eligible: false,
                jobId: typeof data.jobId === "string" ? data.jobId : prev.fullCandidate.enrichment?.jobId ?? null,
              },
            },
          };
        });
        return;
      }
      const nextStatus = (
        ["fallback", "failed_timeout", "cancelled", "superseded", "disabled"].includes(data.status)
          ? data.status
          : "fallback"
      ) as EnrichmentStateDescriptor["status"];
      setEnrichmentLocalStatus(nextStatus);
      setEnrichmentPollState("terminal");
      setEnrichmentPollReason(typeof data.fallbackReason === "string" ? data.fallbackReason : null);
      if (isValidFullCandidatePayload(data.fullCandidate, versionAtStart)) {
        onSessionChange((prev) => ({
          ...prev,
          fullCandidate: data.fullCandidate as FullCandidateResponse,
        }));
      } else {
        onSessionChange((prev) => {
          if (!prev.fullCandidate || prev.fullCandidate.sourceVersion !== versionAtStart) return prev;
          return {
            ...prev,
            fullCandidate: {
              ...prev.fullCandidate,
              enrichment: {
                ...(prev.fullCandidate.enrichment ?? {
                  status: nextStatus,
                  eligible: false,
                  jobId: typeof data.jobId === "string" ? data.jobId : null,
                  sourceVersion: versionAtStart,
                  contextRevision: ctxRev,
                }),
                status: nextStatus,
                eligible: false,
                fallbackReason: typeof data.fallbackReason === "string" ? data.fallbackReason : undefined,
              },
            },
          };
        });
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError" || enrichmentCancellingRef.current) return;
      // Transient network drop mid-flight: hand off to read-only `enrichment_status` adaptive polling
      // so the in-flight server job can still be recovered cleanly with 0 duplicate `enrichment_run` calls.
      enrichmentRunActiveRef.current = false;
      setEnrichmentPollState("backoff_transient");
      setEnrichmentPollReason("network_error");
      setEnrichmentLocalStatus("running");
      onSessionChange((prev) => {
        if (!prev.fullCandidate || prev.fullCandidate.sourceVersion !== versionAtStart) return prev;
        return {
          ...prev,
          fullCandidate: {
            ...prev.fullCandidate,
            enrichment: {
              ...(prev.fullCandidate.enrichment ?? {
                status: "running",
                eligible: false,
                jobId: null,
                sourceVersion: versionAtStart,
                contextRevision: ctxRev,
              }),
              status: "running",
              eligible: false,
            },
          },
        };
      });
    } finally {
      if (enrichmentAbortRef.current === controller) {
        enrichmentAbortRef.current = null;
        enrichmentRunActiveRef.current = false;
      }
    }
  }

  // P0-2 / AUT-Z3: Non-blocking reload, disconnect & concurrent-tab recovery via adaptive, bounded `enrichment_status` polling.
  // Respects SQL 01 `recover` budget (<= 7 polls across 120s), honors HTTP 429 + `Retry-After`, handles transient 5xx/network
  // drops with exponential backoff, stops cleanly on 401/409, and never duplicates `enrichment_run` or waits indefinitely.
  const serverEnrichmentStatus =
    session.fullCandidate && session.fullCandidate.sourceVersion === sourceVersion
      ? session.fullCandidate.enrichment?.status ?? null
      : null;

  useEffect(() => {
    if (
      serverEnrichmentStatus !== "running" ||
      enrichmentRunActiveRef.current ||
      enrichmentCancellingRef.current ||
      !session.fullCandidate ||
      session.fullCandidate.sourceVersion !== sourceVersion
    ) {
      return;
    }

    let cancelled = false;
    const versionAtStart = sourceVersion;
    const ctxRev =
      session.persistenceStatus === "server_persisted_candidate" ? session.contextRevision : 0;
    const confirmedSnap = [...session.confirmed];
    const optionalSnap = { ...session.appliedOptional };

    const loop = createEnrichmentPollingLoop({
      policy: DEFAULT_ENRICHMENT_POLL_POLICY,
      pollFn: async () => {
        if (cancelled || versionRef.current !== versionAtStart || enrichmentCancellingRef.current) {
          return { httpStatus: 200, data: { status: "cancelled" } };
        }
        const response = await fetch("/api/wizard/partial-preview", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "enrichment_status",
            sourceVersion: versionAtStart,
            contextRevision: ctxRev,
            confirmed: confirmedSnap,
            ...(Object.keys(optionalSnap).length > 0 ? { optionalAnswers: optionalSnap } : {}),
            ...(versionAtStart === 0 ? { locale: lang } : {}),
          }),
        });
        const data = await response.json().catch(() => null);
        const isValidCompletedCandidate = Boolean(
          response.ok &&
            data &&
            data.status === "completed" &&
            isValidFullCandidatePayload(data.fullCandidate, versionAtStart) &&
            data.fullCandidate.aiUsed === true
        );
        return {
          httpStatus: response.status,
          retryAfter: response.headers.get("retry-after"),
          data,
          isValidCompletedCandidate,
        };
      },
      onTransition: (transition) => {
        if (cancelled || versionRef.current !== versionAtStart || enrichmentCancellingRef.current) return;
        setEnrichmentPollState(transition.nextState.uiState);
        setEnrichmentPollReason(transition.reason ?? null);

        if (transition.action === "complete" && transition.fullCandidate) {
          setEnrichmentLocalStatus("completed");
          setEnrichmentError(null);
          onSessionChange((prev) => ({
            ...prev,
            fullCandidate: transition.fullCandidate as FullCandidateResponse,
          }));
          return;
        }
        if (transition.action === "terminal") {
          const terminal = transition.terminalStatus as EnrichmentStateDescriptor["status"];
          setEnrichmentLocalStatus(terminal);
          onSessionChange((prev) => {
            if (!prev.fullCandidate || prev.fullCandidate.sourceVersion !== versionAtStart) return prev;
            return {
              ...prev,
              fullCandidate: {
                ...prev.fullCandidate,
                enrichment: {
                  ...(prev.fullCandidate.enrichment ?? {
                    status: terminal,
                    eligible: false,
                    jobId: transition.jobId ?? null,
                    sourceVersion: versionAtStart,
                    contextRevision: ctxRev,
                  }),
                  status: terminal,
                  eligible: false,
                  fallbackReason: transition.fallbackReason ?? undefined,
                },
              },
            };
          });
        }
      },
    });

    enrichmentPollLoopRef.current = loop;
    setEnrichmentPollState((prev) => (prev === "backoff_transient" ? prev : "polling"));
    loop.start();

    const handleOnline = () => {
      if (!cancelled) loop.notifyOnline();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
    }

    return () => {
      cancelled = true;
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
      }
      loop.stop();
      if (enrichmentPollLoopRef.current === loop) {
        enrichmentPollLoopRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverEnrichmentStatus, sourceVersion, session.contextRevision]);

  // P0-2: Non-blocking logical cancellation (`enrichment_cancel`).
  async function cancelEnrichment() {
    const jobId =
      session.fullCandidate && session.fullCandidate.sourceVersion === sourceVersion
        ? session.fullCandidate.enrichment?.jobId ?? null
        : null;
    enrichmentCancellingRef.current = true;
    stopEnrichmentTasks();
    setEnrichmentLocalStatus("cancelled");
    setEnrichmentError(null);
    onSessionChange((prev) => {
      if (!prev.fullCandidate || prev.fullCandidate.sourceVersion !== sourceVersion) return prev;
      return {
        ...prev,
        fullCandidate: {
          ...prev.fullCandidate,
          enrichment: {
            ...(prev.fullCandidate.enrichment ?? {
              status: "cancelled",
              eligible: false,
              jobId,
              sourceVersion,
              contextRevision: prev.contextRevision,
            }),
            status: "cancelled",
            eligible: false,
            fallbackReason: "cancelled_by_user",
          },
        },
      };
    });
    if (!jobId) return;
    try {
      await fetch("/api/wizard/partial-preview", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enrichment_cancel", jobId }),
      });
    } catch {
      // Logical cancel already applied in UI; server job lease/fencing prevents stale commits.
    }
  }

  async function handleApplyOptional() {
    const merged: OptionalAnswers = { ...session.appliedOptional, ...pendingOptional };
    await runPreview(merged);
  }

  async function handleResetOptional() {
    setPendingOptional({});
    await runPreview({});
  }

  async function runPreparationDraft(
    nextSelectedKeys: string[] = selectedOppKeys,
    nextDeferred: string[] = deferredModules
  ) {
    if (session.loadedVersion !== sourceVersion) {
      setPrepError("session_conflict");
      return;
    }
    setPrepOpen(true);
    setPrepError(null);
    const versionAtStart = sourceVersion;
    const validPlan = requestedPlan === "growth" || requestedPlan === "scale" ? requestedPlan : "";
    const selectionRev =
      session.persistenceStatus === "server_persisted_candidate" ? session.contextRevision : 0;
    const payload: Record<string, unknown> = {
      action: "prepare_draft",
      sourceVersion: versionAtStart,
      selectionRevision: selectionRev,
      confirmed: session.confirmed,
      ...(Object.keys(session.appliedOptional).length > 0
        ? { optionalAnswers: session.appliedOptional }
        : {}),
      selectedKeys: nextSelectedKeys,
      requestedPlan: validPlan,
      requiredChannels: strategySummary?.requiredChannels ?? [],
      deferredModules: nextDeferred,
      sharedSocialIdentity: strategySummary?.sharedSocialIdentity === true,
      ...(versionAtStart === 0 ? { locale: lang } : {}),
    };
    const data = await requestEndpoint(payload, versionAtStart);
    if (!data) {
      setPrepDraft(null);
      setPrepError("preview_unavailable");
      return;
    }
    if (
      data.sourceVersion !== versionAtStart ||
      data.saved !== false ||
      data.executionAllowed !== false ||
      data.activationAllowed !== false ||
      data.trialStarted !== false ||
      data.aiUsed !== false
    ) {
      setPrepDraft(null);
      setPrepError("preview_unavailable");
      return;
    }
    setPrepDraft(data as PreparationDraftResponse);
    if (data.prioritiesPersistenceStatus === "server_persisted_candidate" || data.persistedPriorities) {
      onSessionChange((prev) => ({
        ...prev,
        prioritiesPersistenceStatus:
          data.prioritiesPersistenceStatus === "server_persisted_candidate"
            ? "server_persisted_candidate"
            : prev.prioritiesPersistenceStatus,
        persistedPriorities: (data.persistedPriorities as PersistedPreparationPriorities | undefined) ?? prev.persistedPriorities,
        priorityRevision:
          data.persistedPriorities && Number.isSafeInteger(data.persistedPriorities.priorityRevision)
            ? (data.persistedPriorities.priorityRevision as number)
            : prev.priorityRevision,
      }));
    }
    setTimeout(() => {
      document.getElementById("growth-commercial-preparation")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  }

  // P0-5: Persist customer-selected commercial priorities to verified session (reuses existing admission DB architecture).
  async function savePreparationPriorities(
    nextSelectedKeys: string[] = selectedOppKeys,
    nextDeferred: string[] = deferredModules
  ) {
    if (session.loadedVersion !== sourceVersion) {
      setPrepError("session_conflict");
      return;
    }
    setSavingPriorities(true);
    setPrepError(null);
    const versionAtStart = sourceVersion;
    const validPlan = requestedPlan === "growth" || requestedPlan === "scale" ? requestedPlan : "";
    const selectionRev =
      session.persistenceStatus === "server_persisted_candidate" ? session.contextRevision : 0;
    try {
      const data = await requestEndpoint(
        {
          action: "save_preparation_priorities",
          sourceVersion: versionAtStart,
          selectionRevision: selectionRev,
          expectedPriorityRevision: session.priorityRevision,
          confirmed: session.confirmed,
          ...(Object.keys(session.appliedOptional).length > 0
            ? { optionalAnswers: session.appliedOptional }
            : {}),
          selectedKeys: nextSelectedKeys,
          requestedPlan: validPlan,
          requiredChannels: strategySummary?.requiredChannels ?? [],
          deferredModules: nextDeferred,
          sharedSocialIdentity: strategySummary?.sharedSocialIdentity === true,
          ...(versionAtStart === 0 ? { locale: lang } : {}),
        },
        versionAtStart
      );
      if (!data) {
        setPrepError("preview_unavailable");
        return;
      }
      if (
        data.saved !== true ||
        data.sourceVersion !== versionAtStart ||
        data.executionAllowed !== false ||
        data.activationAllowed !== false ||
        data.trialStarted !== false ||
        data.ghlProvisioned !== false ||
        data.aiUsed !== false ||
        !Number.isSafeInteger(data.priorityRevision) ||
        data.priorityRevision < 1
      ) {
        setPrepError("preview_unavailable");
        return;
      }
      setPrepDraft(data as PreparationDraftResponse);
      setPrioritiesDirty(false);
      onSessionChange((prev) => ({
        ...prev,
        prioritiesPersistenceStatus: "server_persisted_candidate",
        priorityRevision: data.priorityRevision as number,
        persistedPriorities: (data.persistedPriorities as PersistedPreparationPriorities | undefined) ?? {
          found: true,
          sourceVersion: versionAtStart,
          contextRevision: selectionRev,
          priorityRevision: data.priorityRevision as number,
          selectedKeys: nextSelectedKeys,
          deferredModules: nextDeferred,
          capabilityIds: Array.isArray(data.capabilityChecks)
            ? (data.capabilityChecks as Array<{ id: string }>).map((c) => c.id)
            : [],
          requestedPlan: validPlan,
          stale: false,
          executionAllowed: false,
          ghlProvisioned: false,
        },
      }));
    } finally {
      setSavingPriorities(false);
    }
  }

  function handleTogglePrepOpp(key: string) {
    setPrioritiesDirty(true);
    setSelectedOppKeys((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 3) return prev;
      return [...prev, key];
    });
  }

  function handleToggleDeferModule(moduleId: string) {
    setPrioritiesDirty(true);
    const nextDeferred = deferredModules.includes(moduleId)
      ? deferredModules.filter((id) => id !== moduleId)
      : [...deferredModules, moduleId];
    setDeferredModules(nextDeferred);
    void runPreparationDraft(selectedOppKeys, nextDeferred);
  }

  function renderError(code: string) {
    if (code === "registration_required") {
      return (
        <div role="alert" className="growth-hybrid-alert">
          <p>
            {t(
              "Tu sesión verificada expiró. Vuelve a verificar tu correo para usar esta vista previa.",
              "Your verified session expired. Verify your email again to use this preview."
            )}
          </p>
          <a href={`/admission?lang=${lang}`} className="growth-hybrid-link-btn">
            {t("Verificar mi correo", "Verify my email")}
          </a>
        </div>
      );
    }
    if (code === "session_conflict") {
      return (
        <div role="alert" className="growth-hybrid-alert">
          <p>
            {t(
              "Detectamos un cambio de versión en otra sesión. No sobrescribiremos tus respuestas; recupera el último estado confirmado.",
              "We detected a version change in another session. We will not overwrite your answers; restore the latest confirmed state."
            )}
          </p>
          <button
            type="button"
            className="growth-hybrid-btn-secondary"
            onClick={() => window.location.reload()}
          >
            {t("Recuperar estado confirmado", "Restore confirmed state")}
          </button>
        </div>
      );
    }
    if (code === "too_many_requests") {
      return (
        <p role="alert" className="growth-hybrid-alert">
          {t(
            "Alcanzaste temporalmente el límite de consultas o guardados de vista previa. No se guardó este cambio; tu progreso previo en el Wizard sigue intacto.",
            "You temporarily reached the preview lookup or save limit. This change was not saved; your prior Wizard progress remains intact."
          )}
        </p>
      );
    }
    if (code === "persistence_not_enabled") {
      return (
        <p role="alert" className="growth-hybrid-alert">
          {t(
            "La persistencia de confirmaciones no está habilitada en este entorno. No se guardó en base de datos.",
            "Confirmation persistence is not enabled in this environment. Nothing was saved to the database."
          )}
        </p>
      );
    }
    return (
      <p role="alert" className="growth-hybrid-alert">
        {t(
          "No pudimos actualizar o guardar la vista previa ahora. No confirmaremos un guardado inexistente; tu progreso guardado en el Wizard sigue intacto.",
          "We could not update or save the preview right now. We will not claim a save that did not happen; your saved Wizard progress remains intact."
        )}
      </p>
    );
  }

  const versionMismatch = session.loadedVersion !== null && session.loadedVersion !== sourceVersion;
  const hasPendingOptional = Object.keys(pendingOptional).length > 0;
  const hasAppliedOptional = Object.keys(session.appliedOptional).length > 0;
  const currentSignature = buildContextSignature(
    sourceVersion,
    session.confirmed,
    session.appliedOptional
  );
  const hasExplicitContext =
    session.confirmed.length > 0 ||
    Object.keys(session.appliedOptional).length > 0 ||
    session.contextRevision > 0;
  const hasUnsavedContext =
    !session.syncDegraded &&
    session.persistenceStatus === "server_persisted_candidate" &&
    hasExplicitContext &&
    currentSignature !== session.lastSavedSignature;
  const allConfirmed = Boolean(
    session.fields && session.fields.length > 0 && session.confirmed.length === session.fields.length
  );
  const currentPreview =
    session.preview && session.preview.sourceVersion === sourceVersion ? session.preview : null;
  const currentFull =
    session.fullCandidate && session.fullCandidate.sourceVersion === sourceVersion
      ? session.fullCandidate
      : null;
  const effectiveEnrichmentStatus: EnrichmentStateDescriptor["status"] | null =
    currentFull?.aiUsed === true
      ? "completed"
      : enrichmentLocalStatus ?? currentFull?.enrichment?.status ?? null;
  const currentCtxRevForPrep =
    session.persistenceStatus === "server_persisted_candidate" ? session.contextRevision : 0;
  const savedPP = session.persistedPriorities;
  const prioritiesSavedCurrent = Boolean(
    savedPP &&
      savedPP.priorityRevision > 0 &&
      !savedPP.stale &&
      savedPP.sourceVersion === sourceVersion &&
      savedPP.contextRevision === currentCtxRevForPrep &&
      JSON.stringify([...savedPP.selectedKeys].sort()) === JSON.stringify([...selectedOppKeys].sort()) &&
      JSON.stringify([...savedPP.deferredModules].sort()) === JSON.stringify([...deferredModules].sort())
  );
  const prioritiesStale = Boolean(
    savedPP &&
      savedPP.priorityRevision > 0 &&
      (savedPP.stale ||
        savedPP.sourceVersion !== sourceVersion ||
        savedPP.contextRevision !== currentCtxRevForPrep)
  );

  return (
    <aside
      lang={lang}
      aria-label={t("Vista previa progresiva de soluciones Growth OS", "Growth OS progressive solutions preview")}
      className={
        mode === "final"
          ? "mx-auto max-w-5xl px-6 pb-8 growth-hybrid-wrap"
          : "mx-auto max-w-[1190px] px-5 pt-2 md:px-6 growth-hybrid-wrap"
      }
    >
      <div className="growth-hybrid-card">
        <div className="growth-hybrid-bar">
          <div className="growth-hybrid-bar-copy">
            <p className="growth-hybrid-eyebrow">
              {mode === "final"
                ? t(
                    "Diagnóstico candidato determinista (14 secciones) · Growth OS (LAB local)",
                    "Deterministic candidate diagnostic (14 sections) · Growth OS (local LAB)"
                  )
                : t(
                    "Vista previa progresiva · Growth OS (LAB local)",
                    "Progressive preview · Growth OS (local LAB)"
                  )}
            </p>
            <h2 className="growth-hybrid-title">
              {mode === "final"
                ? t(
                    "Explora tus soluciones Growth OS y el borrador completo de 14 secciones sin activar nada",
                    "Explore your Growth OS solutions and the full 14-section draft without activating anything"
                  )
                : t(
                    "Explora cómo Growth OS te ayuda a vender, retener y trabajar mejor",
                    "Explore how Growth OS helps you sell, retain, and work better"
                  )}
            </h2>
            <p className="growth-hybrid-subtitle">
              {t(
                "Opcional y sin activar servicios. Conserva tus confirmaciones vigentes al avanzar y sólo usa datos que tú confirmes.",
                "Optional and activates no services. Retains valid confirmations as you advance and uses only details you explicitly confirm."
              )}
            </p>
          </div>

          <div className="growth-hybrid-bar-actions">
            <button
              type="button"
              aria-expanded={open}
              aria-controls="growth-hybrid-preview-body"
              disabled={busy}
              onClick={() => void handleToggleOpen()}
              className="growth-hybrid-btn-primary"
            >
              {open
                ? t("Ocultar vista previa", "Hide preview")
                : mode === "final"
                  ? t("Abrir diagnóstico candidato (14 secciones)", "Open candidate diagnostic (14 sections)")
                  : t("Ver soluciones Growth OS", "See Growth OS solutions")}
            </button>
          </div>
        </div>

        {open ? (
          <div id="growth-hybrid-preview-body" className="growth-hybrid-body">
            {versionMismatch ? (
              <div role="status" className="growth-hybrid-notice-amber">
                <p>
                  {t(
                    `Tus respuestas guardadas avanzaron a la versión v${sourceVersion}. Recarga los campos para sincronizar; conservaremos confirmaciones sin cambios y respuestas opcionales.`,
                    `Your saved answers moved to version v${sourceVersion}. Reload fields to sync; unchanged confirmations and optional answers will be preserved.`
                  )}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void loadFields()}
                  className="growth-hybrid-btn-secondary"
                >
                  {t("Actualizar campos guardados", "Refresh saved fields")}
                </button>
              </div>
            ) : null}

            {session.syncDegraded && !versionMismatch ? (
              <div role="alert" className="growth-hybrid-notice-amber">
                <p>
                  {t(
                    `Tu borrador del Wizard quedó guardado (v${sourceVersion}), pero no pudimos recuperar tus confirmaciones previas de vista previa. Actualiza los campos guardados antes de guardar cambios nuevos.`,
                    `Your Wizard draft was saved (v${sourceVersion}), but we could not recover prior preview confirmations. Refresh saved fields before saving new changes.`
                  )}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void loadFields()}
                  className="growth-hybrid-btn-secondary"
                >
                  {t("Actualizar campos guardados", "Refresh saved fields")}
                </button>
              </div>
            ) : null}

            {(session.invalidatedIds.length > 0 || session.invalidatedOptionalIds.length > 0) &&
            session.loadedVersion === sourceVersion ? (
              <div role="status" className="growth-hybrid-notice-amber">
                <p>
                  {t(
                    "Detectamos cambios en datos o perfil que habías confirmado. Invalidamos sólo los elementos afectados para recalcular recomendaciones de forma segura; el resto se conserva.",
                    "We detected changes in previously confirmed data or profile. Only affected items were invalidated to safely recalculate recommendations; unchanged items remain confirmed."
                  )}
                </p>
              </div>
            ) : null}

            {session.persistenceStatus === "server_persisted_candidate" &&
            session.saveNotice === "saved" &&
            session.contextRevision > 0 &&
            !hasUnsavedContext ? (
              <p role="status" className="growth-hybrid-status">
                {t(
                  `Confirmaciones y preferencias guardadas en tu sesión verificada (revisión r${session.contextRevision}; sin activar servicios).`,
                  `Confirmations and preferences saved to your verified session (revision r${session.contextRevision}; no services activated).`
                )}
              </p>
            ) : null}

            {errorCode ? renderError(errorCode) : null}

            {busy && session.fields === null ? (
              <p role="status" className="growth-hybrid-status">
                {t("Consultando datos guardados de tu sesión...", "Checking your session's saved data...")}
              </p>
            ) : null}

            {session.fields !== null && session.loadedVersion === sourceVersion ? (
              <div className="growth-hybrid-section">
                <div className="growth-hybrid-section-head">
                  <div>
                    <h3 className="growth-hybrid-h3">
                      {t(
                        "1. Confirma qué datos ya capturados quieres usar",
                        "1. Confirm which captured details to use"
                      )}
                    </h3>
                    <p className="growth-hybrid-muted">
                      {t(
                        "Nada se asume por defecto. Para modificar un dato, edítalo directamente en su paso del Wizard.",
                        "Nothing is assumed from defaults. To change a value, edit it directly in its Wizard step."
                      )}
                    </p>
                  </div>
                  {session.fields.length > 0 ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={toggleAllFields}
                      className="growth-hybrid-btn-secondary"
                    >
                      {allConfirmed
                        ? t("Desmarcar todo", "Unselect all")
                        : t("Confirmar todo lo capturado", "Confirm all captured data")}
                    </button>
                  ) : null}
                </div>

                {session.fields.length === 0 ? (
                  <p className="growth-hybrid-muted">
                    {t(
                      "Todavía no hay datos de oferta confirmables en tu borrador guardado. Puedes ver orientación general ahora o completar el Paso 2.",
                      "There are no confirmable offer fields in your saved draft yet. You can view general guidance now or complete Step 2."
                    )}
                  </p>
                ) : (
                  <fieldset className="growth-hybrid-fieldset">
                    <legend className="sr-only">
                      {t("Datos guardados confirmables", "Confirmable saved fields")}
                    </legend>
                    <div className="growth-hybrid-field-grid">
                      {session.fields.map((field) => {
                        const selected = session.confirmed.includes(field.id);
                        const wasInvalidated = session.invalidatedIds.includes(field.id);
                        return (
                          <button
                            key={field.id}
                            type="button"
                            aria-pressed={selected}
                            disabled={busy}
                            onClick={() => toggleField(field.id)}
                            className="growth-hybrid-field-btn"
                          >
                            <span className="growth-hybrid-field-top">
                              <span className="growth-hybrid-field-label">{field.label}</span>
                              <span className="growth-hybrid-field-tag">
                                {selected
                                  ? t("Confirmado", "Confirmed")
                                  : wasInvalidated
                                    ? t("Editado — confirmar de nuevo", "Edited — confirm again")
                                    : t("Sin confirmar", "Not confirmed")}
                              </span>
                            </span>
                            <span className="growth-hybrid-field-value">
                              {formatFieldValue(field, en)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                <div className="growth-hybrid-actions-row">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runPreview(session.appliedOptional)}
                    className="growth-hybrid-btn-primary"
                  >
                    {busy
                      ? t("Preparando vista previa...", "Preparing preview...")
                      : session.confirmed.length > 0
                        ? t("Ver soluciones relevantes", "See relevant solutions")
                        : t("Ver orientación general", "See general guidance")}
                  </button>
                  {hasUnsavedContext ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void persistContext(session.appliedOptional)}
                      className="growth-hybrid-btn-secondary"
                    >
                      {t("Guardar confirmaciones", "Save confirmations")}
                    </button>
                  ) : null}
                  {session.confirmed.length >= 2 ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runFullCandidate()}
                      className="growth-hybrid-btn-secondary"
                    >
                      {t(
                        "Ver borrador completo de 14 secciones (determinista LAB)",
                        "View full 14-section draft (deterministic LAB)"
                      )}
                    </button>
                  ) : null}
                  {mode === "progressive" ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setOpen(false);
                          setEarlyExitOpen(false);
                        }}
                        className="growth-hybrid-btn-secondary"
                      >
                        {t(`Seguir en el Paso ${currentStep}`, `Continue Step ${currentStep}`)}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setEarlyExitOpen((v) => !v)}
                        className="growth-hybrid-btn-secondary"
                      >
                        {t(
                          "Salir por ahora sin completar todo",
                          "Exit for now without completing all steps"
                        )}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            ) : null}

            {currentPreview ? (
              <div className="growth-hybrid-results" aria-live="polite">
                <div className="growth-hybrid-scope-banner" role="status">
                  <p>
                    <strong>
                      {t(
                        "Vista progresiva parcial (no sustituye el diagnóstico completo de 14 secciones).",
                        "Partial progressive preview (does not replace the full 14-section diagnostic)."
                      )}
                    </strong>{" "}
                    {session.persistenceStatus === "server_persisted_candidate"
                      ? session.contextRevision > 0 && !hasUnsavedContext
                        ? t(
                            `Contexto guardado en tu sesión verificada (revisión r${session.contextRevision}; sólo huellas HMAC en servidor y opciones cerradas).`,
                            `Context saved in your verified session (revision r${session.contextRevision}; server-only HMAC digests and closed options).`
                          )
                        : t(
                            "Persistencia S3 de sesión verificada disponible; tus selecciones se guardan al confirmar o actualizar sugerencias.",
                            "Verified-session S3 persistence is available; your selections are saved when confirming or updating suggestions."
                          )
                      : t(
                          "Tus confirmaciones y respuestas opcionales se conservan mientras avanzas en esta sesión activa, pero aún no se persisten en base de datos entre recargas (migración S3 pendiente de autorización).",
                          "Your confirmations and optional answers are retained as you advance in this active session, but are not yet persisted to the database across reloads (S3 migration pending authorization)."
                        )}
                  </p>
                </div>

                <div className="growth-hybrid-orientation">
                  <div className="growth-hybrid-meta-row">
                    <span className="growth-hybrid-pill">
                      {currentPreview.status === "partial_preview"
                        ? t("Orientación personalizada parcial", "Partial tailored guidance")
                        : t("Orientación general sin suposiciones", "General guidance without assumptions")}
                    </span>
                    {currentPreview.industry ? (
                      <span className="growth-hybrid-pill-neutral">{currentPreview.industry}</span>
                    ) : null}
                    <span className="growth-hybrid-pill-neutral">
                      {t(
                        `Versión confirmada v${currentPreview.sourceVersion}`,
                        `Confirmed version v${currentPreview.sourceVersion}`
                      )}
                    </span>
                  </div>
                  <p className="growth-hybrid-orientation-text">{currentPreview.orientation}</p>
                </div>

                {currentPreview.opportunities.length > 0 ? (
                  <div className="growth-hybrid-section">
                    <h3 className="growth-hybrid-h3">
                      {t(
                        "Soluciones relevantes de Growth OS por validar",
                        "Relevant Growth OS solutions to validate"
                      )}
                    </h3>
                    <div className="growth-hybrid-opp-grid">
                      {currentPreview.opportunities.map((opp, idx) => {
                        const six = currentPreview.opportunitiesSixElements?.[idx]?.sixElements;
                        return (
                          <article key={opp.title} className="growth-hybrid-opp-card">
                            <div className="growth-hybrid-opp-head">
                              <h4 className="growth-hybrid-h4">{opp.title}</h4>
                              <span className="growth-hybrid-pill-inactive">
                                {t("Propuesta por validar · Inactiva", "Proposal to validate · Inactive")}
                              </span>
                            </div>
                            {opp.capacityCaution ? (
                              <p className="growth-hybrid-caution">
                                {t(
                                  "Capacidad limitada indicada: priorizamos orden operativo y seguimiento antes de ampliar demanda.",
                                  "Limited capacity noted: prioritizing operational order and follow-up before expanding demand."
                                )}
                              </p>
                            ) : null}
                            <p className="growth-hybrid-opp-example">{opp.example}</p>
                            {six ? (
                              <dl className="growth-hybrid-six-dl">
                                <div>
                                  <dt>{t("Descubrimiento", "Discovery")}</dt>
                                  <dd>{six.discovery}</dd>
                                </div>
                                <div>
                                  <dt>{t("Estrategia", "Strategy")}</dt>
                                  <dd>{six.strategy}</dd>
                                </div>
                                <div>
                                  <dt>{t("Impacto medible (KPI propuesto)", "Measurable impact (proposed KPI)")}</dt>
                                  <dd>
                                    {six.measurableImpact.proposedKpi} — {six.measurableImpact.disclaimer}
                                  </dd>
                                </div>
                                <div>
                                  <dt>{t("Preparación previa", "Preparation prerequisites")}</dt>
                                  <dd>{six.preparation.prerequisites}</dd>
                                </div>
                              </dl>
                            ) : null}
                            <ul className="growth-hybrid-cap-list">
                              {opp.capabilities.map((cap) => (
                                <li key={`${opp.title}-${cap.name}`} className="growth-hybrid-cap-item">
                                  <span className="growth-hybrid-cap-name">{cap.name}</span>
                                  <span className="growth-hybrid-cap-meta">
                                    {cap.status === "conditional_or_optional_pending"
                                      ? t(
                                          "Condicional / opcional · Pendiente de certificación y condiciones · Inactiva",
                                          "Conditional / optional · Pending certification & commercial terms · Inactive"
                                        )
                                      : t(
                                          "Referencia de catálogo · Elegibilidad por verificar · Inactiva",
                                          "Catalog reference · Eligibility pending verification · Inactive"
                                        )}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {currentPreview.questions.length > 0 || hasAppliedOptional ? (
                  <div className="growth-hybrid-section">
                    <div className="growth-hybrid-section-head">
                      <div>
                        <h3 className="growth-hybrid-h3">
                          {t(
                            "Preguntas opcionales para afinar soluciones (máximo 3)",
                            "Optional questions to refine solutions (maximum 3)"
                          )}
                        </h3>
                        <p className="growth-hybrid-muted">
                          {t(
                            "Puedes elegir una o varias opciones, responder «No lo sé» o seguir sin responder.",
                            "You can pick one or more options, choose 'Not sure', or continue without answering."
                          )}
                        </p>
                      </div>
                      {hasAppliedOptional ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleResetOptional()}
                          className="growth-hybrid-btn-secondary"
                        >
                          {t("Reiniciar opcionales", "Reset optional answers")}
                        </button>
                      ) : null}
                    </div>

                    {currentPreview.questions.length > 0 ? (
                      <div className="growth-hybrid-q-list">
                        {currentPreview.questions.map((q) => {
                          const selectedValue = pendingOptional[q.id];
                          return (
                            <fieldset key={q.id} className="growth-hybrid-q-card">
                              <legend className="growth-hybrid-q-legend">
                                {q.prompt}{" "}
                                <span className="growth-hybrid-q-opt">
                                  ({t("Opcional", "Optional")})
                                </span>
                              </legend>
                              <div className="growth-hybrid-q-options">
                                {q.options.map((opt) => {
                                  const active = selectedValue === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      aria-pressed={active}
                                      disabled={busy}
                                      onClick={() =>
                                        setPendingOptional((prev) => {
                                          if (prev[q.id] === opt.value) {
                                            const copy = { ...prev };
                                            delete copy[q.id];
                                            return copy;
                                          }
                                          return { ...prev, [q.id]: opt.value };
                                        })
                                      }
                                      className="growth-hybrid-opt-btn"
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </fieldset>
                          );
                        })}

                        <div className="growth-hybrid-actions-row">
                          <button
                            type="button"
                            disabled={busy || !hasPendingOptional}
                            onClick={() => void handleApplyOptional()}
                            className="growth-hybrid-btn-primary"
                          >
                            {t("Actualizar sugerencias", "Update suggestions")}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setOpen(false);
                              setEarlyExitOpen(false);
                            }}
                            className="growth-hybrid-btn-secondary"
                          >
                            {t("Continuar sin responder", "Continue without answering")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="growth-hybrid-muted">
                        {t(
                          "Ya aplicaste tus preferencias opcionales para esta sesión (no volveremos a preguntarlas al avanzar).",
                          "You already applied your optional preferences for this session (we will not re-ask them as you advance)."
                        )}
                      </p>
                    )}
                  </div>
                ) : null}

                <div className="growth-hybrid-actions-row">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runPreparationDraft(selectedOppKeys, deferredModules)}
                    className="growth-hybrid-btn-secondary"
                  >
                    {t("Preparar mi cuenta (borrador sin activación)", "Prepare my account (inactive draft)")}
                  </button>
                </div>

                <div className="growth-hybrid-safety-footer">
                  <p>{currentPreview.notice}</p>
                  <p>
                    {t(
                      "Estado operativo verificado: preparación operativa no iniciada · listo funcional = no · trial iniciado = no · automatizaciones activas = no.",
                      "Verified operational state: operational preparation not started · functional ready = no · trial started = no · automations active = no."
                    )}
                  </p>
                  <p>
                    {t(
                      `Consultas de vista previa en esta sesión: ${session.sessionCalls} (cuota compartida recover: 15/600s).`,
                      `Preview lookups in this session: ${session.sessionCalls} (shared recover budget: 15/600s).`
                    )}
                  </p>
                </div>
              </div>
            ) : null}

            {currentFull ? (
              <div className="growth-hybrid-full-candidate" aria-live="polite" data-full-status={currentFull.status}>
                <div className="growth-hybrid-scope-banner" role="status">
                  <p>
                    <strong>
                      {currentFull.aiUsed
                        ? t(
                            `Diagnóstico asistido por IA validado (${currentFull.sectionCount} secciones · guardrails aprobados · contrato candidato no congelado).`,
                            `Validated AI-assisted diagnostic (${currentFull.sectionCount} sections · guardrails passed · candidate contract not frozen).`
                          )
                        : t(
                            `Salida determinista local de ${currentFull.sectionCount} secciones (sin IA pagada · contrato candidato no congelado).`,
                            `Local deterministic ${currentFull.sectionCount}-section output (no paid AI · candidate contract not frozen).`
                          )}
                    </strong>{" "}
                    {currentFull.rendererDeltaNotice}
                  </p>
                </div>

                {/* P0-2: Non-blocking decoupled AI enrichment strip (hidden when commercial AI is OFF by default) */}
                {effectiveEnrichmentStatus && effectiveEnrichmentStatus !== "disabled" ? (
                  <div
                    role="status"
                    data-ai-enrichment-bar="true"
                    data-enrichment-status={effectiveEnrichmentStatus}
                    data-enrichment-poll-state={enrichmentPollState}
                    style={{
                      marginBottom: 12,
                      padding: "10px 14px",
                      borderRadius: 10,
                      border:
                        effectiveEnrichmentStatus === "completed"
                          ? "1px solid #B2E6CE"
                          : effectiveEnrichmentStatus === "running"
                            ? "1px solid #D4C8FF"
                            : "1px solid #E2E7F0",
                      background:
                        effectiveEnrichmentStatus === "completed"
                          ? "#EAF8F1"
                          : effectiveEnrichmentStatus === "running"
                            ? "#F6F4FF"
                            : "#FAFBFD",
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      fontSize: 13,
                      color: "#0B0D12",
                    }}
                  >
                    <span>
                      {effectiveEnrichmentStatus === "available"
                        ? t(
                            "Enriquecimiento IA opcional disponible: ya puedes leer tu diagnóstico completo o preparar tu cuenta mientras la IA redacta la versión asistida (35–65 s habituales).",
                            "Optional AI enrichment available: you can read your full diagnostic or prepare your account while AI drafts the assisted version (typically 35–65s)."
                          )
                        : effectiveEnrichmentStatus === "running"
                          ? enrichmentPollState === "backoff_429"
                            ? t(
                                "El diagnóstico IA continúa ejecutándose en segundo plano; respetando pausa temporal de consultas antes de comprobar de nuevo automáticamente (sin duplicar la solicitud).",
                                "AI diagnostic is still running in the background; respecting a brief rate-limit pause before checking again automatically (no duplicate request)."
                              )
                            : enrichmentPollState === "backoff_transient"
                              ? t(
                                  "Reconectando para comprobar el estado del diagnóstico IA en segundo plano; conservas las 14 secciones deterministas sin duplicar la generación.",
                                  "Reconnecting to check the background AI diagnostic status; all 14 deterministic sections remain available with no duplicate generation."
                                )
                              : enrichmentPollState === "paused_manual"
                                ? t(
                                    "El diagnóstico IA podría seguir procesándose en segundo plano. Conservas las 14 secciones deterministas y puedes comprobar el estado manualmente sin duplicar la solicitud.",
                                    "AI diagnostic may still be finishing in the background. All 14 deterministic sections remain active and you can check status manually without duplicating the request."
                                  )
                                : enrichmentPollState === "session_required"
                                  ? t(
                                      "Tu sesión verificada expiró o se actualizó en otra pestaña. Reingresa con código OTP para recuperar tu diagnóstico sin perder progreso.",
                                      "Your verified session expired or changed in another tab. Re-verify via OTP to recover your diagnostic without losing progress."
                                    )
                                  : enrichmentPollState === "resync_required"
                                    ? t(
                                        "Tus respuestas cambiaron en otra pestaña mientras corría la IA. Actualiza los campos guardados para sincronizar tu diagnóstico vigente.",
                                        "Your answers changed in another tab while AI was running. Refresh saved fields to sync your current diagnostic."
                                      )
                                    : t(
                                        "Enriqueciendo diagnóstico con IA en segundo plano (35–65 s habituales). Puedes navegar el Wizard, revisar las 14 secciones o preparar tu cuenta sin esperar.",
                                        "Enriching diagnostic with AI in the background (typically 35–65s). You can navigate the Wizard, read all 14 sections, or prepare your account without waiting."
                                      )
                          : effectiveEnrichmentStatus === "completed"
                            ? t(
                                "Enriquecimiento IA completado y validado con guardrails. Se actualizaron las 14 secciones sin activar servicios.",
                                "AI enrichment completed and validated by guardrails. All 14 sections updated without activating services."
                              )
                            : effectiveEnrichmentStatus === "failed_timeout"
                              ? t(
                                  "El enriquecimiento IA superó el tiempo límite; conservas el diagnóstico determinista completo de 14 secciones sin reintentos pagados automáticos.",
                                  "AI enrichment exceeded the time limit; your complete 14-section deterministic diagnostic remains active with zero automatic paid retries."
                                )
                              : effectiveEnrichmentStatus === "cancelled"
                                ? t(
                                    "Enriquecimiento IA cancelado; conservas el diagnóstico determinista completo de 14 secciones.",
                                    "AI enrichment cancelled; your complete 14-section deterministic diagnostic remains intact."
                                  )
                                : effectiveEnrichmentStatus === "superseded"
                                  ? t(
                                      "Tus respuestas o confirmaciones cambiaron mientras corría la IA; descartamos la salida obsoleta y conservas el diagnóstico determinista vigente.",
                                      "Your answers or confirmations changed while AI was running; we discarded the stale output and kept your current deterministic diagnostic."
                                    )
                                  : t(
                                      `Respaldo determinista activo: no se aplicó el enriquecimiento IA${enrichmentError ? ` (${enrichmentError})` : ""}. Conservas el diagnóstico completo de 14 secciones.`,
                                      `Deterministic fallback active: AI enrichment was not applied${enrichmentError ? ` (${enrichmentError})` : ""}. Your complete 14-section diagnostic remains active.`
                                    )}
                    </span>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {effectiveEnrichmentStatus === "available" ? (
                        <button
                          type="button"
                          data-enrichment-run="true"
                          onClick={() => void runEnrichment()}
                          className="growth-hybrid-btn-primary"
                        >
                          {t("Enriquecer diagnóstico con IA", "Enrich diagnostic with AI")}
                        </button>
                      ) : null}
                      {effectiveEnrichmentStatus === "running" && enrichmentPollState === "paused_manual" ? (
                        <button
                          type="button"
                          data-enrichment-check-status="true"
                          onClick={() => {
                            if (enrichmentPollLoopRef.current?.triggerManualCheck()) {
                              setEnrichmentPollState("polling");
                              setEnrichmentPollReason(null);
                            }
                          }}
                          className="growth-hybrid-btn-secondary"
                        >
                          {t("Comprobar estado", "Check status")}
                        </button>
                      ) : null}
                      {effectiveEnrichmentStatus === "running" ? (
                        <button
                          type="button"
                          data-enrichment-cancel="true"
                          onClick={() => void cancelEnrichment()}
                          className="growth-hybrid-btn-secondary"
                        >
                          {t("Cancelar enriquecimiento IA", "Cancel AI enrichment")}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {currentFull.status === "full_candidate_deterministic" ||
                currentFull.status === "full_candidate_ai_assisted" ? (
                  <>
                    {currentFull.v041 ? (
                      <DiagnosticoVivoV041
                        model={currentFull.v041}
                        onOpenPreparation={() => void runPreparationDraft(selectedOppKeys, deferredModules)}
                      />
                    ) : (
                      <div className="growth-hybrid-section">
                        <h3 className="growth-hybrid-h3">
                          {t(
                            `Las ${currentFull.sectionCount} secciones del diagnóstico determinista (propuesta inactiva)`,
                            `All ${currentFull.sectionCount} deterministic diagnostic sections (inactive proposal)`
                          )}
                        </h3>
                        <ol className="growth-hybrid-sec-list">
                          {currentFull.sections.map((sec) => (
                            <li key={sec.id} className="growth-hybrid-sec-item">
                              <div className="growth-hybrid-opp-head">
                                <h4 className="growth-hybrid-h4">
                                  {String(sec.index).padStart(2, "0")}. {sec.title}
                                </h4>
                                <span className="growth-hybrid-pill-neutral">
                                  {sec.recommendationWithheld
                                    ? t("Retenida sin relleno", "Withheld without filler")
                                    : sec.provenanceLabel || sec.evidenceOutcome}
                                </span>
                              </div>
                              {sec.summary ? <p className="growth-hybrid-opp-example">{sec.summary}</p> : null}
                              {sec.highlights.length > 0 ? (
                                <ul className="growth-hybrid-highlights">
                                  {sec.highlights.map((h, i) => (
                                    <li key={`${sec.id}-h-${i}`}>{h}</li>
                                  ))}
                                </ul>
                              ) : null}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {currentFull.preTrialGates.length > 0 ? (
                      <div className="growth-hybrid-section">
                        <h3 className="growth-hybrid-h3">
                          {t(
                            "Cinco gates obligatorios antes de cualquier trial (ninguno activado)",
                            "Five mandatory pre-trial gates (none activated)"
                          )}
                        </h3>
                        <ol className="growth-hybrid-highlights">
                          {currentFull.preTrialGates.map((g) => (
                            <li key={g.index}>
                              {g.label} ({t("Pendiente", "Pending")})
                            </li>
                          ))}
                        </ol>
                      </div>
                    ) : null}

                    <div className="growth-hybrid-actions-row">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runPreparationDraft(selectedOppKeys, deferredModules)}
                        className="growth-hybrid-btn-primary"
                      >
                        {t("Preparar mi cuenta (borrador sin activación)", "Prepare my account (inactive draft)")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowMarkdown((v) => !v)}
                        className="growth-hybrid-btn-secondary"
                      >
                        {showMarkdown
                          ? t("Ocultar Markdown determinista original", "Hide original deterministic Markdown")
                          : t("Ver Markdown determinista original (render-markdown.mjs)", "View original deterministic Markdown (render-markdown.mjs)")}
                      </button>
                    </div>
                    {showMarkdown ? (
                      <pre className="growth-hybrid-md-pre">{currentFull.markdown}</pre>
                    ) : null}
                  </>
                ) : (
                  <p className="growth-hybrid-muted">{currentFull.orientation}</p>
                )}

                <div className="growth-hybrid-safety-footer">
                  <p>{currentFull.notice}</p>
                  <p>
                    {currentFull.aiUsed
                      ? t(
                          "Estado operativo verificado: preparación operativa no iniciada · listo funcional = no · trial iniciado = no · automatizaciones activas = no · enriquecimiento IA validado = sí.",
                          "Verified operational state: operational preparation not started · functional ready = no · trial started = no · automations active = no · validated AI enrichment = yes."
                        )
                      : t(
                          "Estado operativo verificado: preparación operativa no iniciada · listo funcional = no · trial iniciado = no · automatizaciones activas = no · IA pagada = no.",
                          "Verified operational state: operational preparation not started · functional ready = no · trial started = no · automations active = no · paid AI = no."
                        )}
                  </p>
                </div>
              </div>
            ) : null}

            {prepOpen ? (
              <CommercialPreparationPanel
                lang={lang}
                draft={prepDraft && prepDraft.sourceVersion === sourceVersion ? prepDraft : null}
                busy={busy}
                errorCode={prepError}
                selectedKeys={selectedOppKeys}
                deferredModules={deferredModules}
                strategyReviewed={strategySummary?.reviewed === true}
                strategyRevision={strategySummary?.revision ?? 0}
                prioritiesPersistenceEnabled={
                  session.prioritiesPersistenceStatus === "server_persisted_candidate"
                }
                priorityRevision={session.priorityRevision}
                prioritiesSaved={prioritiesSavedCurrent}
                prioritiesStale={prioritiesStale}
                savingPriorities={savingPriorities}
                onToggleOpportunity={handleTogglePrepOpp}
                onToggleDeferModule={handleToggleDeferModule}
                onRefreshDraft={(keys, deferred) => void runPreparationDraft(keys, deferred)}
                onSavePriorities={(keys, deferred) => void savePreparationPriorities(keys, deferred)}
                onClose={() => setPrepOpen(false)}
              />
            ) : null}

            {earlyExitOpen ? (
              <div
                role="region"
                aria-label={t("Salida anticipada", "Early exit")}
                className="growth-hybrid-exit-box"
              >
                <h3 className="growth-hybrid-h3">
                  {t(
                    "Puedes detenerte aquí sin perder lo guardado",
                    "You can stop here without losing saved progress"
                  )}
                </h3>
                <p className="growth-hybrid-muted">
                  {session.persistenceStatus === "server_persisted_candidate"
                    ? t(
                        `Tienes ${completedSteps.length} de 6 pasos confirmados en tu borrador de sesión autorizada${session.contextRevision > 0 ? ` y tu contexto de vista previa está guardado (revisión r${session.contextRevision})` : ""}. No se inició ningún servicio, trial ni cobro.`,
                        `You have ${completedSteps.length} of 6 steps confirmed in your authorized session draft${session.contextRevision > 0 ? ` and your preview context is saved (revision r${session.contextRevision})` : ""}. No service, trial, or charge has started.`
                      )
                    : t(
                        `Tienes ${completedSteps.length} de 6 pasos confirmados en tu borrador de sesión autorizada. No se inició ningún servicio, trial ni cobro. Las respuestas opcionales de esta vista previa se conservan en esta sesión activa, pero requieren migración S3 autorizada para persistir entre recargas.`,
                        `You have ${completedSteps.length} of 6 steps confirmed in your authorized session draft. No service, trial, or charge has started. Optional preview answers stay retained in this active session, but require authorized S3 migration to persist across reloads.`
                      )}
                </p>
                <div className="growth-hybrid-actions-row">
                  <a href={`/?lang=${lang}`} className="growth-hybrid-link-btn">
                    {t("Salir al inicio de Growth OS", "Exit to Growth OS home")}
                  </a>
                  <button
                    type="button"
                    onClick={() => setEarlyExitOpen(false)}
                    className="growth-hybrid-btn-secondary"
                  >
                    {t(`Seguir en el Paso ${currentStep}`, `Stay on Step ${currentStep}`)}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </aside>
  );
}
