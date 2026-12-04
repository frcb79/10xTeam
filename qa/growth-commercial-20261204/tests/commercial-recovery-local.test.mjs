import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRecoveryService} from '../src/lib/trial/commercial-recovery-core.mjs';
const fixture=JSON.parse(await readFile(new URL('sample.json',import.meta.url)));
const token='a'.repeat(43), other='b'.repeat(43), now=1800000000000, leadId='11111111-1111-4111-8111-111111111111';
const copy=structuredClone;
function setup(){
 const admissions=new Map([[token,{leadId,draftKey:'d'.repeat(43),email:'qa@example.invalid',emailVerified:true,revoked:false,expiresAt:now+60000,verifiedAt:now-1000,plan:'scale',intent:'scale'}]]);
 const rows=new Map();let calls=0,deny=false,offline=false,budgetOffline=false;
 const service=createRecoveryService({now:()=>now,resolveAdmission:async t=>admissions.get(t),consumeBudget:async()=>{if(budgetOffline)throw Error();return !deny;},repository:{
  findGuest:async h=>{calls++;if(offline)throw Error();return copy(rows.get(h)??null);},
  insertGuest:async ({guestHash,draft})=>{if(rows.has(guestHash))return {conflict:true};rows.set(guestHash,{id:'internal-id',guest_hash:guestHash,owner_user_id:null,version:1,draft:copy(draft),plan:null,diagnostic:null,provision:{status:'not_started'},functional_ready_at:null,commercial_trial_started_at:null,commercial_trial_ends_at:null,evidence:[]});return {version:1};},
  compareAndSwap:async ({id,version,draft})=>{const row=[...rows.values()].find(r=>r.id===id);if(row.version!==version)return {conflict:true};row.version++;row.draft=copy(draft);return {version:row.version};}
 }});
 return {service,admissions,rows,get calls(){return calls;},deny:()=>{deny=true;},offline:()=>{offline=true;},budgetOffline:()=>{budgetOffline=true;},row:()=>[...rows.values()][0]};
}
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status);
const save=async s=>s.service.save(token,0,copy(fixture));
test('empty recovery does not invent data',async()=>assert.deepEqual(await setup().service.recover(token),{found:false,version:0}));
test('verified save and recovery return only allowed fields',async()=>{const s=setup();assert.deepEqual(await save(s),{saved:true,version:1});const r=await s.service.recover(token);assert.deepEqual(Object.keys(r).sort(),['answers','emailVerified','found','intent','lang','plan','version']);assert.equal(r.answers.step6.ownerEmail,'qa@example.invalid');});
test('unverified mailbox denied before storage',async()=>{const s=setup();s.admissions.get(token).emailVerified=false;await rejects(()=>save(s),401);assert.equal(s.calls,0);});
test('expired credential',async()=>{const s=setup();s.admissions.get(token).expiresAt=now;await rejects(()=>save(s),401);});
test('revoked credential',async()=>{const s=setup();s.admissions.get(token).revoked=true;await rejects(()=>s.service.recover(token),401);});
test('unrecognized token',async()=>{const s=setup();await rejects(()=>s.service.recover(other),401);assert.equal(s.calls,0);});
test('malformed token',async()=>await rejects(()=>setup().service.recover('x'),401));
test('same email different capability does not recover draft',async()=>{const s=setup();await save(s);s.admissions.set(other,{...copy(s.admissions.get(token)),draftKey:'e'.repeat(43)});assert.deepEqual(await s.service.recover(other),{found:false,version:0});});
test('different lead denied even with same capability',async()=>{const s=setup();await save(s);s.admissions.get(token).leadId='22222222-2222-4222-8222-222222222222';await rejects(()=>s.service.recover(token),409);});
test('mismatching email denied',async()=>{const s=setup(),v=copy(fixture);v.answers.step6.ownerEmail='other@example.invalid';await rejects(()=>s.service.save(token,0,v),403);});
test('mismatching plan denied',async()=>{const s=setup(),v=copy(fixture);v.plan='growth';await rejects(()=>s.service.save(token,0,v),409);});
test('mismatching intent denied',async()=>{const s=setup(),v=copy(fixture);v.intent='solo';await rejects(()=>s.service.save(token,0,v),409);});
test('language changes allowed',async()=>{const s=setup(),v=copy(fixture);v.lang='es';await s.service.save(token,0,v);assert.equal((await s.service.recover(token)).lang,'es');});
test('client verification injection rejected',async()=>{const s=setup(),v=copy(fixture);v.emailVerified=true;await rejects(()=>s.service.save(token,0,v),400);});
test('stale version rejected',async()=>{const s=setup();await save(s);await rejects(()=>save(s),409);assert.equal(s.row().version,1);});
test('wrong initial version rejected',async()=>await rejects(()=>setup().service.save(token,2,fixture),409));
test('invalid version rejected',async()=>await rejects(()=>setup().service.save(token,-1,fixture),400));
test('concurrent initial save only one succeeds',async()=>{const s=setup();const r=await Promise.allSettled([save(s),save(s)]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(s.rows.size,1);});
test('concurrent update only one succeeds',async()=>{const s=setup();await save(s);const r=await Promise.allSettled([s.service.save(token,1,fixture),s.service.save(token,1,fixture)]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(s.row().version,2);});
for(const [name,mutate] of [['claimed',r=>r.owner_user_id='owner'],['other flow',r=>r.draft.commercial.source='pilot'],['plan prepared',r=>r.plan={}],['provision started',r=>r.provision.status='running'],['trial started',r=>r.commercial_trial_started_at='now'],['diagnostic generated',r=>r.diagnostic={}],['evidence recorded',r=>r.evidence=[{}]]])test(name+' cannot recover or edit',async()=>{const s=setup();await save(s);mutate(s.row());await rejects(()=>s.service.recover(token),409);await rejects(()=>s.service.save(token,1,fixture),409);});
test('durable limiter denial before storage',async()=>{const s=setup();s.deny();await rejects(()=>save(s),429);assert.equal(s.calls,0);});
test('limiter outage fails closed',async()=>{const s=setup();s.budgetOffline();await rejects(()=>save(s),503);assert.equal(s.calls,0);});
test('storage outage is not reported as saved',async()=>{const s=setup();s.offline();await rejects(()=>save(s),503);});

test('explicit verified recovery after session rotation uses same server draft key',async()=>{const s=setup();await save(s);s.admissions.set(other,copy(s.admissions.get(token)));s.admissions.get(token).revoked=true;await rejects(()=>s.service.recover(token),401);assert.equal((await s.service.recover(other)).version,1);});
test('missing stable server draft key denied',async()=>{const s=setup();delete s.admissions.get(token).draftKey;await rejects(()=>save(s),401);});

test("corrupt stored answers cannot escape recovery",async()=>{const s=setup();await save(s);s.row().draft.answers.step6.internalSecret="unexpected";await rejects(()=>s.service.recover(token),409);});
