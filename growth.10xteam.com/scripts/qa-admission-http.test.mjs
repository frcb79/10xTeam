import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommercialOtp} from '../src/lib/trial/commercial-admission-otp.mjs';
import {createAdmissionHandler,progressLabEnabled,SESSION_COOKIE,CHALLENGE_COOKIE} from '../src/lib/trial/commercial-progress-http.mjs';
import {createAdmissionDraft} from '../src/lib/trial/commercial-admission-draft.mjs';
import {networkBucket} from '../src/lib/trial/commercial-admission-budget.mjs';
const origin='https://lab.example.invalid',email='fixture@example.invalid',id='00000000-0000-4000-8000-000000000001';
const input={mode:'register',email,lang:'en',name:'Fixture User',company:'Fixture Business',phone:'',plan:'growth',intent:'growth',consent:true};
const req=(body,headers={})=>new Request(origin+'/api',{method:'POST',headers:{origin,'content-type':'application/json','x-forwarded-for':'192.0.2.1',...headers},body:JSON.stringify(body)});
function fixture(){
 const calls=[],jar=new Map();let time=10000,valid=true;
 const reserve=async()=>true;
 const otp=createCommercialOtp({key:'a'.repeat(64),consentVersion:'qa1',allowedEmails:[email],now:()=>time,reserve,auth:{request:async x=>calls.push(['request',x]),verify:async x=>valid&&x.token==='123456'?{id,email,emailConfirmedAt:'2026-12-05T00:00:00Z'}:null},rpc:async(n,a)=>{calls.push([n,a]);return {data:{admitted:true}};}});
 const h=createAdmissionHandler({kind:'otp',enabled:()=>true,readCookie:async n=>jar.get(n),service:()=>({otp})});
 return {h,calls,jar,advance:()=>time+=600001,invalid:()=>valid=false};
}
test('production and same DB preview fail closed',()=>{assert.equal(progressLabEnabled({VERCEL:'1',VERCEL_ENV:'production',GROWTH_ADMISSION_LAB_ENABLED:'true'}),false);assert.equal(progressLabEnabled({VERCEL:'1',VERCEL_ENV:'preview',GROWTH_ADMISSION_LAB_ENABLED:'true',GROWTH_ADMISSION_LAB_INGRESS_CERTIFIED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://rasnxpsmzmdyradclxtb.supabase.co',GROWTH_ADMISSION_LAB_SUPABASE_URL:'https://rasnxpsmzmdyradclxtb.supabase.co',GROWTH_ADMISSION_LAB_EMAILS:email}),false);});
test('disabled route cannot instantiate service',async()=>{const h=createAdmissionHandler({kind:'otp',enabled:()=>false,readCookie:()=>{throw Error()},service:()=>{throw Error()}});assert.equal((await h(req({}))).status,409);});
test('origin and media denied before provider',async()=>{const f=fixture();assert.equal((await f.h(req({action:'request',registration:input},{origin:'https://other.invalid'}))).status,403);assert.equal((await f.h(req({},{'content-type':'text/plain'}))).status,415);assert.equal(f.calls.length,0);});
test('recipient allowlist and consent',async()=>{const f=fixture();assert.equal((await f.h(req({action:'request',registration:{...input,email:'other@example.invalid'}}))).status,403);assert.equal((await f.h(req({action:'request',registration:{...input,consent:false}}))).status,400);assert.equal(f.calls.length,0);});
async function issue(f){const r=await f.h(req({action:'request',registration:input}));assert.equal(r.status,200);assert.deepEqual(await r.json(),{accepted:true,expiresIn:600});const c=r.headers.getSetCookie()[0];assert.match(c,/HttpOnly; Secure; SameSite=Lax/);f.jar.set(CHALLENGE_COOKIE,c.split(';')[0].split('=')[1]);return c;}
test('request/verification cookies only, no browser JWT or raw token body',async()=>{const f=fixture();await issue(f);const r=await f.h(req({action:'verify',code:'123456'}));assert.equal(r.status,200);assert.deepEqual(await r.json(),{verified:true,lang:'en'});const cs=r.headers.getSetCookie();assert.match(cs[0],new RegExp('^'+SESSION_COOKIE+'=[A-Za-z0-9_-]{43};'));assert.match(cs[0],/HttpOnly; Secure/);assert.match(cs[1],/Max-Age=0/);assert.equal(f.calls[1][0],'growth_bind_verified_admission');assert.equal(f.calls[1][1].p_company,input.company);});
test('wrong or expired proof never binds identity',async()=>{const f=fixture();await issue(f);assert.equal((await f.h(req({action:'verify',code:'000000'}))).status,401);f.advance();assert.equal((await f.h(req({action:'verify',code:'123456'}))).status,401);assert.equal(f.calls.length,1);});
test('tampered challenge never binds',async()=>{const f=fixture();await issue(f);const c=f.jar.get(CHALLENGE_COOKIE);f.jar.set(CHALLENGE_COOKIE,(c[0]==='A'?'B':'A')+c.slice(1));assert.equal((await f.h(req({action:'verify',code:'123456'}))).status,401);assert.equal(f.calls.length,1);});
test('network pseudonym bucket normalization',()=>{assert.equal(networkBucket('::ffff:192.0.2.1'),'v4:192.0.2.1');assert.equal(networkBucket('2001:db8:1:2::1'),networkBucket('2001:db8:1:2::ff'));assert.throws(()=>networkBucket('192.0.2.1, 192.0.2.2'));});
test('progress rejects missing cookie without RPC',async()=>{const h=createAdmissionHandler({kind:'progress',enabled:()=>true,readCookie:async()=>undefined,service:()=>{throw Error()}});assert.equal((await h(req({action:'recover'}))).status,401);});
test('scope and version enforced before saving',async()=>{const calls=[];const service=createAdmissionDraft({reserve:async()=>true,rpc:async(n,a)=>{calls.push(n);return n==='growth_resolve_admission'?{data:{leadId:id,email,plan:'growth',intent:'growth'}}:{data:{status:'ok',saved:true,version:1}};}});
const token='a'.repeat(43),progress={answers:{step2:null,step3_b2b:null,step3_b2c:null,step4:null,step5:null,step6:null},currentStep:2,completedSteps:[1],websiteUrl:null,plan:'growth',intent:'growth',lang:'en',consent:true};
assert.deepEqual(await service.saveProgress(token,0,progress),{saved:true,version:1});await assert.rejects(service.saveProgress(token,0,{...progress,plan:'scale'}),/context_mismatch/);await assert.rejects(service.saveProgress(token,0,{...progress,currentStep:6}),/invalid_progress/);assert.equal(calls.filter(x=>x==='growth_admission_draft').length,1);});

test('shared Auth adapter checks provider failure; recovery remains non-enumerating',async()=>{
 const {createAdmissionAuth}=await import('../src/lib/trial/commercial-admission-auth.mjs');
 const make=error=>createAdmissionAuth({client:()=>({auth:{signInWithOtp:async()=>({data:null,error})}})});
 await assert.rejects(make({code:'unexpected_failure'}).request({email,shouldCreateUser:true}),/admission_unavailable/);
 await assert.rejects(make({code:'unexpected_failure'}).request({email,shouldCreateUser:false}),/admission_unavailable/);
 await make({code:'otp_disabled'}).request({email,shouldCreateUser:false});
 await assert.rejects(make({code:'otp_disabled'}).request({email,shouldCreateUser:true}),/admission_unavailable/);
 await make(null).request({email,shouldCreateUser:true});
});

test('registration profile contract does not substitute unverified or malformed data',async()=>{const {verifiedRegistration}=await import('../src/lib/trial/registration-profile.mjs');assert.deepEqual(verifiedRegistration({registration:{name:'QA User',company:'QA Co',phone:''}}),{name:'QA User',company:'QA Co',phone:''});for(const registration of [null,{name:'QA',company:'',phone:''},{name:'QA',company:'QA Co',phone:'\n'},{name:'QA',company:'QA Co',phone:'',email:'other@example.invalid'}])assert.throws(()=>verifiedRegistration({registration}),/invalid_registration_profile/);});
