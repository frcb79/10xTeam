"use client";

import { useWizardCopy } from "@/lib/trial/wizard-copy";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { currentCommercialHref } from "@/lib/trial/commercial-context";
import { useWizard } from "@/hooks/useWizard";
import { WizardProgress } from "@/components/wizard/WizardProgress";
import { Step1Entry } from "@/components/wizard/steps/Step1Entry";
import { Step2Business } from "@/components/wizard/steps/Step2Business";
import { Step3ICP } from "@/components/wizard/steps/Step3ICP";
import { Step4Process } from "@/components/wizard/steps/Step4Process";
import { Step5Channels } from "@/components/wizard/steps/Step5Channels";
import { Step6Economics } from "@/components/wizard/steps/Step6Economics";

const STEP_COMPONENTS = {
  1: Step1Entry,
  2: Step2Business,
  3: Step3ICP,
  4: Step4Process,
  5: Step5Channels,
  6: Step6Economics,
} as const;

export function WizardShell({ initialStep }: { initialStep: 1 | 2 | 3 | 4 | 5 | 6 }) {
  const t = useWizardCopy();
  const router = useRouter();
  const { state, goToStep, hydrated, setStatus, admissionLab } = useWizard();
  const syncedRouteStep = useRef<number | null>(null);

  // Wait for session hydration before reconciling URL and state. On a newly
  // requested step the URL wins; subsequent step changes come from the wizard.
  useEffect(() => {
    if (!hydrated || admissionLab) return;
    if (syncedRouteStep.current !== initialStep) {
      syncedRouteStep.current = initialStep;
      // An explicit return to a step from the summary must reopen editing.
      if (state.status === "complete" || state.status === "processing") {
        setStatus("in_progress");
        if (state.currentStep !== initialStep) goToStep(initialStep);
        return;
      }
      if (state.currentStep !== initialStep) {
        goToStep(initialStep);
        return;
      }
    }
    if (state.status === "processing" || state.status === "complete") {
      router.replace(currentCommercialHref(state.status === "processing" ? "/wizard/processing" : "/wizard/complete"));
      return;
    }
    if (state.currentStep !== initialStep) {
      router.replace(currentCommercialHref(`/wizard/step/${state.currentStep}`), { scroll: false });
    }
  }, [admissionLab, hydrated, initialStep, goToStep, router, setStatus, state.currentStep, state.status]);

  const CurrentStep = STEP_COMPONENTS[state.currentStep];

  return (
    <div lang={t("__language")} className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-6 md:px-8 md:py-8 growth-wizard-shell">
      <header className="sticky top-0 z-20 mb-8 rounded-3xl border border-white/10 bg-slate-950/70 px-5 py-4 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.35)] growth-wizard-header">
        <div className="mb-4 flex items-center justify-between gap-4 growth-wizard-heading">
          <div>
            <span className="hidden growth-brand"><span>10X</span>team <small>Growth OS</small></span>
            <p className="text-xs uppercase tracking-[0.22em] text-cyan-300">Wizard ICP</p>
            <h1 className="text-xl font-semibold text-stone-50 md:text-2xl">{t("Construye tu cliente ideal")}</h1>
          </div>
          <span className="rounded-full border border-cyan-300/25 bg-cyan-300/10 px-3 py-1 text-xs text-cyan-100 growth-step-badge">
            <span className="growth-step-long">{t("Paso")} {state.currentStep} {t("de 6")}</span>
            <span className="hidden growth-step-short" aria-hidden="true">{state.currentStep}/6</span>
          </span>
        </div>
        <WizardProgress currentStep={state.currentStep} completedSteps={state.completedSteps} />
      </header>

      {state.error && (
        <div className="mb-6 rounded-2xl border border-rose-700/40 bg-rose-950/25 px-4 py-3 text-sm text-rose-200 growth-shell-error">
          {t(state.error)}
        </div>
      )}

      <main className="flex-1 growth-wizard-main">
        <CurrentStep />
      </main>
    </div>
  );
}
