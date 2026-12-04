"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import dictionary from "./wizard-en.json";

export function useWizardCopy() {
  const params = useSearchParams();
  const language = params.get("lang") === "en" ? "en" : "es";
  return useCallback((text: string) => {
    if (text === "__language") return language;
    return language === "en" ? ((dictionary as Record<string,string>)[text] ?? text) : text;
  }, [language]);
}
