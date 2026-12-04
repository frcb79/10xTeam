// Server-side contract only. No route imports this module yet. The admission
// resolver must validate mailbox ownership and a revocable session server-side.
import { createHash } from 'node:crypto';
import { validateCommercialDraft, canEditCommercialSession } from './commercial-draft-core.mjs';
export class RecoveryError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
const fail=(status,code)=>{throw new RecoveryError(status,code);};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const normalized=s=>typeof s==='string'?s.trim().toLowerCase():'';
const hash=(namespace,token)=>createHash('sha256').update('10xteam/commercial-'+namespace+'/v2\0').update(token).digest('hex');
const unavailable=()=>fail(503,'storage_unavailable');

export function createRecoveryService({resolveAdmission, repository, consumeBudget, now=Date.now}) {
  // All dependencies are trusted server implementations, never request fields.
  async function admission(token, operation) {
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))fail(401,'registration_required');
    let a;
    try {a=await resolveAdmission(token);} catch {unavailable();}
    const time=now();
    if(!a||a.emailVerified!==true||a.revoked!==false||typeof a.draftKey!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(a.draftKey)||!uuid.test(a.leadId??'')||!normalized(a.email)||!Number.isSafeInteger(a.expiresAt)||a.expiresAt<=time||!Number.isSafeInteger(a.verifiedAt)||a.verifiedAt>time||a.verifiedAt<0||!['growth','scale',''].includes(a.plan)||!['growth','scale','multi','solo','neutral'].includes(a.intent))fail(401,'registration_required');
    // Must be a persistent, atomic shared limiter. Missing/unavailable -> deny.
    let allowed;
    try {allowed=await consumeBudget({leadId:a.leadId,sessionHash:hash('session',token),operation});} catch {unavailable();}
    if(allowed!==true)fail(429,'too_many_requests');
    return {a,guestHash:hash('draft',a.draftKey)};
  }
  async function read(guestHash) {
    try{return await repository.findGuest(guestHash);}catch{unavailable();}
  }
  function validRow(row,a,guestHash) {
    return Number.isSafeInteger(row?.version)&&row.version>0&&canEditCommercialSession(row,guestHash,row.version)&&row.draft?.commercial?.leadId===a.leadId&&row.draft?.commercial?.emailVerified===true&&normalized(row.draft?.answers?.step6?.ownerEmail)===normalized(a.email)&&row.draft.commercial.requestedPlan===a.plan&&row.draft.commercial.intent===a.intent;
  }
  function view(row) {
    // No database id, owner, hash, lead ID, or provisioning data in response.
    const {answers,commercial}=row.draft;
    let safe;
    try {safe=validateCommercialDraft({answers,lang:commercial.lang,plan:commercial.requestedPlan,intent:commercial.intent,consent:commercial.consent});} catch {fail(409,'session_conflict');}
    return {version:row.version,answers:safe.answers,lang:safe.commercial.lang,plan:safe.commercial.requestedPlan,intent:safe.commercial.intent,emailVerified:true};
  }
  function inputDraft(input,a){
    let draft;
    try{if(Buffer.byteLength(JSON.stringify(input)??'')>64000)throw Error();draft=validateCommercialDraft(input);}catch{fail(400,'invalid_draft');}
    if(normalized(draft.answers.step6.ownerEmail)!==normalized(a.email))fail(403,'email_mismatch');
    if(draft.commercial.requestedPlan!==a.plan||draft.commercial.intent!==a.intent)fail(409,'context_mismatch');
    draft.answers.step6.ownerEmail=normalized(a.email);
    return {...draft,commercial:{...draft.commercial,leadId:a.leadId,emailVerified:true,verifiedAt:a.verifiedAt}};
  }
  return {
    async recover(token){
      const {a,guestHash}=await admission(token,'recover');
      const row=await read(guestHash);
      if(!row)return {found:false,version:0};
      if(!validRow(row,a,guestHash))fail(409,'session_conflict');
      return {found:true,...view(row)};
    },
    async save(token,expectedVersion,input){
      if(!Number.isSafeInteger(expectedVersion)||expectedVersion<0)fail(400,'invalid_version');
      const {a,guestHash}=await admission(token,'save');
      const draft=inputDraft(input,a);
      const row=await read(guestHash);
      if(!row){
        if(expectedVersion!==0)fail(409,'session_conflict');
        let created;
        try{created=await repository.insertGuest({guestHash,draft});}catch{unavailable();}
        if(created?.conflict)fail(409,'session_conflict');
        if(created?.version!==1)unavailable();
        return {saved:true,version:1};
      }
      if(!validRow(row,a,guestHash)||row.version!==expectedVersion)fail(409,'session_conflict');
      let updated;
      // Repository must implement compare-and-swap and event in one transaction.
      try{updated=await repository.compareAndSwap({id:row.id,version:expectedVersion,draft});}catch{unavailable();}
      if(updated?.conflict)fail(409,'session_conflict');
      if(updated?.version!==expectedVersion+1)unavailable();
      return {saved:true,version:updated.version};
    }
  };
}
