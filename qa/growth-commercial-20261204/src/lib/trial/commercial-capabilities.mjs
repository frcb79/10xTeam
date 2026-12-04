// Read-only candidate index of approved Comparador V8. No provider calls.
// Source: PR20 head 0ac2d3487b38a035b6cbe5d9cc754a39dfcc2589,
// commercial-views/comparador.html, Git blob 95de2ab1b40fd9889cd0670053949b5649c236fa.
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const Y='✓', C='Según conexión*', N='—', F='Configurable*', P='Próximamente*', B='Beta*', O='Opcional*', E='Elegible*', A='A medida';
const groups=[
 ['captacion',Y,Y,[1,2,3,4,7,8,...range(10,21)]],['captacion',C,C,[5,6,9]],
 ['crm',Y,Y,[...range(22,39),42,...range(44,52),57,58]],['crm',C,C,[40,41,43,53,54,55,56]],
 ['marketing',Y,Y,[...range(59,71),73,74,...range(201,204),75,76,77,78,81,82,...range(84,93),96]],['marketing',C,C,[72,79,80,83,94,95,97]],
 ['ia',Y,Y,range(98,111)],['ia',N,Y,[219]],['ia',N,F,range(112,115)],['ia',N,P,[116,117]],
 ['clientes',Y,Y,[...range(124,133),135,136]],['clientes',C,C,[134]],
 ['commerce',N,Y,[220]],['commerce',N,F,range(137,149)],
 ['operacion',Y,Y,range(150,161)],['operacion',N,P,[...range(162,172),175,176]],['operacion',N,B,[173,174,177,178]],
 ['complementos',O,E,[...range(179,187),191,192,193]],['complementos',B,B,[188,189,190]],['complementos',O,O,range(194,200)],
 ['api',Y,Y,range(118,121)],['api',C,C,[122,123]],['api',A,A,range(205,218)]
];
// Candidate workstream (not a HighLevel permission name). Conservative manual
// review is intentional when a capability spans modules or API scope is unknown.
const inRange=(n,a,b)=>n>=a&&n<=b;
function workstream(n,family){
 if([1,2,4,21,57,58].includes(n)||inRange(n,22,27)||inRange(n,30,32))return 'crm';
 if(inRange(n,10,18))return n===13?'payments':'forms';
 if(inRange(n,33,45))return 'calendar';
 if(inRange(n,46,56))return 'payments';
 if([28,29].includes(n)||inRange(n,64,74)||inRange(n,93,97)||inRange(n,201,204))return 'email';
 if([59,63].includes(n))return 'whatsapp';
 if([3,5,6,7,8,9,61].includes(n)||inRange(n,75,80))return 'social';
 if(inRange(n,98,102))return 'workflows';
 if(inRange(n,103,111))return 'ai';
 if(n===219||inRange(n,112,117))return 'ai_workforce';
 if(n===220||inRange(n,137,149))return 'commerce_hub';
 if(inRange(n,156,158))return 'permissions';
 if(inRange(n,159,161))return 'telephony';
 if(family==='complementos')return n<=181?'restaurants':n<=184?'field_services':n<=187?'events':n<=190?'loyalty':n<=193?'rentals':'specialized_external';
 if(family==='api')return 'integrations';
 return 'manual_review';
}
export const catalog=Object.freeze(groups.flatMap(([family,growth,scale,ids])=>ids.map(n=>Object.freeze({id:`V11-F${String(n).padStart(3,'0')}`,family,growth,scale,workstream:workstream(n,family)}))).sort((a,b)=>a.id.localeCompare(b.id)));
const byId=new Map(catalog.map(r=>[r.id,r]));
// No fabricated entitlements or technical approval. This only classifies a
// request against the advertised matrix. All results block execution.
export function classifyCapability(id,plan){
 if(!['growth','scale'].includes(plan))throw new Error('invalid_plan');
 const row=byId.get(id);if(!row)throw new Error('unknown_capability');
 const status=row[plan];
 let commercial;
 if(status===B||status===P||row.scale===B||row.scale===P)commercial='not_certified';
 else if(status===N&&['ai_workforce','commerce_hub'].includes(row.workstream))commercial='addon_quote_required';
 else commercial=({[Y]:'included_subject_to_conditions',[C]:'connection_required',[N]:'not_included',[F]:'configuration_required',[O]:'optional_quote_required',[E]:'specialized_selection_required',[A]:'custom_quote_required'})[status];
 return {id,family:row.family,workstream:row.workstream,publishedStatus:status,commercial,technical:'not_certified_for_automatic_activation',entitlementVerified:false,permissionId:null,activation:'blocked',requiresOwnerConsent:true};
}
const inventory=Object.freeze({crm:['get-pipelines','get-custom-values'],forms:['get-forms'],calendar:['get-calendars'],workflows:['search-workflows'],permissions:['search-users'],ai_workforce:['list-managed-agents'],commerce_hub:['get-store-settings']});
export function prepareCapabilityReview(ids,plan){
 if(!Array.isArray(ids)||ids.length>220||new Set(ids).size!==ids.length||!['growth','scale'].includes(plan))throw new Error('invalid_request');
 const items=ids.map(id=>classifyCapability(id,plan));
 return {plan,items,readOperationCandidates:[...new Set(items.flatMap(x=>inventory[x.workstream]??[]))],status:'review_only',providerWrites:false,permissionChanges:false,paidServices:false,trialStarted:false};
}
