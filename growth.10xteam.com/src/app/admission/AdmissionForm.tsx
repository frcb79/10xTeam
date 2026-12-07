"use client";
import {useState} from "react";
export function AdmissionForm({lang,plan,intent}:{lang:"es"|"en";plan:string;intent:string}){
 const en=lang==="en",t=(es:string,english:string)=>en?english:es;
 const [mode,setMode]=useState<"register"|"recover">("register"),[issued,setIssued]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[email,setEmail]=useState(""),[code,setCode]=useState(""),[name,setName]=useState(""),[company,setCompany]=useState(""),[phone,setPhone]=useState(""),[consent,setConsent]=useState(false);
 async function post(body:unknown){
  setBusy(true);setError("");
  try{const r=await fetch("/api/wizard/admission-otp",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await r.json();
   if(!r.ok)throw Error(data.error??"unavailable");return data;
  }catch(e){const key=e instanceof Error?e.message:"";setError(key==="too_many_requests"?t("Demasiados intentos. Intenta más tarde.","Too many attempts. Try again later."):key==="verification_failed"||key==="verification_required"?t("Código incorrecto o vencido.","Invalid or expired code."):t("No pudimos completar la solicitud. Revisa los datos e inténtalo nuevamente.","We could not complete the request. Check your details and try again."));return null;}finally{setBusy(false);}
 }
 async function requestCode(){const registration=mode==="recover"?{mode,email,lang}:{mode,email,lang,name,company,phone,plan,intent,consent};const result=await post({action:"request",registration});if(result?.accepted)setIssued(true);}
 async function verify(){const result=await post({action:"verify",code});if(result?.verified)window.location.assign("/wizard/step/1?early_access=1&lang="+lang);}
 const field="mt-1 w-full rounded-xl border border-white/20 bg-slate-900 px-4 py-3 text-stone-100";
 return <main lang={lang} className="min-h-screen bg-slate-950 p-6 text-stone-100 growth-wizard-light growth-admission"><section className="mx-auto max-w-lg rounded-3xl border border-white/10 bg-slate-900/70 p-7 growth-admission-card">
  <div className="growth-admission-brand"><span className="growth-brand"><span>10X</span>team <small>Growth OS</small></span><p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">10xteam · LAB</p></div>
  <h1 className="mt-4 text-2xl font-semibold">{t("Verifica tu correo","Verify your email")}</h1>
  <p className="mt-3 text-sm text-stone-300">{t("Utiliza una cuenta de pruebas autorizada. No se inicia la prueba comercial ni se activa ninguna herramienta.","Use an authorized test account. No commercial trial or tool is activated.")}</p>
  {!issued?<><div className="mt-5 flex gap-3"><button type="button" aria-pressed={mode==="register"} disabled={busy} className="rounded-lg border p-2" onClick={()=>{setMode("register");setError("");}}>{t("Registrarme","Register")}</button><button type="button" aria-pressed={mode==="recover"} disabled={busy} className="rounded-lg border p-2" onClick={()=>{setMode("recover");setError("");}}>{t("Recuperar mi registro","Resume registration")}</button></div>
   <form className="mt-5 space-y-4" onSubmit={e=>{e.preventDefault();if(!busy)void requestCode();}}>
    <label className="block text-sm">{t("Correo","Email")}<input className={field} type="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={200} required autoComplete="email"/></label>
    {mode==="register"?<><label className="block text-sm">{t("Nombre","Name")}<input className={field} value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={160} required/></label>
    <label className="block text-sm">{t("Empresa","Company")}<input className={field} value={company} onChange={e=>setCompany(e.target.value)} minLength={2} maxLength={200} required/></label>
    <label className="block text-sm">{t("Teléfono (opcional)","Phone (optional)")}<input className={field} value={phone} onChange={e=>setPhone(e.target.value)} maxLength={40}/></label>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required/><span>{t("Acepto participar en esta prueba controlada y el","I agree to this controlled test and the")} <a href="https://10xteam.com.mx/legal/aviso" className="underline">{t("aviso de privacidad","privacy notice")}</a>.</span></label></>:null}
    <button className="w-full rounded-xl bg-cyan-300 p-3 font-semibold text-slate-950" disabled={busy}>{t("Solicitar código","Request code")}</button>
   </form></>:<form className="mt-5 space-y-4" onSubmit={e=>{e.preventDefault();if(!busy)void verify();}}>
    <p className="text-sm">{t("Si la solicitud es válida, recibirás un código. Revisa tu correo.","If the request is valid, you will receive a code. Check your email.")}</p>
    <label className="block text-sm">{t("Código de 6 dígitos","6-digit code")}<input className={field} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required/></label>
    <button className="w-full rounded-xl bg-cyan-300 p-3 font-semibold text-slate-950" disabled={busy}>{t("Verificar y continuar","Verify and continue")}</button>
    <button type="button" className="underline" disabled={busy} onClick={()=>{setIssued(false);setCode("");setError("");}}>{t("Cambiar correo o solicitar otro código","Change email or request another code")}</button>
   </form>}
  {error?<p role="alert" className="mt-4 text-sm text-rose-300">{error}</p>:null}
 </section></main>;
}
