"use client";

import { createContext, useCallback, useContext, useEffect, useReducer, useState } from "react";
import { useAdmissionProgress, AdmissionProgressBoundary } from "@/hooks/useAdmissionProgress";
import { sameAnswer, editImpact, answerFields, answerStages } from "@/lib/trial/wizard-edit.mjs";
import { clearCurrentDiagnostic } from "@/lib/diagnostic-storage";
import type {
  GeneratedOutputs,
  ICPQualityScore,
  ICPType,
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
        answers: { ...state.answers, step2: action.payload, ...(state.icpType !== action.payload.icpType ? { step3_b2b: null, step3_b2c: null } : {}) },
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
  hydrated: boolean;
  liveTools: boolean;
  websiteAnalysis: boolean;
  commercialPreview: boolean;
  admissionLab: boolean;
  verifiedEmail: string | null;
  registrationProfile: {name:string;company:string;phone:string} | null;
  goToStep: (step: WizardStep) => void;
  goNext: () => void;
  goPrev: () => void;
  setWebsiteUrl: (url: string | null) => void;
  setScrapedContent: (content: string, confidence: WizardState["prefillConfidence"]) => void;
  setICPType: (type: ICPType) => void;
  updateStep2: (data: Step2Answers) => boolean;
  updateStep3B2B: (data: Step3B2BAnswers) => boolean;
  updateStep3B2C: (data: Step3B2CAnswers) => boolean;
  updateStep4: (data: Step4Answers) => boolean;
  updateStep5: (data: Step5Answers) => boolean;
  updateStep6: (data: Step6EconomicsAnswers) => boolean;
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

// Estados transitorios que no deben sobrevivir una recarga de pagina.
const TRANSIENT_STATUSES: WizardState["status"][] = ["processing", "scraping", "complete", "error"];

function sanitizePersistedState(parsed: WizardState): WizardState {
  return {
    ...initialState,
    ...parsed,
    status: TRANSIENT_STATUSES.includes(parsed.status) ? "in_progress" : parsed.status,
    error: null,
  };
}

export function WizardProvider({ children, liveTools = false, websiteAnalysis = false, commercialPreview = false, admissionLab = false, hybridPreviewLab = false }: { children: React.ReactNode; liveTools?: boolean; websiteAnalysis?: boolean; commercialPreview?: boolean; admissionLab?: boolean; hybridPreviewLab?: boolean }) {
  const [state, dispatch] = useReducer((current:WizardState, action:WizardAction) => {
    const next=wizardReducer(current,action);
    if(!admissionLab)return next;
    const fields=answerFields as Record<string,keyof WizardState["answers"]>;
    const key=fields[action.type];
    if(!key||sameAnswer(current.answers[key],next.answers[key]))return next;
    const stages=answerStages as Record<keyof WizardState["answers"],number>;
    const stage=stages[key], answers={...next.answers};
    for(const k of Object.keys(stages) as (keyof typeof stages)[])if(stages[k]>stage)answers[k]=null;
    return {...next,answers,completedSteps:next.completedSteps.filter(n=>n<=stage),generatedOutputs:null,icpScore:null};
  },initialState);
  const [hydrated,setHydrated]=useState(false);
  const applyRecovery=useCallback((next:WizardState)=>{dispatch({type:"HYDRATE",payload:next});setHydrated(true);},[]);
  const admission=useAdmissionProgress(admissionLab,state,applyRecovery);

  // Hidratar el borrador guardado solo en cliente (despues del primer render
  // para evitar mismatch de hidratacion SSR).
  useEffect(() => {
    if(admissionLab)return;
    try {
      const raw = window.sessionStorage.getItem(WIZARD_STORAGE_KEY);
      if (raw) {
        dispatch({
          type: "HYDRATE",
          payload: sanitizePersistedState(JSON.parse(raw) as WizardState),
        });
      }
    } catch {
      // Storage corrupto o no disponible: se ignora y se arranca limpio.
    }
    setHydrated(true);
  }, [admissionLab]);

  // Persistir cada cambio del estado como borrador de sesion.
  useEffect(() => {
    if (!hydrated || admissionLab) return;
    try {
      window.sessionStorage.setItem(WIZARD_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage lleno o no disponible: no bloquear el flujo.
    }
  }, [hydrated, state, admissionLab]);

  const goToStep = useCallback((step: WizardStep) => {
    if(admissionLab&&step>Math.min(6,state.completedSteps.length+1))return;
    dispatch({ type: "SET_STEP", payload: step });
  }, [admissionLab,state.completedSteps.length]);

  // Confirm only at the explicit Continue action, never inside the reducer.
  // Cancel leaves the current form, answers and progression intact.
  const updateAnswer=(action:WizardAction):boolean=>{
    if(admissionLab){
      const impact=editImpact(state,action);
      if(impact.discard.length){
        const en=new URLSearchParams(window.location.search).get("lang")==="en";
        const steps=impact.discard.join(", ");
        if(!window.confirm(en?`Changing these answers will clear saved steps ${steps}. You will need to complete them again. Continue?`:`Cambiar estas respuestas borrará las etapas guardadas ${steps}. Tendrás que completarlas de nuevo. ¿Continuar?`))return false;
      }
    }
    dispatch(action);return true;
  };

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
    hydrated,
    liveTools,
    websiteAnalysis,
    commercialPreview,
    admissionLab,
    verifiedEmail:admissionLab?admission.context?.email??null:null,
    registrationProfile:admissionLab?admission.context?.registration??null:null,
    goToStep,
    goNext,
    goPrev,
    setWebsiteUrl: (url) => dispatch({ type: "SET_WEBSITE_URL", payload: url }),
    setScrapedContent: (content, confidence) => {
      if (!confidence) return;
      dispatch({ type: "SET_SCRAPED_CONTENT", payload: { content, confidence } });
    },
    setICPType: (type) => dispatch({ type: "SET_ICP_TYPE", payload: type }),
    updateStep2: (data) => updateAnswer({ type: "UPDATE_STEP2", payload: data }),
    updateStep3B2B: (data) => updateAnswer({ type: "UPDATE_STEP3_B2B", payload: data }),
    updateStep3B2C: (data) => updateAnswer({ type: "UPDATE_STEP3_B2C", payload: data }),
    updateStep4: (data) => updateAnswer({ type: "UPDATE_STEP4", payload: data }),
    updateStep5: (data) => updateAnswer({ type: "UPDATE_STEP5", payload: data }),
    updateStep6: (data) => updateAnswer({ type: "UPDATE_STEP6", payload: data }),
    setStatus: (status) => dispatch({ type: "SET_STATUS", payload: status }),
    setError: (error) => dispatch({ type: "SET_ERROR", payload: error }),
    completeStep: (step) => dispatch({ type: "COMPLETE_STEP", payload: step }),
    setGeneratedOutputs: (outputs) =>
      dispatch({ type: "SET_GENERATED_OUTPUTS", payload: outputs }),
    setICPScore: (score) => dispatch({ type: "SET_ICP_SCORE", payload: score }),
    reset: () => {
      if(admissionLab)return;
      clearCurrentDiagnostic();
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

  return <WizardContext.Provider value={value}>{admissionLab?<AdmissionProgressBoundary admission={admission} state={state} hybridPreviewLab={hybridPreviewLab} reopen={()=>dispatch({type:"SET_STATUS",payload:"in_progress"})}>{children}</AdmissionProgressBoundary>:children}</WizardContext.Provider>;
}

export function useWizard(): WizardContextValue {
  const context = useContext(WizardContext);
  if (!context) {
    throw new Error("useWizard must be used within a WizardProvider");
  }
  return context;
}
