// Offline candidate service. No provider calls, GHL operations, persistence or activation.
// Integrate only in isolated admission LAB, never team or production routes.
// Static JSON imports preserve original motor/matrix relative paths and ensure Next.js/Turbopack bundling without runtime fs lookup.
import { createHash } from 'node:crypto';
import { buildIntake } from './intake-bridge.mjs';
import { generateDiagnosticV11 } from './motor/04-motor-y-ejemplos/engine/prototype-engine-v1.1.mjs';
import { validateSchema } from './motor/04-motor-y-ejemplos/engine/intake-validator.mjs';
import { buildSixElementOpportunities, projectFullDiagnosticCandidate, toPublicReconciledContext } from './hybrid-context.mjs';
import { proposeArchetype } from './selector.mjs';
import { prepareExtension } from './preparation-extension.mjs';
import { buildPreparationModules, OPTIONAL_PREPARATION_MODULE_IDS } from './preparation-modules.mjs';
import {
  resolveServerAiConfig,
  assertCommercialReservationCapability,
  runDiagnosticWithAIFallback,
  resolveCommercialTimeoutMs,
  MAX_COMMERCIAL_TIMEOUT_MS,
} from '../ai-pilot-lab/transports.mjs';
import {
  buildProviderIndependentJobId,
  DEFAULT_ENRICHMENT_LEASE_SECONDS,
  MIN_ENRICHMENT_LEASE_SECONDS,
  MAX_ENRICHMENT_LEASE_SECONDS,
} from '../ai-pilot-lab/enrichment-job-store.mjs';
import {
  DEFAULT_SYNTHETIC_POLICY_KEY,
  resolveSyntheticHostedHarnessConfig,
} from '../ai-pilot-lab/synthetic-hosted-harness.mjs';
import intakeSchema from './motor/03-contrato-salida/intake.schema.ref.json' with { type: 'json' };
import outputSchema from './motor/03-contrato-salida/output.schema.v1.1.json' with { type: 'json' };
import matrix from './capability-matrix.json' with { type: 'json' };
import archetypeCatalog from './archetype-proposals.json' with { type: 'json' };
const labels={
 'step2.businessName':['Nombre del negocio','Business name'], 'step2.oneLiner':['Oferta','Offer'], 'step2.icpType':['Tipo de comprador','Buyer type'],
 'step3_b2b.targetIndustry':['Sector comprador B2B','B2B buyer industry'], 'step3_b2b.mainPain':['Necesidad B2B','B2B buyer need'], 'step3_b2c.mainPain':['Necesidad B2C','B2C buyer need'], 'step5.activeChannels':['Canales actuales','Current channels']
};
const profiles=['b2b','b2c','mixed','freelancer'];
const allowedChannels=['whatsapp','linkedin','instagram','facebook','email','youtube','tiktok','twitter','custom'];
const tr=(locale,es,en)=>locale==='en'?en:es;
const safeText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max?v.trim():null;
function problem(status,code){throw Object.assign(new Error(code),{status});}
function checkRecovery(r){
 if(!r||r.emailVerified!==true)problem(401,'registration_required');
 if(r.found===false&&r.version===0)return false;
 if(r.found!==true||!Number.isSafeInteger(r.version)||r.version<1||!r.answers||!Array.isArray(r.completedSteps)||!['es','en'].includes(r.lang))problem(503,'preview_unavailable');
 return true;
}
// Only explicit confirmation against the current server-recovered version, not browser-supplied values.
export function confirmationFields(r){
 if(!checkRecovery(r))return [];
 const a=r.answers;const fields=[];
 for(const [id,label] of Object.entries(labels)){
  const [step,key]=id.split('.');let value=a[step]?.[key];
  if(id==='step2.icpType'){if(!profiles.includes(value))continue;}
  else if(id==='step5.activeChannels'){
   // An empty list may mean a skipped question: don't infer zero active channels.
   if(!Array.isArray(value)||!value.length||value.length>20||value.some(x=>!allowedChannels.includes(x?.channel)||x.channel==='custom'))continue;
   value=[...new Set(value.map(x=>x.channel))];
  }else {value=safeText(value,key==='businessName'?160:500);if(!value)continue;}
  fields.push({id,label:tr(r.lang,...label),value});
 }
 return fields;
}
const qs={
 goal:{values:['leads','sales','appointments','retention','mixed','unknown'],es:['Más prospectos','Más ventas','Más citas','Retener clientes','Varias prioridades','No lo sé'],en:['More leads','More sales','More appointments','Customer retention','Several priorities','Not sure']},
 obstacle:{values:['demand','followup','conversion','qualification','capacity','mixed_journey','other','unknown'],es:['Poca demanda','Seguimiento','Conversión','Calificación','Capacidad limitada','Recorridos distintos','Otro','No lo sé'],en:['Low demand','Follow-up','Conversion','Qualification','Limited capacity','Different buyer journeys','Other','Not sure']},
 handling:{values:['manual','automated','hybrid','unknown'],es:['Manual','Automatizada','Combinada','No lo sé'],en:['Manual','Automated','Mixed','Not sure']}
};
function validateAdaptive(a){if(a===undefined)return {};if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).some(k=>!Object.hasOwn(qs,k)||!qs[k].values.includes(a[k])))problem(400,'invalid_answers');return a;}
function optionalQuestions(locale,context,adaptive){
 const key=context?.commercialModelKey;
 const goals=key==='field_preventive_maintenance_b2b'?['¿Qué te interesa mejorar primero: conseguir solicitudes o conservar tu cartera?','What matters first: new inquiries or keeping your existing customers?']:key==='automotive_mixed_retail_and_fleet'?['¿Dónde te interesa crecer: nuevos prospectos, ventas, citas o posventa?','Where would you like to grow: leads, sales, appointments or after-sales?']:['¿Qué resultado te interesa mejorar primero?','Which outcome matters most to you?'];
 const copy={goal:goals,obstacle:['¿Qué obstáculo limita más ese resultado?','Which obstacle most limits that outcome?'],handling:['¿Cómo atiendes y das seguimiento a tus oportunidades?','How do you handle and follow up with opportunities?']};
 return Object.keys(qs).filter(k=>!Object.hasOwn(adaptive,k)).map(k=>({id:k,optional:true,prompt:tr(locale,...copy[k]),options:qs[k].values.map((value,i)=>({value,label:qs[k][locale][i]}))}));
}
const descriptions={
 'Recurrencia preventiva':['Organizar clientes y equipos, acordar revisiones y preparar recordatorios consentidos.','Organize customers and equipment, agree service dates and prepare permissioned reminders.'],
 'Adquisición B2B':['Landing para empresas, formulario de calificación y seguimiento de prospectos; sin asumir que existe capacidad disponible.','A business landing page, qualification form and lead follow-up; verify available capacity first.'],
 'Productividad atención':['Centralizar solicitudes y preparar un bot con base de conocimiento confirmada, agenda y escalamiento humano.','Centralize inquiries and prepare a bot with a verified knowledge base, scheduling and human handoff.'],
 'Particulares':['Captación, calificación, citas y seguimiento de cotizaciones para particulares.','Lead capture, qualification, appointments and quote follow-up for consumers.'],
 'Flotillas':['Separar empresas, decisores, propuestas y seguimiento B2B.','Separate company accounts, decision makers, proposals and B2B follow-up.'],
 'Posventa':['Seguimiento de clientes, recordatorios de servicio y oportunidades de renovación.','Customer follow-up, service reminders and renewal opportunities.'],
 'Captación por segmento':['Landings y formularios diferenciados para estudios y restaurantes si son compradores relevantes.','Separate landing pages and forms for studios and restaurants if relevant buyers.'],
 'Prescriptores':['Organizar arquitectos e interioristas, presentar muestras y dar seguimiento a proyectos.','Organize architects and interior designers, present samples and follow up on projects.'],
 'Cotizaciones y seguimiento':['Calificar proyectos, preparar cotizaciones y ordenar seguimiento antes de ampliar demanda.','Qualify projects, prepare quotes and organize follow-up before expanding demand.']
};
const titleEn={'Recurrencia preventiva':'Preventive service retention','Adquisición B2B':'B2B acquisition','Productividad atención':'Service productivity','Particulares':'Consumer sales','Flotillas':'Fleet sales','Posventa':'After-sales','Captación por segmento':'Segmented acquisition','Prescriptores':'Referral partners','Cotizaciones y seguimiento':'Quotes and follow-up'};
const pilotKeyByOpp={'Recurrencia preventiva':'pilot_preventive_retention','Adquisición B2B':'pilot_b2b_acquisition','Productividad atención':'pilot_service_productivity','Particulares':'pilot_consumer_sales','Flotillas':'pilot_fleet_sales','Posventa':'pilot_after_sales','Captación por segmento':'pilot_segmented_acquisition','Prescriptores':'pilot_referral_partners','Cotizaciones y seguimiento':'pilot_quotes_followup'};
const genericIds=['V11-F022','V11-F030','V11-F057','V11-F099'];
const capEn={
 'V11-F010':'Landing page builder','V11-F015':'Qualification forms','V11-F016':'Custom fields and conditional forms',
 'V11-F021':'Contact capture and advisor assignment','V11-F022':'Contacts, tags and smart lists','V11-F024':'B2B company accounts',
 'V11-F030':'Sales pipelines','V11-F032':'Multiple pipelines','V11-F033':'Online bookings and team calendars',
 'V11-F034':'Confirmations and rescheduling; compatible payments','V11-F039':'Conflict blocking, external event privacy and disconnect alerts',
 'V11-F042':'Automatic Zoom meeting links for appointments','V11-F044':'Service catalog, duration, staff and rooms',
 'V11-F046':'Quote templates and CRM data','V11-F057':'CRM tasks','V11-F058':'Internal notes, mentions and record collaboration',
 'V11-F060':'Unified web chat, email and SMS','V11-F062':'Conversation history and assignment','V11-F064':'Email editor',
 'V11-F065':'Dynamic fields, personalization and fallback values','V11-F070':'Campaign scheduling','V11-F073':'Subscription preference center and category opt-out',
 'V11-F088':'Review requests and monitoring','V11-F098':'Event and condition triggers','V11-F099':'Follow-up and CRM updates',
 'V11-F100':'Date-based triggers','V11-F105':'Knowledge-based automated replies','V11-F106':'Qualification, booking and human handoff',
 'V11-F107':'Intelligent routing','V11-F124':'Course creation, lessons and paid access','V11-F125':'Student content and progress tracking',
 'V11-F126':'Drip release and membership tiers','V11-F129':'Registration pages, formats and reminders','V11-F130':'Attendee follow-up, CRM tracking and conversion',
 'V11-F133':'Centralized portal for documents, invoices and courses','V11-F140':'Inventory control, imagery and catalog management (add-on to verify)',
 'V11-F141':'Shopping cart, checkout and online payments (add-on to verify)','V11-F142':'Order management, statuses and post-purchase experience (add-on to verify)',
 'V11-F146':'External store sync for contacts, orders and transactions (add-on to verify)','V11-F147':'Abandoned cart recovery (add-on to verify)',
 'V11-F149':'Cart and checkout upsell offers (add-on to verify)','V11-F150':'Sales dashboards','V11-F152':'Advisor, funnel and response-speed metrics',
 'V11-F182':'Work orders, quotes and assignments','V11-F183':'Visits, routes and checklists','V11-F184':'Invoicing and collection after service','V11-F197':'Premium prospecting'
};
function publicCap(c,locale){const cond=[c.oferta_growth_historica,c.oferta_scale_historica].some(v=>v!=='✓');return {name:tr(locale,c.capacidad,capEn[c.id_capacidad]??c.capacidad),status:cond?'conditional_or_optional_pending':'historical_catalog_pending',availabilityVerified:false,active:false};}
function publicCapFromCatalog(id,locale){
 const cap=archetypeCatalog.capabilities?.[id];
 if(!cap)return {name:tr(locale,'Capacidad candidata por verificar','Candidate capability pending verification'),status:'conditional_or_optional_pending',availabilityVerified:false,active:false};
 const cond=[cap.growth,cap.scale].some(v=>v!=='✓');
 return {name:tr(locale,cap.name,capEn[id]??cap.name),status:cond?'conditional_or_optional_pending':'historical_catalog_pending',availabilityVerified:false,active:false};
}
function solutions(d,intake){
 const locale=intake.locale,c=d.businessContext,obs=intake.answers.obstacle,goal=intake.answers.goal;
 if(!c.offerSufficiency.sufficient||['ambiguous_industry_clarification','insufficient_offer_orientation'].includes(c.sectorId)||c.contradictionsDetected.length)return [];
 let family=null;
 if(c.sectorId==='commercial_coffee_equipment_service')family='Bruma';
 if(c.commercialModelKey==='automotive_mixed_retail_and_fleet')family='Cumbre';
 // Do not apply bespoke acoustic advice to every uncataloged fabrication business.
 if(c.commercialModelKey==='uncataloged_bespoke_project_fabrication'&&/(ac[uú]stic|acoustic)/i.test(intake.answers.offer.description))family='Senda';
 let selected=matrix.filter(x=>x.case===family&&Object.hasOwn(descriptions,x.opportunity));
 if(family==='Bruma'&&obs==='capacity')selected=selected.filter(x=>x.opportunity!=='Adquisición B2B').sort((a,b)=>Number(b.opportunity==='Productividad atención')-Number(a.opportunity==='Productividad atención'));
 if(family==='Bruma'&&obs!=='capacity'&&goal==='leads')selected.sort((a,b)=>Number(b.opportunity==='Adquisición B2B')-Number(a.opportunity==='Adquisición B2B'));
 if(family==='Senda'&&obs==='capacity')selected=selected.filter(x=>x.opportunity==='Cotizaciones y seguimiento');
 if(family==='Cumbre'&&obs==='capacity')selected=[];
 if(selected.length){
  return selected.map(x=>({key:pilotKeyByOpp[x.opportunity]??x.opportunity,title:tr(locale,x.opportunity,titleEn[x.opportunity]),example:tr(locale,...descriptions[x.opportunity]),capabilities:x.capabilities.map(cap=>publicCap(cap,locale)),status:'proposal_to_validate',...((obs==='capacity')?{capacityCaution:true}:{})}));
 }
 // Six additional archetypes via selector.mjs (preserves 3 pilot families and generic fallback).
 if(!family){
  const extended=proposeArchetype(c,intake);
  if(extended.length){
   return extended.map(p=>({key:p.key,title:p.title,example:p.example,dependencies:p.dependencies,indicator:p.indicator,condition:p.condition,capabilities:p.capabilityIds.map(id=>publicCapFromCatalog(id,locale)),status:'proposal_to_validate',...(p.capacityCaution?{capacityCaution:true}:{})}));
  }
 }
 const caps=[...new Map(matrix.flatMap(x=>x.capabilities).map(x=>[x.id_capacidad,x])).values()].filter(x=>genericIds.includes(x.id_capacidad));
 return [{key:'generic_followup',title:tr(locale,'Organizar el seguimiento','Organize follow-up'),example:tr(locale,'Explorar un registro de oportunidades, tareas y seguimiento autorizado según el proceso confirmado.','Explore an opportunity register, tasks and permissioned follow-up based on the confirmed process.'),capabilities:caps.map(x=>publicCap(x,locale)),status:'proposal_to_validate',...(obs==='capacity'?{capacityCaution:true}:{})}];
}
export function createPartialPreview(r,input,{timestamp=new Date().toISOString()}={}){
 const found=checkRecovery(r);if(!Number.isSafeInteger(input.sourceVersion)||input.sourceVersion<0||input.sourceVersion!==r.version)problem(409,'session_conflict');
 const fields=confirmationFields(r),ids=input.confirmed;
 if(!Array.isArray(ids)||ids.length>Object.keys(labels).length||new Set(ids).size!==ids.length||ids.some(x=>!fields.some(f=>f.id===x)))problem(400,'invalid_confirmation');
 const adaptive=validateAdaptive(input.optionalAnswers);
 const fallbackLocale=input.locale===undefined?'es':['es','en'].includes(input.locale)?input.locale:problem(400,'invalid_answers');
 const locale=found?r.lang:fallbackLocale;
 const answers=found?r.answers:{};
 // Only explicit confirmations and enum choices reach the engine. No email, phone, URL, draft payload, plan or activation flags.
 const projected=buildIntake({answers,locale,review:{goal:adaptive.goal},adaptation:{obstacle:adaptive.obstacle,handling:adaptive.handling},confirmedPaths:[...ids,...(Object.hasOwn(adaptive,'goal')?['review.goal']:[]),...(Object.hasOwn(adaptive,'obstacle')?['adaptation.obstacle']:[]),...(Object.hasOwn(adaptive,'handling')?['adaptation.handling']:[])]});
 const flags={operationalPreparationStarted:false,functionalReady:false,trialStarted:false,automationsActive:false};
 const base={sourceVersion:r.version,mode:'offline_lab',saved:false,flags,questions:optionalQuestions(locale,null,adaptive),notice:tr(locale,'Propuesta de orientación; funciones sujetas a certificación y condiciones comerciales. No se activa ningún servicio.','Exploratory proposal; capabilities subject to certification and commercial conditions. No service is activated.')};
 if(!projected.intake)return {...base,status:'needs_minimum',orientation:tr(locale,'Para relacionar Growth OS con tu negocio, confirma tu oferta. Podemos explorar captación, atención y seguimiento sin asumir tu industria.','To relate Growth OS to your business, confirm your offer. We can explore acquisition, service and follow-up without assuming an industry.'),opportunities:[],opportunitiesSixElements:[],missing:projected.missing};
 if(validateSchema(intakeSchema,projected.intake).length)problem(400,'invalid_confirmation');
 const d=generateDiagnosticV11(projected.intake,{timestamp});
 if(validateSchema(outputSchema,d).length)problem(503,'preview_unavailable');
 const c=d.businessContext;
 const ambiguous=['ambiguous_industry_clarification','insufficient_offer_orientation'].includes(c.sectorId)||!c.offerSufficiency.sufficient;
 const orientation=ambiguous?tr(locale,'Antes de recomendar una configuración concreta, conviene identificar qué oferta y comprador son prioritarios. Puedes ajustar la descripción existente o continuar con orientación general.','Before recommending a specific setup, identify the priority offer and buyer. You can refine your existing description or continue with general guidance.'):tr(locale,'Exploramos oportunidades según la información confirmada; puedes continuar sin responder las preguntas opcionales.','We explore opportunities based on confirmed information; you can continue without answering optional questions.');
 const opps=solutions(d,projected.intake);
 return {...base,status:'partial_preview',industry:c.industryDisplay,classification:c.classificationProvenance,questions:optionalQuestions(locale,c,adaptive),opportunities:opps,opportunitiesSixElements:buildSixElementOpportunities(d,opps,projected.intake,matrix),diagnosticSectionCount:d.sections.length,orientation};
}
// Deterministic full 14-section + 6-element candidate projection (offline LAB, zero paid AI, inactive proposal).
export function createFullDiagnosticCandidate(r,input,{timestamp=new Date().toISOString()}={}){
 const found=checkRecovery(r);if(!Number.isSafeInteger(input.sourceVersion)||input.sourceVersion<0||input.sourceVersion!==r.version)problem(409,'session_conflict');
 const fields=confirmationFields(r),ids=input.confirmed;
 if(!Array.isArray(ids)||ids.length>Object.keys(labels).length||new Set(ids).size!==ids.length||ids.some(x=>!fields.some(f=>f.id===x)))problem(400,'invalid_confirmation');
 const adaptive=validateAdaptive(input.optionalAnswers);
 const fallbackLocale=input.locale===undefined?'es':['es','en'].includes(input.locale)?input.locale:problem(400,'invalid_answers');
 const locale=found?r.lang:fallbackLocale;
 const answers=found?r.answers:{};
 const projected=buildIntake({answers,locale,review:{goal:adaptive.goal},adaptation:{obstacle:adaptive.obstacle,handling:adaptive.handling},confirmedPaths:[...ids,...(Object.hasOwn(adaptive,'goal')?['review.goal']:[]),...(Object.hasOwn(adaptive,'obstacle')?['adaptation.obstacle']:[]),...(Object.hasOwn(adaptive,'handling')?['adaptation.handling']:[])]});
 const flags={operationalPreparationStarted:false,functionalReady:false,trialStarted:false,automationsActive:false};
 if(!projected.intake)return {sourceVersion:r.version,mode:'offline_lab',status:'needs_minimum',contractStatus:'candidate_not_frozen',aiUsed:false,saved:false,flags,opportunitiesSixElements:[],sectionCount:0,sections:[],preTrialGates:[],markdown:'',orientation:tr(locale,'Para generar el borrador completo de 14 secciones, confirma primero tu oferta y nombre de negocio.','To generate the full 14-section draft, confirm your business name and offer first.'),missing:projected.missing,notice:tr(locale,'Sin datos suficientes confirmados; no se inventa empresa ni sector.','Insufficient confirmed data; no company or sector is invented.')};
 if(validateSchema(intakeSchema,projected.intake).length)problem(400,'invalid_confirmation');
 const d=generateDiagnosticV11(projected.intake,{timestamp});
 if(validateSchema(outputSchema,d).length)problem(503,'preview_unavailable');
 const opps=solutions(d,projected.intake);
 return projectFullDiagnosticCandidate(d,projected.intake,opps,matrix,r.version,{requestedPlan:r.plan??''});
}
function computeDiagnosticInputFingerprint({version,locale,ids,adaptive,intake}){
 return createHash('sha256')
  .update(JSON.stringify({v:version,l:locale,ids:[...ids].sort(),opt:adaptive,b:intake.answers.businessName,o:intake.answers.offer.description}))
  .digest('hex');
}
function isDurableEnrichmentStore(store){
 return Boolean(store&&store.distributedDurableControl===true&&typeof store.claim==='function'&&typeof store.complete==='function'&&typeof store.status==='function'&&typeof store.cancel==='function');
}
// STRICTLY NON-BLOCKING full diagnostic delivery:
// - NEVER awaits an LLM provider inside `full_candidate` or `save_context`!
// - Immediately delivers the deterministic 14-section diagnostic (<50ms) OR an already-completed durable enriched projection.
// - Returns an honest `enrichment` state descriptor (`disabled` by default; `available`/`running`/`completed`/`fallback` when enabled + durable store exists).
export async function createFullDiagnosticCandidateWithAI(
 r,
 input,
 {
  timestamp=new Date().toISOString(),
  env={},
  budgetStore=null,
  enrichmentStore=null,
  businessScopeHash=null,
  contextRevision=0,
 }={}
){
 const found=checkRecovery(r);if(!Number.isSafeInteger(input.sourceVersion)||input.sourceVersion<0||input.sourceVersion!==r.version)problem(409,'session_conflict');
 const fields=confirmationFields(r),ids=input.confirmed;
 if(!Array.isArray(ids)||ids.length>Object.keys(labels).length||new Set(ids).size!==ids.length||ids.some(x=>!fields.some(f=>f.id===x)))problem(400,'invalid_confirmation');
 const adaptive=validateAdaptive(input.optionalAnswers);
 const fallbackLocale=input.locale===undefined?'es':['es','en'].includes(input.locale)?input.locale:problem(400,'invalid_answers');
 const locale=found?r.lang:fallbackLocale;
 const answers=found?r.answers:{};
 const projected=buildIntake({answers,locale,review:{goal:adaptive.goal},adaptation:{obstacle:adaptive.obstacle,handling:adaptive.handling},confirmedPaths:[...ids,...(Object.hasOwn(adaptive,'goal')?['review.goal']:[]),...(Object.hasOwn(adaptive,'obstacle')?['adaptation.obstacle']:[]),...(Object.hasOwn(adaptive,'handling')?['adaptation.handling']:[])]});
 const flags={operationalPreparationStarted:false,functionalReady:false,trialStarted:false,automationsActive:false};
 if(!projected.intake)return {sourceVersion:r.version,mode:'offline_lab',status:'needs_minimum',contractStatus:'candidate_not_frozen',aiUsed:false,aiExecution:{commercialExecutionEnabled:false,executionOutcome:'skipped_needs_minimum',generationMode:'local_deterministic_compositional',fallbackUsed:false,modelAssignedByPlan:false,candidateApprovalStatus:'pending_final_owner_approval'},enrichment:{status:'disabled',eligible:false,jobId:null,sourceVersion:r.version,contextRevision,reason:'skipped_needs_minimum'},saved:false,flags,opportunitiesSixElements:[],sectionCount:0,sections:[],preTrialGates:[],markdown:'',orientation:tr(locale,'Para generar el borrador completo de 14 secciones, confirma primero tu oferta y nombre de negocio.','To generate the full 14-section draft, confirm your business name and offer first.'),missing:projected.missing,notice:tr(locale,'Sin datos suficientes confirmados; no se inventa empresa ni sector.','Insufficient confirmed data; no company or sector is invented.')};
 if(validateSchema(intakeSchema,projected.intake).length)problem(400,'invalid_confirmation');

 const serverCfg=resolveServerAiConfig(env);
 const synthCfg=resolveSyntheticHostedHarnessConfig(env);
 const storeCap=assertCommercialReservationCapability(budgetStore);
 const hasDurableEnrichment=isDurableEnrichmentStore(enrichmentStore);
 const hasValidScope=typeof businessScopeHash==='string'&&/^[0-9a-f]{64}$/.test(businessScopeHash);
 const inputFingerprint=computeDiagnosticInputFingerprint({version:r.version,locale,ids,adaptive,intake:projected.intake});

 const commercialReady=
  serverCfg.commercialExecutionEnabled&&
  storeCap.commercialExecutionAllowed&&
  hasDurableEnrichment&&
  hasValidScope&&
  serverCfg.valid&&
  serverCfg.hasProviderKey;

 const syntheticReady=
  !commercialReady&&
  synthCfg.enabled&&
  Boolean(budgetStore?.distributedTransactionalControl===true)&&
  budgetStore?.policyKey===DEFAULT_SYNTHETIC_POLICY_KEY&&
  hasDurableEnrichment&&
  hasValidScope&&
  serverCfg.valid;

 const enrichmentReady=commercialReady||syntheticReady;

 const disabledReason=!serverCfg.commercialExecutionEnabled
  ?'commercial_ai_disabled_by_default'
  :!storeCap.commercialExecutionAllowed
   ?'commercial_blocked_no_distributed_reservation'
   :!hasDurableEnrichment
    ?'durable_enrichment_store_missing'
    :!hasValidScope
     ?'business_scope_required'
     :!serverCfg.valid
      ?serverCfg.reason
      :'missing_provider_key';

 // Fast non-blocking recovery check: if a validated enriched diagnostic already completed for this exact revision, return it immediately!
 let existingJob=null;
 if(enrichmentReady){
  try{
   existingJob=await enrichmentStore.status({
    businessScopeHash,
    sourceVersion:r.version,
    contextRevision,
    inputFingerprint,
   });
   if(existingJob?.status==='completed'&&existingJob.resultPayload?.aiUsed===true){
    return {
     ...existingJob.resultPayload,
     enrichment:{
      status:'completed',
      eligible:true,
      jobId:existingJob.jobId,
      sourceVersion:r.version,
      contextRevision,
      inputFingerprint,
      recovered:true,
     },
    };
   }
  }catch{
   existingJob=null;
  }
 }

 // Always deliver deterministic 14-section diagnostic immediately (ZERO blocking LLM wait!).
 const d=generateDiagnosticV11(projected.intake,{timestamp});
 if(validateSchema(outputSchema,d).length)problem(503,'preview_unavailable');
 const opps=solutions(d,projected.intake);
 const jobId=enrichmentReady
  ?buildProviderIndependentJobId({businessScopeHash,sourceVersion:r.version,contextRevision,inputFingerprint})
  :null;
 const enrichmentStatus=!enrichmentReady
  ?'disabled'
  :!existingJob||existingJob.status==='idle'
   ?'available'
   :existingJob.status;

 const det=projectFullDiagnosticCandidate(d,projected.intake,opps,matrix,r.version,{
  requestedPlan:r.plan??'',
  aiMeta:{
   aiUsed:false,
   commercialExecutionEnabled:commercialReady,
   executionOutcome:enrichmentReady?'deterministic_ready_enrichment_decoupled':disabledReason,
   fallbackUsed:enrichmentStatus==='fallback'||enrichmentStatus==='failed_timeout',
   candidateApprovalStatus:serverCfg.candidateApprovalStatus,
  },
 });

 return {
  ...det,
  enrichment:{
   status:enrichmentStatus,
   eligible:enrichmentReady&&enrichmentStatus==='available',
   jobId,
   sourceVersion:r.version,
   contextRevision,
   inputFingerprint,
   ...(enrichmentReady?{}:{reason:disabledReason}),
   ...(existingJob?.fallbackReason?{fallbackReason:existingJob.fallbackReason}:{}),
  },
 };
}

