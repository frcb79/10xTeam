import { cookies } from "next/headers";
import { admissionService } from "@/lib/trial/commercial-admission.server";
import { createAdmissionHandler,progressLabEnabled } from "@/lib/trial/commercial-progress-http.mjs";
export const runtime="nodejs";
export const POST=createAdmissionHandler({kind:"progress",enabled:()=>progressLabEnabled(process.env),includeHybridBootstrap:()=>process.env.GROWTH_HYBRID_OFFLINE_LAB_ENABLED==="true",readCookie:async(name:string)=>(await cookies()).get(name)?.value,service:admissionService});
