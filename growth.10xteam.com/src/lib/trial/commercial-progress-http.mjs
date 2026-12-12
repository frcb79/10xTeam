import {buildHybridBootstrapPayload} from './hybrid-preview/partial-preview.mjs';
// Disabled by default. An explicit, reviewed LAB project and recipient list are prerequisites.
export function progressLabEnabled(env){
 if(env.VERCEL!=='1'||env.VERCEL_ENV!=='preview'||env.GROWTH_ADMISSION_LAB_ENABLED!=='true'||env.GROWTH_ADMISSION_LAB_INGRESS_CERTIFIED!=='true')return false;
 if(!env.GROWTH_ADMISSION_LAB_SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_URL!==env.GROWTH_ADMISSION_LAB_SUPABASE_URL||!env.GROWTH_ADMISSION_LAB_EMAILS?.trim())return false;
 try{const u=new URL(env.NEXT_PUBLIC_SUPABASE_URL);return u.protocol==='https:'&&/^[a-z0-9]{20}\.supabase\.co$/.test(u.hostname)&&u.hostname!=='rasnxpsmzmdyradclxtb.supabase.co'&&!u.username&&!u.password&&!u.port&&u.pathname==='/'&&!u.search&&!u.hash;}catch{return false;}
}
export const SESSION_COOKIE='growth_admission_v2';
export const CHALLENGE_COOKIE='growth_admission_challenge_v2';
const attrs='; Path=/; HttpOnly; Secure; SameSite=Lax';
const cookie=(name,value,maxAge)=>name+'='+value+attrs+'; Max-Age='+maxAge;
const reply=(body,status=200,cookies=[])=>{const h=new Headers({'Cache-Control':'private, no-store','Vary':'Cookie'});for(const c of cookies)h.append('Set-Cookie',c);return Response.json(body,{status,headers:h});};
const errors={400:['invalid_fields','invalid_code','invalid_progress','invalid_version'],401:['registration_required','verification_required','verification_failed'],403:['email_mismatch','lab_recipient_denied'],409:['session_conflict','context_mismatch','invalid_progress','email_mismatch','admission_unavailable'],429:['too_many_requests']};
async function bounded(request,max){
 const reader=request.body?.getReader();if(!reader)return null;
 let size=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();return false;}chunks.push(value);}}finally{reader.releaseLock();}
 try{const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));return data&&typeof data==='object'&&!Array.isArray(data)?data:null;}catch{return null;}
}
export function createAdmissionHandler({enabled,readCookie,service,kind,includeHybridBootstrap=()=>false}){
 return async request=>{
  if(!enabled())return reply({error:'admission_disabled'},409);
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'origin_denied'},403);
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply({error:'json_required'},415);
  try{
   const input=await bounded(request,kind==='progress'?65536:8192);if(input===false)return reply({error:'too_large'},413);if(!input)return reply({error:'invalid_body'},400);
   const keys=Object.keys(input);
   if(kind==='otp'){
    // On the certified Vercel ingress this header is overwritten by Vercel. Reject lists and missing values in the budget adapter.
    const ip=request.headers.get('x-forwarded-for');
    if(input.action==='request'&&keys.length===2&&Object.hasOwn(input,'registration')){
     const r=await service().otp.request(input.registration,ip);
     return reply({accepted:true,expiresIn:r.expiresIn},200,[cookie(CHALLENGE_COOKIE,r.challenge,600)]);
    }
    if(input.action==='verify'&&keys.length===2&&Object.hasOwn(input,'code')){
     const r=await service().otp.verify(await readCookie(CHALLENGE_COOKIE),input.code,ip);
     return reply({verified:true,lang:r.lang},200,[cookie(SESSION_COOKIE,r.sessionToken,28800),cookie(CHALLENGE_COOKIE,'',0)]);
    }
   }else if(kind==='progress'){
    const token=await readCookie(SESSION_COOKIE);if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return reply({error:'registration_required'},401);
    const hybridOn=typeof includeHybridBootstrap==='function'&&includeHybridBootstrap()===true;
    if(input.action==='recover'&&keys.length===1){
     const draft=service().draft;
     if(hybridOn&&typeof draft.recoverProgressWithHybrid==='function'){
      const {progress,hybrid}=await draft.recoverProgressWithHybrid(token);
      return reply({...progress,hybridBootstrap:buildHybridBootstrapPayload(progress,hybrid)});
     }
     return reply(await draft.recoverProgress(token));
    }
    if(input.action==='save'&&keys.length===3&&keys.every(k=>['action','version','progress'].includes(k))){
     const draft=service().draft;
     if(hybridOn&&typeof draft.saveProgressWithHybrid==='function'){
      const {saved,progress,hybrid}=await draft.saveProgressWithHybrid(token,input.version,input.progress);
      return reply({...saved,hybridBootstrap:buildHybridBootstrapPayload(progress,hybrid)});
     }
     return reply(await draft.saveProgress(token,input.version,input.progress));
    }
    if(input.action==='revoke'&&keys.length===1)return reply(await service().draft.revoke(token),200,[cookie(SESSION_COOKIE,'',0)]);
   }
   return reply({error:'invalid_body'},400);
  }catch(e){if(errors[e?.status]?.includes(e?.message))return reply({error:e.message},e.status);return reply({error:'admission_unavailable'},503);}
 };
}