// Decoupled durable enrichment execution (runs ONLY via explicit `enrichment_run` request AFTER deterministic value is already shown;
// NEVER launches abandoned promises after responding; timeout compatible with GPT Sol / Gemini Neon latencies (default 95s,
// clamped <= 105s under Fluid Compute maxDuration=120s, lease=120s); enforces provider-independent idempotency,
// mandatory stable business scope, STRICT FAIL-CLOSED revision verification + transactional DB revision fencing,
// lease expiration inside complete, and strict guardrail rejection).
export async function runDecoupledDiagnosticEnrichment(
 r,
 input,
 {
  timestamp=new Date().toISOString(),
  env={},
  budgetStore=null,
  enrichmentStore=null,
  fetcher=fetch,
  aiRunner=runDiagnosticWithAIFallback,
  businessScopeHash=null,
  sessionHash=null,
  requireDbRevisionCheck=false,
  contextRevision=0,
  recoverCurrentRevision=null,
  timeoutMs=undefined,
  leaseSeconds=undefined,
 }={}
){
 const found=checkRecovery(r);if(!Number.isSafeInteger(input.sourceVersion)||input.sourceVersion<0||input.sourceVersion!==r.version)problem(409,'session_conflict');
 if(input.contextRevision!==undefined&&(!Number.isSafeInteger(input.contextRevision)||input.contextRevision!==contextRevision))problem(409,'context_mismatch');
 const fields=confirmationFields(r),ids=input.confirmed;
 if(!Array.isArray(ids)||ids.length>Object.keys(labels).length||new Set(ids).size!==ids.length||ids.some(x=>!fields.some(f=>f.id===x)))problem(400,'invalid_confirmation');
 const adaptive=validateAdaptive(input.optionalAnswers);
 const fallbackLocale=input.locale===undefined?'es':['es','en'].includes(input.locale)?input.locale:problem(400,'invalid_answers');
 const locale=found?r.lang:fallbackLocale;
 const answers=found?r.answers:{};
 const projected=buildIntake({answers,locale,review:{goal:adaptive.goal},adaptation:{obstacle:adaptive.obstacle,handling:adaptive.handling},confirmedPaths:[...ids,...(Object.hasOwn(adaptive,'goal')?['review.goal']:[]),...(Object.hasOwn(adaptive,'obstacle')?['adaptation.obstacle']:[]),...(Object.hasOwn(adaptive,'handling')?['adaptation.handling']:[])]});
 if(!projected.intake)return {status:'disabled',applied:false,reason:'skipped_needs_minimum'};
 if(validateSchema(intakeSchema,projected.intake).length)problem(400,'invalid_confirmation');

 const serverCfg=resolveServerAiConfig(env);
 const synthCfg=resolveSyntheticHostedHarnessConfig(env);
 const storeCap=assertCommercialReservationCapability(budgetStore);
 const hasDurableEnrichment=isDurableEnrichmentStore(enrichmentStore);
 const hasValidScope=typeof businessScopeHash==='string'&&/^[0-9a-f]{64}$/.test(businessScopeHash);

 const commercialReady=
  serverCfg.commercialExecutionEnabled&&
  storeCap.commercialExecutionAllowed&&
  hasDurableEnrichment&&
  hasValidScope&&
  serverCfg.valid&&
  serverCfg.hasProviderKey;

 const syntheticReady=
  !commercialReady&&
  synthCfg.enabled&&
  Boolean(budgetStore?.distributedTransactionalControl===true)&&
  budgetStore?.policyKey===DEFAULT_SYNTHETIC_POLICY_KEY&&
  hasDurableEnrichment&&
  hasValidScope&&
  serverCfg.valid;

 if(!commercialReady&&!syntheticReady){
  const reason=!serverCfg.commercialExecutionEnabled
   ?'commercial_ai_disabled_by_default'
   :!storeCap.commercialExecutionAllowed
    ?'commercial_blocked_no_distributed_reservation'
    :!hasDurableEnrichment
     ?'durable_enrichment_store_missing'
     :!hasValidScope
      ?'business_scope_required'
      :!serverCfg.valid
       ?serverCfg.reason
       :'missing_provider_key';
  return {status:'disabled',applied:false,reason};
 }

 const inputFingerprint=computeDiagnosticInputFingerprint({version:r.version,locale,ids,adaptive,intake:projected.intake});
 const jobId=buildProviderIndependentJobId({businessScopeHash,sourceVersion:r.version,contextRevision,inputFingerprint});
 const caseRef=`diag_${inputFingerprint.slice(0,16)}`;
 const resolvedTimeoutDefault=resolveCommercialTimeoutMs(env);
 const boundedTimeoutMs=Math.min(
  typeof timeoutMs==='number'&&Number.isFinite(timeoutMs)&&timeoutMs>0?timeoutMs:resolvedTimeoutDefault,
  MAX_COMMERCIAL_TIMEOUT_MS
 );
 const effectiveLeaseSeconds=
  Number.isSafeInteger(leaseSeconds)&&leaseSeconds>=MIN_ENRICHMENT_LEASE_SECONDS&&leaseSeconds<=MAX_ENRICHMENT_LEASE_SECONDS
   ?leaseSeconds
   :Math.min(MAX_ENRICHMENT_LEASE_SECONDS,Math.max(DEFAULT_ENRICHMENT_LEASE_SECONDS,Math.ceil(boundedTimeoutMs/1000)+25));
 const validSessionHash=typeof sessionHash==='string'&&/^[0-9a-f]{64}$/.test(sessionHash)?sessionHash:null;
 const enforceDbRevCheck=requireDbRevisionCheck===true;

 const buildDeterministicFallbackCandidate=(outcome,rawReason)=>{
  const det=generateDiagnosticV11(projected.intake,{timestamp});
  det.generationMode='rules_fallback';
  det.versions.modelVersion=null;
  const opps=solutions(det,projected.intake);
  return {
   ...projectFullDiagnosticCandidate(det,projected.intake,opps,matrix,r.version,{
    requestedPlan:r.plan??'',
    aiMeta:{
     aiUsed:false,
     commercialExecutionEnabled:commercialReady,
     executionOutcome:outcome,
     fallbackUsed:true,
     candidateApprovalStatus:serverCfg.candidateApprovalStatus,
    },
   }),
   enrichment:{
    status:outcome==='failed_timeout'?'failed_timeout':'fallback',
    eligible:false,
    jobId,
    sourceVersion:r.version,
    contextRevision,
    inputFingerprint,
    fallbackReason:rawReason,
   },
  };
 };

 let claim;
 try{
  claim=await enrichmentStore.claim({
   businessScopeHash,
   jobId,
   sourceVersion:r.version,
   contextRevision,
   inputFingerprint,
   locale,
   leaseSeconds:effectiveLeaseSeconds,
  });
 }catch{
  return {status:'fallback',applied:false,jobId,fallbackUsed:true,fallbackReason:'enrichment_claim_unavailable'};
 }

 if(claim.status==='already_completed'){
  return {status:'completed',applied:true,deduplicated:true,jobId,fullCandidate:claim.resultPayload};
 }
 if(claim.status==='already_running'){
  return {status:'running',applied:false,deduplicated:true,jobId,leaseExpiresAt:claim.leaseExpiresAt};
 }
 if(claim.status==='terminal'){
  return {status:claim.finalStatus||'fallback',applied:false,deduplicated:true,jobId,fallbackReason:claim.fallbackReason??null};
 }
 if(claim.status!=='claimed'){
  return {status:'fallback',applied:false,jobId,fallbackUsed:true,fallbackReason:claim.reason||'enrichment_claim_denied'};
 }

 let aiRes=null;
 try{
  aiRes=await aiRunner({
   intake:projected.intake,
   caseId:caseRef,
   ledger:budgetStore,
   env,
   fetcher,
   timeoutMs:boundedTimeoutMs,
   executionContext:syntheticReady?'lab_synthetic':'commercial',
   syntheticHarness:syntheticReady?synthCfg:null,
   idempotencyKey:jobId,
   businessScopeHash,
  });
 }catch(err){
  aiRes={output:null,meta:{executionOutcome:'fallback_after_unexpected_error',fallbackReason:String(err?.message||err)}};
 }

 // P0-3 STRICT FAIL-CLOSED fencing check BEFORE committing or returning:
 // If live context revision cannot be verified (missing callback, thrown error, or malformed response),
 // NEVER commit or expose the AI output! Always discard cleanly and return deterministic fallback.
 let currentSourceVersion=null;
 let currentContextRevision=null;
 let revisionVerified=false;
 if(typeof recoverCurrentRevision==='function'){
  try{
   const fresh=await recoverCurrentRevision();
   if(Number.isSafeInteger(fresh?.sourceVersion)&&fresh.sourceVersion>=0&&Number.isSafeInteger(fresh?.contextRevision)&&fresh.contextRevision>=0){
    currentSourceVersion=fresh.sourceVersion;
    currentContextRevision=fresh.contextRevision;
    revisionVerified=true;
   }
  }catch{
   revisionVerified=false;
  }
 }

 const expectedAcceptedOutcome=syntheticReady?'lab_synthetic_accepted':'commercial_ai_accepted';
 const accepted=
  aiRes?.meta?.executionOutcome===expectedAcceptedOutcome&&
  aiRes.output&&
  aiRes.output.generationMode==='batched_ai_assisted'&&
  validateSchema(outputSchema,aiRes.output).length===0;

 if(accepted&&!revisionVerified){
  try{
   await enrichmentStore.complete({
    businessScopeHash,
    jobId,
    claimToken:claim.claimToken,
    currentSourceVersion:r.version,
    currentContextRevision:contextRevision,
    outcome:'fallback',
    resultPayload:null,
    fallbackReason:'revision_verification_unavailable',
    sessionHash:validSessionHash,
    requireDbRevisionCheck:false,
   });
  }catch{
   // Even if persistence is temporarily unreachable, fail closed and never return unverified AI output.
  }
  return {
   status:'fallback',
   applied:false,
   staleRejected:true,
   fallbackUsed:true,
   jobId,
   fallbackReason:'revision_verification_unavailable',
   fullCandidate:buildDeterministicFallbackCandidate('revision_verification_unavailable','revision_verification_unavailable'),
  };
 }

 if(accepted){
  const opps=solutions(aiRes.output,projected.intake);
  const enrichedCandidate={
   ...projectFullDiagnosticCandidate(aiRes.output,projected.intake,opps,matrix,r.version,{
    requestedPlan:r.plan??'',
    aiMeta:{
     aiUsed:true,
     commercialExecutionEnabled:commercialReady,
     executionOutcome:expectedAcceptedOutcome,
     fallbackUsed:false,
     candidateApprovalStatus:aiRes.meta.candidateApprovalStatus,
    },
   }),
   enrichment:{
    status:'completed',
    eligible:true,
    jobId,
    sourceVersion:r.version,
    contextRevision,
    inputFingerprint,
   },
  };
  let committed;
  try{
   committed=await enrichmentStore.complete({
    businessScopeHash,
    jobId,
    claimToken:claim.claimToken,
    currentSourceVersion,
    currentContextRevision,
    outcome:'completed',
    resultPayload:enrichedCandidate,
    fallbackReason:null,
    sessionHash:validSessionHash,
    requireDbRevisionCheck:enforceDbRevCheck,
   });
  }catch{
   return {status:'fallback',applied:false,fallbackUsed:true,jobId,fallbackReason:'enrichment_commit_unavailable'};
  }
  if(committed.applied!==true){
   // Context changed (in pre-check OR transactionally inside DB), lease expired inside complete,
   // or job was logically cancelled while AI ran -> discard stale AI output cleanly!
   return {
    status:committed.finalStatus||(committed.reason==='lease_expired'?'failed_timeout':'superseded'),
    applied:false,
    staleRejected:true,
    ...(committed.reason?{reason:committed.reason}:{}),
    jobId,
   };
  }
  return {
   status:'completed',
   applied:true,
   jobId,
   fullCandidate:enrichedCandidate,
  };
 }

 // Rejected by guardrails, schema, D1-D12, timeout, cap, or transport error:
 // NEVER return or persist the rejected AI payload! Always return honest deterministic fallback.
 const rawReason=String(aiRes?.meta?.rejectionStage||aiRes?.meta?.executionOutcome||aiRes?.meta?.fallbackReason||'fallback');
 const timedOut=/timeout|abort/i.test(String(aiRes?.meta?.fallbackReason||''));
 const terminalOutcome=timedOut?'failed_timeout':'fallback';
 let committed={status:'fallback'};
 try{
  committed=await enrichmentStore.complete({
   businessScopeHash,
   jobId,
   claimToken:claim.claimToken,
   currentSourceVersion:currentSourceVersion??r.version,
   currentContextRevision:currentContextRevision??contextRevision,
   outcome:terminalOutcome,
   resultPayload:null,
   fallbackReason:rawReason,
   sessionHash:validSessionHash,
   requireDbRevisionCheck:false,
  });
 }catch{
  committed={status:'fallback'};
 }

 if(committed.status==='stale_rejected'){
  return {
   status:committed.finalStatus||(committed.reason==='lease_expired'?'failed_timeout':'superseded'),
   applied:false,
   staleRejected:true,
   ...(committed.reason?{reason:committed.reason}:{}),
   jobId,
  };
 }

 const fallbackCandidate=buildDeterministicFallbackCandidate(
  aiRes?.meta?.executionOutcome||'fallback_after_transport_or_validation_error',
  rawReason
 );
 fallbackCandidate.enrichment.status=terminalOutcome;

 return {
  status:terminalOutcome,
  applied:false,
  fallbackUsed:true,
  jobId,
  fallbackReason:rawReason,
  fullCandidate:fallbackCandidate,
 };
}
const STRATEGY_CHANNELS=['calendar','email','whatsapp','social','payments','ai'];
const ALLOWED_PLANS=['','growth','scale'];
const PILOT_OPP_BY_KEY=Object.fromEntries(Object.entries(pilotKeyByOpp).map(([opp,key])=>[key,opp]));
function lookupCapabilityIdsForPublicOpp(opp,d,intake){
 if(opp.key==='generic_followup')return genericIds.slice();
 const origOppName=PILOT_OPP_BY_KEY[opp.key];
 if(origOppName){
  const foundRow=matrix.find(x=>x.opportunity===origOppName);
  if(foundRow)return foundRow.capabilities.map(c=>c.id_capacidad);
 }
 const ext=proposeArchetype(d.businessContext,intake).find(p=>p.key===opp.key);
 return ext?ext.capabilityIds.slice():[];
}
// Server-verified commercial preparation draft combining preparation-extension.mjs (6 new archetypes),
// explicit delegation for the 3 pilot families + generic fallback, and MATRIZ-ALTA-Y-COBROS module checklist.
// Never persists to DB (saved:false), never assigns a plan by inference, never triggers GHL/Meta/Stripe.
export function createPreparationDraft(r,input,{serverContextRevision=0,timestamp=new Date().toISOString()}={}){
 const found=checkRecovery(r);
 if(!Number.isSafeInteger(input.sourceVersion)||input.sourceVersion<0||input.sourceVersion!==r.version)problem(409,'session_conflict');
 if(!Number.isSafeInteger(input.selectionRevision)||input.selectionRevision<0||input.selectionRevision!==serverContextRevision)problem(409,'context_mismatch');
 const fields=confirmationFields(r),ids=input.confirmed;
 if(!Array.isArray(ids)||ids.length>Object.keys(labels).length||new Set(ids).size!==ids.length||ids.some(x=>!fields.some(f=>f.id===x)))problem(400,'invalid_confirmation');
 const adaptive=validateAdaptive(input.optionalAnswers);
 const fallbackLocale=input.locale===undefined?'es':['es','en'].includes(input.locale)?input.locale:problem(400,'invalid_answers');
 const locale=found?r.lang:fallbackLocale;
 const answers=found?r.answers:{};
 const requestedPlan=input.requestedPlan===undefined?(ALLOWED_PLANS.includes(r.plan??'')?(r.plan??''):''):ALLOWED_PLANS.includes(input.requestedPlan)?input.requestedPlan:problem(400,'invalid_answers');
 const selectedKeys=input.selectedKeys===undefined?[]:input.selectedKeys;
 if(!Array.isArray(selectedKeys)||selectedKeys.length>3||new Set(selectedKeys).size!==selectedKeys.length||selectedKeys.some(k=>typeof k!=='string'||!k.trim()))problem(400,'invalid_answers');
 const requiredChannels=input.requiredChannels===undefined?[]:input.requiredChannels;
 if(!Array.isArray(requiredChannels)||requiredChannels.length>STRATEGY_CHANNELS.length||new Set(requiredChannels).size!==requiredChannels.length||requiredChannels.some(c=>!STRATEGY_CHANNELS.includes(c)))problem(400,'invalid_answers');
 const deferredModules=input.deferredModules===undefined?[]:input.deferredModules;
 if(!Array.isArray(deferredModules)||new Set(deferredModules).size!==deferredModules.length||deferredModules.some(m=>!OPTIONAL_PREPARATION_MODULE_IDS.includes(m)))problem(400,'invalid_answers');
 const sharedSocialIdentity=input.sharedSocialIdentity===true;

 const projected=buildIntake({answers,locale,review:{goal:adaptive.goal},adaptation:{obstacle:adaptive.obstacle,handling:adaptive.handling},confirmedPaths:[...ids,...(Object.hasOwn(adaptive,'goal')?['review.goal']:[]),...(Object.hasOwn(adaptive,'obstacle')?['adaptation.obstacle']:[]),...(Object.hasOwn(adaptive,'handling')?['adaptation.handling']:[])]});
 const flags={operationalPreparationStarted:false,functionalReady:false,trialStarted:false,automationsActive:false};
 if(!projected.intake){
  const modSpec=buildPreparationModules({locale,capabilityIds:[],requiredChannels,deferredModules,goal:adaptive.goal??'unknown',sharedSocialIdentity});
  return {schemaVersion:'growth-preparation-draft/0.1',status:'needs_minimum',sourceVersion:r.version,contextRevision:serverContextRevision,requestedPlan:requestedPlan||null,opportunities:[],workItems:[],capabilityChecks:[],prerequisites:['verified_owner','country_currency_timezone','current_plan_and_explicit_consent','channel_permissions_and_connections','functional_ready_and_kickoff'].map(id=>({id,verified:false})),preparationModules:modSpec,delegatedToExistingPlan:false,persistenceNotice:tr(locale,'Borrador en memoria (no guardado en base de datos). Confirma tu oferta para preparar prioridades específicas.','In-memory draft (not saved to database). Confirm your offer to prepare specific priorities.'),executionAllowed:false,activationAllowed:false,operationalPreparationStarted:false,trialStarted:false,functionalReady:false,saved:false,aiUsed:false,flags};
 }
 if(validateSchema(intakeSchema,projected.intake).length)problem(400,'invalid_confirmation');
 const d=generateDiagnosticV11(projected.intake,{timestamp});
 if(validateSchema(outputSchema,d).length)problem(503,'preview_unavailable');
 const opps=solutions(d,projected.intake);
 const extProposals=proposeArchetype(d.businessContext,projected.intake);
 const usesExtension=extProposals.length>0;

 let draft;
 let capabilityIdsForModules=[];
 if(usesExtension){
  const validExtKeys=new Set(extProposals.map(p=>p.key));
  if(selectedKeys.some(k=>!validExtKeys.has(k)))problem(400,'invalid_answers');
  try{
   const ext=prepareExtension({intake:projected.intake,sourceVersion:Math.max(1,r.version),selectionVersion:Math.max(1,r.version),contextRevision:serverContextRevision,selectionRevision:serverContextRevision,requestedPlan,selectedKeys,precomputedDiagnostic:d});
   draft={...ext,sourceVersion:r.version,delegatedToExistingPlan:false};
   capabilityIdsForModules=ext.capabilityChecks.map(c=>c.id);
  }catch(err){
   if(['stale_source'].includes(err?.message))problem(409,'session_conflict');
   if(['stale_context'].includes(err?.message))problem(409,'context_mismatch');
   problem(400,'invalid_answers');
  }
 }else{
  const oppByKey=new Map(opps.map(o=>[o.key,o]));
  if(selectedKeys.some(k=>!oppByKey.has(k)))problem(400,'invalid_answers');
  const blocked=!d.businessContext.offerSufficiency.sufficient||d.businessContext.contradictionsDetected.length>0||['ambiguous_industry_clarification','insufficient_offer_orientation'].includes(d.businessContext.sectorId);
  const selectedOpps=selectedKeys.map(k=>oppByKey.get(k));
  const sixList=buildSixElementOpportunities(d,selectedOpps,projected.intake,matrix);
  const capMap=new Map();
  const workItems=selectedOpps.map((o,i)=>{
   const capIds=lookupCapabilityIdsForPublicOpp(o,d,projected.intake);
   for(const id of capIds){
    const cat=archetypeCatalog.capabilities?.[id];
    if(!capMap.has(id)){
     const historical=requestedPlan&&cat?cat[requestedPlan]:null;
     capMap.set(id,{id,name:cat?tr(locale,cat.name,capEn[id]??cat.name):tr(locale,id,capEn[id]??id),historicalPlanCondition:historical,commercialStatus:historical==='✓'?'historically_listed_verify_current':historical?'conditional_verify_current':'plan_pending',certification:'not_run',availabilityVerified:false,active:false,opportunityKeys:[]});
    }
    capMap.get(id).opportunityKeys.push(o.key);
   }
   return {key:o.key,title:o.title,proposal:o.example,prerequisites:sixList[i]?.sixElements?.preparation?.prerequisites??'',measurement:sixList[i]?.sixElements?.measurableImpact?.proposedKpi??'',baseline:null,target:null,commercialCondition:o.condition??'verify_current_offer',mode:'review_only',state:'not_started',capabilityIds:capIds};
  });
  capabilityIdsForModules=[...capMap.keys()];
  draft={
   schemaVersion:'growth-preparation-extension/0.1',
   status:blocked?'clarification_required':'delegate_existing_plan',
   sourceVersion:r.version,
   contextRevision:serverContextRevision,
   requestedPlan:requestedPlan||null,
   opportunities:opps.map(o=>({key:o.key,title:o.title,selected:selectedKeys.includes(o.key)})),
   workItems,
   capabilityChecks:[...capMap.values()],
   prerequisites:['verified_owner','country_currency_timezone','current_plan_and_explicit_consent','channel_permissions_and_connections','functional_ready_and_kickoff'].map(id=>({id,verified:false})),
   note:tr(locale,'Arquetipo atendido por el flujo base buildPlan; selección mostrada sólo como borrador de revisión sin activación.','Archetype handled by existing buildPlan flow; selection shown as review-only draft without activation.'),
   delegatedToExistingPlan:true,
   executionAllowed:false,activationAllowed:false,operationalPreparationStarted:false,trialStarted:false,functionalReady:false,saved:false,aiUsed:false
  };
 }

 // Enrich capabilityChecks with localized display names while keeping exact IDs and unverified/inactive status.
 const capabilityChecks=(draft.capabilityChecks||[]).map(c=>({
  ...c,
  name:c.name??(archetypeCatalog.capabilities?.[c.id]?tr(locale,archetypeCatalog.capabilities[c.id].name,capEn[c.id]??archetypeCatalog.capabilities[c.id].name):c.id),
  certification:'not_run',
  availabilityVerified:false,
  active:false
 }));

 const modSpec=buildPreparationModules({
  locale,
  capabilityIds:capabilityIdsForModules,
  requiredChannels,
  deferredModules,
  goal:projected.intake.answers.goal,
  sharedSocialIdentity,
  confirmedChannels:projected.intake.answers.channels||[]
 });

 return {
  ...draft,
  capabilityChecks,
  preparationModules:modSpec,
  persistenceNotice:tr(
   locale,
   'Borrador no guardado en base de datos (la selección de prioridades de preparación no crea nuevas migraciones ni activa servicios).',
   'Unsaved draft (preparation priority selection does not write new database migrations or activate services).'
  ),
  flags
 };
}
// M1 browser-safe bootstrap projection (whitelisted fields + server-reconciled context + persisted preparation priorities;
// NEVER returns persistent HMAC digests or session hashes).
export function buildHybridBootstrapPayload(progress, hybrid){
 const fields=confirmationFields(progress);
 const ppExtra=hybrid?.prioritiesPersistenceAvailable===true
  ?{
    prioritiesPersistenceStatus:'server_persisted_candidate',
    ...(hybrid.preparationPriorities?.found===true?{persistedPriorities:hybrid.preparationPriorities}:{}),
   }
  :{};
 if(!hybrid||hybrid.enabled!==true){
  return {sourceVersion:progress.version,fields,persistenceStatus:'memory_only_migration_pending',revision:0,syncStatus:'ok',...ppExtra};
 }
 if(hybrid.recoveryDegraded===true){
  return {sourceVersion:progress.version,fields,persistenceStatus:'server_persisted_candidate',revision:null,syncStatus:'hybrid_recovery_unavailable',...ppExtra};
 }
 const reconciled=typeof hybrid.reconcile==='function'?hybrid.reconcile(fields):null;
 const base={sourceVersion:progress.version,fields,persistenceStatus:'server_persisted_candidate',revision:hybrid.stored?.revision??0,syncStatus:'ok',...ppExtra};
 return reconciled?{...base,persistedContext:toPublicReconciledContext(reconciled)}:base;
}
// HTTP boundary based on existing admission route, with a separate opt-in flag.
export function createPartialHandler({enabled,readCookie,service,aiOptions}={}){
 const reply=(body,status=200,extraHeaders={})=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie',...extraHeaders}});
 const resolveServerBusinessScope=async(draft,token,rawAi)=>{
  const explicitHash=typeof rawAi?.businessScopeHash==='string'&&/^[0-9a-f]{64}$/.test(rawAi.businessScopeHash)?rawAi.businessScopeHash:null;
  const explicitSession=typeof rawAi?.sessionHash==='string'&&/^[0-9a-f]{64}$/.test(rawAi.sessionHash)?rawAi.sessionHash:null;
  if(explicitHash&&(!rawAi?.requireDbRevisionCheck||explicitSession)){
   return {businessScopeHash:explicitHash,sessionHash:explicitSession};
  }
  if(typeof draft?.resolveBusinessScope==='function'){
   const resolved=await draft.resolveBusinessScope(token);
   const biz=explicitHash||(typeof resolved?.businessScopeHash==='string'&&/^[0-9a-f]{64}$/.test(resolved.businessScopeHash)?resolved.businessScopeHash:null);
   const sess=explicitSession||(typeof resolved?.sessionHash==='string'&&/^[0-9a-f]{64}$/.test(resolved.sessionHash)?resolved.sessionHash:null);
   return {businessScopeHash:biz,sessionHash:sess};
  }
  return {businessScopeHash:explicitHash,sessionHash:explicitSession};
 };
 const recoverContext=async(draft,token)=>{
  if(typeof draft.recoverProgressWithHybrid==='function'){
   const rec=await draft.recoverProgressWithHybrid(token);
   if(rec.hybrid?.recoveryDegraded===true)problem(503,'preview_unavailable');
   return {
    progress:rec.progress,
    contextRevision:rec.hybrid?.enabled===true?(rec.hybrid.stored?.revision??0):0,
    hybrid:rec.hybrid,
   };
  }
  const progress=await draft.recoverProgress(token);
  return {progress,contextRevision:0,hybrid:null};
 };
 // P0-6: When commercial AI is OFF by default, make ZERO scope/budget/enrichment DB RPC calls even when
 // real PostgreSQL stores are wired on `service()`.
 const resolveAiOpts=async(svc,token,contextRevision=0,{forCancel=false}={})=>{
  const raw=typeof aiOptions==='function'?aiOptions({service:svc}):(aiOptions||{});
  const cfg=resolveServerAiConfig(raw?.env||{});
  const synthCfg=resolveSyntheticHostedHarnessConfig(raw?.env||{});
  const budgetCap=assertCommercialReservationCapability(raw?.budgetStore);
  const durableEnrich=isDurableEnrichmentStore(raw?.enrichmentStore);
  const commercialActive=cfg.commercialExecutionEnabled&&budgetCap.commercialExecutionAllowed&&durableEnrich;
  const syntheticActive=
   !commercialActive&&
   synthCfg.enabled&&
   Boolean(raw?.budgetStore?.distributedTransactionalControl===true)&&
   raw?.budgetStore?.policyKey===DEFAULT_SYNTHETIC_POLICY_KEY&&
   durableEnrich;
  const needsScope=forCancel
   ?((cfg.commercialExecutionEnabled||synthCfg.enabled)&&durableEnrich)
   :(commercialActive||syntheticActive);
  const scoped=needsScope
   ?await resolveServerBusinessScope(svc?.draft,token,raw)
   :{businessScopeHash:null,sessionHash:null};
  return {
   env:{},
   budgetStore:null,
   enrichmentStore:null,
   ...raw,
   businessScopeHash:scoped.businessScopeHash,
   sessionHash:scoped.sessionHash,
   requireDbRevisionCheck:Boolean(raw?.requireDbRevisionCheck&&scoped.sessionHash),
   contextRevision,
  };
 };
 return async request=>{
  if(!enabled())return reply({error:'admission_disabled'},409);
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'origin_denied'},403);
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply({error:'json_required'},415);
  try{
   const token=await readCookie('growth_admission_v2');if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return reply({error:'registration_required'},401);
   const reader=request.body?.getReader();if(!reader)return reply({error:'invalid_body'},400);
   const chunks=[];let size=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return reply({error:'too_large'},413);}chunks.push(value);}}finally{reader.releaseLock();}
   let input;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{return reply({error:'invalid_body'},400);}
   if(!input||typeof input!=='object'||Array.isArray(input))return reply({error:'invalid_body'},400);
   const keys=Object.keys(input);
   if(input.action==='fields'&&keys.length===1){
    const draft=service().draft;
    if(typeof draft.recoverProgressWithHybrid==='function'){
     const {progress,hybrid}=await draft.recoverProgressWithHybrid(token);
     if(hybrid?.recoveryDegraded===true)problem(503,'preview_unavailable');
     return reply(buildHybridBootstrapPayload(progress,hybrid));
    }
    const r=await draft.recoverProgress(token);
    return reply({sourceVersion:r.version,fields:confirmationFields(r),persistenceStatus:'memory_only_migration_pending',revision:0,syncStatus:'ok'});
   }
   if(input.action==='preview'&&keys.every(k=>['action','sourceVersion','confirmed','optionalAnswers','locale'].includes(k))&&Object.hasOwn(input,'sourceVersion')&&Object.hasOwn(input,'confirmed')){const r=await service().draft.recoverProgress(token);return reply(createPartialPreview(r,input));}
   if(input.action==='full_candidate'&&keys.every(k=>['action','sourceVersion','confirmed','optionalAnswers','locale'].includes(k))&&Object.hasOwn(input,'sourceVersion')&&Object.hasOwn(input,'confirmed')){
    const svc=service(),draft=svc.draft;
    const {progress,contextRevision}=await recoverContext(draft,token);
    const aiOpts=await resolveAiOpts(svc,token,contextRevision);
    return reply(await createFullDiagnosticCandidateWithAI(progress,input,aiOpts));
   }
   if(input.action==='enrichment_status'&&keys.every(k=>['action','sourceVersion','contextRevision','confirmed','optionalAnswers','locale'].includes(k))&&Object.hasOwn(input,'sourceVersion')&&Object.hasOwn(input,'confirmed')){
    const svc=service(),draft=svc.draft;
    const {progress,contextRevision}=await recoverContext(draft,token);
    if(input.contextRevision!==undefined&&(!Number.isSafeInteger(input.contextRevision)||input.contextRevision!==contextRevision))problem(409,'context_mismatch');
    const aiOpts=await resolveAiOpts(svc,token,contextRevision);
    const det=await createFullDiagnosticCandidateWithAI(progress,input,aiOpts);
    return reply({
     status:det.enrichment?.status??'disabled',
     jobId:det.enrichment?.jobId??null,
     sourceVersion:progress.version,
     contextRevision,
     fallbackReason:det.enrichment?.fallbackReason??null,
     ...(det.aiUsed===true?{fullCandidate:det}:{}),
    });
   }
   if(input.action==='enrichment_run'&&keys.every(k=>['action','sourceVersion','contextRevision','confirmed','optionalAnswers','locale'].includes(k))&&Object.hasOwn(input,'sourceVersion')&&Object.hasOwn(input,'confirmed')){
    const svc=service(),draft=svc.draft;
    const {progress,contextRevision}=await recoverContext(draft,token);
    const aiOpts=await resolveAiOpts(svc,token,contextRevision);
    return reply(await runDecoupledDiagnosticEnrichment(progress,input,{
     ...aiOpts,
     recoverCurrentRevision:async()=>{
      if(typeof draft.readCurrentRevision==='function'){
       return await draft.readCurrentRevision(token);
      }
      const fresh=await recoverContext(draft,token);
      return {sourceVersion:fresh.progress.version,contextRevision:fresh.contextRevision};
     },
    }));
   }
   if(input.action==='enrichment_cancel'&&keys.every(k=>['action','jobId'].includes(k))&&typeof input.jobId==='string'){
    const svc=service();
    const aiOpts=await resolveAiOpts(svc,token,0,{forCancel:true});
    if(!isDurableEnrichmentStore(aiOpts.enrichmentStore)||!aiOpts.businessScopeHash){
     return reply({status:'disabled',cancelled:false});
    }
    return reply(await aiOpts.enrichmentStore.cancel({businessScopeHash:aiOpts.businessScopeHash,jobId:input.jobId}));
   }
   if(input.action==='prepare_draft'&&keys.every(k=>['action','sourceVersion','selectionRevision','confirmed','optionalAnswers','selectedKeys','requestedPlan','requiredChannels','deferredModules','sharedSocialIdentity','locale'].includes(k))&&Object.hasOwn(input,'sourceVersion')&&Object.hasOwn(input,'selectionRevision')&&Object.hasOwn(input,'confirmed')){
    const draft=service().draft;
    const {progress,contextRevision:serverContextRevision,hybrid}=await recoverContext(draft,token);
    const prepDraft=createPreparationDraft(progress,input,{serverContextRevision});
    const extra=hybrid?.prioritiesPersistenceAvailable===true
     ?{
       prioritiesPersistenceStatus:'server_persisted_candidate',
       ...(hybrid.preparationPriorities?.found===true?{persistedPriorities:hybrid.preparationPriorities}:{}),
      }
     :{};
    return reply({...prepDraft,...extra});
   }
   if(input.action==='save_preparation_priorities'&&keys.every(k=>['action','sourceVersion','selectionRevision','expectedPriorityRevision','confirmed','optionalAnswers','selectedKeys','requestedPlan','requiredChannels','deferredModules','sharedSocialIdentity','locale'].includes(k))&&Object.hasOwn(input,'sourceVersion')&&Object.hasOwn(input,'selectionRevision')&&Object.hasOwn(input,'expectedPriorityRevision')&&Object.hasOwn(input,'confirmed')&&Object.hasOwn(input,'selectedKeys')){
    const draft=service().draft;
    if(typeof draft.savePreparationPriorities!=='function'||draft.preparationPrioritiesEnabled===false)return reply({error:'persistence_not_enabled'},501);
    if(!Number.isSafeInteger(input.expectedPriorityRevision)||input.expectedPriorityRevision<0||input.expectedPriorityRevision>=2147483646)problem(400,'invalid_answers');
    const {progress,contextRevision:serverContextRevision}=await recoverContext(draft,token);
    const prepDraft=createPreparationDraft(progress,input,{serverContextRevision});
    if((prepDraft.status==='needs_minimum'||prepDraft.status==='clarification_required')&&Array.isArray(input.selectedKeys)&&input.selectedKeys.length>0){
     problem(400,'invalid_answers');
    }
    const capabilityIds=[...new Set((prepDraft.capabilityChecks||[]).map(c=>c.id))];
    const requestedPlan=prepDraft.requestedPlan??'';
    const deferredModules=Array.isArray(input.deferredModules)?input.deferredModules:[];
    const persisted=await draft.savePreparationPriorities(
     token,
     progress.version,
     serverContextRevision,
     input.expectedPriorityRevision,
     {selectedKeys:input.selectedKeys,deferredModules,capabilityIds,requestedPlan}
    );
    const loc=progress.found?progress.lang:(input.locale==='en'?'en':'es');
    return reply({
     ...prepDraft,
     saved:true,
     priorityRevision:persisted.priorityRevision,
     prioritiesPersistenceStatus:'server_persisted_candidate',
     persistedPriorities:{
      found:true,
      sourceVersion:progress.version,
      contextRevision:serverContextRevision,
      priorityRevision:persisted.priorityRevision,
      selectedKeys:input.selectedKeys,
      deferredModules,
      capabilityIds,
      requestedPlan,
      stale:false,
      executionAllowed:false,
      ghlProvisioned:false,
     },
     persistenceNotice:tr(
      loc,
      `Prioridades guardadas en tu sesión verificada para preparar tu cuenta Growth OS (revisión p${persisted.priorityRevision}; sin activar servicios ni ejecutar HighLevel).`,
      `Priorities saved to your verified session to prepare your Growth OS account (revision p${persisted.priorityRevision}; activates zero services and executes no HighLevel actions).`
     ),
     executionAllowed:false,
     activationAllowed:false,
     operationalPreparationStarted:false,
     trialStarted:false,
     functionalReady:false,
     ghlProvisioned:false,
     aiUsed:false,
    });
   }
   if(input.action==='save_context'&&keys.every(k=>['action','sourceVersion','revision','confirmed','optionalAnswers','includePreview','includeFullCandidate','locale'].includes(k))&&Object.hasOwn(input,'sourceVersion')&&Object.hasOwn(input,'revision')&&Object.hasOwn(input,'confirmed')){
    if(input.includePreview!==undefined&&typeof input.includePreview!=='boolean')return reply({error:'invalid_body'},400);
    if(input.includeFullCandidate!==undefined&&typeof input.includeFullCandidate!=='boolean')return reply({error:'invalid_body'},400);
    if(input.includePreview===true&&input.includeFullCandidate===true)return reply({error:'invalid_body'},400);
    if(input.locale!==undefined&&!['es','en'].includes(input.locale))problem(400,'invalid_answers');
    const svc=service(),draft=svc.draft;
    if(typeof draft.saveHybridContext!=='function'||draft.hybridPersistenceEnabled===false)return reply({error:'persistence_not_enabled'},501);
    const adaptive=validateAdaptive(input.optionalAnswers);
    const saved=await draft.saveHybridContext(token,input.sourceVersion,input.revision,{confirmed:input.confirmed,optionalAnswers:adaptive,extractFields:confirmationFields});
    const out={saved:true,sourceVersion:saved.sourceVersion,revision:saved.revision,confirmed:input.confirmed,optionalAnswers:adaptive,persistenceStatus:'server_persisted_candidate'};
    if(input.includePreview===true){
     out.preview=createPartialPreview(saved.progress,{sourceVersion:saved.sourceVersion,confirmed:input.confirmed,optionalAnswers:adaptive,...(input.locale!==undefined?{locale:input.locale}:{})});
    }else if(input.includeFullCandidate===true){
     // STRICTLY NON-BLOCKING: returns deterministic diagnostic immediately (never awaits AI inside save_context!).
     const aiOpts=await resolveAiOpts(svc,token,saved.revision);
     out.fullCandidate=await createFullDiagnosticCandidateWithAI(saved.progress,{sourceVersion:saved.sourceVersion,confirmed:input.confirmed,optionalAnswers:adaptive,...(input.locale!==undefined?{locale:input.locale}:{})},aiOpts);
    }
    return reply(out);
   }
   return reply({error:'invalid_body'},400);
  }catch(e){const allowed={400:['invalid_confirmation','invalid_answers'],401:['registration_required'],409:['session_conflict','context_mismatch'],429:['too_many_requests'],501:['persistence_not_enabled']};if(allowed[e?.status]?.includes(e?.message)){const extraHeaders=e?.status===429?{'Retry-After':String(Math.max(15,Math.min(60,600-(Math.floor(Date.now()/1000)%600))))}:{};return reply({error:e.message},e.status,extraHeaders);}return reply({error:'preview_unavailable'},503);}
 };
}
