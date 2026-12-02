"use client";

import { createContext, useCallback, useContext, useEffect, useReducer, useState } from "react";
import type {
  GeneratedOutputs,
  ICPQualityScore,
  ICPType,
  SelectedPlan,
  Step2Answers,
  Step3B2BAnswers,
  Step3B2CAnswers,
  Step4Answers,
  Step5Answers,
  Step6EconomicsAnswers,
  WizardAction,
  WizardState,
  WizardStep,
} from "@/types/wizard.types";

const initialState: WizardState = {
  currentStep: 1,
  status: "idle",
  completedSteps: [],
  selectedPlan: null,
  icpType: null,
  websiteUrl: null,
  scrapedContent: null,
  prefillConfidence: null,
  answers: {
    step2: null,
    step3_b2b: null,
    step3_b2c: null,
    step4: null,
    step5: null,
    step6: null,
  },
  icpScore: null,
  generatedOutputs: null,
  error: null,
};

function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case "SET_STEP":
      return { ...state, currentStep: action.payload };
    case "SET_STATUS":
      return { ...state, status: action.payload, error: null };
    case "SET_SELECTED_PLAN":
      return { ...state, selectedPlan: action.payload };
    case "SET_WEBSITE_URL":
      return { ...state, websiteUrl: action.payload, status: "scraping" };
    case "SET_SCRAPED_CONTENT":
      return {
        ...state,
        scrapedContent: action.payload.content,
        prefillConfidence: action.payload.confidence,
        status: "scraping_complete",
      };
    case "SET_ICP_TYPE":
      return { ...state, icpType: action.payload };
    case "UPDATE_STEP2":
      return {
        ...state,
        answers: { ...state.answers, step2: action.payload },
        icpType: action.payload.icpType,
      };
    case "UPDATE_STEP3_B2B":
      return { ...state, answers: { ...state.answers, step3_b2b: action.payload } };
    case "UPDATE_STEP3_B2C":
      return { ...state, answers: { ...state.answers, step3_b2c: action.payload } };
    case "UPDATE_STEP4":
      return { ...state, answers: { ...state.answers, step4: action.payload } };
    case "UPDATE_STEP5":
      return { ...state, answers: { ...state.answers, step5: action.payload } };
    case "UPDATE_STEP6":
      return { ...state, answers: { ...state.answers, step6: action.payload } };
    case "SET_ICP_SCORE":
      return { ...state, icpScore: action.payload };
    case "SET_GENERATED_OUTPUTS":
      return { ...state, generatedOutputs: action.payload, status: "complete" };
    case "COMPLETE_STEP":
      return {
        ...state,
        completedSteps: state.completedSteps.includes(action.payload)
          ? state.completedSteps
          : [...state.completedSteps, action.payload],
      };
    case "SET_ERROR":
      return { ...state, error: action.payload, status: "error" };
    case "HYDRATE":
      return action.payload;
    case "RESET":
      return initialState;
    default:
      return state;
  }
}

interface WizardContextValue {
  state: WizardState;
  goToStep: (step: WizardStep) => void;
  goNext: () => void;
  goPrev: () => void;
  setWebsiteUrl: (url: string) => void;
  setScrapedContent: (content: string, confidence: WizardState["prefillConfidence"]) => void;
  setICPType: (type: ICPType) => void;
  updateStep2: (data: Step2Answers) => void;
  updateStep3B2B: (data: Step3B2BAnswers) => void;
  updateStep3B2C: (data: Step3B2CAnswers) => void;
  updateStep4: (data: Step4Answers) => void;
  updateStep5: (data: Step5Answers) => void;
  updateStep6: (data: Step6EconomicsAnswers) => void;
  setStatus: (status: WizardState["status"]) => void;
  setError: (error: string) => void;
  completeStep: (step: WizardStep) => void;
  setGeneratedOutputs: (outputs: GeneratedOutputs) => void;
  setICPScore: (score: ICPQualityScore) => void;
  reset: () => void;
  canGoNext: boolean;
  isStepCompleted: (step: WizardStep) => boolean;
  getStep3Component: () => "b2b" | "b2c" | "mixed";
}

const WizardContext = createContext<WizardContextValue | null>(null);

const WIZARD_STORAGE_KEY = "growth.wizardState.v1";
const PRICING_HANDOFF_KEY = "tx_growth_pricing_handoff_v1";

function parseSelectedPlan(value: string | null | undefined): SelectedPlan | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  return v === "growth" || v === "scale" || v === "multi" ? v : null;
}

// Estados transitorios que no deben sobrevivir una recarga de pagina.
const TRANSIENT_STATUSES: WizardState["status"][] = ["processing", "scraping", "complete", "error"];

function sanitizePersistedState(parsed: WizardState): WizardState {
  return {
    ...initialState,
    ...parsed,
    selectedPlan: parseSelectedPlan(parsed.selectedPlan ?? null),
    status: TRANSIENT_STATUSES.includes(parsed.status) ? "in_progress" : parsed.status,
    error: null,
  };
}

