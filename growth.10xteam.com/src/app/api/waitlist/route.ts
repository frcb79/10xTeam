import { NextResponse } from "next/server";
import { COMMERCIAL_RECEIPT_COOKIE, issuePreviewReceipt, receiptCookieOptions } from "@/lib/trial/commercial-preview-receipt";
import { createServiceClient } from "@/lib/supabase/service";

const CAPACITY = 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SERVICE_TYPE = "growth_early_access";
const SOURCE = "growth_contact";

async function getStats() {
  const supabase = createServiceClient();
  if (!supabase) return null;

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [totalResult, recentResult] = await Promise.all([
    supabase.from("contact_leads").select("*", { count: "exact", head: true }).eq("source", SOURCE).eq("service_type", SERVICE_TYPE),
    supabase.from("contact_leads").select("*", { count: "exact", head: true }).eq("source", SOURCE).eq("service_type", SERVICE_TYPE).gte("created_at", since),
  ]);

  if (totalResult.error || recentResult.error) return null;
  const total = Math.min(totalResult.count ?? 0, CAPACITY);
  return { total, recent24h: recentResult.count ?? 0, capacity: CAPACITY, remaining: Math.max(CAPACITY - total, 0) };
}

export async function GET() {
  const stats = await getStats();
  if (!stats) return NextResponse.json({ error: "No se pudo consultar la waitlist." }, { status: 503 });
  return NextResponse.json(stats, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 160) : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
    const company = typeof body.company === "string" ? body.company.trim().slice(0, 200) : "";
    const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 40) : "";

    const plan = body.plan === "growth" || body.plan === "scale" ? body.plan : "";
    const intent = ["growth","scale","multi","solo","neutral"].includes(body.intent) ? body.intent : "neutral";
    const lang = body.lang === "en" ? "en" : "es";
    if (body.consent !== true) return NextResponse.json({error:"Debes aceptar el aviso de privacidad."},{status:400});
    const nextParams = new URLSearchParams({early_access:"1",lang,intent});
    if (plan) nextParams.set("plan",plan);

    if (!name || !company || !email || !EMAIL_PATTERN.test(email)) {
      return NextResponse.json({ error: "Nombre, empresa y un email válido son obligatorios." }, { status: 400 });
    }

    // Preview and local QA must never write lead data to the live project.
    if (process.env.VERCEL_ENV !== "production") {
      const response = NextResponse.json({ok:true,preview:true,nextUrl:"/wizard/step/1?"+nextParams.toString()},{status:200,headers:{"Cache-Control":"private, no-store"}});
      // The preview credential does not identify a real lead or authorize a live write.
      if (process.env.VERCEL_ENV === "preview" && request.headers.get("origin") === new URL(request.url).origin) {
        const receipt = issuePreviewReceipt({email,plan,intent,lang});
        if (receipt) response.cookies.set(COMMERCIAL_RECEIPT_COOKIE,receipt,receiptCookieOptions);
      }
      return response;
    }

    const supabase = createServiceClient();
    if (!supabase) return NextResponse.json({ error: "Servicio temporalmente no disponible." }, { status: 503 });

    const { data: existing, error: lookupError } = await supabase
      .from("contact_leads")
      .select("id")
      .eq("source", SOURCE)
      .eq("service_type", SERVICE_TYPE)
      .eq("email", email)
      .maybeSingle();
    if (lookupError) return NextResponse.json({ error: "No se pudo verificar el registro previo. Intenta nuevamente." }, { status: 503 });

    const payload = {
      name,
      email,
      phone: phone || null,
      service_type: SERVICE_TYPE,
      message: JSON.stringify({ company, plan, intent, lang, privacyAcceptedAt: new Date().toISOString() }),
      source: SOURCE,
      updated_at: new Date().toISOString(),
    };

    // This is a public registration endpoint. Existing contacts must not be
    // overwritten by an unauthenticated request, and service_role is insert-only.
    if (existing?.id) {
      return NextResponse.json({ ok: true, nextUrl: "/wizard/step/1?" + nextParams.toString() }, { status: 200 });
    }
    const { error } = await supabase.from("contact_leads").insert({ ...payload, status: "waitlist" });
    // A concurrent insert can win after the lookup. Only the Early Access
    // unique index is treated as an idempotent registration, never another constraint.
    if (error?.code === "23505" && error.message.includes("contact_leads_growth_early_access_email_uidx")) {
      return NextResponse.json({ ok: true, nextUrl: "/wizard/step/1?" + nextParams.toString() }, { status: 200 });
    }
    if (error) throw error;
    const stats = await getStats();
    return NextResponse.json(
      { ok: true, nextUrl: "/wizard/step/1?" + nextParams.toString(), ...(stats ?? {}) },
      { status: 201 },
    );
  } catch {
    return NextResponse.json({ error: "No pudimos registrar tu lugar. Intenta de nuevo." }, { status: 400 });
  }
}
