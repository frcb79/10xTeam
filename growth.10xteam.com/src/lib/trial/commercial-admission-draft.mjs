import {createHash,randomBytes} from 'node:crypto';
import {fail,unavailable,normalize,uuid} from './commercial-admission-budget.mjs';
import {verifiedRegistration} from './registration-profile.mjs';
import {validateCommercialProgress} from './commercial-draft-core.mjs';
const pattern=/^[A-Za-z0-9_-]{43}$/;
const digest=(kind,token)=>createHash('sha256').update('10xteam/admission/v2/'+kind+'\0'+token).digest('hex');
export function newAdmissionSecrets(){const token=randomBytes(32).toString('base64url');return {token,sessionHash:digest('session',token),draftHash:digest('draft',randomBytes(32).toString('base64url'))};}
export function createAdmissionDraft({rpc,reserve}){
 async function call(name,args){let r;try{r=await rpc(name,args);}catch{unavailable();}if(!r||r.error||!Object.hasOwn(r,'data'))unavailable();return r.data;}
 function hash(token){if(typeof token!=='string'||!pattern.test(token))fail(401,'registration_required');return digest('session',token);}
 async function scope(token,op){const h=hash(token),a=await call('growth_resolve_admission',{p_session_hash:h});if(a===null)fail(401,'registration_required');if(!a||!uuid.test(a.leadId??'')||!normalize(a.email)||!['growth','scale',''].includes(a.plan)||!['growth','scale','multi','solo','neutral'].includes(a.intent))unavailable();await reserve(op,{leadId:a.leadId,sessionHash:h});return {a,h};}
 const action=(h,op,v=null,p=null)=>call('growth_admission_draft',{p_session_hash:h,p_action:op,p_expected_version:v,p_payload:p});
 function accepted(r){if(r?.status==='unauthorized')fail(401,'registration_required');if(r?.status==='conflict')fail(409,'session_conflict');if(r?.status==='invalid')fail(400,'invalid_progress');if(r?.status!=='ok')unavailable();return r;}
 function checked(input,a,status){let d;try{if(Buffer.byteLength(JSON.stringify(input)??'')>64000)throw Error();d=validateCommercialProgress(input);}catch{fail(status,'invalid_progress');}
  if(d.commercial.requestedPlan!==a.plan||d.commercial.intent!==a.intent)fail(409,'context_mismatch');
  if(d.answers.step6){if(normalize(d.answers.step6.ownerEmail)!==a.email)fail(status===400?403:409,'email_mismatch');d.answers.step6.ownerEmail=a.email;}
  return d;
 }
 return {
  async saveProgress(token,version,input){
   if(!Number.isSafeInteger(version)||version<0||version>=2147483647)fail(400,'invalid_version');
   const {a,h}=await scope(token,'save'),d=checked(input,a,400);
   // Never acknowledge a snapshot that the validator silently pruned.
   if(d.currentStep!==input.currentStep||JSON.stringify(d.completedSteps)!==JSON.stringify(input.completedSteps))fail(400,'invalid_progress');
   const r=accepted(await action(h,'save_progress',version,d));if(r.saved!==true||r.version!==version+1)unavailable();return {saved:true,version:r.version};
  },
  async recoverProgress(token){
   const {a,h}=await scope(token,'recover'),r=accepted(await action(h,'recover_progress'));
   if(r.emailVerified!==true||r.plan!==a.plan||r.intent!==a.intent)unavailable();
   let registration;try{registration=verifiedRegistration(r);}catch{unavailable();}
   const context={plan:a.plan,intent:a.intent,email:a.email,emailVerified:true,registration};
   if(r.found===false&&r.version===0)return {found:false,version:0,...context};
   if(r.found!==true||!Number.isSafeInteger(r.version)||r.version<1)unavailable();
   const d=checked({answers:r.answers,lang:r.lang,plan:r.plan,intent:r.intent,consent:true,currentStep:r.currentStep,completedSteps:r.completedSteps,websiteUrl:r.websiteUrl},a,409);
   if(d.currentStep!==r.currentStep||JSON.stringify(d.completedSteps)!==JSON.stringify(r.completedSteps))fail(409,'invalid_progress');
   return {found:true,version:r.version,...context,currentStep:d.currentStep,completedSteps:d.completedSteps,websiteUrl:d.websiteUrl,answers:d.answers,lang:d.commercial.lang};
  },
  async recoverStrategyReview(token,sourceVersion){
   const {h}=await scope(token,'recover');
   const r=accepted(await call('growth_admission_strategy_review',{p_session_hash:h,p_action:'recover',p_source_version:sourceVersion,p_expected_revision:null,p_payload:null}));
   if(r.found===false&&r.revision===0)return {found:false,revision:0};
   if(r.found!==true||!Number.isSafeInteger(r.revision)||r.revision<1||!/^[0-9a-f]{64}$/.test(r.digest??'')||!r.context||typeof r.direction!=='string')unavailable();
   return {found:true,revision:r.revision,digest:r.digest,context:r.context,direction:r.direction};
  },
  async saveStrategyReview(token,sourceVersion,revision,payload){
   if(!Number.isSafeInteger(sourceVersion)||sourceVersion<1||!Number.isSafeInteger(revision)||revision<0||revision>=2147483646)fail(400,'invalid_version');
   const {h}=await scope(token,'save');
   const r=accepted(await call('growth_admission_strategy_review',{p_session_hash:h,p_action:'review',p_source_version:sourceVersion,p_expected_revision:revision,p_payload:payload}));
   if(r.saved!==true||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision<revision||r.revision>revision+1)unavailable();
   return {saved:true,revision:r.revision};
  },
  async revoke(token){const r=await action(hash(token),'revoke');if(['revoked','unauthorized'].includes(r?.status))return {revoked:true};unavailable();}
 };
}
