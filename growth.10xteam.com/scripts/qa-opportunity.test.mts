import test from "node:test";
import assert from "node:assert/strict";
import {parseTicketValue,ticketBand,validTicketInput} from "../src/lib/utils/ticket-value.mjs";
import {calculateOpportunity,formatMoneyRange,formatHoursRange} from "../src/lib/utils/opportunity";
import {validateCommercialProgress} from "../src/lib/trial/commercial-draft-core.mjs";
import {readFileSync} from "node:fs";
const economics={clientValue:"5000",manualMarketingHours:"2_5hrs",grossMargin:"40_60"};
for(const [raw,expected] of [["7,500",{low:7500,high:7500}],["$7,500.25",{low:7500.25,high:7500.25}],["7.500,25",{low:7500.25,high:7500.25}],["7500,25",{low:7500.25,high:7500.25}],["5000-15000",{low:5000,high:15000}],["$5,000 – $15,000",{low:5000,high:15000}],["0",{low:0,high:0}]] as const)test("parse "+raw,()=>assert.deepEqual(parseTicketValue(raw),expected));
for(const raw of ["","-100","100-50","abc 123","3x4","1e6","1,2,3","1000-2000-3000","1.234","1000000001","Infinity","500 USD","$-50","1.234.567"])test("reject "+raw,()=>assert.equal(parseTicketValue(raw),null));
test("range only preserves lower and upper; open band is not midpoint",()=>{
 assert.deepEqual(ticketBand("50000_plus"),{low:50000,high:null});assert.deepEqual(ticketBand("3000_10000"),{low:3000,high:10000});assert.equal(ticketBand("constructor"),null);
 const x=calculateOpportunity({...economics,clientValue:""},"3000_10000",{monthlyLeads:100,conversionPercent:10})!;
 assert.deepEqual(x.ticket,{low:3000,high:10000,source:"declared_band"});assert.deepEqual(x.scenario?.revenueMonthly,{low:6000,high:20000});
});
test("invalid explicit ticket never falls back; missing metrics stay unknown",()=>{
 const x=calculateOpportunity({...economics,clientValue:"bad 5000"},"3000_10000",{monthlyLeads:100,conversionPercent:10})!;
 assert.equal(x.status,"invalid_ticket");assert.equal(x.scenario,null);
 assert.equal(calculateOpportunity(economics,"3000_10000")?.status,"missing_metrics");
 assert.equal(calculateOpportunity(economics,"3000_10000",{monthlyLeads:100,conversionPercent:null})?.scenario,null);
});
test("single incremental sales scenario with no duplicate lost leads or time",()=>{
 const x=calculateOpportunity(economics,null,{monthlyLeads:100,conversionPercent:10})!;
 assert.deepEqual(x.scenario,{monthlyLeads:100,conversionPercent:10,scenarioConversionPercent:12,upliftPoints:2,additionalSalesMonthly:2,revenueMonthly:{low:10000,high:10000},revenueAnnual:{low:120000,high:120000},grossContributionMonthly:{low:4000,high:6000}});
 assert.deepEqual(x.manualHoursWeekly,{low:2,high:5});assert.equal(Object.hasOwn(x,"totalMonthly"),false);
});
test("saturation, true zero, unknown margin and unknown time",()=>{
 const x=calculateOpportunity({...economics,manualMarketingHours:"unknown",grossMargin:"prefer_not_say"},null,{monthlyLeads:100,conversionPercent:99})!;
 assert.equal(x.scenario?.scenarioConversionPercent,100);assert.equal(x.scenario?.additionalSalesMonthly,1);assert.equal(x.scenario?.grossContributionMonthly,null);assert.equal(x.manualHoursWeekly,null);
 for(const [leads,conversion] of [[0,10],[100,100]])assert.deepEqual(calculateOpportunity(economics,null,{monthlyLeads:leads,conversionPercent:conversion})?.scenario?.revenueMonthly,{low:0,high:0});
});
test("open revenue range and no recurring compounding",()=>{
 const x=calculateOpportunity({...economics,clientValue:""},"50000_plus",{monthlyLeads:100,conversionPercent:10})!;
 assert.deepEqual(x.scenario?.revenueMonthly,{low:100000,high:null});assert.deepEqual(x.scenario?.revenueAnnual,{low:1200000,high:null});
 assert.deepEqual(calculateOpportunity({...economics,clientValue:""},"50000_plus",{monthlyLeads:0,conversionPercent:10})?.scenario?.revenueMonthly,{low:0,high:0});
});
test("currency explicit; no FX or language inference",()=>{
 const x=calculateOpportunity(economics,null,{ticketCurrency:"USD",currency:"USD",monthlyLeads:100,conversionPercent:10})!;
 assert.equal(x.currency,"USD");assert.match(formatMoneyRange(x.scenario?.revenueMonthly,"USD","en"),/USD/);
 assert.equal(calculateOpportunity(economics,null,{ticketCurrency:"MXN",currency:"USD",monthlyLeads:100,conversionPercent:10})?.status,"currency_mismatch");
 assert.equal(calculateOpportunity(economics,null,{currency:"USD",monthlyLeads:100,conversionPercent:10})?.scenario,null);
});
test("reject invalid funnel numbers, no nonfinite values",()=>{
 for(const [leads,conversion] of [[-1,10],[1.5,10],[Infinity,10],[10,NaN],[10,101],[10,-1]])assert.equal(calculateOpportunity(economics,null,{monthlyLeads:leads,conversionPercent:conversion})?.status,"invalid_metrics");
 assert.equal(calculateOpportunity({...economics,manualMarketingHours:"constructor",grossMargin:"constructor"},null,{monthlyLeads:1e7,conversionPercent:0})?.manualHoursWeekly,null);
 assert.equal(formatHoursRange(null,"en"),"Pending");assert.equal(formatMoneyRange(null,"MXN"),"Pendiente");
});
test("confirmed wizard permits optional exact amount only with recognized band and currency",()=>{
 const sample=JSON.parse(readFileSync(new URL("../../qa/growth-commercial-20261204/tests/sample.json",import.meta.url),"utf8"));
 sample.answers.step6.manualMarketingHours="unknown";sample.answers.step6.ownerRole="unknown";sample.answers.step6.leadResponseTime="unknown";sample.answers.step6.monthlyNewClients="unknown";sample.answers.step2.ticketCurrency="USD";sample.answers.step2.priceRange="3000_10000";sample.answers.step6.clientValue="";sample.answers.step3_b2c=null;
 const draft={...sample,currentStep:6,completedSteps:[1,2,3,4,5,6],websiteUrl:null};
 assert.equal(validateCommercialProgress(draft).answers.step2.ticketCurrency,"USD");assert.equal(validateCommercialProgress(draft).answers.step6.clientValue,"");
 for(const value of ["bad 4000","-4000"]){sample.answers.step6.clientValue=value;assert.throws(()=>validateCommercialProgress(draft));}
 sample.answers.step6.clientValue="";sample.answers.step2.priceRange="not_known";assert.throws(()=>validateCommercialProgress(draft));
 assert.equal(validTicketInput("", "50000_plus"),true);
});

