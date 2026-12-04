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
import {reviewCommercialJourney,compareSyntheticInvoice} from '../src/lib/trial/commercial-checkout-review.mjs';
import {createRecoveryService} from '../src/lib/trial/commercial-recovery-core.mjs';
const run=(i=input(),scenario='direct_launch',capabilityIds=['V11-F001'])=>reviewCommercialJourney({strategyInput:i,scenario,capabilityIds},engine);
for(const plan of ['growth','scale'])for(const scenario of ['regular','direct_launch','eligible_partner_launch'])test('review price '+plan+' '+scenario,()=>{
 const r=run(input('b2b','leads',plan),scenario);
 assert.equal(r.plan,plan);assert.equal(r.status,'internal_review_only');assert.equal(r.promoMonths,scenario==='regular'?0:scenario==='direct_launch'?9:12);
 assert.equal(r.baseMonthlyCents,plan==='growth'?(scenario==='regular'?399000:299000):(scenario==='regular'?549000:429000));
 assert.equal(r.activationFeeScenarioCents,scenario==='regular'?199000:0);
 assert.equal(r.creditScenario.creditCents,plan==='growth'?10000:20000);assert.ok(Object.values(r.execution).every(x=>x===false));assert.ok(r.blockers.includes('functional_ready_trial_sequence_unverified'));
 if(scenario==='eligible_partner_launch')assert.ok(r.blockers.includes('partner_eligibility_unverified'));
});
test('Growth 11 users never upgrades plan automatically',()=>{const i=input();i.requirements.users=11;const r=run(i);assert.equal(r.plan,'growth');assert.ok(r.blockers.includes('scale_recommended'))});
test('store requires commercial review in Growth',()=>{const r=run(input(),'direct_launch',['V11-F220']);assert.ok(r.blockers.includes('capability_commercial_review_required'));assert.equal(r.capabilities.items[0].activation,'blocked')});
test('store remains technically blocked in Scale',()=>{const r=run(input('b2b','leads','scale'),'direct_launch',['V11-F220']);assert.ok(r.blockers.includes('capability_technical_review_required'));assert.equal(r.capabilities.items[0].entitlementVerified,false)});
test('extra add-on separate from base price',()=>{const i=input();i.requirements.extras=['ai_workforce'];const r=run(i);assert.equal(r.baseMonthlyCents,299000);assert.equal(r.addons[0].monthlyMxn,990);assert.ok(r.blockers.includes('paid_addon_approval_required'))});
test('stale review blocks strategic handoff',()=>{const i=input();i.context.goal='sales';assert.ok(run(i).blockers.includes('strategic_review_incomplete'))});
test('invalid scenario denied',()=>assert.throws(()=>run(input(),'free_forever'),/invalid_scenario/));
test('unknown capability denied',()=>assert.throws(()=>run(input(),'direct_launch',['V11-F999']),/unknown_capability/));
test('actual local recovery through strategy, capabilities and billing review',async()=>{
 const token='a'.repeat(43),now=1800000000000;let row=null;
 const service=createRecoveryService({now:()=>now,resolveAdmission:async t=>t===token?{leadId:owner,draftKey:'d'.repeat(43),email:'qa@example.invalid',emailVerified:true,revoked:false,expiresAt:now+60000,verifiedAt:now-1000,plan:'scale',intent:'scale'}:null,consumeBudget:async()=>true,repository:{findGuest:async()=>structuredClone(row),insertGuest:async({guestHash,draft})=>{row={id:'synthetic-row',guest_hash:guestHash,owner_user_id:null,version:1,draft,plan:null,diagnostic:null,provision:{status:'not_started'},functional_ready_at:null,commercial_trial_started_at:null,commercial_trial_ends_at:null,evidence:[]};return {version:1}}}});
 assert.deepEqual(await service.save(token,0,structuredClone(fixture)),{saved:true,version:1});
 const recovered=await service.recover(token),c=context(),h=prepareCommercialHandoff(recovered,c);
 const r=run({recovered,context:c,review:{sourceVersion:h.sourceVersion,sourceDigest:h.sourceDigest,contextDigest:h.contextDigest,answersReviewed:true,contextReviewed:true},scope:{ownerId:owner,businessAccountId:business,verifiedOwner:true,bindingVerified:true,sourceVersion:h.sourceVersion,sourceDigest:h.sourceDigest,sessionVersion:1},requirements:{users:12,businesses:1,extras:['commerce_hub']}},'eligible_partner_launch',['V11-F220','V11-F001']);
 assert.equal(r.strategyStatus,'internal_proposal_only');assert.equal(r.plan,'scale');assert.equal(r.baseMonthlyCents,429000);assert.equal(r.promoMonths,12);assert.equal(r.creditScenario.creditCents,20000);assert.ok(r.capabilities.items.every(x=>x.activation==='blocked'));assert.ok(Object.values(r.execution).every(x=>x===false));
});
const expected={billingAccountId:'billing-qa',clientLocationId:'location-qa',subscriptionId:'sub-qa',priceId:'price-qa',invoiceId:'invoice-qa',currency:'MXN',amountCents:429000};
const paid={...expected,observationId:'observation-1',status:'paid'};
const reconcile=(observations)=>compareSyntheticInvoice(expected,observations);
test('matching paid synthetic snapshot never confirms payment',()=>{const r=reconcile([paid]);assert.equal(r.status,'synthetic_paid_match');assert.equal(r.paymentConfirmed,false);assert.equal(r.providerVerified,false);assert.ok(Object.values(r.execution).every(x=>x===false))});
test('no observations is not paid',()=>assert.equal(reconcile([]).status,'no_matching_observation'));
test('identical duplicate counted once',()=>{const r=reconcile([paid,structuredClone(paid)]);assert.equal(r.matching,1);assert.equal(r.duplicates,1)});
test('same ID different state is conflict',()=>{const r=reconcile([paid,{...paid,status:'refunded'}]);assert.equal(r.status,'manual_review');assert.ok(r.issues.includes('conflicting_observation_id'))});
for(const status of ['pending','failed','refunded','partially_paid'])test('never treat '+status+' as paid',()=>assert.equal(reconcile([{...paid,status}]).status,'not_paid_match'));
for(const [field,value] of Object.entries({billingAccountId:'wrong',clientLocationId:'wrong',subscriptionId:'wrong',priceId:'wrong',invoiceId:'wrong',currency:'USD',amountCents:1}))test('mismatched '+field+' rejected',()=>assert.equal(reconcile([{...paid,[field]:value}]).status,'manual_review'));
test('different states even if paid arrived last require manual review',()=>assert.equal(reconcile([{...paid,observationId:'earlier',status:'failed'},paid]).status,'manual_review'));
test('malformed observation not ignored',()=>assert.equal(reconcile([paid,{...paid,extra:true}]).status,'manual_review'));
test('invalid expected binding rejected',()=>assert.throws(()=>compareSyntheticInvoice({...expected,amountCents:0},[]),/invalid_expected_binding/));
test('strategic release blockers retained in checkout review',()=>{const r=run();assert.ok(r.blockers.includes('english_report_pending'));assert.ok(r.blockers.includes('durable_owner_binding_required'));assert.ok(r.blockers.includes('functional_readiness_required'))});
