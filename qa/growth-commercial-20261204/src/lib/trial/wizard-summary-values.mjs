// Keep identifiers stable, translate only known system values. Never translate free text.
const channels={whatsapp:['WhatsApp','WhatsApp'],linkedin:['LinkedIn','LinkedIn'],instagram:['Instagram','Instagram'],facebook:['Facebook','Facebook'],email:['Correo','Email'],youtube:['YouTube','YouTube'],tiktok:['TikTok','TikTok'],twitter:['X / Twitter','X / Twitter'],custom:['Canal personalizado','Custom channel']};
const flows={cold_prospect:['Prospecto frío','Cold prospect'],warm_prospect:['Prospecto tibio','Warm prospect'],referral:['Referencia','Referral'],info_requested_no_response:['Pidió info y desapareció','Requested information, no reply'],proposal_seen_disappeared:['Vio propuesta y no respondió','Viewed proposal, no reply'],attended_demo:['Vio demo','Attended demo'],has_objections:['Tiene objeciones','Has objections'],ready_to_close:['Listo para cerrar','Ready to close'],new_client:['Cliente nuevo','New client'],active_client:['Cliente activo','Active client'],at_risk_client:['Cliente en riesgo','At-risk client'],wants_to_cancel:['Quiere cancelar','Wants to cancel'],churned_client:['Cliente perdido','Lost client'],referral_program:['Programa de referidos','Referral program'],custom:['Etapa personalizada','Custom stage']};
const responseTimes={under_5min:['Menos de 5 minutos','Under 5 minutes'],'5_30min':['Entre 5 y 30 minutos','5–30 minutes'],'30min_2hrs':['Entre 30 minutos y 2 horas','30 minutes–2 hours'],more_2hrs:['Más de 2 horas','Over 2 hours']};
export function systemLabel(group,value,lang){
 const map=group==='channel'?channels:group==='flow'?flows:group==='response'?responseTimes:null;
 const pair=map&&typeof value==='string'&&Object.hasOwn(map,value)?map[value]:null;
 return pair?pair[lang==='en'?1:0]:lang==='en'?'Pending':'Pendiente';
}
export function activeProfile(answers){
 const type=answers.step2?.icpType;
 // Mixed currently uses the unified business profile, not a second questionnaire.
 return type==='b2b'||type==='mixed'?{profile:answers.step3_b2b?.primaryDecisionMaker,details:answers.step3_b2b}:type==='b2c'||type==='freelancer'?{profile:answers.step3_b2c?.ageRange,details:answers.step3_b2c}:{profile:undefined,details:null};
}
