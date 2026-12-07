import {createHash} from "node:crypto";
import {z} from "zod";
import {contextSchema,requireCompleteAnswers} from "./schema";
import {buildPlan} from "./plan";
import {calculateOpportunity} from "../../utils/opportunity";
const goals=["leads","sales","appointments","retention"] as const;
export type Goal=typeof goals[number];
const inputSchema=z.strictObject({
 goal:z.enum(goals),target90Days:z.string().trim().min(5).max(1000),
 bottleneck:z.enum(["demand","followup","closing","no_shows","retention","unknown"]),
 preserve:z.string().trim().min(2).max(1000),
 country:z.enum(["MX","US"]),currency:z.enum(["MXN","USD"]),timezone:z.string().trim().min(1).max(100),
 budget:z.enum(["none","limited","available","unknown"]),
 monthlyLeads:z.number().int().min(0).max(1e7).nullable(),
 conversionPercent:z.number().min(0).max(100).nullable(),
 tools:z.string().trim().max(1000),channelResults:z.string().trim().max(1000),restrictions:z.string().trim().max(1000),
 calendarHosts:z.string().trim().max(1000),sharedSocialIdentity:z.boolean(),
 requiredChannels:z.array(z.enum(["calendar","email","whatsapp","social","payments","ai"])).max(6).refine(a=>new Set(a).size===a.length)
});
export type ReviewInput=z.infer<typeof inputSchema>;
const strings={
 acquisition:["Find qualified prospects","Your stated offer and customer profile guide prospect selection.","Test one prospect source with a small audience or company list; record qualified conversations before increasing spend.","Qualified prospects by source"],
 appointments:["Make booking easier","Your stated objective requires appointments. Confirm the people and hours available.","Prepare and test booking, conflict prevention, rescheduling and cancellation without sending external messages.","Confirmed bookings / requests"],
 followup:["Assign an owner and next task","The current lead response time or stated follow-up bottleneck suggests reviewing the handoff.","Prepare internal tasks and owners per stage; external messages require separate permission.","Time to first response; opportunities without a next task"],
 retention:["Review customer continuity","Your sales model and declared objective guide the renewal review.","Prepare internal renewal tasks and review authorized signals before automating contact.","Renewals / eligible customers"],
 conversion:["Measure stage-to-stage conversion","Your stated objection and current conversion rate guide the review. Unknown rates are not measured results.","Record loss reasons and test an evidence-based response to the stated objection.","Won / qualified opportunities"],
 continuity:["Preserve what already works","Your existing tools, stated constraints and budget determine the transition.","Review proposed configuration with the owner and preserve existing processes before changing tools.","Correct captures; transition incidents"]
} as const;
type Recovery={found:boolean;emailVerified:boolean;version:number;email:string;plan:string;intent:string;lang?:string;completedSteps?:number[];websiteUrl?:string|null;answers?:unknown};
export function interpretDirection(raw:unknown){
 if(typeof raw!=="string"||raw.length>1000)throw new Error("invalid_direction");
 // Deliberately anchored phrases: negation, competing goals and unrestricted instructions clarify.
 // A specific target may be supplied explicitly after "; meta:" or "; target:"; preserve its original text.
 const parts=raw.trim().split(/;\s*(?:meta|target)\s*:\s*/i);
 if(parts.length>2||parts.length===2&&(parts[1].trim().length<5||parts[1].includes(";")))return {status:"clarify" as const};
 const normalized=parts[0].normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[.!?]+$/,"").trim();
 const patterns:Record<Goal,RegExp> = {
  sales:/^(?:(?:quiero|necesito|prefiero|me interesa|busco) )?(?:vender mas|aumentar (?:las |mis )?ventas|incrementar (?:las |mis )?ventas|cerrar mas ventas|priorizar ventas)$|^(?:(?:i want to|we want to|i need to|we need to|i prefer to) )?(?:increase sales|sell more|close more sales|prioritize sales)$/,
  leads:/^(?:(?:quiero|necesito|prefiero|me interesa|busco) )?(?:mas prospectos|conseguir mas prospectos|generar mas prospectos|captar mas clientes potenciales|priorizar prospectos)$|^(?:(?:i want|we want|i need|we need) )?more leads$|^(?:(?:i want to|we want to|i need to|we need to) )?(?:generate more leads|get more leads|prioritize leads)$/,
  appointments:/^(?:(?:quiero|necesito|prefiero|me interesa|busco) )?(?:mas citas|conseguir mas citas|agendar mas citas|reservar mas citas|priorizar citas)$|^(?:(?:i want|we want|i need|we need) )?more appointments$|^(?:(?:i want to|we want to|i need to|we need to) )?(?:book more appointments|get more appointments|prioritize appointments)$/,
  retention:/^(?:(?:quiero|necesito|prefiero|me interesa|busco) )?(?:retener clientes|retener mas clientes|mejorar (?:la )?retencion|priorizar (?:la )?retencion|aumentar renovaciones)$|^(?:(?:i want to|we want to|i need to|we need to) )?(?:improve retention|retain more customers|retain customers|increase renewals|prioritize retention)$/
 };
 const goal=goals.find(g=>patterns[g].test(normalized));
 return goal?{status:"recognized" as const,goal,requiresTargetReview:true,...(parts.length===2?{target90Days:parts[1].trim()}:{})}:{status:"clarify" as const};
}
export function createStrategyPreview(recovery:Recovery,raw:unknown){
 if(!recovery.found||!recovery.emailVerified||recovery.completedSteps?.join(",")!=="1,2,3,4,5,6"||!Number.isSafeInteger(recovery.version)||recovery.version<1||!["es","en"].includes(recovery.lang??""))throw new Error("complete_verified_draft_required");
 const a=requireCompleteAnswers(recovery.answers);
 if(a.step6?.ownerEmail.trim().toLowerCase()!==recovery.email)throw new Error("owner_mismatch");
 const parsed=inputSchema.safeParse(raw);if(!parsed.success)return {error:"context_invalid",fields:[...new Set(parsed.error.issues.map(i=>String(i.path[0]??"context")))]};
 const c=parsed.data;
 let websiteUrl="";try{if(recovery.websiteUrl){const u=new URL(recovery.websiteUrl);if(u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash)websiteUrl=u.href;}}catch{}
 const validated=contextSchema.safeParse({...c,language:recovery.lang,websiteUrl,brandVoice:"",contentCadence:"",capacity:""});
 if(!validated.success)return {error:"context_invalid",fields:[...new Set(validated.error.issues.map(i=>String(i.path[0]??"context")))]};
 // Internal, non-persistent scope. Never accept a business ID from the browser.
 const id=createHash("sha256").update("growth-strategy-preview:"+recovery.email).digest("hex");
 const result=buildPlan(id,a,validated.data,recovery.version);
 const english=recovery.lang==="en";
 const recommendations=result.memory.recommendations.map(r=>{
  const copy=strings[r.id as keyof typeof strings];if(!copy)throw new Error("unknown_rule");
  return {id:r.id,title:english?copy[0]:r.title,rationale:english?copy[1]:r.rationale,action:english?copy[2]:r.action,metric:english?copy[3]:r.metric,
   basis:r.evidenceKeys.filter(k=>k.startsWith("context.")||["step2.oneLiner","step4.topObjection","step6.leadResponseTime","step6.saleType"].includes(k))};
 });
 const opportunity=calculateOpportunity(a.step6,a.step2?.priceRange,{ticketCurrency:a.step2?.ticketCurrency??"MXN",currency:c.currency,monthlyLeads:c.monthlyLeads,conversionPercent:c.conversionPercent});
 const digest=createHash("sha256").update(JSON.stringify({version:recovery.version,id,answers:a,context:validated.data,recommendations,opportunity})).digest("hex");
 return {sourceVersion:recovery.version,digest,goal:c.goal,target90Days:c.target90Days,recommendations,opportunity,modules:result.modules.map(m=>({id:m.id,required:m.required,proposal:m.mode,technicalStatus:"not_certified"})),
 unknowns:{monthlyLeads:c.monthlyLeads===null,conversionPercent:c.conversionPercent===null,channelResults:!c.channelResults,channels:a.step5!.activeChannels.length===0,preferredContact:a.step5!.preferredContactMethod===null,flows:a.step5!.selectedFlows.length===0},
 saved:false,confirmed:false,execution:{providerEnabled:false,checkoutEnabled:false,paidAiEnabled:false,trialStarted:false}};
}

