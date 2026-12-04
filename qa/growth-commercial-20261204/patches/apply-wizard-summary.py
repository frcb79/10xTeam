#!/usr/bin/env python3
"""Apply reviewed Wizard-only text changes to exact base blobs; no commit or push."""
from pathlib import Path
import hashlib, sys
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path('.')
changes={
'src/components/wizard/CompleteScreen.tsx':('f1044f85611e84469bdc5ecf15c027cfc7051b84',[
('import { useWizardCopy } from "@/lib/trial/wizard-copy";', 'import { useWizardCopy } from "@/lib/trial/wizard-copy";\nimport { activeProfile, systemLabel } from "@/lib/trial/wizard-summary-values.mjs";'),
('  const step3 = state.answers.step3_b2b ?? state.answers.step3_b2c;', '  const { details: step3, profile } = activeProfile(state.answers);'),
('    state.answers.step3_b2b?.primaryDecisionMaker ?? state.answers.step3_b2c?.ageRange ?? t("Pendiente");','    profile ?? t("Pendiente");'),
('channel.channel === "custom" ? channel.customName ?? t("Canal personalizado") : channel.channel','channel.channel === "custom" && channel.customName ? channel.customName : systemLabel("channel", channel.channel, t("__language"))'),
('step5?.selectedFlows?.join(", ")','step5?.selectedFlows?.map((flow) => systemLabel("flow", flow, t("__language"))).join(", ")'),
('step6?.leadResponseTime ?? t("Pendiente")','systemLabel("response", step6?.leadResponseTime, t("__language"))'),
('const existing = updateCurrentDiagnosticStatus("call_pending");','const existing = liveTools ? updateCurrentDiagnosticStatus("call_pending") : null;'),
('{t("Ya tienes base estratégica, oportunidad económica y estructura de activación. Revisa, ajusta lo necesario y agenda tu llamada para activar el trial completo de 14 días con todo funcionando.")}','{t("__language") === "en" ? "Review your answers and estimated opportunity. Book an activation call to prepare your account. Your 14-day trial starts only when the platform is ready to operate." : "Revisa tus respuestas y la oportunidad estimada. Agenda una llamada para preparar tu cuenta. Tus 14 días de prueba comienzan únicamente cuando la plataforma esté lista para operar."}')]),
'src/lib/diagnostic-storage.ts':('81cf645d9c3b45df7df11f0db7706540e333e302',[
('import { calculateOpportunity } from "@/lib/utils/opportunity";','import { calculateOpportunity } from "@/lib/utils/opportunity";\nimport { activeProfile } from "@/lib/trial/wizard-summary-values.mjs";'),
('  const step3 = state.answers.step3_b2b ?? state.answers.step3_b2c;', '  const { details: step3, profile } = activeProfile(state.answers);'),
('        state.answers.step3_b2b?.primaryDecisionMaker ?? state.answers.step3_b2c?.ageRange,','        profile,'),
('  window.sessionStorage.setItem(CURRENT_DIAGNOSTIC_KEY, JSON.stringify(record));','  try { window.sessionStorage.setItem(CURRENT_DIAGNOSTIC_KEY, JSON.stringify(record)); } catch { /* local storage unavailable */ }'),
('  const raw = window.sessionStorage.getItem(CURRENT_DIAGNOSTIC_KEY);\n  if (!raw) return null;\n\n  try {','  try {\n    const raw = window.sessionStorage.getItem(CURRENT_DIAGNOSTIC_KEY);\n    if (!raw) return null;'),
('export function updateCurrentDiagnosticStatus(', 'export function clearCurrentDiagnostic(): void {\n  if (typeof window === "undefined") return;\n  try { window.sessionStorage.removeItem(CURRENT_DIAGNOSTIC_KEY); } catch { /* local storage unavailable */ }\n}\n\nexport function updateCurrentDiagnosticStatus(')]),
'src/hooks/useWizard.tsx':('4584b4ca0b5270da64b3eb6ff02aaf4b739f90e5',[
('import { createContext, useCallback, useContext, useEffect, useReducer, useState } from "react";', 'import { createContext, useCallback, useContext, useEffect, useReducer, useState } from "react";\nimport { clearCurrentDiagnostic } from "@/lib/diagnostic-storage";'),
('        answers: { ...state.answers, step2: action.payload },','        answers: { ...state.answers, step2: action.payload, ...(state.icpType !== action.payload.icpType ? { step3_b2b: null, step3_b2c: null } : {}) },'),
('    reset: () => {\n      try {','    reset: () => {\n      clearCurrentDiagnostic();\n      try {')])}
# Validate every file and exact replacement before writing any file.
result={}
for rel,(expected,replacements) in changes.items():
 p=root/rel; data=p.read_bytes(); h=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
 if h!=expected: raise SystemExit(f'Base mismatch {rel}: {h}, expected {expected}. No files changed.')
 s=data.decode('utf-8')
 for old,new in replacements:
  if s.count(old)!=1: raise SystemExit(f'Anchor mismatch {rel}: {old[:80]}. No files changed.')
  s=s.replace(old,new,1)
 result[p]=s
for p,s in result.items():p.write_bytes(s.encode('utf-8'))
print(f'Applied {len(result)} Wizard files; no commit or push.')
