// Real local Supabase Auth + SMTP capture + PostgREST + PostgreSQL, through shared HTTP handler.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {createClient} from '@supabase/supabase-js';
import {createAdmissionAuth} from '../src/lib/trial/commercial-admission-auth.mjs';
import {createCommercialOtp} from '../src/lib/trial/commercial-admission-otp.mjs';
import {createAdmissionDraft} from '../src/lib/trial/commercial-admission-draft.mjs';
import {createAdmissionBudget} from '../src/lib/trial/commercial-admission-budget.mjs';
import {createAdmissionHandler,SESSION_COOKIE,CHALLENGE_COOKIE,progressLabEnabled} from '../src/lib/trial/commercial-progress-http.mjs';

const {QA_API_URL:url,QA_DB_URL:dbUrl,QA_ANON_KEY:anon,QA_SERVICE_ROLE_KEY:serviceKey,QA_MAIL_URL:mail}=process.env;
assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(url,'http://127.0.0.1:54321');assert.equal(mail,'http://127.0.0.1:54324');
const dbAddress=new URL(dbUrl);assert.equal(dbAddress.hostname,'127.0.0.1');assert.equal(dbAddress.port,'54322');assert.equal(dbAddress.pathname,'/postgres');
assert.ok(anon&&serviceKey);
const options={auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}};
const fresh=()=>createClient(url,anon,options), db=createClient(url,serviceKey,options);
const rpc=async(name,args)=>{const {data,error}=await db.rpc(name,args);if(error)console.error('local RPC error',name,error.code,error.message);return {data,error};};
// A NOTIFY requests an asynchronous PostgREST schema-cache refresh. Poll only
// this read-only lookup for the expected cache-miss code before any test writes.
// Never retry an actual admission operation or swallow permission/RPC errors.
for(let attempt=0;;attempt++){
 const {data,error}=await db.rpc('growth_resolve_admission',{p_session_hash:'0'.repeat(64)});
 if(!error){assert.equal(data,null,'disposable database must have no matching session');break;}
 if(error.code!=='PGRST202'||attempt>=59)throw Error('Local schema readiness failed: '+error.code);
 await delay(500);
}
console.log('PASS local PostgREST schema ready before admission requests');
const reserve=createAdmissionBudget({rpc,key:randomBytes(32).toString('hex')});
const email='growth-qa@example.invalid',missing='missing-qa@example.invalid',direct='direct-qa@example.invalid',expired='expired-qa@example.invalid';
let now=Date.now();
const otp=createCommercialOtp({key:randomBytes(32).toString('hex'),consentVersion:'qa-local-v1',allowedEmails:[email,missing,expired],now:()=>now,reserve,rpc,auth:createAdmissionAuth({client:fresh})});
const draft=createAdmissionDraft({rpc,reserve}),origin='https://local-growth.example.invalid';
const jar=new Map();
const handler=kind=>createAdmissionHandler({kind,enabled:()=>true,readCookie:async name=>jar.get(name),service:()=>({otp,draft})});
const send=async(kind,body,expected,ip='192.0.2.10')=>{
 const r=await handler(kind)(new Request(origin+'/api/'+kind,{method:'POST',headers:{origin,'content-type':'application/json','x-forwarded-for':ip},body:JSON.stringify(body)}));
 const data=await r.json();
 assert.equal(r.status,expected,kind+' '+body.action+' '+JSON.stringify(data));
 for(const c of r.headers.getSetCookie()){
  assert.match(c,/HttpOnly; Secure; SameSite=Lax/);
  const [name,value]=c.split(';')[0].split('=');
  if(c.includes('Max-Age=0'))jar.delete(name);else jar.set(name,value);
 }
 return data;
};
const count=(sql)=>Number(execFileSync('psql',[dbUrl,'-X','-qAt','-v','ON_ERROR_STOP=1','-c',sql],{encoding:'utf8'}).trim());
const list=async()=>{const r=await fetch(mail+'/api/v1/messages');assert.equal(r.status,200);return (await r.json()).messages??[];};
const seen=new Set();
async function capture(recipient){
 for(let i=0;i<40;i++){
  const m=(await list()).find(x=>!seen.has(x.ID)&&x.To?.some(y=>y.Address.toLowerCase()===recipient));
  if(m){seen.add(m.ID);const r=await fetch(mail+'/api/v1/message/'+encodeURIComponent(m.ID));assert.equal(r.status,200);
   const d=await r.json(),match=(d.Text??'').match(/Growth QA code:\s*(\d{6})\b/)||(d.HTML??'').match(/Growth QA code:\s*(\d{6})\b/);
   assert.ok(match,'OTP template missing six-digit token');return match[1];}
  await delay(500);
 }
 throw Error('Local mail capture timed out');
}
const register=(address)=>({mode:'register',email:address,lang:'en',name:'Fixture User',company:'Fixture Company',phone:'5555555555',plan:'growth',intent:'growth',consent:true});
assert.equal(progressLabEnabled({VERCEL:'1',VERCEL_ENV:'preview',GROWTH_ADMISSION_LAB_ENABLED:'true',GROWTH_ADMISSION_LAB_INGRESS_CERTIFIED:'true',NEXT_PUBLIC_SUPABASE_URL:url,GROWTH_ADMISSION_LAB_SUPABASE_URL:url,GROWTH_ADMISSION_LAB_EMAILS:email}),false,'do not weaken real ingress gate');
await send('progress',{action:'recover'},401);
await send('otp',{action:'request',registration:register('not-allowed@example.invalid')},403);
const first=await send('otp',{action:'request',registration:register(email)},200);
assert.deepEqual(first,{accepted:true,expiresIn:600});
const challenge=jar.get(CHALLENGE_COOKIE);
assert.ok(challenge);assert.equal(count("select count(*) from growth_admission_private.binding"),0);
const code=await capture(email);
await send('otp',{action:'verify',code:code==='000000'?'000001':'000000'},401);
assert.equal(count("select count(*) from growth_admission_private.binding"),0);
jar.set(CHALLENGE_COOKIE,(challenge[0]==='A'?'B':'A')+challenge.slice(1));
await send('otp',{action:'verify',code},401);jar.set(CHALLENGE_COOKIE,challenge);
assert.deepEqual(await send('otp',{action:'verify',code},200),{verified:true,lang:'en'});
const old=jar.get(SESSION_COOKIE);assert.match(old,/^[A-Za-z0-9_-]{43}$/);
assert.equal(count("select count(*) from growth_admission_private.binding"),1);
assert.equal(count("select count(*) from auth.users where email='growth-qa@example.invalid' and email_confirmed_at is not null"),1);
// Replay the actual provider code with the original signed challenge; no second session or binding.
jar.set(CHALLENGE_COOKIE,challenge);await send('otp',{action:'verify',code},401);jar.delete(CHALLENGE_COOKIE);assert.equal(jar.get(SESSION_COOKIE),old);
console.log('PASS real OTP delivered locally, incorrect code, tampered challenge, confirmed identity and single-use provider code');
const empty=await send('progress',{action:'recover'},200);assert.equal(empty.found,false);assert.deepEqual(empty.registration,{name:'Fixture User',company:'Fixture Company',phone:'5555555555'});
const sample=JSON.parse(readFileSync(new URL('../../qa/growth-commercial-20261204/tests/sample.json',import.meta.url),'utf8'));
const answers=structuredClone(sample.answers);answers.step6.ownerEmail=email;answers.step6.clientValue='7500';answers.step2.ticketCurrency='MXN';answers.step3_b2c=null;
const progress={answers,currentStep:6,completedSteps:[1,2,3,4,5,6],websiteUrl:null,plan:'growth',intent:'growth',lang:'en',consent:true};
assert.deepEqual(await send('progress',{action:'save',version:0,progress},200),{saved:true,version:1});
await send('progress',{action:'save',version:0,progress},409);
const recovered=await send('progress',{action:'recover'},200);assert.equal(recovered.version,1);assert.deepEqual(recovered.registration,empty.registration);assert.deepEqual(recovered.completedSteps,[1,2,3,4,5,6]);assert.equal(recovered.answers.step6.ownerEmail,email);
console.log('PASS verified session writes and recovers through actual PostgREST/RPC, stale save rejected');
// Unknown recovery is uniform and cannot create an account or email.
const unknown=await send('otp',{action:'request',registration:{mode:'recover',email:missing,lang:'en'}},200);
assert.deepEqual(unknown,first);assert.equal(count("select count(*) from auth.users where email='missing-qa@example.invalid'"),0);
assert.ok(!(await list()).some(m=>m.To?.some(x=>x.Address===missing)));
console.log('PASS unknown recovery does not create account or send mail');
// Separate user: challenge expiration (app clock), not provider OTP TTL.
await send('otp',{action:'request',registration:register(expired)},200);const expiredCode=await capture(expired);
now+=600001;await send('otp',{action:'verify',code:expiredCode},401);now=Date.now();
assert.equal(count("select count(*) from growth_admission_private.binding"),1);
console.log('PASS expired application challenge rejected');
// Public provider sign-up is distinct from admission; its JWT cannot call private admission RPC.
const bypass=fresh(),{error:directError}=await bypass.auth.signInWithOtp({email:direct,options:{shouldCreateUser:true}});assert.equal(directError,null);
const directCode=await capture(direct);const proof=await bypass.auth.verifyOtp({email:direct,token:directCode,type:'email'});assert.equal(proof.error,null);assert.ok(proof.data.session);
for(const c of [fresh(),bypass]){
 const {error}=await c.rpc('growth_resolve_admission',{p_session_hash:'a'.repeat(64)});assert.ok(error,'RPC exposed to client');
}
assert.equal(count("select count(*) from growth_admission_private.binding"),1);
console.log('PASS anonymous/authenticated clients denied privileged RPC; direct Auth account is not admission');
// Wait for actual resend window, rather than weakening the application budget.
await delay((61-Math.floor(Date.now()/1000)%60)*1000);
await send('otp',{action:'request',registration:{mode:'recover',email,lang:'en'}},200);
const second=await capture(email);
await send('otp',{action:'request',registration:{mode:'recover',email,lang:'en'}},429);
assert.deepEqual(await send('otp',{action:'verify',code:second},200),{verified:true,lang:'en'});
const renewed=jar.get(SESSION_COOKIE);assert.notEqual(renewed,old);assert.equal(count("select count(*) from growth_admission_private.binding"),1);
jar.set(SESSION_COOKIE,old);await send('progress',{action:'recover'},401);
jar.set(SESSION_COOKIE,renewed);const resumed=await send('progress',{action:'recover'},200);assert.equal(resumed.version,1);assert.deepEqual(resumed.registration,empty.registration);
await send('progress',{action:'revoke'},200);
jar.set(SESSION_COOKIE,renewed);await send('progress',{action:'recover'},401);
assert.equal(count("select count(*) from public.onboarding_sessions where plan is not null or commercial_trial_started_at is not null"),0);
assert.equal(count("select count(*) from public.onboarding_form_outbox"),0);
console.log('PASS actual recovery, resend budget, token rotation, revocation and no activation/outbound jobs');
