import {createHash,randomBytes} from 'node:crypto';
import {fail,unavailable,normalize,uuid,hex} from './commercial-admission-budget.mjs';
import {verifiedRegistration} from './registration-profile.mjs';
import {validateCommercialProgress} from './commercial-draft-core.mjs';
import {buildHybridScopeId,buildScopedFieldDigests,reconcileHybridContext} from './hybrid-preview/hybrid-context.mjs';
import {deriveStableBusinessScopeHash} from './ai-pilot-lab/enrichment-job-store.mjs';
const pattern=/^[A-Za-z0-9_-]{43}$/;
const digest=(kind,token)=>createHash('sha256').update('10xteam/admission/v2/'+kind+'\0'+token).digest('hex');
export function newAdmissionSecrets(){const token=randomBytes(32).toString('base64url');return {token,sessionHash:digest('session',token),draftHash:digest('draft',randomBytes(32).toString('base64url'))};}
export function hashAdmissionSessionToken(token){if(typeof token!=='string'||!pattern.test(token))fail(401,'registration_required');return digest('session',token);}
/**
 * @param {{ rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: any; error: any }>; reserve: any; hybridContextKey?: string; enablePreparationPriorities?: boolean }} opts
 */
export function createAdmissionDraft({rpc,reserve,hybridContextKey='',enablePreparationPriorities}){
 const hasHybridKey=typeof hybridContextKey==='string'&&hex.test(hybridContextKey);
 const hasPrioritiesPersistence=enablePreparationPriorities===undefined?hasHybridKey:enablePreparationPriorities===true;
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
 function parseRecoveredProgress(r,a){
  if(r.emailVerified!==true||r.plan!==a.plan||r.intent!==a.intent)unavailable();
  let registration;try{registration=verifiedRegistration(r);}catch{unavailable();}
  const context={plan:a.plan,intent:a.intent,email:a.email,emailVerified:true,registration};
  if(r.found===false&&r.version===0)return {found:false,version:0,...context};
  if(r.found!==true||!Number.isSafeInteger(r.version)||r.version<1)unavailable();
  const d=checked({answers:r.answers,lang:r.lang,plan:r.plan,intent:r.intent,consent:true,currentStep:r.currentStep,completedSteps:r.completedSteps,websiteUrl:r.websiteUrl},a,409);
  if(d.currentStep!==r.currentStep||JSON.stringify(d.completedSteps)!==JSON.stringify(r.completedSteps))fail(409,'invalid_progress');
  return {found:true,version:r.version,...context,currentStep:d.currentStep,completedSteps:d.completedSteps,websiteUrl:d.websiteUrl,answers:d.answers,lang:d.commercial.lang};
 }
 async function recoverHybridStored(h,version){
  const r=accepted(await call('growth_admission_hybrid_context',{p_session_hash:h,p_action:'recover',p_source_version:version,p_expected_revision:null,p_payload:null}));
  if(r.found===false&&r.revision===0)return {found:false,revision:0};
  if(r.found!==true||!Number.isSafeInteger(r.revision)||r.revision<1||!r.confirmedHashes||typeof r.confirmedHashes!=='object'||Array.isArray(r.confirmedHashes)||!r.optionalAnswers||typeof r.optionalAnswers!=='object'||Array.isArray(r.optionalAnswers))unavailable();
  return {found:true,sourceVersion:r.sourceVersion,revision:r.revision,confirmedHashes:r.confirmedHashes,optionalAnswers:r.optionalAnswers};
 }
 function parsePreparationPriorities(r){
  if(r.found===false&&r.priorityRevision===0)return {found:false,priorityRevision:0,executionAllowed:false,ghlProvisioned:false};
  if(r.found!==true||!Number.isSafeInteger(r.priorityRevision)||r.priorityRevision<1||!Array.isArray(r.selectedKeys)||!Array.isArray(r.deferredModules)||!Array.isArray(r.capabilityIds)||typeof r.requestedPlan!=='string'||r.executionAllowed!==false||r.ghlProvisioned!==false)unavailable();
  return {found:true,sourceVersion:r.sourceVersion,contextRevision:r.contextRevision,priorityRevision:r.priorityRevision,selectedKeys:r.selectedKeys,deferredModules:r.deferredModules,capabilityIds:r.capabilityIds,requestedPlan:r.requestedPlan,stale:r.stale===true,executionAllowed:false,ghlProvisioned:false};
 }
 async function tryRecoverPreparationPriorities(h,version,contextRevision){
  if(!hasPrioritiesPersistence)return null;
  try{
   const raw=await rpc('growth_admission_preparation_priorities',{p_session_hash:h,p_action:'recover',p_source_version:version,p_context_revision:contextRevision,p_expected_priority_revision:null,p_payload:null});
   if(!raw||raw.error||!Object.hasOwn(raw,'data')||raw.data?.status!=='ok')return null;
   return parsePreparationPriorities(raw.data);
  }catch{
   return null;
  }
 }
 function buildHybridHandle(a,version,stored,preparationPriorities=null){
  const ppMeta=preparationPriorities?{prioritiesPersistenceAvailable:true,preparationPriorities}:{};
  if(!hasHybridKey)return {enabled:false,...ppMeta};
  const scopeId=buildHybridScopeId(a);
  return {
   enabled:true,
   stored,
   ...ppMeta,
   reconcile:(fields)=>stored?.found===true?reconcileHybridContext(stored,fields,version,{key:hybridContextKey,scopeId}):null
  };
 }
 return {
  hybridPersistenceEnabled:hasHybridKey,
  preparationPrioritiesEnabled:hasPrioritiesPersistence,
  async saveProgress(token,version,input){
   if(!Number.isSafeInteger(version)||version<0||version>=2147483647)fail(400,'invalid_version');
   const {a,h}=await scope(token,'save'),d=checked(input,a,400);
   // Never acknowledge a snapshot that the validator silently pruned.
   if(d.currentStep!==input.currentStep||JSON.stringify(d.completedSteps)!==JSON.stringify(input.completedSteps))fail(400,'invalid_progress');
   const r=accepted(await action(h,'save_progress',version,d));if(r.saved!==true||r.version!==version+1)unavailable();return {saved:true,version:r.version};
  },
  async saveProgressWithHybrid(token,version,input){
   if(!Number.isSafeInteger(version)||version<0||version>=2147483647)fail(400,'invalid_version');
   const {a,h}=await scope(token,'save'),d=checked(input,a,400);
   if(d.currentStep!==input.currentStep||JSON.stringify(d.completedSteps)!==JSON.stringify(input.completedSteps))fail(400,'invalid_progress');
   const r=accepted(await action(h,'save_progress',version,d));if(r.saved!==true||r.version!==version+1)unavailable();
   const saved={saved:true,version:r.version};
   const progress={found:true,version:r.version,plan:a.plan,intent:a.intent,email:a.email,emailVerified:true,currentStep:d.currentStep,completedSteps:d.completedSteps,websiteUrl:d.websiteUrl,answers:d.answers,lang:d.commercial.lang};
   if(!hasHybridKey){
    const pp=await tryRecoverPreparationPriorities(h,r.version,0);
    return {saved,progress,hybrid:buildHybridHandle(a,r.version,null,pp)};
   }
   try{
    const stored=await recoverHybridStored(h,r.version);
    const pp=await tryRecoverPreparationPriorities(h,r.version,stored?.revision??0);
    return {saved,progress,hybrid:buildHybridHandle(a,r.version,stored,pp)};
   }catch{
    // Draft write already committed at r.version: never report rollback or force blind retry.
    return {saved,progress,hybrid:{enabled:true,recoveryDegraded:true}};
   }
  },
  async recoverProgress(token){
   const {a,h}=await scope(token,'recover'),r=accepted(await action(h,'recover_progress'));
   return parseRecoveredProgress(r,a);
  },
  async recoverProgressWithHybrid(token){
   const {a,h}=await scope(token,'recover'),r=accepted(await action(h,'recover_progress'));
   const progress=parseRecoveredProgress(r,a);
   if(!hasHybridKey){
    const pp=await tryRecoverPreparationPriorities(h,progress.version,0);
    return {progress,hybrid:buildHybridHandle(a,progress.version,null,pp)};
   }
   try{
    const stored=await recoverHybridStored(h,progress.version);
    const pp=await tryRecoverPreparationPriorities(h,progress.version,stored?.revision??0);
    return {progress,hybrid:buildHybridHandle(a,progress.version,stored,pp)};
   }catch{
    return {progress,hybrid:{enabled:true,recoveryDegraded:true}};
   }
  },
  async saveHybridContext(token,sourceVersion,revision,{confirmed,optionalAnswers,extractFields}){
   if(!hasHybridKey)fail(501,'persistence_not_enabled');
   if(!Number.isSafeInteger(sourceVersion)||sourceVersion<0||sourceVersion>=2147483647||!Number.isSafeInteger(revision)||revision<0||revision>=2147483646)fail(400,'invalid_answers');
   if(!Array.isArray(confirmed)||typeof extractFields!=='function')fail(400,'invalid_confirmation');
   const {a,h}=await scope(token,'save');
   const rDraft=accepted(await action(h,'recover_progress'));
   const progress=parseRecoveredProgress(rDraft,a);
   if(progress.version!==sourceVersion)fail(409,'session_conflict');
   const fields=extractFields(progress);
   if(confirmed.length>fields.length||new Set(confirmed).size!==confirmed.length||confirmed.some(id=>!fields.some(f=>f.id===id)))fail(400,'invalid_confirmation');
   const scopeId=buildHybridScopeId(a);
   const allDigests=buildScopedFieldDigests(fields,{key:hybridContextKey,scopeId});
   const confirmedHashes=Object.fromEntries(confirmed.map(id=>[id,allDigests[id]]));
   const r=accepted(await call('growth_admission_hybrid_context',{p_session_hash:h,p_action:'save',p_source_version:progress.version,p_expected_revision:revision,p_payload:{confirmedHashes,optionalAnswers}}));
   if(r.saved!==true||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision<revision||r.revision>revision+1)unavailable();
   return {saved:true,sourceVersion:progress.version,revision:r.revision,progress};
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
  async recoverPreparationPriorities(token,sourceVersion,contextRevision=0){
   if(!hasPrioritiesPersistence)fail(501,'persistence_not_enabled');
   if(!Number.isSafeInteger(sourceVersion)||sourceVersion<0||sourceVersion>=2147483647||!Number.isSafeInteger(contextRevision)||contextRevision<0||contextRevision>=2147483647)fail(400,'invalid_version');
   const {h}=await scope(token,'recover');
   const r=accepted(await call('growth_admission_preparation_priorities',{p_session_hash:h,p_action:'recover',p_source_version:sourceVersion,p_context_revision:contextRevision,p_expected_priority_revision:null,p_payload:null}));
   return parsePreparationPriorities(r);
  },
  async savePreparationPriorities(token,sourceVersion,contextRevision,expectedPriorityRevision,payload){
   if(!hasPrioritiesPersistence)fail(501,'persistence_not_enabled');
   if(!Number.isSafeInteger(sourceVersion)||sourceVersion<0||sourceVersion>=2147483647||!Number.isSafeInteger(contextRevision)||contextRevision<0||contextRevision>=2147483647||!Number.isSafeInteger(expectedPriorityRevision)||expectedPriorityRevision<0||expectedPriorityRevision>=2147483646)fail(400,'invalid_version');
   const {h}=await scope(token,'save');
   const r=accepted(await call('growth_admission_preparation_priorities',{p_session_hash:h,p_action:'save',p_source_version:sourceVersion,p_context_revision:contextRevision,p_expected_priority_revision:expectedPriorityRevision,p_payload:payload}));
   if(r.saved!==true||r.executionAllowed!==false||r.ghlProvisioned!==false||!Number.isSafeInteger(r.priorityRevision)||r.priorityRevision<1||r.priorityRevision<expectedPriorityRevision||r.priorityRevision>expectedPriorityRevision+1)unavailable();
   return {saved:true,sourceVersion,contextRevision,priorityRevision:r.priorityRevision,executionAllowed:false,ghlProvisioned:false};
  },
  async revoke(token){const r=await action(hash(token),'revoke');if(['revoked','unauthorized'].includes(r?.status))return {revoked:true};unavailable();},
  // Server-only stable business scope derived strictly from immutable admission lead_id (survives OTP token rotation; never returned to browser).
  // Also exposes server-only sessionHash for transactional DB revision verification in SQL 07 (never returned to browser).
  async resolveBusinessScope(token){
   const h=hash(token),a=await call('growth_resolve_admission',{p_session_hash:h});
   if(a===null)fail(401,'registration_required');
   if(!a||!uuid.test(a.leadId??''))unavailable();
   return {businessScopeHash:deriveStableBusinessScopeHash(a.leadId),sessionHash:h};
  },
  // Internal server-only post-AI revision fencing read for an ALREADY-budgeted `enrichment_run` request:
  // validates active non-revoked session and reads live (sourceVersion, contextRevision) without double-charging
  // SQL 01's `recover` rate-limit bucket inside the same single HTTP request.
  async readCurrentRevision(token){
   const h=hash(token),a=await call('growth_resolve_admission',{p_session_hash:h});
   if(a===null)fail(401,'registration_required');
   if(!a||!uuid.test(a.leadId??'')||!normalize(a.email)||!['growth','scale',''].includes(a.plan)||!['growth','scale','multi','solo','neutral'].includes(a.intent))unavailable();
   const r=accepted(await action(h,'recover_progress'));
   const progress=parseRecoveredProgress(r,a);
   if(!hasHybridKey)return {sourceVersion:progress.version,contextRevision:0};
   const stored=await recoverHybridStored(h,progress.version);
   return {sourceVersion:progress.version,contextRevision:stored?.revision??0};
  }
 };
}