test("legacy report renders no static economics, fake tool savings, or 72-hour guarantee",async()=>{
 const {renderDiagnosticHtml}=await import("../src/lib/diagnostics/html");
 const sample=JSON.parse(readFileSync(new URL("../../qa/growth-commercial-20261204/tests/sample.json",import.meta.url),"utf8"));
 sample.answers.step6.clientValue="5000";sample.answers.step6.manualMarketingHours="unknown";
 const icpCard:any={icpScore:{total:50},economicProfile:{investmentRange:"Pending",budgetType:"business",decisionAuthority:"Pending"},channels:["email"],mainPain:"QA pain",promise:"QA outcome",trigger:"QA trigger",costOfInaction:"Pending",profileDescription:"QA profile",primaryDecisionMaker:"QA buyer",topFear:"QA fear",highRiskICP:"QA risk",antiICP:"QA excluded",uniqueMechanism:"QA mechanism",previousSolutionsTried:"QA alternatives"};
 const narratives={executiveSummary:"Legacy inflated USD 999999",buyerPersona:{name:"QA",role:"QA",dayInLife:"QA",unspokenThought:"QA",influences:"QA",twelveMonthVision:"QA"},beliefMap:[{belief:"QA",asset:"QA",signal:"QA"}],voice:{whatsapp:"QA",instagramHook:"QA",instagramCaption:"QA",emailSubject:"QA",emailBody:"QA",reelScript:"QA"}};
 const report:any={id:"qa",createdAt:"2026-12-05T00:00:00Z",answers:sample.answers,icpCard,narratives,opportunity:{totalMonthly:999999,totalAnnual:11999988}};
 const html=await renderDiagnosticHtml(report);
 assert.match(html,/Ingreso incremental mensual/);assert.match(html,/Pendiente de medición/);
 assert.match(html,/<p class="wt-label">Tiempo invertido hoy<\/p><p class="wt-val">Pendiente<\/p>/);
 assert.equal(html.includes("2–5 hrs"),false);
 for(const phrase of ["$11.2<span>M</span>","4.8<span>x</span>","+38<span>%</span>","$41<span>K</span>","999999","Tu primera cita calificada en 72 horas","$5,900–$10,600","~30 min<span","Activo al iniciar","Versión 1.0 · Activo"])assert.equal(html.includes(phrase),false,phrase);
});