/** Recalculate in-session; no missing target or host is silently inferred. */
export function recalculateDirection(recovery:Recovery,raw:unknown,context:unknown){
 const direction=interpretDirection(raw);
 if(direction.status!=="recognized")return direction;
 if(!context||typeof context!=="object"||Array.isArray(context))return {...direction,proposal:null,missingFields:["context"],target90Days:direction.target90Days??""};
 const current=context as Record<string,unknown>;
 const target=direction.target90Days??(current.goal===direction.goal&&typeof current.target90Days==="string"?current.target90Days:"");
 const host=typeof current.calendarHosts==="string"?current.calendarHosts:"";
 const missing:string[]=[];
 if(target.trim().length<5)missing.push("target90Days");
 if(direction.goal==="appointments"&&!host.trim())missing.push("calendarHosts");
 const pending=recovery.lang==="en"?"Pending confirmation":"Pendiente de confirmar";
 const candidate={...current,goal:direction.goal,target90Days:missing.includes("target90Days")?pending:target,calendarHosts:missing.includes("calendarHosts")?pending:host};
 const result=createStrategyPreview(recovery,candidate);
 if("error" in result)return {...direction,target90Days:target,proposal:null,missingFields:[...new Set([...missing,...(result.fields??[])])]};
 const provisional=missing.length>0;
 return {...direction,target90Days:target,missingFields:missing,proposal:{...result,target90Days:target,provisional,...(provisional?{digest:null}:{}),
  recommendations:result.recommendations.map(r=>r.id==="appointments"&&missing.includes("calendarHosts")?{...r,rationale:recovery.lang==="en"?"Your objective is appointments; availability and responsible staff still need confirmation.":"Tu objetivo son las citas; falta confirmar la disponibilidad y quién las atiende."}:r)}};
}
