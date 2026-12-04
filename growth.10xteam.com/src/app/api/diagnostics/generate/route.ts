import { NextResponse } from "next/server";
import { hasTeamSession } from "@/lib/security/team-session";
import { generateDiagnosticReport } from "@/lib/diagnostics/report";
import type { GeneratedOutputs, WizardAnswers } from "@/types/wizard.types";

interface GenerateDiagnosticBody {
  answers?: WizardAnswers;
  businessId?: string;
  generatedOutputs?: GeneratedOutputs | null;
}

export async function POST(request: Request) {
  // Commercial QA must not invoke live AI or persist diagnostic records.
  if (process.env.VERCEL_ENV === "preview") {
    return NextResponse.json({ error: "Preview: live diagnostic generation is disabled." }, { status: 409 });
  }
  if (!(await hasTeamSession())) return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    const body = (await request.json()) as GenerateDiagnosticBody;
    if (!body.answers) return NextResponse.json({ error: "Wizard answers are required." }, { status: 400 });

    const diagnostic = await generateDiagnosticReport(body.answers, body.businessId, body.generatedOutputs);
    return NextResponse.json({ diagnostic, diagnosticId: diagnostic.id, htmlUrl: `/api/diagnostics/${diagnostic.id}/html` });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not generate diagnostic report." },
      { status: 500 },
    );
  }
}