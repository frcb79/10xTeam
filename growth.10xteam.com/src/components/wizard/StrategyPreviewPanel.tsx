"use client";
import {useEffect,useRef,useState} from "react";
import type {ReviewInput,Goal} from "@/lib/trial/strategy-engine/review";
import {formatMoneyRange,formatHoursRange,type OpportunityResult,type Currency} from "@/lib/utils/opportunity";
type Proposal={opportunity:OpportunityResult|null;goal:Goal;target90Days:string;sourceVersion:number;digest:string|null;provisional?:boolean;recommendations:{id:string;title:string;rationale:string;action:string;metric:string;basis:string[]}[];modules:{id:string;required:boolean;proposal:string;technicalStatus:string}[];unknowns:{monthlyLeads:boolean;conversionPercent:boolean;channelResults:boolean;channels?:boolean;preferredContact?:boolean;flows?:boolean};saved:false;confirmed:false};
export function StrategyPreviewPanel({lang,ticketCurrency="MXN",reopen}:{lang:"es"|"en";ticketCurrency?:Currency;reopen:()=>void}){
 const en=lang==="en",t=(es:string,english:string)=>en?english:es;
 const [form,setForm]=useState<ReviewInput>({goal:"leads",target90Days:"",bottleneck:"unknown",preserve:"",country:"MX",currency:ticketCurrency,timezone:"",budget:"unknown",monthlyLeads:null,conversionPercent:null,tools:"",channelResults:"",restrictions:"",calendarHosts:"",sharedSocialIdentity:false,requiredChannels:[]});
 const [explicit,setExplicit]=useState(false),[goalChosen,setGoalChosen]=useState(false),[proposal,setProposal]=useState<Proposal|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[direction,setDirection]=useState(""),[note,setNote]=useState(""),[reviewed,setReviewed]=useState(false);
 const [revision,setRevision]=useState(0),[loaded,setLoaded]=useState(false),[blocked,setBlocked]=useState(false);
 const inFlight=useRef(false);
 useEffect(()=>{
  let alive=true;
  fetch("/api/wizard/strategy-preview",{method:"POST",cache:"no-store",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"recover_review"})}).then(async r=>{if(!r.ok)throw Error("recover");return r.json();}).then(data=>{
   if(!alive)return;
   if(!Number.isSafeInteger(data.revision)||data.revision<0)throw Error("recover");
   setRevision(data.revision);
   if(data.found){setForm(data.context);setExplicit(true);setGoalChosen(true);setDirection(data.direction);setProposal(data.proposal??null);setReviewed(!data.stale&&!!data.proposal);}
   setLoaded(true);
  }).catch(()=>{if(alive)setBlocked(true);});
  return ()=>{alive=false;};
 },[]);
 const goals:Record<Goal,string>={leads:t("Más prospectos","More leads"),sales:t("Más ventas","More sales"),appointments:t("Más citas","More appointments"),retention:t("Retener clientes","Retain customers")};
 const field="mt-1 w-full rounded-xl border border-white/20 bg-slate-900 p-3 text-stone-100";
 function patch<K extends keyof ReviewInput>(key:K,value:ReviewInput[K]){setForm(v=>({...v,[key]:value,...(key==="goal"&&v.goal!==value?{target90Days:""}:{})}));setReviewed(false);setProposal(null);}
 async function post(body:unknown){if(inFlight.current||blocked||!loaded)return null;inFlight.current=true;setBusy(true);setError("");try{const r=await fetch("/api/wizard/strategy-preview",{method:"POST",cache:"no-store",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await r.json();if(!r.ok){if(r.status===409||r.status===401)setBlocked(true);throw Error(data.error??"error");}return data;}catch{setError(t("No pudimos generar la propuesta. Revisa tus respuestas y tu sesión.","We could not generate the proposal. Check your answers and session."));return null;}finally{inFlight.current=false;setBusy(false);}}
 async function generate(){if(!explicit||!goalChosen)return;const data=await post({action:"preview",context:form});if(data){setProposal(data);setReviewed(false);setNote("");}}
 async function saveReview(){if(!proposal||proposal.provisional||!proposal.digest||!explicit||reviewed)return;const data=await post({action:"review",context:form,direction,sourceVersion:proposal.sourceVersion,digest:proposal.digest,revision});if(data?.saved===true&&data.reviewed===true&&data.digest===proposal.digest){setRevision(data.revision);setReviewed(true);}}
 async function interpret(){
  const data=await post(explicit?{action:"recalculate",direction,context:form}:{action:"interpret",direction});
  if(data?.status==="recognized"&&Object.hasOwn(goals,data.goal)){
   const g=data.goal as Goal,old=form.goal;
   const target=typeof data.target90Days==="string"?data.target90Days:g===old?form.target90Days:"";
   setForm(v=>({...v,goal:g,target90Days:target}));setGoalChosen(true);setReviewed(false);setProposal(data.proposal??null);
   const changed=g!==old?t("Cambiamos el objetivo a: ","We changed the goal to: "):t("Entendimos el objetivo: ","We understood your goal: ");
   setNote(changed+goals[g]+(data.proposal?.provisional?t(". Recalculamos prioridades provisionales. Confirma los datos pendientes antes de guardar.",". We recalculated provisional priorities. Confirm missing details before saving."):data.proposal?t(". Recalculamos las prioridades; revisa y confirma la nueva dirección.",". We recalculated the priorities; review and confirm the new direction."):t(". Completa o confirma la meta y los datos que faltan para generar.",". Complete or confirm the target and missing details to generate.")));
  }else if(data)setNote(t("Necesitamos aclararlo. Selecciona el objetivo y describe el resultado que buscas. Conservamos tu texto en esta pantalla.","We need to clarify. Select the goal and describe your desired result. Your original text stays on this screen."));
 }

 return <section lang={lang} className="mx-auto max-w-5xl p-6 text-stone-100">
 <p className="text-xs uppercase tracking-widest text-cyan-300">10xteam · {t("Revisión estratégica","Strategy review")}</p>
 <h1 className="mt-3 text-3xl font-semibold">{t("Definamos la dirección de tu negocio","Define the direction of your business")}</h1>
 <p className="mt-3 text-sm text-stone-300">{t("Tus respuestas están guardadas. Indica qué quieres lograr; prepararemos hasta tres prioridades explicadas. No se activará ningún servicio.","Your answers are saved. Tell us what you want to achieve; we will prepare up to three explained priorities. No service will be activated.")}</p>
 {blocked?<div role="alert" className="mt-4 text-amber-200">{t("No se pudo recuperar o confirmar la revisión. No sobrescribiremos otra sesión.","Could not recover or confirm the review. We will not overwrite another session.")} <button type="button" className="underline" onClick={()=>window.location.reload()}>{t("Recuperar estado confirmado","Restore confirmed state")}</button></div>:null}
 <fieldset disabled={busy||!loaded||blocked} className="min-w-0">
 <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();if(!busy)void generate();}}>
 <label>{t("Objetivo principal","Primary goal")}<select required aria-label={t("Objetivo principal","Primary goal")} className={field} value={goalChosen?form.goal:""} onChange={e=>{patch("goal",e.target.value as Goal);setGoalChosen(true);}}><option value="" disabled>{t("Selecciona","Select")}</option>{Object.entries(goals).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
 <label>{t("Meta concreta a 90 días","Specific 90-day target")}<input required minLength={5} maxLength={1000} className={field} value={form.target90Days} onChange={e=>patch("target90Days",e.target.value)}/></label>
 <label>{t("Principal obstáculo","Main bottleneck")}<select className={field} value={form.bottleneck} onChange={e=>patch("bottleneck",e.target.value as ReviewInput["bottleneck"])}>{Object.entries({unknown:t("Por identificar","Unknown"),demand:t("Demanda","Demand"),followup:t("Seguimiento","Follow-up"),closing:t("Cierre","Closing"),no_shows:t("Inasistencias","No-shows"),retention:t("Retención","Retention")}).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>{t("¿Qué debemos conservar?","What should we preserve?")}<input required minLength={2} maxLength={1000} className={field} value={form.preserve} onChange={e=>patch("preserve",e.target.value)}/></label>
 <label>{t("País","Country")}<select className={field} value={form.country} onChange={e=>{patch("country",e.target.value as ReviewInput["country"]);setExplicit(false);}}><option value="MX">México</option><option value="US">United States</option></select></label>
 <label>{t("Moneda","Currency")}<select className={field} value={form.currency} onChange={e=>{patch("currency",e.target.value as ReviewInput["currency"]);setExplicit(false);}}><option>MXN</option><option>USD</option></select></label>
 <label>{t("Zona horaria (ej. America/Mexico_City)","Time zone (e.g. America/New_York)")}<input required className={field} value={form.timezone} onChange={e=>{patch("timezone",e.target.value);setExplicit(false);}}/></label>
 <label>{t("Presupuesto disponible","Available budget")}<select className={field} value={form.budget} onChange={e=>patch("budget",e.target.value as ReviewInput["budget"])}>{Object.entries({unknown:t("Por confirmar","Unknown"),none:t("Sin inversión adicional","No additional spend"),limited:t("Limitado","Limited"),available:t("Disponible","Available")}).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>{t("Prospectos al mes (opcional)","Monthly leads (optional)")}<input type="number" min={0} max={10000000} className={field} value={form.monthlyLeads??""} onChange={e=>patch("monthlyLeads",e.target.value===""?null:Number(e.target.value))}/></label>
 <label>{t("Conversión a ventas % (opcional)","Lead-to-sale conversion % (optional)")}<input type="number" min={0} max={100} step="any" className={field} value={form.conversionPercent??""} onChange={e=>patch("conversionPercent",e.target.value===""?null:Number(e.target.value))}/></label>
 <p className="sm:col-span-2 text-xs text-stone-400">{t("Utiliza el mismo periodo y grupo de prospectos: ventas cerradas ÷ prospectos de ese grupo × 100. No uses citas agendadas ni clics. Si no lo sabes, deja ambos datos sin completar.","Use the same period and lead cohort: closed sales ÷ leads in that cohort × 100. Do not use booked appointments or clicks. Leave both fields blank if unknown.")}</p>
 <label>{t("Herramientas actuales","Current tools")}<input className={field} maxLength={1000} value={form.tools} onChange={e=>patch("tools",e.target.value)}/></label>
 <label>{t("Resultados por canal","Channel results")}<input className={field} maxLength={1000} value={form.channelResults} onChange={e=>patch("channelResults",e.target.value)}/></label>
 <label className="sm:col-span-2">{t("Restricciones o condiciones","Restrictions or conditions")}<textarea className={field} maxLength={1000} value={form.restrictions} onChange={e=>patch("restrictions",e.target.value)}/></label>
 {form.goal==="appointments"?<label className="sm:col-span-2">{t("Quién atiende las citas y en qué horarios","Who handles appointments and when")}<input required className={field} value={form.calendarHosts} onChange={e=>patch("calendarHosts",e.target.value)}/></label>:null}
 <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" checked={form.sharedSocialIdentity} onChange={e=>{patch("sharedSocialIdentity",e.target.checked);setExplicit(false);}}/>{t("Compartimos identidad de redes con otro negocio","We share social identity with another business")}</label>
 <fieldset className="sm:col-span-2"><legend>{t("Herramientas que deseas revisar (no autoriza activación)","Tools you want to review (does not authorize activation)")}</legend><div className="mt-2 flex flex-wrap gap-4">{(["calendar","email","whatsapp","social","payments","ai"] as const).map(id=><label key={id} className="flex gap-2"><input type="checkbox" checked={form.requiredChannels.includes(id)} onChange={e=>patch("requiredChannels",e.target.checked?[...form.requiredChannels,id]:form.requiredChannels.filter(x=>x!==id))}/>{({calendar:t("Agenda","Calendar"),email:"Email",whatsapp:"WhatsApp",social:t("Redes","Social"),payments:t("Pagos","Payments"),ai:"IA / AI"})[id]}</label>)}</div></fieldset>
 <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" required checked={explicit} onChange={e=>{setExplicit(e.target.checked);if(!e.target.checked){setProposal(null);setReviewed(false);}}}/>{t("Confirmo país, moneda, zona horaria y si compartimos identidad de redes.","I confirm country, currency, time zone and whether we share social identity.")}</label>
 <button className="rounded-xl bg-cyan-300 p-3 font-semibold text-slate-950" disabled={busy||!explicit||!goalChosen}>{t("Generar recomendaciones","Generate recommendations")}</button>
 <button type="button" className="rounded-xl border p-3" onClick={reopen}>{t("Revisar respuestas del Wizard","Review Wizard answers")}</button>
 </form>
 {proposal?<div className="mt-8 space-y-4"><h2 className="text-xl font-semibold">{t("Estas son tus prioridades y por qué","Your priorities and why")}</h2><p>{goals[proposal.goal]} · {proposal.target90Days||t("Meta pendiente de confirmar","Target pending confirmation")}</p>{proposal.provisional?<p role="status" className="text-sm text-amber-200">{t("Recomendaciones provisionales: completa la meta y, si aplica, quién atiende las citas antes de confirmar.","Provisional recommendations: complete the target and, if applicable, who handles appointments before confirming.")}</p>:null}
 {proposal.recommendations.map((r,i)=><article key={r.id} className="rounded-2xl border border-white/15 bg-slate-900/70 p-5"><h3 className="font-semibold text-cyan-200">{i+1}. {r.title}</h3><p className="mt-2 text-sm">{r.rationale}</p><p className="mt-2 text-sm"><strong>{t("Acción propuesta:","Proposed action:")}</strong> {r.action}</p><p className="mt-2 text-sm"><strong>{t("Indicador:","Metric:")}</strong> {r.metric}</p></article>)}
 {proposal.unknowns&&(proposal.unknowns.channels||proposal.unknowns.preferredContact||proposal.unknowns.flows)?<p className="rounded-xl border border-amber-300/30 p-3 text-sm text-amber-100">{t("Pendiente de definir:","Pending definition:")} {[proposal.unknowns.channels?t("canales prioritarios","priority channels"):"",proposal.unknowns.preferredContact?t("canal de contacto","contact channel"):"",proposal.unknowns.flows?t("etapas comerciales","sales stages"):""].filter(Boolean).join(" · ")}. {t("La estrategia puede revisarse, pero no se activarán servicios sin confirmación.","You can review the strategy, but services will not be activated without confirmation.")}</p>:null}
 {proposal.opportunity?<EconomicScenario opportunity={proposal.opportunity} lang={lang}/>:null}
 <p className="text-sm text-stone-300">{t("Los indicadores son objetivos de seguimiento, no resultados comprobados.","Metrics are tracking targets, not verified results.")}</p>
 <h3 className="font-semibold">{t("¿Consideras que vamos en la dirección correcta?","Are we moving in the right direction?")}</h3><button type="button" className="rounded-xl border p-3" disabled={reviewed||busy||!explicit||!!proposal.provisional||!proposal.digest} onClick={()=>void saveReview()}>{t("Sí, confirmar esta dirección","Yes, confirm this direction")}</button>
 {reviewed?<p role="status" className="text-sm text-amber-200">{t("Dirección revisada y guardada. No autoriza activación de servicios.","Direction reviewed and saved. This does not authorize service activation.")}</p>:null}</div>:null}
 <div className="mt-7 rounded-2xl border border-white/15 p-5"><label className="block">{t("¿Qué dirección prefieres?","What direction do you prefer?")}<textarea className={field} maxLength={1000} value={direction} onChange={e=>{setDirection(e.target.value);setReviewed(false);setProposal(null);}}/></label><button type="button" disabled={busy||!direction.trim()} className="mt-3 rounded-xl border p-3" onClick={()=>void interpret()}>{t("Interpretar mi objetivo","Interpret my goal")}</button>{note?<p role="status" className="mt-3 text-sm">{note}</p>:null}</div>
 </fieldset>
 {error?<p role="alert" className="mt-4 text-rose-300">{error}</p>:null}
 <p className="mt-5 text-xs text-stone-400">{t("La revisión estratégica no autoriza servicios, cobros ni inicio de trial.","Strategy review does not authorize services, charges or trial start.")}</p></section>;
}

function EconomicScenario({opportunity:o,lang}:{opportunity:OpportunityResult;lang:"es"|"en"}){
 const en=lang==="en",t=(es:string,english:string)=>en?english:es,s=o.scenario;
 const num=(n:number)=>new Intl.NumberFormat(en?"en-US":"es-MX",{maximumFractionDigits:2}).format(n);
 const reason=o.status==="currency_mismatch"?t("La moneda confirmada es distinta de la del ticket. Revisa el paso 2; no haremos una conversión automática.","The confirmed currency differs from the ticket currency. Review step 2; no automatic currency conversion will be made."):o.status==="missing_metrics"?t("Indica tus prospectos mensuales y el porcentaje que se convierte en ventas para calcular un escenario.","Enter monthly leads and the percentage converted to sales to calculate a scenario."):t("Faltan datos válidos del ticket o de conversión.","Valid ticket or conversion data is missing.");
 return <article className="rounded-2xl border border-white/15 bg-slate-900/70 p-5" aria-label={t("Escenario económico","Economic scenario")}>
 <h3 className="font-semibold text-cyan-200">{t("Escenario económico","Economic scenario")}</h3>
 <dl className="mt-3 grid gap-3 sm:grid-cols-2 text-sm">
 <div><dt className="text-stone-400">{o.ticket?.source==="declared_band"?t("Rango de ticket declarado","Reported ticket band"):t("Ticket declarado","Reported ticket")}</dt><dd>{formatMoneyRange(o.ticket,o.ticketCurrency,lang)}</dd></div>
 <div><dt className="text-stone-400">{t("Tiempo manual actual declarado","Reported current manual time")}</dt><dd>{formatHoursRange(o.manualHoursWeekly,lang)}</dd></div>
 {s?<><div><dt className="text-stone-400">{t("Hipótesis de conversión","Conversion assumption")}</dt><dd>{num(s.conversionPercent)}% → {num(s.scenarioConversionPercent)}% (+{num(s.upliftPoints)} {t("puntos porcentuales","percentage points")})</dd></div>
 <div><dt className="text-stone-400">{t("Ventas adicionales al mes (promedio)","Additional monthly sales (average)")}</dt><dd>{num(s.additionalSalesMonthly)}</dd></div>
 <div><dt className="text-stone-400">{t("Ingreso incremental mensual","Incremental monthly revenue")}</dt><dd>{formatMoneyRange(s.revenueMonthly,o.currency,lang)}</dd></div>
 <div><dt className="text-stone-400">{t("Ingreso incremental en 12 meses","Incremental revenue over 12 months")}</dt><dd>{formatMoneyRange(s.revenueAnnual,o.currency,lang)}</dd></div>
 <div><dt className="text-stone-400">{t("Contribución bruta mensual (antes de otros costos)","Monthly gross contribution (before other costs)")}</dt><dd>{formatMoneyRange(s.grossContributionMonthly,o.currency,lang)}</dd></div></>:null}
 </dl>
 {s?<p className="mt-3 text-xs text-stone-300">{t("Ejemplo ilustrativo con volumen constante, hasta +2 puntos de conversión y una venta por cierre. No es una proyección garantizada; no incluye recurrencia, ahorro de nómina, CAC, costos de software, impuestos ni ROI. El tiempo manual no se suma a los ingresos.","Illustrative scenario with constant lead volume, up to +2 conversion points and one sale per close. Not a guaranteed forecast; excludes recurring revenue, payroll savings, CAC, software costs, taxes and ROI. Manual time is not added to revenue.")}</p>:<p className="mt-3 text-sm text-amber-200">{reason}</p>}
 </article>;
}
