// Offline candidate service. No provider calls, GHL operations, persistence or activation.
// Integrate only in isolated admission LAB, never team or production routes.
// Static JSON imports preserve original motor/matrix relative paths and ensure Next.js/Turbopack bundling without runtime fs lookup.
import { buildIntake } from './intake-bridge.mjs';
import { generateDiagnosticV11 } from './motor/04-motor-y-ejemplos/engine/prototype-engine-v1.1.mjs';
import { validateSchema } from './motor/04-motor-y-ejemplos/engine/intake-validator.mjs';
import { buildSixElementOpportunities, projectFullDiagnosticCandidate, toPublicReconciledContext } from './hybrid-context.mjs';
import intakeSchema from './motor/03-contrato-salida/intake.schema.ref.json' with { type: 'json' };
import outputSchema from './motor/03-contrato-salida/output.schema.v1.1.json' with { type: 'json' };
import matrix from './capability-matrix.json' with { type: 'json' };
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
const genericIds=['V11-F022','V11-F030','V11-F057','V11-F099'];
const capEn={'V11-F010':'Landing page builder','V11-F015':'Qualification forms','V11-F016':'Custom fields and conditional forms','V11-F022':'Contacts, tags and smart lists','V11-F024':'B2B company accounts','V11-F030':'Sales pipelines','V11-F032':'Multiple pipelines','V11-F033':'Online bookings and team calendars','V11-F034':'Confirmations and rescheduling; compatible payments','V11-F046':'Quote templates and CRM data','V11-F057':'CRM tasks','V11-F060':'Unified web chat, email and SMS','V11-F062':'Conversation history and assignment','V11-F064':'Email editor','V11-F070':'Campaign scheduling','V11-F088':'Review requests and monitoring','V11-F098':'Event and condition triggers','V11-F099':'Follow-up and CRM updates','V11-F100':'Date-based triggers','V11-F105':'Knowledge-based automated replies','V11-F106':'Qualification, booking and human handoff','V11-F107':'Intelligent routing','V11-F150':'Sales dashboards','V11-F182':'Work orders, quotes and assignments','V11-F183':'Visits, routes and checklists','V11-F184':'Invoicing and collection after service','V11-F197':'Premium prospecting'};
function publicCap(c,locale){const cond=[c.oferta_growth_historica,c.oferta_scale_historica].some(v=>v!=='✓');return {name:tr(locale,c.capacidad,capEn[c.id_capacidad]??c.capacidad),status:cond?'conditional_or_optional_pending':'historical_catalog_pending',availabilityVerified:false,active:false};}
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
 if(!selected.length){const caps=[...new Map(matrix.flatMap(x=>x.capabilities).map(x=>[x.id_capacidad,x])).values()].filter(x=>genericIds.includes(x.id_capacidad));return [{title:tr(locale,'Organizar el seguimiento','Organize follow-up'),example:tr(locale,'Explorar un registro de oportunidades, tareas y seguimiento autorizado según el proceso confirmado.','Explore an opportunity register, tasks and permissioned follow-up based on the confirmed process.'),capabilities:caps.map(x=>publicCap(x,locale)),status:'proposal_to_validate',...(obs==='capacity'?{capacityCaution:true}:{})}];}
 return selected.map(x=>({title:tr(locale,x.opportunity,titleEn[x.opportunity]),example:tr(locale,...descriptions[x.opportunity]),capabilities:x.capabilities.map(c=>publicCap(c,locale)),status:'proposal_to_validate',...((obs==='capacity')?{capacityCaution:true}:{})}));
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
 return projectFullDiagnosticCandidate(d,projected.intake,opps,matrix,r.version);
}
// M1 browser-safe bootstrap projection (whitelisted fields + server-reconciled context; NEVER returns persistent HMAC digests).
export function buildHybridBootstrapPayload(progress, hybrid){
 const fields=confirmationFields(progress);
 if(!hybrid||hybrid.enabled!==true){
  return {sourceVersion:progress.version,fields,persistenceStatus:'memory_only_migration_pending',revision:0,syncStatus:'ok'};
 }
 if(hybrid.recoveryDegraded===true){
  return {sourceVersion:progress.version,fields,persistenceStatus:'server_persisted_candidate',revision:null,syncStatus:'hybrid_recovery_unavailable'};
 }
 const reconciled=typeof hybrid.reconcile==='function'?hybrid.reconcile(fields):null;
 const base={sourceVersion:progress.version,fields,persistenceStatus:'server_persisted_candidate',revision:hybrid.stored?.revision??0,syncStatus:'ok'};
 return reconciled?{...base,persistedContext:toPublicReconciledContext(reconciled)}:base;
}
// HTTP boundary based on existing admission route, with a separate opt-in flag.
export function createPartialHandler({enabled,readCookie,service}){
 const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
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
   if(input.action==='full_candidate'&&keys.every(k=>['action','sourceVersion','confirmed','optionalAnswers','locale'].includes(k))&&Object.hasOwn(input,'sourceVersion')&&Object.hasOwn(input,'confirmed')){const r=await service().draft.recoverProgress(token);return reply(createFullDiagnosticCandidate(r,input));}
   if(input.action==='save_context'&&keys.every(k=>['action','sourceVersion','revision','confirmed','optionalAnswers','includePreview','includeFullCandidate','locale'].includes(k))&&Object.hasOwn(input,'sourceVersion')&&Object.hasOwn(input,'revision')&&Object.hasOwn(input,'confirmed')){
    if(input.includePreview!==undefined&&typeof input.includePreview!=='boolean')return reply({error:'invalid_body'},400);
    if(input.includeFullCandidate!==undefined&&typeof input.includeFullCandidate!=='boolean')return reply({error:'invalid_body'},400);
    if(input.includePreview===true&&input.includeFullCandidate===true)return reply({error:'invalid_body'},400);
    if(input.locale!==undefined&&!['es','en'].includes(input.locale))problem(400,'invalid_answers');
    const draft=service().draft;
    if(typeof draft.saveHybridContext!=='function'||draft.hybridPersistenceEnabled===false)return reply({error:'persistence_not_enabled'},501);
    const adaptive=validateAdaptive(input.optionalAnswers);
    const saved=await draft.saveHybridContext(token,input.sourceVersion,input.revision,{confirmed:input.confirmed,optionalAnswers:adaptive,extractFields:confirmationFields});
    const out={saved:true,sourceVersion:saved.sourceVersion,revision:saved.revision,confirmed:input.confirmed,optionalAnswers:adaptive,persistenceStatus:'server_persisted_candidate'};
    if(input.includePreview===true){
     out.preview=createPartialPreview(saved.progress,{sourceVersion:saved.sourceVersion,confirmed:input.confirmed,optionalAnswers:adaptive,...(input.locale!==undefined?{locale:input.locale}:{})});
    }else if(input.includeFullCandidate===true){
     out.fullCandidate=createFullDiagnosticCandidate(saved.progress,{sourceVersion:saved.sourceVersion,confirmed:input.confirmed,optionalAnswers:adaptive,...(input.locale!==undefined?{locale:input.locale}:{})});
    }
    return reply(out);
   }
   return reply({error:'invalid_body'},400);
  }catch(e){const allowed={400:['invalid_confirmation','invalid_answers'],401:['registration_required'],409:['session_conflict','context_mismatch'],429:['too_many_requests'],501:['persistence_not_enabled']};if(allowed[e?.status]?.includes(e?.message))return reply({error:e.message},e.status);return reply({error:'preview_unavailable'},503);}
 };
}