export function WizardProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(wizardReducer, initialState);
  const [hydrated, setHydrated] = useState(false);

  // Hidratar el borrador guardado solo en cliente (despues del primer render
  // para evitar mismatch de hidratacion SSR) y capturar el plan desde URL o handoff.
  useEffect(() => {
    let nextState: WizardState = initialState;
    try {
      const raw = window.sessionStorage.getItem(WIZARD_STORAGE_KEY);
      if (raw) {
        nextState = sanitizePersistedState(JSON.parse(raw) as WizardState);
      }
    } catch {
      // Storage corrupto o no disponible: se ignora y se arranca limpio.
    }

    try {
      const searchParams = new URLSearchParams(window.location.search);
      const urlPlan = parseSelectedPlan(searchParams.get("plan"));
      const isFreshEarlyAccess = searchParams.get("early_access") === "1";
      let handoffPlan: SelectedPlan | null = null;
      const rawHandoff = window.sessionStorage.getItem(PRICING_HANDOFF_KEY);
      if (rawHandoff) {
        const parsedHandoff = JSON.parse(rawHandoff) as { plan?: string };
        handoffPlan = parseSelectedPlan(parsedHandoff?.plan);
      }
      if (isFreshEarlyAccess && !urlPlan && !handoffPlan) {
        nextState = { ...nextState, selectedPlan: null };
      } else {
        const resolvedPlan = urlPlan ?? handoffPlan ?? nextState.selectedPlan ?? null;
        if (resolvedPlan) {
          nextState = { ...nextState, selectedPlan: resolvedPlan };
        }
      }
    } catch {
      // Sin acceso a URL/storage: no bloquear hidratación.
    }

    if (nextState !== initialState) {
      dispatch({ type: "HYDRATE", payload: nextState });
    }
    setHydrated(true);
  }, []);

  // Persistir cada cambio del estado como borrador de sesion.
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.sessionStorage.setItem(WIZARD_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage lleno o no disponible: no bloquear el flujo.
    }
  }, [hydrated, state]);

  const goToStep = useCallback((step: WizardStep) => {
    dispatch({ type: "SET_STEP", payload: step });
  }, []);

  const goNext = useCallback(() => {
    if (state.currentStep < 6) {
      dispatch({ type: "COMPLETE_STEP", payload: state.currentStep });
      dispatch({ type: "SET_STEP", payload: (state.currentStep + 1) as WizardStep });
    }
  }, [state.currentStep]);

  const goPrev = useCallback(() => {
    if (state.currentStep > 1) {
      dispatch({ type: "SET_STEP", payload: (state.currentStep - 1) as WizardStep });
    }
  }, [state.currentStep]);

  const value: WizardContextValue = {
    state,
    goToStep,
    goNext,
    goPrev,
    setWebsiteUrl: (url) => dispatch({ type: "SET_WEBSITE_URL", payload: url }),
    setScrapedContent: (content, confidence) => {
      if (!confidence) return;
      dispatch({ type: "SET_SCRAPED_CONTENT", payload: { content, confidence } });
    },
    setICPType: (type) => dispatch({ type: "SET_ICP_TYPE", payload: type }),
    updateStep2: (data) => dispatch({ type: "UPDATE_STEP2", payload: data }),
    updateStep3B2B: (data) => dispatch({ type: "UPDATE_STEP3_B2B", payload: data }),
    updateStep3B2C: (data) => dispatch({ type: "UPDATE_STEP3_B2C", payload: data }),
    updateStep4: (data) => dispatch({ type: "UPDATE_STEP4", payload: data }),
    updateStep5: (data) => dispatch({ type: "UPDATE_STEP5", payload: data }),
    updateStep6: (data) => dispatch({ type: "UPDATE_STEP6", payload: data }),
    setStatus: (status) => dispatch({ type: "SET_STATUS", payload: status }),
    setError: (error) => dispatch({ type: "SET_ERROR", payload: error }),
    completeStep: (step) => dispatch({ type: "COMPLETE_STEP", payload: step }),
    setGeneratedOutputs: (outputs) =>
      dispatch({ type: "SET_GENERATED_OUTPUTS", payload: outputs }),
    setICPScore: (score) => dispatch({ type: "SET_ICP_SCORE", payload: score }),
    reset: () => {
      try {
        window.sessionStorage.removeItem(WIZARD_STORAGE_KEY);
      } catch {
        // Storage no disponible: el reset en memoria basta.
      }
      dispatch({ type: "RESET" });
    },
    canGoNext: state.status !== "processing" && state.status !== "error",
    isStepCompleted: (step) => state.completedSteps.includes(step),
    getStep3Component: () => {
      if (state.icpType === "b2c" || state.icpType === "freelancer") return "b2c";
      if (state.icpType === "mixed") return "mixed";
      return "b2b";
    },
  };

  return <WizardContext.Provider value={value}>{children}</WizardContext.Provider>;
}

export function useWizard(): WizardContextValue {
  const context = useContext(WizardContext);
  if (!context) {
    throw new Error("useWizard must be used within a WizardProvider");
  }
  return context;
}