test("semantic edits preserve reordered persisted answers and identify later completed steps",async()=>{
 const {sameAnswer,editImpact}=await import("../src/lib/trial/wizard-edit.mjs");
 const saved={businessName:"QA",nested:{b:2,a:1},items:["a","b"]};
 const state={answers:{step2:saved},completedSteps:[1,2,3,4,5,6]};
 assert.equal(sameAnswer(saved,{items:["a","b"],nested:{a:1,b:2},businessName:"QA"}),true);
 assert.deepEqual(editImpact(state,{type:"UPDATE_STEP2",payload:{items:["a","b"],nested:{a:1,b:2},businessName:"QA"}}),{changed:false,discard:[]});
 assert.deepEqual(editImpact(state,{type:"UPDATE_STEP2",payload:{...saved,items:["b","a"]}}),{changed:true,discard:[3,4,5,6]});
 assert.deepEqual(editImpact({answers:{step2:saved},completedSteps:[1,2]},{type:"UPDATE_STEP2",payload:{...saved,businessName:"New"}}),{changed:true,discard:[]});
});


test("reuse only unambiguous revenue models, never assume renewal or mixed sale",async()=>{
 const {saleTypeFromRevenueModel}=await import("../src/lib/trial/economics-prefill");
 assert.equal(saleTypeFromRevenueModel("venta_unica"),"one_time");
 assert.equal(saleTypeFromRevenueModel("recurrente_mensual"),"monthly_recurring");
 assert.equal(saleTypeFromRevenueModel("recurrente_anual"),"annual_recurring");
 for(const v of [undefined,"","hibrido","consumo","constructor"])assert.equal(saleTypeFromRevenueModel(v),"");
});


test("unknown cycle and empty competitor list remain honest in a complete draft",()=>{
 const sample=JSON.parse(readFileSync(new URL("../../qa/growth-commercial-20261204/tests/sample.json",import.meta.url),"utf8"));
 sample.answers.step3_b2c=null;sample.answers.step2.priceRange="3000_10000";sample.answers.step6.clientValue="5000";sample.answers.step4.salesCycleDuration="unknown";sample.answers.step4.mainCompetitors=[];sample.answers.step4.topObjection="";
 const draft=validateCommercialProgress({...sample,currentStep:6,completedSteps:[1,2,3,4,5,6],websiteUrl:null});
 assert.equal(draft.answers.step4.salesCycleDuration,"unknown");assert.deepEqual(draft.answers.step4.mainCompetitors,[]);assert.equal(draft.answers.step4.topObjection,"");
});


