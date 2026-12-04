import type { DiagnosticRecord, DiagnosticStatus } from "@/types/diagnostic.types";
import type { WizardState } from "@/types/wizard.types";
import { calculateOpportunity } from "@/lib/utils/opportunity";
import { activeProfile } from "@/lib/trial/wizard-summary-values.mjs";

const CURRENT_DIAGNOSTIC_KEY = "growth.currentDiagnostic";

function safeString(value: string | undefined | null): string {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "Pendiente";
}

function randomId(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

export function createDiagnosticFromWizardState(state: WizardState): DiagnosticRecord {
  const step2 = state.answers.step2;
  const { details: step3, profile } = activeProfile(state.answers);
  const step4 = state.answers.step4;
  const step5 = state.answers.step5;
  const step6 = state.answers.step6;
  const opportunity = calculateOpportunity(step6, step2?.priceRange);

  return {
    id: `diag_${randomId()}`,
    status: "wizard_completed",
    createdAt: new Date().toISOString(),
    contact: {
      name: safeString(step6?.ownerName),
      email: safeString(step6?.ownerEmail),
      phone: safeString(step6?.ownerPhone),
    },
    businessName: safeString(step2?.businessName),
    industry: safeString(step2?.industry),
    oneLiner: safeString(step2?.oneLiner),
    icpSummary: {
      profile: safeString(
        profile,
      ),
      pain: safeString(step3?.mainPain),
      outcome: safeString(step3?.mainOutcome),
    },
    mechanismSummary: {
      objection: safeString(step4?.topObjection),
      differentiator: safeString(step4?.uniqueDifferentiator),
    },
    channels:
      step5?.activeChannels?.map((channel) =>
        channel.channel === "custom" ? channel.customName ?? "Canal personalizado" : channel.channel,
      ) ?? [],
    estimatedOpportunityMonthly:
      opportunity && Number.isFinite(opportunity.totalMonthly)
        ? String(Math.max(0, Math.round(opportunity.totalMonthly)))
        : "0",
    sourceState: {
      icpScore: state.icpScore,
    },
  };
}

export function saveCurrentDiagnostic(record: DiagnosticRecord): void {
  if (typeof window === "undefined") return;
  try { window.sessionStorage.setItem(CURRENT_DIAGNOSTIC_KEY, JSON.stringify(record)); } catch { /* local storage unavailable */ }
}

export function loadCurrentDiagnostic(): DiagnosticRecord | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.sessionStorage.getItem(CURRENT_DIAGNOSTIC_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DiagnosticRecord;
  } catch {
    return null;
  }
}

export function clearCurrentDiagnostic(): void {
  if (typeof window === "undefined") return;
  try { window.sessionStorage.removeItem(CURRENT_DIAGNOSTIC_KEY); } catch { /* local storage unavailable */ }
}

export function updateCurrentDiagnosticStatus(status: DiagnosticStatus): DiagnosticRecord | null {
  const current = loadCurrentDiagnostic();
  if (!current) return null;

  const updated: DiagnosticRecord = {
    ...current,
    status,
  };

  saveCurrentDiagnostic(updated);
  return updated;
}
