import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';
import {prepareCommercialHandoff} from '../src/lib/trial/commercial-onboarding-handoff.mjs';
import {commercialReview,prepareStrategicProposal as prepare} from '../src/lib/trial/commercial-strategy-bridge.mjs';
const dataUrl=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
// Actual immutable PR #1 source snapshots. Zod is not installed here. Only
// schema validation is substituted; plan and strategy logic run unchanged.
const schemaShim=dataUrl('export const contextSchema={parse:v=>v}; export const requireCompleteAnswers=v=>v;');
async function original(name,expected){
  const src=await readFile(new URL('../evidence/pr1/'+name+'.ts',import.meta.url),'utf8');
  const hash=createHash('sha1').update('blob '+Buffer.byteLength(src)+'\0').update(src).digest('hex');
  assert.equal(hash,expected);
  return import(dataUrl(stripTypeScriptTypes(src).replaceAll('"./schema"',JSON.stringify(schemaShim))));
}
const {buildPlan}=await original('plan','5911db253433efbbd2215c2498962f7c46ff6af2');
const {strategicRecord}=await original('strategy','790044eacd57810650b91a0a44df4633cefd3e93');
const engine={validateDraft:d=>({success:true,data:d}),buildPlan,strategicRecord};
const fixture=JSON.parse(await readFile(new URL('sample.json',import.meta.url)));
const context=()=>({journey:'assisted',goal:'leads',target90Days:'20 qualified leads',monthlyLeads:null,conversionPercent:null,bottleneck:'unknown',channelResults:'',tools:'Existing CRM',preserve:'Existing website',brandVoice:'',contentCadence:'',budget:'unknown',capacity:'',restrictions:'',sharedSocialIdentity:false,calendarHosts:'',country:'MX',timezone:'America/Mexico_City',currency:'MXN',language:'en',websiteUrl:'',requiredChannels:[]});
const owner='11111111-1111-4111-8111-111111111111',business='22222222-2222-4222-8222-222222222222';
const input=(type='b2b',goal='leads',plan='growth',lang='en')=>{
 const r={...structuredClone(fixture),found:true,emailVerified:true,version:3,plan,lang};r.answers.step2.icpType=type;
 r.answers.step3_b2b.primaryDecisionMaker='Business profile';r.answers.step3_b2c.ageRange='Consumer profile';
 const c={...context(),goal,language:lang,...(goal==='appointments'?{calendarHosts:'Owner weekdays'}:{})};
 const h=prepareCommercialHandoff(r,c);
 return {recovered:r,context:c,review:{sourceVersion:h.sourceVersion,sourceDigest:h.sourceDigest,contextDigest:h.contextDigest,answersReviewed:true,contextReviewed:true},scope:{ownerId:owner,businessAccountId:business,verifiedOwner:true,bindingVerified:true,sourceVersion:h.sourceVersion,sourceDigest:h.sourceDigest,sessionVersion:8},requirements:{users:10,businesses:1,extras:[]}};
};
for(const type of ['b2b','b2c','mixed','freelancer'])for(const goal of ['leads','sales','appointments','retention'])test('real plan and strategy with schema shim: '+type+' '+goal,()=>{
 const i=input(type,goal),r=prepare(i,engine);assert.equal(r.status,'internal_proposal_only');assert.equal(r.proposal.archetype,goal==='appointments'?'appointments':['b2b','mixed'].includes(type)?'b2b':'consumer');
 assert.equal(r.proposal.modules.find(m=>m.id==='crm').required,true);assert.equal(r.proposal.modules.find(m=>m.id===(goal==='appointments'?'calendar':'forms')).required,true);assert.equal(r.candidatePlanVersion,9);assert.equal(r.diagnostic.profile,['b2b','mixed'].includes(type)?'Business profile':'Consumer profile');
 assert.ok(r.proposal.kpis.length);assert.ok(r.proposal.pipelineStages.length);assert.equal(r.customerReportReady,false);assert.ok(Object.values(r.execution).every(x=>x===false));
});
test('Spanish report not certified for English client',()=>{const r=prepare(input(),engine);assert.equal(r.language,'en');assert.equal(r.reportLocale,'es');assert.ok(r.blockers.includes('english_report_pending'));});
test('Spanish still internal only',()=>{const r=prepare(input('b2b','leads','scale','es'),engine);assert.equal(r.language,'es');assert.equal(r.customerReportReady,false);});
for(const [key,v] of [['verifiedOwner',false],['bindingVerified',false],['ownerId','invalid'],['businessAccountId','invalid'],['sourceDigest','other'],['sourceVersion',4],['sessionVersion',0],['sessionVersion',Number.MAX_SAFE_INTEGER]])test('owner scope rejects '+key+' '+v,()=>{const i=input();i.scope[key]=v;assert.throws(()=>prepare(i,engine),/owner_binding_required/)});
test('changed answers fail binding',()=>{const i=input();i.recovered.answers.step2.businessName='Changed';assert.throws(()=>prepare(i,engine),/owner_binding_required/)});
test('changed context requires review and does not call engine',()=>{const i=input();i.context.goal='sales';const r=prepare(i,{});assert.equal(r.status,'review_pending');assert.ok(r.blockers.includes('review_required'));});
test('real schema error surfaced without field values or engine call',()=>{const r=prepare(input(),{...engine,validateDraft:()=>({success:false,error:{issues:[{path:['answers','step6','ownerEmail'],code:'too_big',message:'private value'}]}}),buildPlan:()=>{throw Error('should not run')}});assert.equal(r.status,'schema_review_required');assert.deepEqual(r.issues,[{path:'answers.step6.ownerEmail',code:'too_big'}]);});
test('unavailable engine denied',()=>assert.throws(()=>prepare(input(),{}),/engine_unavailable/));
test('engine errors generic',()=>assert.throws(()=>prepare(input(),{...engine,buildPlan:()=>{throw Error('private credential')}}),/^Error: engine_failed$/));
test('reject wrong plan account',()=>assert.throws(()=>prepare(input(),{...engine,buildPlan:(...a)=>{const p=buildPlan(...a);p.memory.businessAccountId=owner;return p;}}),/engine_invalid_result/));
test('reject wrong plan version',()=>assert.throws(()=>prepare(input(),{...engine,buildPlan:(...a)=>({...buildPlan(...a),version:1})}),/engine_invalid_result/));
test('reject consent embedded in proposal',()=>assert.throws(()=>prepare(input(),{...engine,buildPlan:(...a)=>{const p=buildPlan(...a);p.modules[0].consent={};return p;}}),/engine_invalid_result/));
test('reject unexpected module',()=>assert.throws(()=>prepare(input(),{...engine,buildPlan:(...a)=>{const p=buildPlan(...a);p.modules[0].id='stores';return p;}}),/engine_invalid_result/));
test('no direct contact or executable identifiers returned',()=>{const i=input(),r=prepare(i,engine),s=JSON.stringify(r);assert.ok(!s.includes(i.recovered.answers.step6.ownerEmail));assert.ok(!s.includes(owner));assert.ok(!s.includes(business));assert.ok(!s.includes('snapshotKey'));assert.ok(!s.includes('customValues'));assert.ok(!s.includes('diag_'));});
test('defaults not confirmed, actual supplied values still declarations',()=>{const r=prepare(input(),engine);assert.equal(r.proposal.facts.find(f=>f.key==='step4.whyChoseUs').provenance,'inferred_or_default');assert.equal(r.proposal.facts.find(f=>f.key==='step2.businessName').provenance,'declared_not_verified');assert.equal(r.proposal.facts.find(f=>f.key==='context.monthlyLeads').provenance,'pending');assert.equal(r.proposal.facts.find(f=>f.key==='step5.activeChannels').provenance,'pending');});
test('required payments and AI remain disabled',()=>{const i=input();i.context.requiredChannels=['ai','payments'];const h=prepareCommercialHandoff(i.recovered,i.context);i.review.contextDigest=h.contextDigest;const r=prepare(i,engine);for(const id of ['ai','payments']){const m=r.proposal.modules.find(x=>x.id===id);assert.equal(m.required,true);assert.equal(m.activation,'disabled');assert.equal(m.requiresSeparateConsent,true);assert.equal(m.mayIncurUsage,true);}});
test('Growth exact limit 10',()=>assert.deepEqual(commercialReview('growth',{users:10,businesses:1}).blockers,[]));
test('Growth 11 recommends Scale, does not change plan',()=>{const r=commercialReview('growth',{users:11,businesses:1});assert.ok(r.blockers.includes('scale_recommended'));assert.equal(r.requestedPlan,'growth');});
test('Scale unlimited users but not unlimited businesses',()=>{const r=commercialReview('scale',{users:1000,businesses:2});assert.equal(r.maxUsers,null);assert.deepEqual(r.blockers,['additional_business_quote_required']);});
test('Growth 100, Scale 200 MXN commercial balance',()=>{assert.equal(commercialReview('growth').includedAiMxn,100);assert.equal(commercialReview('scale').includedAiMxn,200);});
test('unknown counts not invented',()=>assert.deepEqual(commercialReview('scale').blockers,['user_count_pending','business_count_pending']));
test('Growth extras require separate purchase approval',()=>{const r=commercialReview('growth',{users:1,businesses:1,extras:['ai_workforce','commerce_hub']});assert.ok(r.blockers.includes('paid_addon_approval_required'));assert.ok(r.addons.every(a=>a.monthlyMxn===990&&a.activation==='disabled'&&a.technicalStatus==='not_certified'));});
test('Scale extras included commercially but not active',()=>{const r=commercialReview('scale',{users:1,businesses:1,extras:['ai_workforce','commerce_hub']});assert.ok(r.addons.every(a=>a.monthlyMxn===0&&a.activation==='disabled'&&a.technicalStatus==='not_certified'));assert.equal(r.entitlementVerified,false);assert.equal(r.includedSpecialized,1);});
for(const x of [{users:0},{users:1.5},{businesses:-1},{extras:['unknown']},{extras:['commerce_hub','commerce_hub']},{paid:true}])test('reject invalid requirements '+JSON.stringify(x),()=>assert.throws(()=>commercialReview('growth',x),/invalid_requirements/));
test('nonempty channel flags remain inferred',()=>{const i=input();i.recovered.answers.step5.activeChannels=[{channel:'whatsapp',activityLevel:'medium',useForProspecting:true,useForContent:true}];const h=prepareCommercialHandoff(i.recovered,i.context);i.scope.sourceDigest=h.sourceDigest;i.review.sourceDigest=h.sourceDigest;const r=prepare(i,engine);assert.equal(r.proposal.facts.find(f=>f.key==='step5.activeChannels').provenance,'inferred_or_default');});
