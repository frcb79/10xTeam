"use client";

import { useWizardCopy } from "@/lib/trial/wizard-copy";

import { useMemo, useState } from "react";
import {validTicketInput,validAdmissionTicketInput} from "@/lib/utils/ticket-value.mjs";
import {saleTypeFromRevenueModel} from "@/lib/trial/economics-prefill";
import { useRouter } from "next/navigation";
import { currentCommercialHref } from "@/lib/trial/commercial-context";
import { useWizard } from "@/hooks/useWizard";
import type {
  AcquisitionCostBand,
  GrossMarginBand,
  LeadResponseTime,
  ManualMarketingHours,
  MonthlyNewClients,
  OwnerRole,
  RenewalFrequency,
  SaleType,
} from "@/types/wizard.types";

const OWNER_ROLE_OPTIONS: Array<{ value: OwnerRole; label: string }> = [
  {value:"unknown",label:"Por confirmar"},
  { value: "owner_operator", label: "Yo vendo y opero" },
  { value: "has_team", label: "Tengo equipo comercial" },
  { value: "uses_agencies", label: "Me apoyo en agencias/proveedores" },
];

const MANUAL_MARKETING_OPTIONS: Array<{ value: ManualMarketingHours; label: string }> = [
  {value:"unknown",label:"Por confirmar"},
  { value: "less_2hrs", label: "Menos de 2 horas por semana" },
  { value: "2_5hrs", label: "Entre 2 y 5 horas por semana" },
  { value: "5_10hrs", label: "Entre 5 y 10 horas por semana" },
  { value: "more_10hrs", label: "Mas de 10 horas por semana" },
];

const RESPONSE_TIME_OPTIONS: Array<{ value: LeadResponseTime; label: string }> = [
  {value:"unknown",label:"Por confirmar"},
  { value: "under_5min", label: "Menos de 5 minutos" },
  { value: "5_30min", label: "Entre 5 y 30 minutos" },
  { value: "30min_2hrs", label: "Entre 30 minutos y 2 horas" },
  { value: "more_2hrs", label: "Mas de 2 horas" },
];

const SALE_TYPE_OPTIONS: Array<{ value: SaleType; label: string }> = [
  { value: "one_time", label: "Venta unica" },
  { value: "monthly_recurring", label: "Recurrente mensual" },
  { value: "annual_recurring", label: "Recurrente anual" },
  { value: "package_renewal", label: "Paquete con renovacion" },
  { value: "mixed", label: "Modelo mixto" },
];

const RENEWAL_OPTIONS: Array<{ value: RenewalFrequency; label: string }> = [
  { value: "weekly", label: "Semanal" },
  { value: "monthly", label: "Mensual" },
  { value: "quarterly", label: "Trimestral" },
  { value: "semiannual", label: "Semestral" },
  { value: "annual", label: "Anual" },
];

const MONTHLY_CLIENT_OPTIONS: Array<{ value: MonthlyNewClients; label: string }> = [
  {value:"unknown",label:"Por confirmar"},
  { value: "1_3", label: "1-3 clientes al mes" },
  { value: "4_10", label: "4-10 clientes al mes" },
  { value: "11_20", label: "11-20 clientes al mes" },
  { value: "20_plus", label: "20+ clientes al mes" },
];

const CAC_OPTIONS: Array<{ value: AcquisitionCostBand; label: string }> = [
  { value: "under_500", label: "Menos de $500 MXN" },
  { value: "500_2000", label: "$500 - $2,000 MXN" },
  { value: "2000_8000", label: "$2,000 - $8,000 MXN" },
  { value: "over_8000", label: "Mas de $8,000 MXN" },
  { value: "unknown", label: "No lo se" },
];

const MARGIN_OPTIONS: Array<{ value: GrossMarginBand; label: string }> = [
  { value: "under_20", label: "Menos de 20%" },
  { value: "20_40", label: "20% - 40%" },
  { value: "40_60", label: "40% - 60%" },
  { value: "over_60", label: "Mas de 60%" },
  { value: "prefer_not_say", label: "Prefiero no compartirlo" },
];

