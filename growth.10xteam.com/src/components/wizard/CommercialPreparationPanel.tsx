"use client";

import { useState } from "react";

export type PreparationCapabilityCheck = {
  id: string;
  name: string;
  historicalPlanCondition: string | null;
  commercialStatus:
    | "historically_listed_verify_current"
    | "conditional_verify_current"
    | "plan_pending";
  certification: "not_run";
  availabilityVerified: false;
  active: false;
  opportunityKeys: string[];
};

export type PreparationModuleItem = {
  id: string;
  tier: "core" | "conditional";
  optional: boolean;
  label: string;
  state:
    | "not_selected"
    | "proposed"
    | "needs_customer_action"
    | "awaiting_provider"
    | "ready_to_test"
    | "verified"
    | "active_authorized"
    | "blocked";
  deferred: boolean;
  blocksContinuation: false;
  draftPrep: string;
  customerAction: string;
  gate: string;
  triggeredBy: string[];
  verified: false;
  active: false;
};

export type PreparationDraftResponse = {
  schemaVersion: string;
  status:
    | "needs_minimum"
    | "clarification_required"
    | "delegate_existing_plan"
    | "selection_pending"
    | "draft_only";
  sourceVersion: number;
  contextRevision: number;
  requestedPlan: "growth" | "scale" | null;
  opportunities: Array<{ key: string; title: string; selected: boolean }>;
  workItems: Array<{
    key: string;
    title: string;
    proposal: string;
    prerequisites: string;
    measurement: string;
    baseline: null;
    target: null;
    commercialCondition: string;
    mode: "review_only";
    state: "not_started";
    capabilityIds: string[];
  }>;
  capabilityChecks: PreparationCapabilityCheck[];
  prerequisites: Array<{ id: string; verified: false }>;
  preparationModules: {
    modules: PreparationModuleItem[];
    canContinueWithOptionalPending: true;
    optionalPendingCount: number;
    securityBoundaryNote: string;
    stateLegendNote: string;
  };
  delegatedToExistingPlan?: boolean;
  note?: string;
  persistenceNotice: string;
  priorityRevision?: number;
  prioritiesPersistenceStatus?: "memory_only_migration_pending" | "server_persisted_candidate";
  persistedPriorities?: {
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
  executionAllowed: false;
  activationAllowed: false;
  operationalPreparationStarted: false;
  trialStarted: false;
  functionalReady: false;
  ghlProvisioned?: false;
  saved: boolean;
  aiUsed: false;
};

type Props = {
  lang: "es" | "en";
  draft: PreparationDraftResponse | null;
  busy: boolean;
  errorCode: string | null;
  selectedKeys: string[];
  deferredModules: string[];
  strategyReviewed: boolean;
  strategyRevision: number;
  prioritiesPersistenceEnabled?: boolean;
  priorityRevision?: number;
  prioritiesSaved?: boolean;
  prioritiesStale?: boolean;
  savingPriorities?: boolean;
  onToggleOpportunity: (key: string) => void;
  onToggleDeferModule: (moduleId: string) => void;
  onRefreshDraft: (nextSelected: string[], nextDeferred: string[]) => void;
  onSavePriorities?: (nextSelected: string[], nextDeferred: string[]) => void;
  onClose: () => void;
};

const GATE_LABELS: Record<string, [string, string]> = {
  verified_owner: [
    "Titular y correo verificados en sesión autorizada",
    "Verified business owner and email in authorized session",
  ],
  country_currency_timezone: [
    "País, moneda y zona horaria IANA confirmados",
    "Confirmed country, currency, and IANA timezone",
  ],
  current_plan_and_explicit_consent: [
    "Plan vigente (Growth/Scale) y aceptación comercial explícita",
    "Current plan (Growth/Scale) and explicit commercial consent",
  ],
  channel_permissions_and_connections: [
    "Permisos y conexiones nativas del titular en canales elegidos",
    "Owner-authorized native permissions and channel connections",
  ],
  functional_ready_and_kickoff: [
    "Validación Functional Ready + llamada obligatoria de arranque satisfactoria antes del trial de 14 días",
    "Functional Ready validation + mandatory kickoff call completed before starting the 14-day trial",
  ],
};

const STATE_LABELS: Record<PreparationModuleItem["state"], [string, string]> = {
  not_selected: ["No seleccionado / pospuesto", "Not selected / deferred"],
  proposed: ["Propuesto (pendiente)", "Proposed (pending)"],
  needs_customer_action: ["Requiere acción del titular", "Needs customer action"],
  awaiting_provider: ["En espera de proveedor", "Awaiting provider"],
  ready_to_test: ["Listo para prueba", "Ready to test"],
  verified: ["Verificado", "Verified"],
  active_authorized: ["Activo autorizado", "Active authorized"],
  blocked: ["Bloqueado", "Blocked"],
};

export function CommercialPreparationPanel({
  lang,
  draft,
  busy,
  errorCode,
  selectedKeys,
  deferredModules,
  strategyReviewed,
  strategyRevision,
  prioritiesPersistenceEnabled = false,
  priorityRevision = 0,
  prioritiesSaved = false,
  prioritiesStale = false,
  savingPriorities = false,
  onToggleOpportunity,
  onToggleDeferModule,
  onRefreshDraft,
  onSavePriorities,
  onClose,
}: Props) {
  const en = lang === "en";
  const t = (es: string, english: string) => (en ? english : es);
  const [acknowledgedContinuation, setAcknowledgedContinuation] = useState(false);
  const canPersistPriorities =
    Boolean(onSavePriorities) &&
    (prioritiesPersistenceEnabled || draft?.prioritiesPersistenceStatus === "server_persisted_candidate");
  const isSavedCurrent = prioritiesSaved && !prioritiesStale && priorityRevision > 0;

  const coreModules = draft?.preparationModules.modules.filter((m) => !m.optional) || [];
  const activeOptionalModules =
    draft?.preparationModules.modules.filter(
      (m) => m.optional && (m.state !== "not_selected" || m.deferred)
    ) || [];
  const otherOptionalModules =
    draft?.preparationModules.modules.filter(
      (m) => m.optional && m.state === "not_selected" && !m.deferred
    ) || [];

  return (
    <section
      id="growth-commercial-preparation"
      aria-label={t("Preparación comercial de cuenta Growth OS", "Growth OS commercial account preparation")}
      data-preparation-view="integrated"
      style={{
        marginTop: 18,
        background: "#FFFFFF",
        border: "2px solid #D4C8FF",
        borderRadius: 16,
        padding: "18px 20px",
        color: "#0B0D12",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <p style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "#5238D6", margin: 0 }}>
            {t("Preparación comercial integrada · Borrador sin activación", "Integrated commercial preparation · Inactive draft")}
          </p>
          <h3 style={{ marginTop: 4, fontSize: 20, fontWeight: 700, color: "#0B0D12" }}>
            {t("Prioridades y preparación de tu cuenta Growth OS", "Priorities and preparation for your Growth OS account")}
          </h3>
          <p style={{ marginTop: 4, fontSize: 13.5, color: "#363E4F" }}>
            {t(
              "Reutilizamos tus respuestas confirmadas del Wizard. La selección expresa de una prioridad no autoriza gastos, envíos, alta remota ni acceso a terceros.",
              "We reuse your confirmed Wizard answers. Explicitly selecting a priority does not authorize spend, sends, remote provisioning, or third-party access."
            )}
          </p>
        </div>
        <button type="button" className="growth-hybrid-btn-secondary" onClick={onClose}>
          {t("Ocultar preparación", "Hide preparation")}
        </button>
      </div>

      {/* Explicit Persistence / Draft Scope Status Banner */}
      <div
        role="status"
        data-priorities-saved={isSavedCurrent ? "true" : "false"}
        data-priority-revision={String(priorityRevision)}
        style={{
          marginTop: 12,
          padding: "10px 14px",
          background: isSavedCurrent ? "#EAF8F1" : "#FEF6E6",
          border: isSavedCurrent ? "1px solid #B2E6CE" : "1px solid #F5D491",
          borderLeft: isSavedCurrent ? "4px solid #077A4E" : "4px solid #7D4E03",
          borderRadius: 10,
          fontSize: 13,
          color: "#0B0D12",
        }}
      >
        <strong>
          {isSavedCurrent
            ? t("Prioridades guardadas:", "Saved priorities:")
            : t("Estado del borrador:", "Draft status:")}
        </strong>{" "}
        {isSavedCurrent
          ? t(
              `Tus prioridades comerciales quedaron guardadas en tu sesión verificada (revisión p${priorityRevision}) para personalizar la preparación de tu cuenta Growth OS / HighLevel cuando la autorices. No se activan servicios ni se ejecuta HighLevel todavía.`,
              `Your commercial priorities are saved in your verified session (revision p${priorityRevision}) to personalize your Growth OS / HighLevel account preparation when you authorize it. No services are activated and no HighLevel actions are executed yet.`
            )
          : prioritiesStale && priorityRevision > 0
            ? t(
                `Tus prioridades guardadas previamente (revisión p${priorityRevision}) corresponden a una versión anterior de tus respuestas; revisa tu selección y guárdala de nuevo para sincronizarla.`,
                `Your previously saved priorities (revision p${priorityRevision}) belong to an earlier version of your answers; review and save again to sync.`
              )
            : draft?.persistenceNotice ||
              t(
                "Borrador no guardado en base de datos (la selección de prioridades vive sólo en la sesión actual y no crea migraciones ni activa servicios).",
                "Unsaved draft not persisted to database (this preparation selection lives only in the current session and creates no migrations or activations)."
              )}
        {" "}
        {strategyReviewed
          ? t(
              `Revisión estratégica confirmada vigente (revisión r${strategyRevision}).`,
              `Confirmed strategy review active (revision r${strategyRevision}).`
            )
          : t(
              "Puedes explorar y ajustar prioridades ahora; la revisión estratégica explícita sigue disponible sin bloqueo.",
              "You can explore and adjust priorities now; explicit strategy review remains available without blocking."
            )}
      </div>

      {/* Security Boundary Banner: ZERO credentials/cards/OAuth/OTP/DNS inputs */}
      <div
        style={{
          marginTop: 10,
          padding: "10px 14px",
          background: "#EAF8F1",
          border: "1px solid #B2E6CE",
          borderRadius: 10,
          fontSize: 12.8,
          color: "#0B0D12",
        }}
      >
        <strong>{t("Política de seguridad en alta:", "Onboarding security policy:")}</strong>{" "}
        {(draft?.preparationModules.securityBoundaryNote || "").replace(/^(Seguridad|Security):\s*/i, "") ||
          t(
            "Nunca solicitamos contraseñas, códigos OAuth, OTP de proveedor, datos de tarjeta, credenciales DNS ni tokens por formulario.",
            "We never request passwords, OAuth codes, provider OTPs, credit card data, DNS credentials, or tokens via forms."
          )}
      </div>

      {errorCode ? (
        <div
          role="alert"
          style={{
            marginTop: 12,
            padding: "10px 14px",
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            borderRadius: 10,
            color: "#991B1B",
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          {t(
            `No pudimos actualizar el borrador de preparación (${errorCode}). No se guardó ni se activó ningún cambio.`,
            `Could not update the preparation draft (${errorCode}). Nothing was saved or activated.`
          )}
        </div>
      ) : null}

      {busy && !draft ? (
        <p role="status" style={{ marginTop: 12, fontSize: 13.5, color: "#525D73" }}>
          {t("Calculando borrador de preparación con el estado confirmado del servidor...", "Computing preparation draft from server-confirmed state...")}
        </p>
      ) : null}

      {draft ? (
        <div style={{ marginTop: 16, display: "grid", gap: 16 }}>
          {/* Scope & Plan summary (never inferred!) */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12.5 }}>
            <span className="growth-hybrid-pill-neutral">
              {t(`Borrador Wizard v${draft.sourceVersion}`, `Wizard draft v${draft.sourceVersion}`)}
            </span>
            <span className="growth-hybrid-pill-neutral">
              {t(`Contexto híbrido r${draft.contextRevision}`, `Hybrid context r${draft.contextRevision}`)}
            </span>
            <span className="growth-hybrid-pill-neutral">
              {draft.requestedPlan
                ? `${t("Plan solicitado (referencia comercial, no contratado):", "Requested plan (reference, not contracted):")} 10x ${draft.requestedPlan === "scale" ? "Scale" : "Growth"}`
                : t("Plan comercial: pendiente de elección (no asignado por recomendación)", "Commercial plan: pending selection (never inferred by recommendation)")}
            </span>
            <span className="growth-hybrid-pill-inactive">
              {t("GHL / Meta / Stripe: no ejecutados", "GHL / Meta / Stripe: not executed")}
            </span>
          </div>

          {draft.status === "clarification_required" || draft.status === "needs_minimum" ? (
            <div className="growth-hybrid-notice-amber" role="status">
              <p>
                {t(
                  "Se requiere aclarar o confirmar tu oferta (sin contradicciones) antes de seleccionar oportunidades específicas de preparación.",
                  "Your offer needs confirmation/clarification (without contradictions) before selecting specific preparation opportunities."
                )}
              </p>
            </div>
          ) : null}

          {/* 1. Explicit Priority Selection */}
          {draft.opportunities.length > 0 ? (
            <div>
              <h4 style={{ fontSize: 15.5, fontWeight: 700, color: "#0B0D12", marginBottom: 6 }}>
                {t("1. Elige expresamente tus prioridades iniciales (máximo 3)", "1. Explicitly select your initial priorities (max 3)")}
              </h4>
              <p style={{ fontSize: 13, color: "#525D73", marginBottom: 10 }}>
                {t(
                  "Marcar una prioridad sólo arma el borrador de revisión y las tareas de conexión asociadas; no activa servicios.",
                  "Selecting a priority only builds the review draft and related connection tasks; it activates zero services."
                )}
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
                {draft.opportunities.map((opp) => {
                  const picked = selectedKeys.includes(opp.key);
                  return (
                    <button
                      key={opp.key}
                      type="button"
                      aria-pressed={picked}
                      disabled={busy}
                      onClick={() => onToggleOpportunity(opp.key)}
                      className="growth-hybrid-field-btn"
                      data-prep-opp={opp.key}
                    >
                      <span className="growth-hybrid-field-top">
                        <span className="growth-hybrid-field-label">{opp.title}</span>
                        <span className="growth-hybrid-field-tag">
                          {picked ? t("Elegida (borrador)", "Selected (draft)") : t("Opcional", "Optional")}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  disabled={busy || savingPriorities}
                  onClick={() => onRefreshDraft(selectedKeys, deferredModules)}
                  className={canPersistPriorities ? "growth-hybrid-btn-secondary" : "growth-hybrid-btn-primary"}
                >
                  {busy
                    ? t("Actualizando borrador...", "Updating draft...")
                    : t("Actualizar borrador de preparación", "Update preparation draft")}
                </button>
                {canPersistPriorities ? (
                  <button
                    type="button"
                    disabled={busy || savingPriorities}
                    data-prep-save="true"
                    onClick={() => onSavePriorities?.(selectedKeys, deferredModules)}
                    className="growth-hybrid-btn-primary"
                  >
                    {savingPriorities
                      ? t("Guardando prioridades...", "Saving priorities...")
                      : isSavedCurrent
                        ? t("Prioridades guardadas (actualizar)", "Priorities saved (update)")
                        : t("Guardar prioridades de preparación", "Save preparation priorities")}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* 2. Work Items & Deduplicated Candidate Capabilities */}
          {draft.workItems.length > 0 ? (
            <div>
              <h4 style={{ fontSize: 15.5, fontWeight: 700, color: "#0B0D12", marginBottom: 8 }}>
                {t("2. Borrador de trabajo y capacidades candidatas (47 IDs = mapeo candidato, no disponibilidad)", "2. Work draft & candidate capabilities (47 IDs = candidate mapping, not availability)")}
              </h4>
              {draft.delegatedToExistingPlan && draft.note ? (
                <p style={{ fontSize: 12.8, color: "#525D73", marginBottom: 8 }}>{draft.note}</p>
              ) : null}
              <div style={{ display: "grid", gap: 10 }}>
                {draft.workItems.map((wi) => (
                  <article
                    key={wi.key}
                    style={{ border: "1px solid #E2E7F0", borderRadius: 10, padding: "12px 14px", background: "#FAFBFD" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 14.5 }}>{wi.title}</strong>
                      <span className="growth-hybrid-pill-inactive">
                        {t("Sólo revisión · No iniciado", "Review only · Not started")}
                      </span>
                    </div>
                    <p style={{ fontSize: 13.2, color: "#363E4F", marginTop: 5 }}>{wi.proposal}</p>
                    <p style={{ fontSize: 12.5, color: "#525D73", marginTop: 5 }}>
                      <strong>{t("Prerrequisitos:", "Prerequisites:")}</strong> {wi.prerequisites}
                    </p>
                    <p style={{ fontSize: 12.5, color: "#077A4E", marginTop: 4 }}>
                      <strong>{t("Medición propuesta (sin línea base inventada):", "Proposed metric (no invented baseline):")}</strong>{" "}
                      {wi.measurement}
                    </p>
                  </article>
                ))}
              </div>

              {draft.capabilityChecks.length > 0 ? (
                <div style={{ marginTop: 12 }}>
                  <p style={{ fontSize: 13, fontWeight: 700, color: "#0B0D12", marginBottom: 6 }}>
                    {t(
                      `Capacidades candidatas deduplicadas (${draft.capabilityChecks.length} — ninguna contratada, verificada, instalada ni activa):`,
                      `Deduplicated candidate capabilities (${draft.capabilityChecks.length} — none contracted, verified, installed, or active):`
                    )}
                  </p>
                  <ul className="growth-hybrid-cap-list">
                    {draft.capabilityChecks.map((cap) => (
                      <li key={cap.id} className="growth-hybrid-cap-item">
                        <span className="growth-hybrid-cap-name">
                          {cap.name} <small style={{ color: "#525D73" }}>({cap.id})</small>
                        </span>
                        <span className="growth-hybrid-cap-meta">
                          {cap.commercialStatus === "conditional_verify_current"
                            ? t("Condicional / complemento por verificar oferta vigente · Certificación: not_run · Inactiva", "Conditional / add-on verify current offer · Certification: not_run · Inactive")
                            : cap.commercialStatus === "plan_pending"
                              ? t("Plan pendiente de confirmar · Certificación: not_run · Inactiva", "Plan pending confirmation · Certification: not_run · Inactive")
                              : t("Referencia histórica de catálogo — verificar oferta vigente · Certificación: not_run · Inactiva", "Historical catalog reference — verify current offer · Certification: not_run · Inactive")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 3. Connection & Onboarding Checklist from MATRIZ-ALTA-Y-COBROS.md */}
          <div>
            <h4 style={{ fontSize: 15.5, fontWeight: 700, color: "#0B0D12", marginBottom: 6 }}>
              {t("3. Tareas de conexión condicionadas al módulo y estado real", "3. Module-conditioned connection tasks & real state")}
            </h4>
            <p style={{ fontSize: 12.8, color: "#525D73", marginBottom: 10 }}>
              {draft.preparationModules.stateLegendNote}
            </p>

            {/* Core Modules */}
            <p style={{ fontSize: 13, fontWeight: 700, color: "#5238D6", marginBottom: 6 }}>
              {t("Núcleo obligatorio para Functional Ready (ninguno activado aún)", "Mandatory core for Functional Ready (none active yet)")}
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 10, marginBottom: 14 }}>
              {coreModules.map((mod) => (
                <article
                  key={mod.id}
                  data-prep-module={mod.id}
                  style={{ border: "1px solid #D4C8FF", borderRadius: 10, padding: "11px 13px", background: "#FAFBFD" }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <strong style={{ fontSize: 13.8 }}>{mod.label}</strong>
                    <span className="growth-hybrid-pill-inactive">
                      {en ? STATE_LABELS[mod.state][1] : STATE_LABELS[mod.state][0]}
                    </span>
                  </div>
                  <p style={{ fontSize: 12.5, color: "#363E4F", marginTop: 6 }}>
                    <strong>{t("Borrador:", "Draft:")}</strong> {mod.draftPrep}
                  </p>
                  <p style={{ fontSize: 12.5, color: "#363E4F", marginTop: 4 }}>
                    <strong>{t("Acción del titular:", "Owner action:")}</strong> {mod.customerAction}
                  </p>
                  <p style={{ fontSize: 12, color: "#077A4E", marginTop: 4 }}>
                    <strong>{t("Gate antes de operar:", "Go-live gate:")}</strong> {mod.gate}
                  </p>
                </article>
              ))}
            </div>

            {/* Triggered / Optional Modules (deferrable without blocking!) */}
            <p style={{ fontSize: 13, fontWeight: 700, color: "#077A4E", marginBottom: 6 }}>
              {t("Módulos condicionales / opcionales (puedes posponer cualquier módulo opcional y continuar)", "Conditional / optional modules (you can defer any optional module and continue)")}
            </p>
            {activeOptionalModules.length === 0 ? (
              <p style={{ fontSize: 13, color: "#525D73", marginBottom: 10 }}>
                {t(
                  "No hay módulos opcionales activados en este borrador. El núcleo puede revisarse sin bloqueos por canales opcionales.",
                  "No optional modules are staged in this draft. Core setup can proceed without optional channel blockers."
                )}
              </p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 10, marginBottom: 12 }}>
                {activeOptionalModules.map((mod) => (
                  <article
                    key={mod.id}
                    data-prep-module={mod.id}
                    data-module-deferred={mod.deferred ? "true" : "false"}
                    style={{
                      border: mod.deferred ? "1px dashed #CBD3E1" : "1px solid #B2E6CE",
                      borderRadius: 10,
                      padding: "11px 13px",
                      background: mod.deferred ? "#F5F7FA" : "#FFFFFF",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                      <strong style={{ fontSize: 13.8 }}>{mod.label}</strong>
                      <span className="growth-hybrid-pill-inactive">
                        {en ? STATE_LABELS[mod.state][1] : STATE_LABELS[mod.state][0]}
                      </span>
                    </div>
                    {mod.triggeredBy.length > 0 ? (
                      <p style={{ fontSize: 12, color: "#5238D6", marginTop: 4 }}>
                        {mod.triggeredBy.join(" · ")}
                      </p>
                    ) : null}
                    <p style={{ fontSize: 12.5, color: "#363E4F", marginTop: 5 }}>
                      <strong>{t("Acción del titular (nativa, sin contraseñas):", "Owner action (native, no passwords):")}</strong>{" "}
                      {mod.customerAction}
                    </p>
                    <p style={{ fontSize: 12, color: "#077A4E", marginTop: 4 }}>
                      <strong>{t("Gate:", "Gate:")}</strong> {mod.gate}
                    </p>
                    <div style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        disabled={busy}
                        className="growth-hybrid-btn-secondary"
                        data-defer-module={mod.id}
                        onClick={() => onToggleDeferModule(mod.id)}
                      >
                        {mod.deferred
                          ? t("Re-incluir módulo opcional", "Re-include optional module")
                          : t("Posponer opcional y continuar", "Defer optional & continue")}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {otherOptionalModules.length > 0 ? (
              <details style={{ fontSize: 12.5, color: "#525D73" }}>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                  {t(
                    `Otros módulos opcionales no seleccionados (${otherOptionalModules.length} — no son compuerta)`,
                    `Other unselected optional modules (${otherOptionalModules.length} — not a gate)`
                  )}
                </summary>
                <p style={{ marginTop: 6 }}>
                  {otherOptionalModules.map((m) => m.label).join(" · ")}
                </p>
              </details>
            ) : null}
          </div>

          {/* 4. Five Mandatory Pre-Trial Gates */}
          <div style={{ borderTop: "1px solid #E2E7F0", paddingTop: 12 }}>
            <h4 style={{ fontSize: 15, fontWeight: 700, color: "#0B0D12", marginBottom: 6 }}>
              {t("4. Cinco compuertas previas obligatorias antes del trial de 14 días (todas pendientes)", "4. Five mandatory pre-trial gates before the 14-day trial (all pending)")}
            </h4>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, color: "#363E4F", display: "grid", gap: 4 }}>
              {draft.prerequisites.map((g) => (
                <li key={g.id}>
                  {GATE_LABELS[g.id] ? (en ? GATE_LABELS[g.id][1] : GATE_LABELS[g.id][0]) : g.id}{" "}
                  <strong style={{ color: "#7D4E03" }}>({t("Pendiente", "Pending")})</strong>
                </li>
              ))}
            </ol>
          </div>

          {/* Non-blocking continuation action (allows proceeding even with optional modules pending!) */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", paddingTop: 8 }}>
            <button
              type="button"
              className="growth-hybrid-btn-primary"
              data-prep-continue="true"
              onClick={() => setAcknowledgedContinuation(true)}
            >
              {t("Continuar con esta preparación (sin activar servicios)", "Continue with this preparation (without activating services)")}
            </button>
            <button type="button" className="growth-hybrid-btn-secondary" onClick={onClose}>
              {t("Volver al diagnóstico", "Back to diagnostic")}
            </button>
          </div>

          {acknowledgedContinuation ? (
            <div
              role="status"
              style={{
                padding: "10px 14px",
                background: "#EAF8F1",
                border: "1px solid #B2E6CE",
                borderRadius: 10,
                fontSize: 13,
                color: "#0B0D12",
              }}
            >
              {t(
                "Continuación lista en borrador: los módulos opcionales pendientes o pospuestos no bloquean tu avance. Ninguna cuenta GHL, canal Meta, cobro Stripe ni periodo de prueba se ha iniciado.",
                "Continuation ready in draft: pending or deferred optional modules do not block progress. No GHL account, Meta channel, Stripe charge, or trial has started."
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
