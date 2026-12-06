import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {fail,unavailable,hex,uuid,normalize} from './commercial-admission-budget.mjs';
import {newAdmissionSecrets} from './commercial-admission-draft.mjs';
const aad=Buffer.from('10xteam/growth-admission/challenge/v1'),ttl=600000;
function text(v,max,min=0){if(typeof v!=='string'||v.trim().length<min||v.length>max||/[\x00-\x1f\x7f]/.test(v))fail(400,'invalid_fields');return v.trim();}
function context(input,consentVersion){
 if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'invalid_fields');
 const email=normalize(input.email),lang=input.lang;
 if(email.length>200||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\x00-\x1f\x7f]/.test(email)||!['es','en'].includes(lang))fail(400,'invalid_fields');
 if(input.mode==='recover'){if(Object.keys(input).some(k=>!['mode','email','lang'].includes(k)))fail(400,'invalid_fields');return {email,lang,mode:'recover'};}
 if(input.mode!=='register'||Object.keys(input).some(k=>!['mode','email','lang','name','phone','company','plan','intent','consent'].includes(k))||input.consent!==true||!['growth','scale',''].includes(input.plan)||!['growth','scale','multi','solo','neutral'].includes(input.intent))fail(400,'invalid_fields');
 return {email,lang,mode:'register',name:text(input.name,160,2),company:text(input.company,200,2),phone:text(input.phone??'',40),plan:input.plan,intent:input.intent,consentVersion};
}
export function createCommercialOtp({key,consentVersion,reserve,auth,rpc,allowedEmails,now=Date.now}){
 if(!hex.test(key??'')||typeof consentVersion!=='string'||consentVersion.length<1||consentVersion.length>100||!Array.isArray(allowedEmails)||!allowedEmails.length)unavailable();
 const secret=Buffer.from(key,'hex');
 function allowed(email){if(!allowedEmails.includes(email))fail(403,'lab_recipient_denied');}
 function seal(c){const iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',secret,iv);enc.setAAD(aad);const data=Buffer.concat([enc.update(JSON.stringify({...c,expires:now()+ttl}),'utf8'),enc.final()]);return Buffer.concat([iv,enc.getAuthTag(),data]).toString('base64url');}
 function open(challenge){try{if(typeof challenge!=='string'||challenge.length>3600||!/^[A-Za-z0-9_-]+$/.test(challenge))throw Error();const raw=Buffer.from(challenge,'base64url');if(raw.length<29||raw.toString('base64url')!==challenge)throw Error();const dec=createDecipheriv('aes-256-gcm',secret,raw.subarray(0,12));dec.setAAD(aad);dec.setAuthTag(raw.subarray(12,28));const c=JSON.parse(Buffer.concat([dec.update(raw.subarray(28)),dec.final()]).toString('utf8'));const t=now();if(!Number.isSafeInteger(c.expires)||c.expires<=t||c.expires>t+ttl||!['register','recover'].includes(c.mode)||c.mode==='register'&&c.consentVersion!==consentVersion)throw Error();return c;}catch{fail(401,'verification_required');}}
 return {
  async request(input,ip){const c=context(input,consentVersion);allowed(c.email);const challenge=seal(c);if(challenge.length>3600)fail(400,'invalid_fields');await reserve('registration',{trustedIp:ip,email:c.email});try{await auth.request({email:c.email,shouldCreateUser:c.mode==='register'});}catch{unavailable();}return {accepted:true,challenge,expiresIn:600};},
  async verify(challenge,code,ip){const c=open(challenge);allowed(c.email);if(typeof code!=='string'||!/^\d{6}$/.test(code))fail(400,'invalid_code');await reserve('verify',{trustedIp:ip,email:c.email});
   let proof;try{proof=await auth.verify({email:c.email,token:code});}catch{unavailable();}
   if(!proof||!uuid.test(proof.id??'')||normalize(proof.email)!==c.email||!Number.isFinite(Date.parse(proof.emailConfirmedAt)))fail(401,'verification_failed');
   const {token,sessionHash,draftHash}=newAdmissionSecrets();
   let r;try{r=c.mode==='register'?await rpc('growth_bind_verified_admission',{p_user:proof.id,p_email:c.email,p_name:c.name,p_phone:c.phone,p_plan:c.plan,p_intent:c.intent,p_consent_version:c.consentVersion,p_session_hash:sessionHash,p_draft_hash:draftHash,p_company:c.company}):await rpc('growth_resume_verified_admission',{p_user:proof.id,p_email:c.email,p_session_hash:sessionHash});}catch{unavailable();}
   if(r?.error||!r?.data)unavailable();if(r.data.admitted!==true)fail(409,'admission_unavailable');return {verified:true,sessionToken:token,lang:c.lang,mode:c.mode};
  }
 };
}
