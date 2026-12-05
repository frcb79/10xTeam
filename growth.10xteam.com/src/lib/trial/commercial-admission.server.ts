import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { createAdmissionBudget, unavailable } from "./commercial-admission-budget.mjs";
import { createAdmissionDraft } from "./commercial-admission-draft.mjs";
import { createCommercialOtp } from "./commercial-admission-otp.mjs";
import { progressLabEnabled } from "./commercial-progress-http.mjs";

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
  auth:{
   request:async({email,shouldCreateUser}:{email:string;shouldCreateUser:boolean})=>{await client().auth.signInWithOtp({email,options:{shouldCreateUser}});},
   verify:async({email,token}:{email:string;token:string})=>{const {data,error}=await client().auth.verifyOtp({email,token,type:"email"});if(error||!data.user||!data.session||data.session.user.id!==data.user.id)return null;return {id:data.user.id,email:data.user.email,emailConfirmedAt:data.user.email_confirmed_at};}
  }
 });
 return {otp,draft:createAdmissionDraft({rpc,reserve})};
}
