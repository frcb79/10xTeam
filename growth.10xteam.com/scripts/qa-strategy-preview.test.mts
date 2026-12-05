import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createStrategyPreview,interpretDirection} from "../src/lib/trial/strategy-engine/review.ts";
const sample=JSON.parse(readFileSync(new URL("../../qa/growth-commercial-20261204/tests/sample.json",import.meta.url),"utf8"));
const base={found:true,emailVerified:true,version:2,email:"qa@example.invalid",plan:"scale",intent:"scale",lang:"es",completedSteps:[1,2,3,4,5,6],websiteUrl:null,answers:sample.answers};
const context={goal:"sales",target90Days:"Improve qualified commercial outcomes",bottleneck:"demand",preserve:"Existing website",country:"MX",currency:"MXN",timezone:"America/Mexico_City",budget:"limited",monthlyLeads:0,conversionPercent:null,tools:"",channelResults:"",restrictions:"No paid campaigns",calendarHosts:"QA team Monday",sharedSocialIdentity:false,requiredChannels:[]};
const priority={leads:"acquisition",sales:"conversion",appointments:"appointments",retention:"retention"};
for(const profile of ["b2b","b2c","mixed","freelancer"])for(const goal of Object.keys(priority))for(const lang of ["es","en"])test(profile+" "+goal+" "+lang,()=>{
 const answers=structuredClone(sample.answers);answers.step2.icpType=profile;answers.step6.leadResponseTime="more_2hrs";
 if(profile==="b2b"||profile==="mixed")answers.step3_b2c=null;else answers.step3_b2b=null;
 const result=createStrategyPreview({...base,answers,lang},{...context,goal});
 assert.ok(!("error" in result));if("error" in result)throw Error("context");
 assert.equal(result.recommendations[0].id,priority[goal as keyof typeof priority]);assert.equal(result.recommendations.length,3);assert.equal(result.saved,false);assert.equal(result.confirmed,false);assert.ok(Object.values(result.execution).every(v=>v===false));assert.equal(result.modules.length,8);
 if(lang==="en")assert.match(result.recommendations[0].title,/^(Find|Make|Review|Measure)/);
});
test("verified scope and complete steps",()=>{assert.throws(()=>createStrategyPreview({...base,emailVerified:false},context));assert.throws(()=>createStrategyPreview({...base,completedSteps:[1]},context));assert.throws(()=>createStrategyPreview({...base,email:"another@example.invalid"},context));});
test("real Zod rejects invalid metrics and appointment host",()=>{assert.ok("error" in createStrategyPreview(base,{...context,monthlyLeads:-1}));assert.ok("error" in createStrategyPreview(base,{...context,goal:"appointments",calendarHosts:""}));});
test("direction recognized narrowly; negation or multiple intents clarify",()=>{assert.deepEqual(interpretDirection("Quiero vender más."),{status:"recognized",goal:"sales",requiresTargetReview:true});assert.deepEqual(interpretDirection("I want more appointments"),{status:"recognized",goal:"appointments",requiresTargetReview:true});assert.equal(interpretDirection("No quiero más citas").status,"clarify");assert.equal(interpretDirection("Quiero prospectos y ventas").status,"clarify");});
