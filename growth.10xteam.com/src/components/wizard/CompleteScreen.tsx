"use client";

import { useWizardCopy } from "@/lib/trial/wizard-copy";
import { activeProfile, systemLabel } from "@/lib/trial/wizard-summary-values.mjs";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { commercialContextHref, currentCommercialHref } from "@/lib/trial/commercial-context";
import { useWizard } from "@/hooks/useWizard";
import { calculateOpportunity, formatHoursRange, formatMoneyRange } from "@/lib/utils/opportunity";
import {
  createDiagnosticFromWizardState,
  saveCurrentDiagnostic,
  updateCurrentDiagnosticStatus,
} from "@/lib/diagnostic-storage";
import type { DiagnosticRecord } from "@/types/diagnostic.types";

const GHL_CALENDAR_URL =
  process.env.NEXT_PUBLIC_GHL_CALENDAR_URL ?? "https://calendar.10xteam.com.mx/activacion";

export function CompleteScreen() {
  const t = useWizardCopy();
  const { state, reset, liveTools, commercialPreview, hydrated } = useWizard();
  const router = useRouter();
  const hasGeneratedReport = useRef(false);
  const [commercialSearch, setCommercialSearch] = useState("");
  useEffect(() => { setCommercialSearch(window.location.search); }, []);
  const [qaState,setQaState]=useState<"idle"|"checking"|"validated"|"registration"|"email"|"context"|"failed">("idle");
  const commercialParams=new URLSearchParams(commercialSearch);
  const qaEnabled=commercialPreview&&hydrated&&commercialParams.get("early_access")==="1";
  const qaEnglish=t("__language")==="en";
  const qaText=(es:string,en:string)=>qaEnglish?en:es;
  const checkCommercialDraft=async()=>{
    if(!qaEnabled||qaState==="checking")return;
    setQaState("checking");
    try {
      const response=await fetch("/api/wizard/commercial-draft",{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({answers:state.answers,lang:qaEnglish?"en":"es",plan:commercialParams.get("plan")??"",intent:commercialParams.get("intent")??"neutral",consent:true})
      });
      const result=await response.json();
      if(response.ok&&result.validated===true&&result.simulated===true&&result.saved===false)setQaState("validated");
      else if(result.error==="registration_required")setQaState("registration");
      else if(result.error==="email_mismatch")setQaState("email");
      else if(result.error==="context_mismatch")setQaState("context");
      else setQaState("failed");
    } catch {setQaState("failed");}
  };
  const step2 = state.answers.step2;
  const { details: step3, profile } = activeProfile(state.answers);
  const step4 = state.answers.step4;
  const step5 = state.answers.step5;
  const step6 = state.answers.step6;
  const opportunity = calculateOpportunity(step6, step2?.priceRange,{ticketCurrency:step2?.ticketCurrency});
  const clientIdeal =
    profile ?? t("Pendiente");

  useEffect(() => {
    const hasRequiredAnswers = Boolean(
      state.answers.step2 &&
        (state.answers.step3_b2b || state.answers.step3_b2c) &&
        state.answers.step4 &&
        state.answers.step6,
    );
    if (!liveTools || !hasRequiredAnswers || hasGeneratedReport.current) return;
    hasGeneratedReport.current = true;

    void fetch("/api/diagnostics/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answers: state.answers, generatedOutputs: state.generatedOutputs }),
    })
      .then(async (response) => {
        if (!response.ok) return;
        const payload = (await response.json()) as { diagnostic?: DiagnosticRecord };
        if (payload.diagnostic) saveCurrentDiagnostic(payload.diagnostic);
      })
      .catch(() => {
        // The existing summary fallback keeps the completion flow available.
      });
  }, [liveTools, state.answers, state.generatedOutputs]);

  const persistCurrentDiagnostic = async (diagnostic: DiagnosticRecord) => {
    saveCurrentDiagnostic(diagnostic);
    if (!liveTools) return;

    try {
      await fetch("/api/diagnostics/current", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diagnostic }),
      });
    } catch {
      // Keep local fallback when network/API is unavailable.
    }
  };

  const updateDiagnosticStatus = async (diagnostic: DiagnosticRecord, status: DiagnosticRecord["status"]) => {
    const updated: DiagnosticRecord = {
      ...diagnostic,
      status,
    };

    saveCurrentDiagnostic(updated);
    if (!liveTools) return updated;

    try {
      await fetch("/api/diagnostics/current", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, diagnosticId: diagnostic.id }),
      });
    } catch {
      // Keep local fallback when network/API is unavailable.
    }

    return updated;
  };

  const handleScheduleCall = () => {
    const existing = liveTools ? updateCurrentDiagnosticStatus("call_pending") : null;
    const baseDiagnostic = existing ?? createDiagnosticFromWizardState(state);

    void persistCurrentDiagnostic(baseDiagnostic)
      .then(() => updateDiagnosticStatus(baseDiagnostic, "call_pending"))
      .finally(() => {
        window.open(GHL_CALENDAR_URL, "_blank", "noopener,noreferrer");
      });
  };

  const goToActivation = () => {
    const diagnostic = createDiagnosticFromWizardState(state);
    void persistCurrentDiagnostic(diagnostic)
      .then(() => updateDiagnosticStatus(diagnostic, "call_pending"))
      .finally(() => {
        router.push(currentCommercialHref("/activacion"));
      });
  };

  const goToInternalDiagnostic = () => {
    const diagnostic = createDiagnosticFromWizardState(state);
    void persistCurrentDiagnostic(diagnostic)
      .then(() => updateDiagnosticStatus(diagnostic, "call_pending"))
      .finally(() => {
        router.push("/team/access?next=/team/diagnosticos");
      });
  };

  return (
    <div lang={t("__language")} className="mx-auto flex min-h-[80vh] max-w-6xl flex-col justify-center px-5 py-10 md:px-8">
      <div className="rounded-[2rem] border border-emerald-400/20 bg-slate-950/85 p-8 shadow-[0_20px_60px_rgba(0,0,0,0.4)] md:p-10">
        <p className="text-xs uppercase tracking-[0.22em] text-emerald-300">{t("Completado")}</p>
        <h2 className="mt-3 text-3xl font-semibold text-stone-50 md:text-4xl">
          {t("Tu resumen estratégico está listo para revisar.")}
        </h2>
        <p className="mt-4 max-w-3xl text-sm leading-6 text-stone-300">
          {t("__language") === "en" ? "Review your answers and estimated opportunity. Book an activation call to prepare your account. Your 14-day trial starts only when the platform is ready to operate." : "Revisa tus respuestas y la oportunidad estimada. Agenda una llamada para preparar tu cuenta. Tus 14 días de prueba comienzan únicamente cuando la plataforma esté lista para operar."}
        </p>

        {qaEnabled && <section className="mt-6 rounded-2xl border border-cyan-300/20 bg-cyan-300/5 p-4">
          <p className="text-sm font-semibold text-cyan-100">{qaText("QA · Validación de guardado (simulación)","QA · Save validation (simulation)")}</p>
          <p className="mt-2 text-sm text-stone-300">{qaText("Sólo para pruebas con datos ficticios. No guardamos datos en Supabase ni verificamos la propiedad del correo.","Synthetic test data only. No Supabase writes or email ownership verification.")}</p>
          <button type="button" disabled={qaState==="checking"} onClick={()=>void checkCommercialDraft()} className="mt-3 rounded-full border border-cyan-300/40 px-4 py-2 text-sm text-cyan-100 disabled:opacity-50">{qaState==="checking"?qaText("Validando…","Validating…"):qaText("Validar sesión y respuestas","Validate session and answers")}</button>
          <p role="status" className="mt-2 text-sm text-stone-200">
          {qaState==="validated"?qaText("Validación correcta. Simulación: no se guardó ningún registro.","Validation passed. Simulation: no record was saved."):
           qaState==="registration"?qaText("Completa el registro Early Access de este Preview. La sesión de prueba puede haber caducado.","Complete Early Access registration in this Preview. Your test session may have expired."):
           qaState==="email"?qaText("El correo debe coincidir con el declarado en Early Access. Edita el paso 6.","Use the email entered in Early Access. Edit step 6."):
           qaState==="context"?qaText("El plan o contexto cambió. Repite el registro de prueba desde la página comercial.","The plan or context changed. Repeat test registration from the commercial page."):
           qaState==="failed"?qaText("No se pudo validar. Tus respuestas locales se conservan.","Validation failed. Your local answers are preserved."):""}
          </p>
        </section>}
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <Card title="ICP Score" value={state.icpScore ? `${state.icpScore.total}/100` : t("Pendiente")} />
          <Card
            title={t("Canales elegidos")}
            value={step5?.activeChannels?.length ? `${step5.activeChannels.length}` : t("Pendiente")}
          />
          <Card
            title={t("Oportunidad mensual")}
            value={t("Pendiente")}
          />
        </div>

        <div className="mt-8 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <section className="rounded-3xl border border-white/10 bg-white/5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-stone-100">{t("Resumen estratégico por secciones")}</p>
              <div className="flex flex-wrap gap-2">
                <EditLink search={commercialSearch} step={2} label={t("Editar negocio")} />
                <EditLink search={commercialSearch} step={3} label={t("Editar cliente")} />
                <EditLink search={commercialSearch} step={4} label={t("Editar mecanismo")} />
                <EditLink search={commercialSearch} step={5} label={t("Editar canales")} />
                <EditLink search={commercialSearch} step={6} label={t("Editar economía")} />
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <SectionCard
                title={t("Negocio")}
                items={[
                  [t("Empresa"), step2?.businessName ?? t("Pendiente")],
                  [t("Industria"), step2?.industry ?? t("Pendiente")],
                  [t("Oferta"), step2?.productType ?? t("Pendiente")],
                  [t("Modelo"), step2?.revenueModel ?? t("Pendiente")],
                ]}
              />
              <SectionCard
                title={t("Cliente Ideal")}
                items={[
                  [t("Perfil"), clientIdeal],
                  [t("Dolor"), step3?.mainPain ?? t("Pendiente")],
                  [t("Resultado"), step3?.mainOutcome ?? t("Pendiente")],
                  [t("Frecuencia compra"), step2?.purchaseFrequency ?? t("Pendiente")],
                ]}
              />
              <SectionCard
                title={t("Mecanismo comercial")}
                items={[
                  [t("Objecion"), step4?.topObjection ?? t("Pendiente")],
                  [t("Resolucion"), step4?.topObjectionResolution ?? t("Pendiente")],
                  [t("Competencia"), step4?.mainCompetitors?.join(", ") ?? t("Pendiente")],
                  [t("Alternativas fallan"), step4?.whyCompetitorsFail ?? t("Pendiente")],
                  [t("Diferenciador"), step4?.uniqueDifferentiator ?? t("Pendiente")],
                ]}
              />
              <SectionCard
                title={t("Operación y economía")}
                items={[
                  [t("Canales"), step5?.activeChannels?.map((channel) => channel.channel === "custom" && channel.customName ? channel.customName : systemLabel("channel", channel.channel, t("__language"))).join(", ") ?? t("Pendiente")],
                  [t("Etapas"), step5?.selectedFlows?.map((flow) => systemLabel("flow", flow, t("__language"))).join(", ") ?? t("Pendiente")],
                  [t("Ticket declarado"), step6?.clientValue ?? t("Pendiente")],
                  [t("Respuesta a leads"), systemLabel("response", step6?.leadResponseTime, t("__language"))],
                ]}
              />
            </div>
          </section>

          <aside className="rounded-3xl border border-white/10 bg-white/5 p-5">
            <p className="text-sm font-medium text-stone-100">{t("Acceso Pre-Trial")}</p>
            <p className="mt-2 text-sm text-stone-300">
              {t("Tu resumen de respuestas está disponible en este navegador. Tu prueba de 14 días comienza cuando la plataforma esté lista para operar. Para preparar tu activación, agenda tu Llamada de Activación (30 min).")}
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              <li className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-stone-200">{t("Bot de WhatsApp: sujeto a configuración y validación")}</li>
              <li className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-stone-200">{t("One-pager: sujeto a preparación y revisión")}</li>
              <li className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-stone-200">{t("ICP básico: sujeto a disponibilidad del diagnóstico")}</li>
              <li className="rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-amber-100">{t("Activación de módulos: pendiente de confirmación")}</li>
            </ul>

            {opportunity && (
              <div className="mt-5 rounded-2xl border border-white/15 bg-slate-900/70 p-4">
                <p className="text-xs uppercase text-cyan-200">{t("__language")==="en"?"Economic context":"Contexto económico"}</p>
                <p className="mt-2 text-sm">{t("__language")==="en"?"Reported ticket: ":"Ticket declarado: "}{formatMoneyRange(opportunity.ticket,opportunity.ticketCurrency,t("__language")==="en"?"en":"es")}</p>
                <p className="mt-2 text-sm">{t("__language")==="en"?"Manual time: ":"Tiempo manual: "}{formatHoursRange(opportunity.manualHoursWeekly,t("__language")==="en"?"en":"es")}</p>
                <p className="mt-2 text-xs text-stone-300">{t("__language")==="en"?"Monthly revenue opportunity pending lead and sales conversion data.":"Oportunidad de ingresos pendiente de conocer prospectos y conversión a ventas."}</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleScheduleCall}
              className="mt-5 block rounded-full bg-cyan-300 px-5 py-3 text-center text-sm font-semibold text-stone-950"
            >
              {t("Agendar mi llamada")}
            </button>

            <button
              type="button"
              onClick={goToActivation}
              className="mt-3 block w-full rounded-full border border-white/15 px-5 py-2.5 text-center text-sm font-semibold text-stone-200"
            >
              {t("Ver mi activación")}
            </button>

            {liveTools && <button
              type="button"
              onClick={goToInternalDiagnostic}
              className="mt-3 block w-full rounded-full border border-cyan-300/30 bg-cyan-300/10 px-5 py-2.5 text-center text-sm font-semibold text-cyan-100"
            >
              {t("Vista interna del diagnóstico")}
            </button>}
            <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-stone-400">{t("Acciones de sesión")}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <Link
                  href={commercialContextHref("/wizard/step/1", commercialSearch)}
                  className="rounded-full border border-cyan-300/40 bg-cyan-300/10 px-5 py-2.5 text-sm font-semibold text-cyan-100"
                >
                  {t("Revisar desde paso 1")}
                </Link>
                <button
                  type="button"
                  onClick={reset}
                  className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-stone-200"
                >
                  {t("Limpiar borrador")}
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Card({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs uppercase tracking-[0.18em] text-stone-400">{title}</p>
      <p className="mt-2 text-lg font-semibold text-stone-50">{value}</p>
    </div>
  );
}

function SectionCard({
  title,
  items,
}: {
  title: string;
  items: Array<[string, string]>;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
      <p className="text-sm font-semibold text-stone-50">{title}</p>
      <div className="mt-3 space-y-2">
        {items.map(([label, value]) => (
          <div key={`${title}-${label}`} className="rounded-xl border border-white/8 bg-white/5 px-3 py-2">
            <p className="text-[11px] uppercase tracking-[0.12em] text-stone-400">{label}</p>
            <p className="mt-1 text-sm text-stone-100">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function EditLink({ step, label, search }: { step: 2 | 3 | 4 | 5 | 6; label: string; search: string }) {
  return (
    <Link
      href={commercialContextHref(`/wizard/step/${step}`, search)}
      className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1 text-xs font-medium text-cyan-100"
    >
      {label}
    </Link>
  );
}
