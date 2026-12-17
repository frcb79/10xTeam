"use client";
import {useEffect,useRef,useState} from "react";
import {usePathname,useRouter,useSearchParams} from "next/navigation";
import type {WizardState} from "@/types/wizard.types";
import {StrategyPreviewPanel,type StrategyReviewBridgeSummary} from "@/components/wizard/StrategyPreviewPanel";
import {HybridPreviewPanel,INITIAL_HYBRID_SESSION,type HybridBootstrapPayload,type LiftedHybridSession} from "@/components/wizard/HybridPreviewPanel";
import {createProgressClient,sendCommercialProgress,wizardProgressSnapshot,wizardRecoveryState,verifiedRecoveryEmail} from "@/lib/trial/commercial-progress-client.mjs";
import {verifiedRegistration} from '@/lib/trial/registration-profile.mjs';
type Context={plan:string;intent:string;lang:"es"|"en";email:string;registration:{name:string;company:string;phone:string}};
type View={phase:string;version:number|null;context:Context|null;currentKey:string|null;savedKey:string|null;hybridBootstrap:HybridBootstrapPayload|null};
export function useAdmissionProgress(enabled:boolean,state:WizardState,applyRecovery:(s:WizardState)=>void):View{
 const coordinator=useRef<ReturnType<typeof createProgressClient>|null>(null),recovery=useRef<Promise<any>|null>(null),requested=useRef<string|null>(null);
 const [context,setContext]=useState<Context|null>(null),[phase,setPhase]=useState("recovering"),[savedKey,setSavedKey]=useState<string|null>(null),[version,setVersion]=useState<number|null>(null),[hybridBootstrap,setHybridBootstrap]=useState<HybridBootstrapPayload|null>(null);
 useEffect(()=>{
  if(!enabled)return;
  let mounted=true;
  if(!coordinator.current)coordinator.current=createProgressClient({send:async(body:unknown)=>{const res=await sendCommercialProgress(body);if(res.ok&&res.body?.hybridBootstrap&&typeof res.body.hybridBootstrap==='object')setHybridBootstrap(res.body.hybridBootstrap as HybridBootstrapPayload);return res;}});
  const client=coordinator.current;
  if(!recovery.current)recovery.current=client.recover();
  recovery.current.then(r=>{
   if(!mounted)return;
   if(!['growth','scale',''].includes(r.plan)||!['growth','scale','multi','solo','neutral'].includes(r.intent))throw Error('invalid_context');
   const lang=r.found?r.lang:(new URLSearchParams(window.location.search).get('lang')==='en'?'en':'es');
   if(lang!=='es'&&lang!=='en')throw Error('invalid_language');
   const c:Context={plan:r.plan,intent:r.intent,lang,email:verifiedRecoveryEmail(r),registration:verifiedRegistration(r)},restored=wizardRecoveryState(r) as WizardState,key=JSON.stringify(wizardProgressSnapshot(restored,c));
   if(r.hybridBootstrap&&typeof r.hybridBootstrap==='object')setHybridBootstrap(r.hybridBootstrap as HybridBootstrapPayload);
   client.acceptRecovery();requested.current=key;setVersion(r.version);setSavedKey(key);setContext(c);applyRecovery(restored);setPhase('ready');
  }).catch(e=>{if(mounted)setPhase(e?.message==='registration_required'?'registration':'blocked');});
  return ()=>{mounted=false;};
 },[enabled,applyRecovery]);
 const currentKey=enabled&&context?JSON.stringify(wizardProgressSnapshot(state,context)):null;
 useEffect(()=>{
  if(!enabled||!context||!currentKey||['blocked','conflict','registration'].includes(phase)||requested.current===currentKey)return;
  const client=coordinator.current;if(!client)return;
  requested.current=currentKey;setPhase('saving');let alive=true;
  client.enqueue(JSON.parse(currentKey)).then((r:{phase:string;version:number|null})=>{if(!alive)return;if(r.phase==='ready'){setVersion(r.version);setSavedKey(currentKey);setPhase('ready');}else setPhase(r.phase==='conflict'?'conflict':'blocked');}).catch(()=>{if(alive)setPhase('blocked');});
  return ()=>{alive=false;};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[enabled,context,currentKey]);
 return {phase,version,context,currentKey,savedKey,hybridBootstrap};
}
export function AdmissionProgressBoundary({admission,state,reopen,hybridPreviewLab=false,children}:{admission:View;state:WizardState;reopen:()=>void;hybridPreviewLab?:boolean;children:React.ReactNode}){
 const pathname=usePathname(),router=useRouter(),query=useSearchParams().toString();
 const [hybridSession,setHybridSession]=useState<LiftedHybridSession>(INITIAL_HYBRID_SESSION);
 const [strategySummary,setStrategySummary]=useState<StrategyReviewBridgeSummary>({reviewed:false,revision:0,requiredChannels:[],sharedSocialIdentity:false});
 const ownerScope=admission.context?.email??null;
 const activeHybridSession=hybridSession.ownerScope===ownerScope?hybridSession:{...INITIAL_HYBRID_SESSION,ownerScope};
 const updateHybridSession=(updater:(prev:LiftedHybridSession)=>LiftedHybridSession)=>{
  setHybridSession(prev=>{
   const base=prev.ownerScope===ownerScope?prev:{...INITIAL_HYBRID_SESSION,ownerScope};
   return {...updater(base),ownerScope};
  });
 };
 const en=(admission.context?.lang??(new URLSearchParams(query).get('lang')==='en'?'en':'es'))==='en',t=(es:string,english:string)=>en?english:es;
 const target=admission.context?`/wizard/step/${state.currentStep}?early_access=1&lang=${admission.context.lang}${admission.context.plan?'&plan='+admission.context.plan:''}&intent=${admission.context.intent}`:null;
 const failed=['blocked','conflict'].includes(admission.phase),saved=admission.phase==='ready'&&admission.currentKey!==null&&admission.savedKey===admission.currentKey,final=state.status==='processing'||state.status==='complete';
 const onTarget=target!==null&&pathname===target.split('?')[0]&&query===target.slice(target.indexOf('?')+1);
 useEffect(()=>{if(saved&&!final&&target&&!onTarget)router.replace(target,{scroll:false});},[saved,final,target,onTarget,router]);
 if(saved&&!final&&onTarget)return <><p role="status" className="mx-auto max-w-6xl px-5 pt-2 text-xs text-emerald-300">{t("Sesión y progreso sincronizados","Session and progress synchronized")}</p>{hybridPreviewLab&&admission.context&&admission.version!==null?<HybridPreviewPanel lang={admission.context.lang} sourceVersion={admission.version} currentStep={state.currentStep} completedSteps={state.completedSteps} mode="progressive" requestedPlan={admission.context.plan} bootstrap={admission.hybridBootstrap} session={activeHybridSession} onSessionChange={updateHybridSession}/>:null}{children}</>;
 if(saved&&final&&admission.context)return <><StrategyPreviewPanel lang={admission.context.lang} ticketCurrency={state.answers.step2?.ticketCurrency??"MXN"} reopen={reopen} onReviewSummaryChange={setStrategySummary}/>{hybridPreviewLab&&admission.version!==null?<HybridPreviewPanel lang={admission.context.lang} sourceVersion={admission.version} currentStep={6} completedSteps={state.completedSteps} mode="final" requestedPlan={admission.context.plan} strategySummary={strategySummary} bootstrap={admission.hybridBootstrap} session={activeHybridSession} onSessionChange={updateHybridSession}/>:null}</>;
 const registration=admission.phase==='registration';
 return <section className="mx-auto max-w-2xl p-8 text-stone-100" aria-live="polite">
  <h1 className="text-xl font-semibold">{registration?t("Verifica tu correo para continuar","Verify your email to continue"):failed?t("No se pudo confirmar el progreso","Progress could not be confirmed"):!saved?t("Confirmando tu progreso","Confirming your progress"):final?t("Respuestas guardadas","Answers saved"):t("Recuperando tu etapa","Restoring your step")}</h1>
  {registration?<a className="mt-4 inline-block rounded-lg border px-4 py-2" href={"/admission?"+query}>{t("Registrarme o recuperar mi registro","Register or resume my registration")}</a>:null}
  {failed?<><p className="mt-3">{t("No sobrescribiremos otra sesión. Recuperar el último estado confirmado descarta los cambios que no se guardaron.","We will not overwrite another session. Restoring the last confirmed state discards unsaved edits.")}</p><button className="mt-4 rounded-lg border px-4 py-2" onClick={()=>window.location.reload()}>{t("Recuperar estado confirmado","Restore confirmed state")}</button><a className="ml-3 underline" href={"/admission?lang="+(en?"en":"es")}>{t("Volver a verificar mi correo","Verify my email again")}</a></>:null}
  {saved&&final?<><p className="mt-3">{t("La revisión estratégica aún no está integrada en este entorno de pruebas. No se ha iniciado ninguna activación.","Strategy review is not integrated in this test environment. No activation has started.")}</p><button className="mt-4 rounded-lg border px-4 py-2" onClick={reopen}>{t("Revisar mis respuestas","Review my answers")}</button></>:null}
 </section>;
}
