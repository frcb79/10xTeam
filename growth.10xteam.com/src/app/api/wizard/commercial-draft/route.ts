import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COMMERCIAL_RECEIPT_COOKIE, verifyPreviewReceipt, receiptMatchesEmail } from "@/lib/trial/commercial-preview-receipt";
import { validateCommercialDraft } from "@/lib/trial/commercial-draft-core.mjs";

const respond=(body:object,status:number)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const MAX_BYTES=64_000;

async function boundedJson(request:Request):Promise<unknown>{
  const reader=request.body?.getReader();
  if(!reader)throw new Error("invalid_body");
  let size=0;
  const chunks:Uint8Array[]=[];
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>MAX_BYTES){await reader.cancel();throw new Error("too_large");}
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }finally{reader.releaseLock();}
}

export async function POST(request:Request){
  // Absolute live boundary: no database, external service, or real activation.
  if(process.env.VERCEL_ENV!=="preview")return respond({error:"persistence_disabled"},409);
  if(request.headers.get("origin")!==new URL(request.url).origin)return respond({error:"origin_denied"},403);
  if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return respond({error:"json_required"},415);
  const receipt=verifyPreviewReceipt((await cookies()).get(COMMERCIAL_RECEIPT_COOKIE)?.value);
  if(!receipt)return respond({error:"registration_required"},401);
  try{
    const input=await boundedJson(request);
    const draft=validateCommercialDraft(input);
    if(!receiptMatchesEmail(receipt,draft.answers.step6.ownerEmail))return respond({error:"email_mismatch"},403);
    if(draft.commercial.requestedPlan!==receipt.plan||draft.commercial.intent!==receipt.intent)return respond({error:"context_mismatch"},409);
    // Only a validation acknowledgement. Nothing is persisted or returned.
    return respond({validated:true,simulated:true,saved:false,emailVerified:false},200);
  }catch(error){
    return respond({error:error instanceof Error&&error.message==="too_large"?"too_large":"invalid_draft"},error instanceof Error&&error.message==="too_large"?413:400);
  }
}