export function Step6Economics() {
  const t = useWizardCopy();
  const router = useRouter();
  const { state, updateStep6, goPrev, setStatus, completeStep, admissionLab, verifiedEmail, registrationProfile } = useWizard();
  const current = state.answers.step6;
  const ticketCurrency=state.answers.step2?.ticketCurrency??"MXN";
  const priceRange=state.answers.step2?.priceRange;

  const [ownerRole, setOwnerRole] = useState<OwnerRole>(current?.ownerRole ?? (admissionLab?"unknown":"owner_operator"));
  const [manualMarketingHours, setManualMarketingHours] = useState<ManualMarketingHours>(
    current?.manualMarketingHours ?? (admissionLab?"unknown":"2_5hrs")
  );
  const [leadResponseTime, setLeadResponseTime] = useState<LeadResponseTime>(
    current?.leadResponseTime ?? (admissionLab?"unknown":"30min_2hrs")
  );
  const [productDescription, setProductDescription] = useState(current?.productDescription ?? (admissionLab?state.answers.step2?.oneLiner:undefined) ?? "");
  const [clientValue, setClientValue] = useState(current?.clientValue ?? "");
  const [ownerName, setOwnerName] = useState(current?.ownerName ?? registrationProfile?.name ?? "");
  const [editableEmail, setOwnerEmail] = useState(current?.ownerEmail ?? "");
  const ownerEmail=verifiedEmail??editableEmail;
  const [ownerPhone, setOwnerPhone] = useState(current?.ownerPhone ?? registrationProfile?.phone ?? "");
  const suggestedSaleType=admissionLab?saleTypeFromRevenueModel(state.answers.step2?.revenueModel):"";
  const [saleType, setSaleType] = useState<SaleType|"">(current?.saleType ?? (admissionLab?suggestedSaleType:"one_time"));
  const [renewalFrequency, setRenewalFrequency] = useState<RenewalFrequency | null>(
    current?.renewalFrequency ?? null
  );
  const [monthlyNewClients, setMonthlyNewClients] = useState<MonthlyNewClients>(
    current?.monthlyNewClients ?? (admissionLab?"unknown":"1_3")
  );
  const [activeClients, setActiveClients] = useState(current?.activeClients ?? "");
  const [acquisitionCost, setAcquisitionCost] = useState<AcquisitionCostBand>(
    current?.acquisitionCost ?? "unknown"
  );
  const [grossMargin, setGrossMargin] = useState<GrossMarginBand>(
    current?.grossMargin ?? "prefer_not_say"
  );

  const renewalRequired = saleType !== "" && saleType !== "one_time" && saleType !== "unknown";
  const valid = useMemo(() => {
    const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim());
    const phoneDigits = ownerPhone.replace(/\D/g, "");

    return (
      productDescription.trim().length >= 8 &&
      (admissionLab?validAdmissionTicketInput(clientValue,priceRange):clientValue.trim().length>=1&&validTicketInput(clientValue,priceRange)) &&
      ownerName.trim().length >= 2 &&
      hasValidEmail &&
      phoneDigits.length >= 10 &&
      saleType !== "" && (!renewalRequired || renewalFrequency !== null)
    );
  }, [
    clientValue, admissionLab, priceRange,
    ownerEmail,
    ownerName,
    ownerPhone,
    productDescription,
    renewalFrequency,
    renewalRequired, saleType,
  ]);

  const handleContinue = () => {
    if (!valid || !saleType) return;

    if (!updateStep6({
      ownerRole,
      manualMarketingHours,
      leadResponseTime,
      productDescription: productDescription.trim(),
      clientValue: clientValue.trim(),
      ownerName: ownerName.trim(),
      ownerEmail: ownerEmail.trim(),
      ownerPhone: ownerPhone.trim(),
      saleType,
      renewalFrequency: renewalRequired ? renewalFrequency : null,
      monthlyNewClients,
      activeClients: activeClients.trim(),
      acquisitionCost,
      grossMargin,
    })) return;

    if(admissionLab)completeStep(6);
    setStatus("processing");
    if(!admissionLab)router.push(currentCommercialHref("/wizard/processing"));
  };

  return (
    <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 md:p-8">
      <p className="text-xs uppercase tracking-[0.22em] text-cyan-300">{t("Paso 6 · Economia del negocio")}</p>
      <h2 className="mt-3 text-3xl font-semibold text-stone-50">{t("Esta fase aterriza tu potencial de crecimiento.")}</h2>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-stone-300">
        {t("Cerramos con la oportunidad real de tu negocio.")}
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2 growth-economics-fields">
        <Field label={t("F1. Que vendes exactamente")}>
          {admissionLab?<p className="mb-2 text-xs text-stone-400">{t("Revisa la descripción recuperada del paso 2. Corrígela solo si necesitas precisar tu oferta.")}</p>:null}
          <textarea
            value={productDescription}
            onChange={(event) => setProductDescription(event.target.value)}
            placeholder={t("Ej. Implantes dentales de una sola cita")}
            className="min-h-24 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          />
        </Field>

        <Field label={admissionLab?t("Ticket promedio exacto (opcional)")+" · "+ticketCurrency:t("F2. Ticket promedio (MXN)")}>
          {admissionLab?<p className="mb-2 text-xs text-stone-400">{t(priceRange==="unknown"?"Si aún no conoces el ticket, déjalo vacío. La oportunidad económica quedará pendiente.":"Si lo dejas vacío, usaremos únicamente el rango que elegiste en el paso 2. No inventaremos un promedio.")}</p>:null}
          <input
            value={clientValue}
            onChange={(event) => setClientValue(event.target.value)}
            placeholder={t("Ej. 8500 o 5000-15000")}
            className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          />
        </Field>

        <Field label={t("Contacto de la cuenta (obligatorio)")}>
          {admissionLab&&registrationProfile?<p className="mb-2 text-xs text-stone-400">{t("Recuperado del registro; puedes corregirlo.")}</p>:null}
          <input
            value={ownerName}
            onChange={(event) => setOwnerName(event.target.value)}
            placeholder={t("Nombre completo")}
            className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          />
        </Field>

        <Field label={t("Email de trabajo (obligatorio)")}>
          <input
            type="email"
            value={ownerEmail}
            readOnly={verifiedEmail!==null}
            onChange={(event) => {if(verifiedEmail===null)setOwnerEmail(event.target.value);}}
            placeholder={t("nombre@empresa.com")}
            className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          />
        </Field>

        <Field label={t("Telefono / WhatsApp (obligatorio)")}>
          {admissionLab&&registrationProfile?.phone?<p className="mb-2 text-xs text-stone-400">{t("Recuperado del registro; puedes corregirlo.")}</p>:null}
          <input
            value={ownerPhone}
            onChange={(event) => setOwnerPhone(event.target.value)}
            placeholder={t("Ej. 5512345678")}
            className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          />
        </Field>

        <Field label={t("Rol de venta hoy")}>
          <select
            value={ownerRole}
            onChange={(event) => setOwnerRole(event.target.value as OwnerRole)}
            className="wizard-select w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          >
            {OWNER_ROLE_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("Horas semanales en marketing manual")}>
          <select
            value={manualMarketingHours}
            onChange={(event) => setManualMarketingHours(event.target.value as ManualMarketingHours)}
            className="wizard-select w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          >
            {MANUAL_MARKETING_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("Tiempo de respuesta a leads")}>
          <select
            value={leadResponseTime}
            onChange={(event) => setLeadResponseTime(event.target.value as LeadResponseTime)}
            className="wizard-select w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          >
            {RESPONSE_TIME_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("F3. Tipo de venta")}>
          {admissionLab?<p className="mb-2 text-xs text-stone-400">{t(suggestedSaleType?"Reutilizamos el modelo de ingresos del paso 2. Confirma o corrige el tipo de venta.":"El modelo anterior no define el tipo de venta. Selecciona el que corresponda.")}</p>:null}
          <select
            value={saleType}
            onChange={(event) => {setSaleType(event.target.value as SaleType|"");if(admissionLab)setRenewalFrequency(null);}}
            className="wizard-select w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          >
            {admissionLab?<><option value="">{t("Selecciona tipo de venta")}</option><option value="unknown">{t("Por confirmar")}</option></>:null}
            {SALE_TYPE_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </Field>

        {renewalRequired && (
          <Field label={t("F4. Frecuencia de renovacion")}>
            <select
              value={renewalFrequency ?? ""}
              onChange={(event) => setRenewalFrequency((event.target.value || null) as RenewalFrequency|null)}
              className="wizard-select w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
            >
              <option value="">{t("Selecciona frecuencia")}</option>
              {admissionLab?<option value="unknown">{t("Por confirmar")}</option>:null}
              {RENEWAL_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {t(item.label)}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label={t("F5. Clientes nuevos por mes")}>
          <select
            value={monthlyNewClients}
            onChange={(event) => setMonthlyNewClients(event.target.value as MonthlyNewClients)}
            className="wizard-select w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          >
            {admissionLab?<option value="0">{t("0 clientes al mes")}</option>:null}
            {MONTHLY_CLIENT_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("F6. Clientes activos hoy (opcional)")}>
          <input
            value={activeClients}
            onChange={(event) => setActiveClients(event.target.value)}
            placeholder={t("Ej. 28")}
            className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          />
        </Field>

        <Field label={t("F7. Costo por cliente hoy (opcional)")}>
          <select
            value={acquisitionCost}
            onChange={(event) => setAcquisitionCost(event.target.value as AcquisitionCostBand)}
            className="wizard-select w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          >
            {CAC_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label).replace('MXN',ticketCurrency)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("F8. Margen bruto (opcional)")}>
          <select
            value={grossMargin}
            onChange={(event) => setGrossMargin(event.target.value as GrossMarginBand)}
            className="wizard-select w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-stone-100 outline-none focus:border-cyan-300/60"
          >
            {MARGIN_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={goPrev}
          className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-stone-200"
        >
          {t("Atras")}
        </button>
        <button
          type="button"
          onClick={handleContinue}
          disabled={!valid}
          className="rounded-full bg-cyan-300 px-5 py-2.5 text-sm font-semibold text-stone-950 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("Calcular oportunidad y crear reporte")}
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm text-stone-300">
      <span>{label}</span>
      <div className="mt-2">{children}</div>
    </label>
  );
}
