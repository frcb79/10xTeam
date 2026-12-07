export async function sendCommercialProgress(body){
 const response=await fetch('/api/wizard/admission-progress',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 return {ok:response.ok,status:response.status,body:await response.json()};
}
export function createProgressClient({send}){
 let version=null,phase='uninitialized',pending=null,active=null,confirmed=null;
 const state=()=>({phase,version,pending:pending!==null});
 async function recover(){
  if(active||phase==='recovering')throw Error('recovery_in_progress');
  phase='recovering';
  try{const r=await send({action:'recover'});if(r.status===401)throw Error('registration_required');
   if(!r.ok||r.body?.emailVerified!==true||!Number.isSafeInteger(r.body.version)||r.body.version<0||r.body.version>=2147483647||!((r.body.found===false&&r.body.version===0)||(r.body.found===true&&r.body.version>0)))throw Error('recovery_failed');
   version=r.body.version;phase='review';return r.body;
  }catch(e){phase='blocked';throw e;}
 }
 function acceptRecovery(){if(phase!=='review'||pending)throw Error('recovery_required');confirmed=null;phase='ready';}
 function enqueue(progress){
  if(!['ready','saving'].includes(phase))throw Error('recovery_required');
  const snapshot=structuredClone(progress),key=JSON.stringify(snapshot);if(!active&&key===confirmed)return Promise.resolve(state());
  pending={snapshot,key};if(active)return active;
  active=Promise.resolve().then(async()=>{while(pending){const next=pending;pending=null;phase='saving';try{const r=await send({action:'save',version,progress:next.snapshot});if(!r.ok||r.body?.saved!==true||r.body.version!==version+1){phase=r.status===409?'conflict':'blocked';pending=pending??next;return state();}version=r.body.version;confirmed=next.key;}catch{phase='blocked';pending=pending??next;return state();}if(pending?.key===confirmed)pending=null;}phase='ready';return state();}).finally(()=>{active=null;});
  return active;
 }
 return {recover,acceptRecovery,enqueue,state};
}
export function wizardProgressSnapshot(state,{plan,intent,lang}){return {answers:structuredClone(state.answers),currentStep:state.currentStep,completedSteps:[...state.completedSteps],websiteUrl:state.websiteUrl??null,plan,intent,lang,consent:true};}
export function wizardRecoveryState(r){
 if(r?.emailVerified!==true)throw Error('registration_required');
 const answers=r.found?structuredClone(r.answers):{step2:null,step3_b2b:null,step3_b2c:null,step4:null,step5:null,step6:null};
 return {currentStep:r.found?r.currentStep:1,status:r.found&&r.currentStep===6&&r.completedSteps.length===6?'processing':'in_progress',completedSteps:r.found?[...r.completedSteps]:[],icpType:answers.step2?.icpType??null,websiteUrl:r.found?r.websiteUrl:null,scrapedContent:null,prefillConfidence:null,answers,icpScore:null,generatedOutputs:null,error:null};
}
export function verifiedRecoveryEmail(r){if(r?.emailVerified!==true||typeof r.email!=='string'||r.email.length>200||r.email!==r.email.trim().toLowerCase()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)||/[\x00-\x1f\x7f]/.test(r.email))throw Error('registration_required');return r.email;}
