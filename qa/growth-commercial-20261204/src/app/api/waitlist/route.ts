import { NextResponse } from "next/server";
import { COMMERCIAL_RECEIPT_COOKIE, issuePreviewReceipt, receiptCookieOptions } from "@/lib/trial/commercial-preview-receipt";
import { createServiceClient } from "@/lib/supabase/service";
import { IntakeError, readEarlyAccess } from "@/lib/trial/early-access-input.mjs";

const CAPACITY = 1000;
const SERVICE_TYPE = "growth_early_access";
const SOURCE = "growth_contact";
const privateHeaders = { "Cache-Control": "private, no-store" };
const reply = (body: object, status: number) => NextResponse.json(body, {status, headers: privateHeaders});

async function getStats() {
  const supabase = createServiceClient();
  if (!supabase) return null;
  const totalResult = await supabase.from("contact_leads").select("*", {count:"exact",head:true}).eq("source",SOURCE).eq("service_type",SERVICE_TYPE);
  if(totalResult.error)return null;
  const total = Math.min(totalResult.count ?? 0, CAPACITY);
  // Existing rows have no verified-mailbox evidence. Keep campaign total, but
  // never return an unverified recent count to the frozen UI's verified label.
  return { total, recent24h: 0, capacity: CAPACITY, remaining: Math.max(CAPACITY - total, 0) };
}

export async function GET() {
  const stats = await getStats();
  if (!stats) return reply({ error: "No se pudo consultar la waitlist." }, 503);
  return NextResponse.json(stats, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}

export async function POST(request: Request) {
  try {
    const {name,email,company,phone,plan,intent,lang} = await readEarlyAccess(request);
    const params = new URLSearchParams({early_access:"1",lang,intent});
    if(plan)params.set("plan",plan);
    const nextUrl = "/wizard/step/1?"+params.toString();
    // Preview and local QA never write lead data to the live project.
    if(process.env.VERCEL_ENV !== "production") {
      const response = reply({ok:true,preview:true,nextUrl},200);
      if(process.env.VERCEL_ENV === "preview") {
        const receipt=issuePreviewReceipt({email,plan,intent,lang});
        if(!receipt)return reply({error:"registration_unavailable"},503);
        response.cookies.set(COMMERCIAL_RECEIPT_COOKIE,receipt,receiptCookieOptions);
      }
      return response;
    }
    // Candidate only. Existing production is unchanged. Do not release this
    // branch until durable admission throttling and email verification are ready.
    const supabase=createServiceClient();
    if(!supabase)return reply({error:"registration_unavailable"},503);
    const payload={name,email,phone:phone||null,service_type:SERVICE_TYPE,
      message:JSON.stringify({company,plan,intent,lang,privacyAcceptedAt:new Date().toISOString()}),
      source:SOURCE,updated_at:new Date().toISOString(),status:"waitlist"};
    // The verified unique index handles both concurrent and sequential duplicates.
    // Same status/body for new and duplicate: no existence oracle or identity grant.
    const {error}=await supabase.from("contact_leads").insert(payload);
    if(error && !(error.code==="23505" && error.message.includes("contact_leads_growth_early_access_email_uidx")))
      return reply({error:"registration_unavailable"},503);
    return reply({ok:true,nextUrl},200);
  }catch(error){
    if(error instanceof IntakeError)return reply({error:error.message},error.status);
    return reply({error:"registration_unavailable"},503);
  }
}
