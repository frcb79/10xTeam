import { NextResponse } from "next/server";
import { hasTeamSession } from "@/lib/security/team-session";
import { renderDiagnosticHtml } from "@/lib/diagnostics/html";
import { findDiagnosticRecordById } from "@/lib/diagnostics/repository";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (process.env.VERCEL_ENV === "preview") {
    return new NextResponse("Preview: live diagnostic reports are unavailable.", { status: 409 });
  }
  if (!(await hasTeamSession())) return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const { id } = await params;
  const diagnostic = await findDiagnosticRecordById(id);
  if (!diagnostic?.report) return new NextResponse("Diagnostic report not found.", { status: 404 });

  const html = await renderDiagnosticHtml(diagnostic.report);
  return new NextResponse(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" },
  });
}