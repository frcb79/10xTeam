import { redirect } from "next/navigation";
import { WizardShell } from "@/components/wizard/WizardShell";
import { commercialContextHref } from "@/lib/trial/commercial-context";

export default async function WizardStepPage({ params, searchParams }: { params: Promise<{ step: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { step } = await params;
  const stepNum = Number(step);

  if (!Number.isInteger(stepNum) || stepNum < 1 || stepNum > 6) {
    const query = await searchParams;
    const safeSearch = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string") safeSearch.set(key, value);
    }
    redirect(commercialContextHref("/wizard/step/1", safeSearch.toString()));
  }

  return <WizardShell initialStep={stepNum as 1 | 2 | 3 | 4 | 5 | 6} />;
}
