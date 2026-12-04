// Offline candidate adapter to the existing PR #1 schema. No DB, provider, AI,
// auth or payment calls. Call only with a server-resolved recovery result.
// This output cannot authorize any operational action.
import {createHash} from 'node:crypto';
import {validateCommercialDraft} from './commercial-draft-core.mjs';
import {activeProfile, systemLabel} from './wizard-summary-values.mjs';
const goals=['leads','sales','appointments','retention'];
const bottlenecks=['demand','followup','closing','no_shows','retention','unknown'];
const budgets=['none','limited','available','unknown'];
const channelIds=['calendar','email','whatsapp','social','payments','ai'];
const contextFields=['journey','goal','target90Days','monthlyLeads','conversionPercent','bottleneck','channelResults','tools','preserve','brandVoice','contentCadence','budget','capacity','restrictions','sharedSocialIdentity','calendarHosts','country','timezone','currency','language','websiteUrl','requiredChannels'];
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.hasOwn(x,k);
const clean=(x,max=4000)=>typeof x==='string'&&x.trim().length<=max;
const canonical=x=>JSON.stringify(x,(_k,v)=>isObj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const missing=x=>typeof x==='string'&&(!x.trim()||/^(pendiente(?: de confirmar)?|por confirmar|unknown|pending|prefer_not_say)$/i.test(x.trim()));
const err=code=>{throw new Error(code)};

export function prepareCommercialHandoff(recovered, context = {}, review = null){
  if(!isObj(recovered)||recovered.found!==true||recovered.emailVerified!==true||!Number.isSafeInteger(recovered.version)||recovered.version<1)err('verified_recovery_required');
  // Never accept arbitrary diagnostic/plan/readiness data from a client.
  const draft=validateCommercialDraft({answers:recovered.answers,lang:recovered.lang,plan:recovered.plan,intent:recovered.intent,consent:true});
  if(!['growth','scale'].includes(draft.commercial.requestedPlan))err('plan_selection_required');
  const a=draft.answers, lang=draft.commercial.lang, profile=activeProfile(a);
  const sourceVersion=recovered.version;
  const digest=createHash('sha256').update(canonical({sourceVersion,answers:a,commercial:draft.commercial})).digest('hex');
  const textFields=['target90Days','channelResults','tools','preserve','brandVoice','contentCadence','capacity','restrictions','calendarHosts'];
  if(!isObj(context)||Object.keys(context).some(k=>!contextFields.includes(k)))err('invalid_context');
  const c={...context};
  if(own(c,'language')&&c.language!==lang)err('language_mismatch');
  c.language=lang;
  for(const k of textFields)if(own(c,k)){if(!clean(c[k],k==='capacity'?200:4000))err('invalid_context');c[k]=c[k].trim();}
  const enums={journey:['self','assisted'],goal:goals,bottleneck:bottlenecks,budget:budgets,country:['MX','US'],currency:['MXN','USD']};
  for(const [k,values] of Object.entries(enums))if(own(c,k)&&!values.includes(c[k]))err('invalid_context');
  for(const [k,max,integer] of [['monthlyLeads',1e7,true],['conversionPercent',100,false]])if(own(c,k)&&c[k]!==null&&(!Number.isFinite(c[k])||c[k]<0||c[k]>max||(integer&&!Number.isInteger(c[k]))))err('invalid_context');
  if(own(c,'sharedSocialIdentity')&&typeof c.sharedSocialIdentity!=='boolean')err('invalid_context');
  if(own(c,'timezone')){if(!clean(c.timezone,200)||!c.timezone.trim())err('invalid_context');try{new Intl.DateTimeFormat('en',{timeZone:c.timezone});}catch{err('invalid_context');}}
  if(own(c,'websiteUrl')){if(!clean(c.websiteUrl,2048))err('invalid_context');c.websiteUrl=c.websiteUrl.trim();if(c.websiteUrl){let u;try{u=new URL(c.websiteUrl);}catch{err('invalid_context');}if(u.protocol!=='https:'||u.username||u.password)err('invalid_context');}}
  if(own(c,'requiredChannels')&&(!Array.isArray(c.requiredChannels)||c.requiredChannels.length>6||new Set(c.requiredChannels).size!==c.requiredChannels.length||c.requiredChannels.some(x=>!channelIds.includes(x))))err('invalid_context');
  const pending=[];
  for(const k of contextFields.filter(k=>!['journey','language'].includes(k)))if(!own(c,k))pending.push(k);
  for(const [k,min] of [['target90Days',5],['preserve',2]])if(own(c,k)&&(c[k].length<min||missing(c[k])))pending.push(k);
  if(c.goal==='appointments'&&own(c,'calendarHosts')&&missing(c.calendarHosts))pending.push('calendarHosts');
  // Form defaults are not verified facts. The user must review before handing off.
  const contextDigest=createHash('sha256').update(canonical(c)).digest('hex');
  const reviewMatches=isObj(review)&&review.sourceVersion===sourceVersion&&review.sourceDigest===digest&&review.contextDigest===contextDigest&&review.answersReviewed===true&&review.contextReviewed===true;
  const facts={business:a.step2.businessName,offer:a.step2.oneLiner,industry:a.step2.industry,profile:profile.profile??'',pain:profile.details?.mainPain??'',outcome:profile.details?.mainOutcome??'',objection:a.step4.topObjection,differentiator:a.step4.uniqueDifferentiator,channels:a.step5.activeChannels.map(ch=>ch.channel==='custom'?ch.customName||systemLabel('channel','custom',lang):systemLabel('channel',ch.channel,lang))};
  // Separate candidate facts from assumptions; the report is not an AI assessment.
  const assumptions=['step3.companySizeRange','step3.geography','step3.outcomeTimeline','step3.budgetType','step3.decisionAuthority','step3.costOfInaction','step3.paysFromOwnPocket','step4.salesCycleNotes','step4.whyChoseUs','step5.activityLevel','step5.contentFormats','step5.useForProspecting','step5.useForContent'];
  const requiredQuestions=[...new Set(pending)];
  const blockers=[...(requiredQuestions.length?['context_incomplete']:[]),...(!reviewMatches?['review_required']:[])];
  // PR #1 adapter candidate. Its Zod validator and real strategy functions MUST
  // be run after integration. No synthetic goal, timezone or country defaults.
  // The original PR's report may still mark other defaults as confirmed; the
  // assumptions list and mapping must be reviewed before any operational use.
  return {sourceVersion,sourceDigest:digest,contextDigest,language:lang,requestedPlan:draft.commercial.requestedPlan,
    preliminary:{method:'declared_answers_v1',status:'unreviewed',facts,assumptions},requiredQuestions,blockers,
    candidateDraft:blockers.length?null:{currentStep:6,answers:a,context:c},
    execution:{providerEnabled:false,trialStarted:false,paidAiEnabled:false,checkoutEnabled:false,requiresVerifiedOwner:true}};
}
