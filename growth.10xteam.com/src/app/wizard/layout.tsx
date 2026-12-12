import type { Metadata } from "next";
import "./wizard-light.css";
import { WizardProvider } from "@/hooks/useWizard";
import { progressLabEnabled } from "@/lib/trial/commercial-progress-http.mjs";
import { hasTeamSession } from "@/lib/security/team-session";

export const metadata: Metadata = {
  title: "10xTeam — Wizard ICP",
  description: "Wizard modular para definir el cliente ideal y activar materiales.",
};

export default async function WizardLayout({ children }: { children: React.ReactNode }) {
  const teamAccess = await hasTeamSession();
  const liveTools = teamAccess && process.env.VERCEL_ENV !== "preview";
  const websiteAnalysis = liveTools && Boolean(process.env.WIZARD_ALLOWED_SCRAPE_HOSTS?.trim());
  const admissionLab=!teamAccess&&progressLabEnabled(process.env);
  const hybridPreviewLab=admissionLab&&process.env.GROWTH_HYBRID_OFFLINE_LAB_ENABLED==="true";
  return (
    <div className={admissionLab ? "growth-wizard-light" : undefined}>
    <WizardProvider admissionLab={admissionLab} hybridPreviewLab={hybridPreviewLab} liveTools={liveTools} websiteAnalysis={websiteAnalysis} commercialPreview={process.env.VERCEL_ENV === "preview"}>
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(8,15,32,0.92),_rgba(3,6,15,1))] text-stone-100 growth-wizard-surface">
        {children}
      </div>
    </WizardProvider>
    </div>
  );
}
