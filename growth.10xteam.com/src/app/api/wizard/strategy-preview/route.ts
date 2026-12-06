import {cookies} from "next/headers";
import {progressLabEnabled,SESSION_COOKIE} from "@/lib/trial/commercial-progress-http.mjs";
import {admissionService} from "@/lib/trial/commercial-admission.server";
import {createStrategyPreview,interpretDirection,recalculateDirection} from "@/lib/trial/strategy-engine/review";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","Vary":"Cookie"}});
export async function POST(request:Request){
 if(!progressLabEnabled(process.env))return reply({error:"admission_disabled"},409);
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"origin_denied"},403);
 if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return reply({error:"json_required"},415);
 const token=(await cookies()).get(SESSION_COOKIE)?.value;
 if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return reply({error:"registration_required"},401);
 try{
  const reader=request.body?.getReader();if(!reader)return reply({error:"invalid_body"},400);
  let size=0;const chunks:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16000){await reader.cancel();return reply({error:"too_large"},413);}chunks.push(value);}}finally{reader.releaseLock();}
  let body;try{body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));}catch{return reply({error:"invalid_body"},400);}
  if(!body||typeof body!=="object"||Array.isArray(body)||typeof body.action!=="string")return reply({error:"invalid_body"},400);
  const draft=admissionService().draft;
  const recovery=await draft.recoverProgress(token);
  if(!recovery.found||!("completedSteps" in recovery)||recovery.completedSteps?.join(",")!=="1,2,3,4,5,6")return reply({error:"complete_verified_draft_required"},409);
  if(body.action==="interpret"&&Object.keys(body).length===2&&typeof body.direction==="string"&&body.direction.length<=1000)return reply(interpretDirection(body.direction));
  const complete={...recovery,completedSteps:[1,2,3,4,5,6]};
  if(body.action==="recalculate"&&Object.keys(body).length===3&&typeof body.direction==="string"&&body.direction.length<=1000&&Object.hasOwn(body,"context"))return reply(recalculateDirection(complete,body.direction,body.context));
  if(body.action==="recover_review"&&Object.keys(body).length===1){
   const stored=await draft.recoverStrategyReview(token,recovery.version);
   if(!stored.found)return reply(stored);
   const result=createStrategyPreview(complete,stored.context);
   if("error" in result||result.digest!==stored.digest)return reply({...stored,proposal:null,stale:true});
   return reply({...stored,proposal:result,stale:false});
  }
  if(body.action==="review"&&Object.keys(body).length===6&&Object.hasOwn(body,"context")&&typeof body.direction==="string"&&body.direction.length<=1000&&Number.isSafeInteger(body.revision)&&body.revision>=0&&Number.isSafeInteger(body.sourceVersion)&&typeof body.digest==="string"){
   if(body.sourceVersion!==recovery.version)return reply({error:"session_conflict"},409);
   const result=createStrategyPreview(complete,body.context);
   if("error" in result)return reply(result,400);
   if(result.digest!==body.digest)return reply({error:"session_conflict"},409);
   const saved=await draft.saveStrategyReview(token,recovery.version,body.revision,{digest:result.digest,context:body.context,direction:body.direction});
   return reply({...saved,reviewed:true,digest:result.digest,sourceVersion:recovery.version,execution:result.execution});
  }
  if(body.action!=="preview"||Object.keys(body).length!==2||!Object.hasOwn(body,"context"))return reply({error:"invalid_body"},400);
  const result=createStrategyPreview(complete,body.context);
  return reply(result,"error" in result?400:200);
 }catch(e){const status=(e as {status?:number})?.status;if(status===401||status===429||status===409)return reply({error:status===401?"registration_required":status===429?"too_many_requests":"session_conflict"},status);return reply({error:"strategy_unavailable"},503);}
}
