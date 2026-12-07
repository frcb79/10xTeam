import {notFound} from "next/navigation";
import "../wizard/wizard-light.css";
import {progressLabEnabled} from "@/lib/trial/commercial-progress-http.mjs";
import {AdmissionForm} from "./AdmissionForm";
export const dynamic="force-dynamic";
export default async function AdmissionPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!progressLabEnabled(process.env))notFound();
 const q=await searchParams;
 const lang=q.lang==="en"?"en":"es";
 const plan=q.plan==="growth"||q.plan==="scale"?q.plan:"";
 const intent=typeof q.intent==="string"&&["growth","scale","multi","solo","neutral"].includes(q.intent)?q.intent:"neutral";
 return <AdmissionForm lang={lang} plan={plan} intent={intent}/>;
}
