// Server-only candidate, deliberately not connected to any route.
// Every argument (including review and scope) must be constructed by the trusted
// server from a verified owner/session binding, never accepted as a request body.
import {prepareCommercialHandoff} from './commercial-onboarding-handoff.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=code=>{throw new Error(code);};
const limits=Object.freeze({growth:{maxUsers:10,includedAiMxn:100,workforce:'optional_paid',commerce:'optional_paid',includedSpecialized:0},scale:{maxUsers:null,includedAiMxn:200,workforce:'included_commercially',commerce:'included_commercially',includedSpecialized:1}});
const allowedModules=['crm','forms','calendar','email','whatsapp','social','payments','ai'];
const allowedExtras=['ai_workforce','commerce_hub'];
const inferredKeys=new Set(['step2.industrySubcategory','step3.companySizeRange','step3.geography','step3.geographyPriority','step3.outcomeTimeline','step3.budgetType','step3.decisionAuthority','step3.costOfInaction','step3.mainPainConsequences','step3.costOfInactionAmount','step3.typicalInvestmentRange','step3.paysFromOwnPocket','step3.mainDesire','step3.targetIndustry','step3.incomeLevel','step4.salesCycleNotes','step4.whyChoseUs','step5.activeChannels','step5.preferredContactMethod','step5.contentFormats']);
const contactKeys=new Set(['ownerEmail','ownerPhone','ownerName']);
const execution=()=>({providerEnabled:false,trialStarted:false,checkoutEnabled:false,paidAiEnabled:false,persistenceEnabled:false});

// These are published commercial conditions only, not a subscription or a grant.
export function commercialReview(plan,requirements={}){
  if(!Object.hasOwn(limits,plan))fail('invalid_plan');
  if(!requirements||typeof requirements!=='object'||Array.isArray(requirements)||Object.keys(requirements).some(k=>!['users','businesses','extras'].includes(k)))fail('invalid_requirements');
  const {users=null,businesses=null,extras=[]}=requirements;
  for(const n of [users,businesses])if(n!==null&&(!Number.isSafeInteger(n)||n<1))fail('invalid_requirements');
  if(!Array.isArray(extras)||new Set(extras).size!==extras.length||extras.some(x=>!allowedExtras.includes(x)))fail('invalid_requirements');
  const l=limits[plan],blockers=[];
  if(users===null)blockers.push('user_count_pending');
  if(businesses===null)blockers.push('business_count_pending');
  if(plan==='growth'&&users!==null&&users>10)blockers.push('scale_recommended');
  if(businesses!==null&&businesses>1)blockers.push('additional_business_quote_required');
  const addons=extras.map(id=>({id,commercialStatus:id==='ai_workforce'?l.workforce:l.commerce,monthlyMxn:plan==='growth'?990:0,technicalStatus:'not_certified',activation:'disabled'}));
  if(addons.some(a=>a.commercialStatus==='optional_paid'))blockers.push('paid_addon_approval_required');
  return {requestedPlan:plan,includedBusinesses:1,maxUsers:l.maxUsers,includedAiMxn:l.includedAiMxn,includedSpecialized:l.includedSpecialized,addons,blockers,entitlementVerified:false};
}

export function prepareStrategicProposal({recovered,context,review,scope,requirements},engine){
  const handoff=prepareCommercialHandoff(recovered,context,review);
  if(!scope||scope.verifiedOwner!==true||scope.bindingVerified!==true||!uuid.test(scope.ownerId??'')||!uuid.test(scope.businessAccountId??'')||scope.sourceDigest!==handoff.sourceDigest||scope.sourceVersion!==handoff.sourceVersion||!Number.isSafeInteger(scope.sessionVersion)||scope.sessionVersion<1||scope.sessionVersion>=Number.MAX_SAFE_INTEGER)fail('owner_binding_required');
  const commercial=commercialReview(handoff.requestedPlan,requirements);
  if(!handoff.candidateDraft)return {status:'review_pending',blockers:handoff.blockers,requiredQuestions:handoff.requiredQuestions,commercial,execution:execution()};
  if(typeof engine?.validateDraft!=='function'||typeof engine.buildPlan!=='function'||typeof engine.strategicRecord!=='function')fail('engine_unavailable');
  // Real PR #1 schema validation is mandatory in the actual binding. Do not
  // truncate fields to fit its shorter constraints or silently fill defaults.
  const parsed=engine.validateDraft(handoff.candidateDraft);
  if(!parsed?.success)return {status:'schema_review_required',issues:(parsed?.error?.issues??[]).map(i=>({path:Array.isArray(i.path)?i.path.join('.'):'draft',code:typeof i.code==='string'?i.code:'invalid'})),commercial,execution:execution()};
  const draft=parsed.data,version=scope.sessionVersion+1;
  if(!draft?.context||!draft?.answers)fail('engine_invalid_result');
  let plan,diagnostic;
  try{plan=engine.buildPlan(scope.businessAccountId,draft.answers,draft.context,version);diagnostic=engine.strategicRecord(draft);}catch{fail('engine_failed');}
  if(plan?.version!==version||plan?.memory?.businessAccountId!==scope.businessAccountId||!Array.isArray(plan.modules)||plan.modules.length!==allowedModules.length||new Set(plan.modules.map(m=>m.id)).size!==allowedModules.length||plan.modules.some(m=>!allowedModules.includes(m.id)||m.consent!==undefined)||!Array.isArray(plan.memory.facts)||!Array.isArray(plan.memory.recommendations)||diagnostic?.status!=='wizard_completed'||!Array.isArray(plan.pipelineStages)||!Array.isArray(plan.kpis))fail('engine_invalid_result');
  // Never export an executable ConfigurationPlan, a snapshot identifier, owner ID,
  // diagnostic ID, contact fields, or provider arguments. Internal reviewer only.
  const facts=plan.memory.facts.filter(f=>typeof f.key==='string'&&!contactKeys.has(f.key.split('.').at(-1))).map(f=>({key:f.key,value:f.value,provenance:f.status==='pending'?'pending':f.status==='inferred'||inferredKeys.has(f.key)?'inferred_or_default':'declared_not_verified'}));
  const modules=plan.modules.map(m=>({id:m.id,required:m.required===true,proposal:m.mode,technicalStatus:'not_certified',activation:'disabled',requiresSeparateConsent:true,mayIncurUsage:['email','whatsapp','ai','payments'].includes(m.id)}));
  return {status:'internal_proposal_only',sourceVersion:handoff.sourceVersion,sourceDigest:handoff.sourceDigest,contextDigest:handoff.contextDigest,candidatePlanVersion:version,language:handoff.language,reportLocale:'es',customerReportReady:false,method:'pr1_rules_v1',commercial,
    diagnostic:{business:diagnostic.businessName,industry:diagnostic.industry,offer:diagnostic.oneLiner,profile:handoff.preliminary.facts.profile,pain:diagnostic.icpSummary?.pain,outcome:diagnostic.icpSummary?.outcome,assumptions:handoff.preliminary.assumptions},
    proposal:{archetype:plan.archetype,pipelineStages:[...plan.pipelineStages],modules,kpis:[...plan.kpis],recommendationIds:plan.memory.recommendations.map(r=>r.id),facts,unknowns:plan.memory.unknowns},
    blockers:['durable_owner_binding_required','commercial_entitlement_required','technical_certification_required','module_authorization_required','functional_readiness_required',...(handoff.language==='en'?['english_report_pending']:[])],execution:execution()};
}