test("unconfirmed buyer geography, size, authority and payer survive validation",async()=>{
 const {requireCompleteAnswers}=await import("../src/lib/trial/strategy-engine/schema");
 const sample=JSON.parse(readFileSync(new URL("../../qa/growth-commercial-20261204/tests/sample.json",import.meta.url),"utf8"));
 sample.answers.step2.priceRange="3000_10000";sample.answers.step6.clientValue="5000";
 for(const profile of ["b2b","b2c"]){
  const answers=structuredClone(sample.answers);answers.step2.icpType=profile;
  if(profile==="b2b"){answers.step3_b2c=null;Object.assign(answers.step3_b2b,{companySizeRange:"unknown",geographyPriority:"",budgetType:"unknown",decisionAuthority:"unknown",outcomeTimeline:""});}
  else{answers.step3_b2b=null;Object.assign(answers.step3_b2c,{geography:"",paysFromOwnPocket:null,outcomeTimeline:""});}
  const draft=validateCommercialProgress({...sample,answers,currentStep:6,completedSteps:[1,2,3,4,5,6],websiteUrl:null});
  assert.ok(requireCompleteAnswers(draft.answers));
  assert.deepEqual(draft.answers[profile==="b2b"?"step3_b2b":"step3_b2c"],answers[profile==="b2b"?"step3_b2b":"step3_b2c"]);
 }
});


test("pending and partially declared channels round-trip without inventing usage",async()=>{
 const {requireCompleteAnswers}=await import("../src/lib/trial/strategy-engine/schema");
 const sample=JSON.parse(readFileSync(new URL("../../qa/growth-commercial-20261204/tests/sample.json",import.meta.url),"utf8"));
 sample.answers.step3_b2c=null;sample.answers.step2.priceRange="3000_10000";sample.answers.step6.clientValue="5000";
 for(const activeChannels of [[],[{channel:"email",activityLevel:"unknown",useForProspecting:null,useForContent:null}]]){
  sample.answers.step5={activeChannels,preferredContactMethod:null,contentFormats:[],selectedFlows:[],customFlows:[]};
  const draft=validateCommercialProgress({...sample,currentStep:6,completedSteps:[1,2,3,4,5,6],websiteUrl:null});
  assert.deepEqual(draft.answers.step5,sample.answers.step5);assert.deepEqual(requireCompleteAnswers(draft.answers).step5,sample.answers.step5);
 }
});


test("explicitly pending economics permits onboarding but never fabricates revenue",async()=>{
 const {validAdmissionTicketInput}=await import("../src/lib/utils/ticket-value.mjs");
 const {requireCompleteAnswers}=await import("../src/lib/trial/strategy-engine/schema");
 assert.equal(validAdmissionTicketInput("","unknown"),true);
 assert.equal(validAdmissionTicketInput("bad 500","unknown"),false);
 assert.equal(validAdmissionTicketInput("","not_known"),false);
 assert.equal(validTicketInput("","unknown"),false);
 const sample=JSON.parse(readFileSync(new URL("../../qa/growth-commercial-20261204/tests/sample.json",import.meta.url),"utf8"));
 sample.answers.step3_b2c=null;Object.assign(sample.answers.step2,{priceRange:"unknown",marginBand:"unknown",purchaseFrequency:"unknown",revenueModel:"unknown"});
 Object.assign(sample.answers.step6,{clientValue:"",saleType:"unknown",renewalFrequency:null,monthlyNewClients:"0"});
 const input={...sample,currentStep:6,completedSteps:[1,2,3,4,5,6],websiteUrl:null};
 const draft=validateCommercialProgress(input);assert.ok(requireCompleteAnswers(draft.answers));
 const result=calculateOpportunity(draft.answers.step6,"unknown",{monthlyLeads:100,conversionPercent:10});assert.equal(result?.status,"missing_ticket");assert.equal(result?.scenario,null);
 sample.answers.step6.saleType="monthly_recurring";sample.answers.step6.renewalFrequency="unknown";assert.ok(validateCommercialProgress(input));
 sample.answers.step6.clientValue="bad 500";assert.throws(()=>validateCommercialProgress(input));
});
test("recovery respects the last confirmed step when revisiting completed answers",async()=>{
 const {wizardRecoveryState}=await import("../src/lib/trial/commercial-progress-client.mjs");
 const sample=JSON.parse(readFileSync(new URL("../../qa/growth-commercial-20261204/tests/sample.json",import.meta.url),"utf8"));
 const base={found:true,emailVerified:true,completedSteps:[1,2,3,4,5,6],websiteUrl:null,answers:sample.answers};
 assert.equal(wizardRecoveryState({...base,currentStep:4}).status,"in_progress");assert.equal(wizardRecoveryState({...base,currentStep:4}).currentStep,4);
 assert.equal(wizardRecoveryState({...base,currentStep:6}).status,"processing");
});
