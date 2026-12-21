import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { createAdmissionBudget } from "./commercial-admission-budget.mjs";
import { createAdmissionDraft } from "./commercial-admission-draft.mjs";
import { createAdmissionAuth } from "./commercial-admission-auth.mjs";
import { createCommercialOtp } from "./commercial-admission-otp.mjs";
import { progressLabEnabled } from "./commercial-progress-http.mjs";
import { createPostgresBudgetStore } from "./ai-pilot-lab/postgres-budget-store.mjs";
import { createPostgresEnrichmentJobStore } from "./ai-pilot-lab/enrichment-job-store.mjs";
import { resolveSyntheticHostedHarnessConfig } from "./ai-pilot-lab/synthetic-hosted-harness.mjs";

export function admissionService(){
 if(!progressLabEnabled(process.env))throw new Error("admission_disabled");
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, db=createServiceClient();
 if(!url||!key||!db)throw new Error("admission_unavailable");
 const rpc=async(name:string,args:Record<string,unknown>)=>{const {data,error}=await db.rpc(name,args);return {data,error};};
 const reserve=createAdmissionBudget({rpc,key:process.env.GROWTH_ADMISSION_BUDGET_KEY});
 const client=()=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const otp=createCommercialOtp({
  key:process.env.GROWTH_ADMISSION_CHALLENGE_KEY,consentVersion:process.env.GROWTH_ADMISSION_CONSENT_VERSION,
  allowedEmails:(process.env.GROWTH_ADMISSION_LAB_EMAILS??"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean),
  reserve,rpc,now:Date.now,
  auth:createAdmissionAuth({client})
 });
 const hybridEnabled=process.env.GROWTH_HYBRID_OFFLINE_LAB_ENABLED==="true";
 const hybridContextKey=hybridEnabled?process.env.GROWTH_HYBRID_CONTEXT_KEY:undefined;
 // P0-6: Wire real PostgreSQL RPC stores under strict triple-lock (commercial AI OFF by default!).
 // Even if both server env flags are enabled, SQL 06 (`growth_ai_budget_reserve`) ALSO requires
 // `commercial_execution_enabled = true` on the PostgreSQL policy row.
 const commercialAiServerUnlocked=
  process.env.GROWTH_AI_COMMERCIAL_ENABLED==="true"&&
  process.env.GROWTH_AI_PG_BUDGET_MIGRATION_CERTIFIED==="true";
 const syntheticHarness=resolveSyntheticHostedHarnessConfig(process.env);
 const aiBudgetStore=createPostgresBudgetStore({
  rpc,
  policyKey:syntheticHarness.enabled
   ?syntheticHarness.policyKey
   :(process.env.GROWTH_AI_BUDGET_POLICY_KEY||"default_commercial"),
  commercialExecutionAllowed:commercialAiServerUnlocked,
 });
 const aiEnrichmentStore=createPostgresEnrichmentJobStore({rpc});
 return {
  otp,
  draft:createAdmissionDraft({
   rpc,
   reserve,
   hybridContextKey,
   enablePreparationPriorities:hybridEnabled,
  }),
  aiBudgetStore,
  aiEnrichmentStore,
 };
}
