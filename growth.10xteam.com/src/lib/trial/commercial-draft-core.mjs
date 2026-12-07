// Pure commercial draft contract; no network, database, or provider calls.
import {validTicketInput,validAdmissionTicketInput} from '../utils/ticket-value.mjs';
const specs = {
  "step2": {
    "businessName": "s",
    "oneLiner": "s",
    "industry": "s",
    "industrySubcategory": "s",
    "icpType": [
      "b2b",
      "b2c",
      "mixed",
      "freelancer"
    ],
    "productType": "s",
    "revenueModel": "s",
    "priceRange": "s",
    "ticketCurrency": {"optional":["MXN","USD"]},
    "marginBand": "s",
    "purchaseFrequency": "s"
  },
  "step3_b2b": {
    "primaryDecisionMaker": "s",
    "secondaryInfluencers": {
      "array": {
        "role": "s",
        "influence": [
          "high",
          "medium",
          "low"
        ],
        "keyArgument": "s"
      },
      "max": 10
    },
    "companySizeRange": [
      "unknown",
      "1-5",
      "6-20",
      "21-50",
      "51-200",
      "201-500",
      "500+"
    ],
    "targetIndustry": "s",
    "geographyPriority": "s",
    "mainPain": "s",
    "mainPainConsequences": "s",
    "costOfInaction": "s",
    "costOfInactionAmount": "s",
    "mainOutcome": "s",
    "outcomeTimeline": "s",
    "typicalInvestmentRange": "s",
    "budgetType": [
      "unknown",
      "personal",
      "business",
      "both"
    ],
    "decisionAuthority": [
      "unknown",
      "alone",
      "needs_approval",
      "committee"
    ]
  },
  "step3_b2c": {
    "ageRange": "s",
    "lifeStage": {
      "array": "s",
      "max": 30
    },
    "incomeLevel": "s",
    "geography": "s",
    "mainPain": "s",
    "mainDesire": "s",
    "costOfInaction": "s",
    "mainOutcome": "s",
    "outcomeTimeline": "s",
    "typicalInvestmentRange": "s",
    "paysFromOwnPocket": {"nullable":"b"}
  },
  "step4": {
    "salesCycleDuration": [
      "unknown",
      "same_day",
      "1-7_days",
      "1-4_weeks",
      "1-3_months",
      "3+_months"
    ],
    "salesCycleNotes": "s",
    "topObjection": "s",
    "topObjectionResolution": "s",
    "antiICP": "s",
    "highRiskICP": "s",
    "mainCompetitors": {
      "array": "s",
      "max": 30
    },
    "whyChoseUs": "s",
    "whyCompetitorsFail": "s",
    "uniqueDifferentiator": "s"
  },
  "step5": {
    "activeChannels": {
      "array": {
        "channel": [
          "whatsapp",
          "linkedin",
          "instagram",
          "facebook",
          "email",
          "youtube",
          "tiktok",
          "twitter",
          "custom"
        ],
        "customName": {
          "optional": "s"
        },
        "activityLevel": [
          "unknown",
          "high",
          "medium",
          "low"
        ],
        "useForProspecting": {"nullable":"b"},
        "useForContent": {"nullable":"b"}
      },
      "max": 15
    },
    "preferredContactMethod": {"nullable":[
      "whatsapp",
      "linkedin",
      "instagram",
      "facebook",
      "email",
      "youtube",
      "tiktok",
      "twitter",
      "custom"
    ]},
    "contentFormats": {
      "array": [
        "text",
        "short_video",
        "long_video",
        "images",
        "documents",
        "podcast"
      ],
      "max": 6
    },
    "selectedFlows": {
      "array": [
        "cold_prospect",
        "warm_prospect",
        "referral",
        "info_requested_no_response",
        "proposal_seen_disappeared",
        "attended_demo",
        "has_objections",
        "ready_to_close",
        "new_client",
        "active_client",
        "at_risk_client",
        "wants_to_cancel",
        "churned_client",
        "referral_program",
        "custom"
      ],
      "max": 15
    },
    "customFlows": {
      "array": {
        "name": "s",
        "description": "s",
        "contactStage": "s",
        "goalWithMaterials": "s"
      },
      "max": 10
    }
  },
  "step6": {
    "ownerRole": [
      "unknown",
      "owner_operator",
      "has_team",
      "uses_agencies"
    ],
    "manualMarketingHours": [
      "unknown",
      "less_2hrs",
      "2_5hrs",
      "5_10hrs",
      "more_10hrs"
    ],
    "leadResponseTime": [
      "unknown",
      "under_5min",
      "5_30min",
      "30min_2hrs",
      "more_2hrs"
    ],
    "productDescription": "s",
    "clientValue": "s",
    "ownerName": "s",
    "ownerEmail": "s",
    "ownerPhone": "s",
    "saleType": [
      "unknown",
      "one_time",
      "monthly_recurring",
      "annual_recurring",
      "package_renewal",
      "mixed"
    ],
    "renewalFrequency": {
      "nullable": [
        "unknown",
        "weekly",
        "monthly",
        "quarterly",
        "semiannual",
        "annual"
      ]
    },
    "monthlyNewClients": [
      "unknown",
      "0",
      "1_3",
      "4_10",
      "11_20",
      "20_plus"
    ],
    "activeClients": "s",
    "acquisitionCost": [
      "under_500",
      "500_2000",
      "2000_8000",
      "over_8000",
      "unknown"
    ],
    "grossMargin": [
      "under_20",
      "20_40",
      "40_60",
      "over_60",
      "prefer_not_say"
    ]
  }
};
function check(value,spec){
  if(spec==="s"){if(typeof value!=="string"||value.length>4000)throw new Error("invalid_draft");return value.trim();}
  if(spec==="b"){if(typeof value!=="boolean")throw new Error("invalid_draft");return value;}
  if(Array.isArray(spec)){if(!spec.includes(value))throw new Error("invalid_draft");return value;}
  if("nullable" in spec)return value===null?null:check(value,spec.nullable);
  if("optional" in spec)return value===undefined?undefined:check(value,spec.optional);
  if("array" in spec){if(!Array.isArray(value)||value.length>spec.max)throw new Error("invalid_draft");return value.map(v=>check(v,spec.array));}
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).some(k=>!Object.hasOwn(spec,k)))throw new Error("invalid_draft");
  return Object.fromEntries(Object.entries(spec).map(([k,v])=>[k,check(value[k],v)]).filter(([,v])=>v!==undefined));
}
export function validateCommercialDraft(input,{allowPendingEconomics=false}={}){
  if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["answers","lang","plan","intent","consent"].includes(k)))throw new Error("invalid_draft");
  if(input.consent!==true||!["en","es"].includes(input.lang)||!["growth","scale",""].includes(input.plan)||!["growth","scale","multi","solo","neutral"].includes(input.intent))throw new Error("invalid_draft");
  if(!input.answers||typeof input.answers!=="object"||Array.isArray(input.answers)||Object.keys(input.answers).some(k=>!Object.hasOwn(specs,k)))throw new Error("invalid_draft");
  const answers=Object.fromEntries(Object.entries(specs).map(([k,s])=>[k,input.answers[k]===null?null:check(input.answers[k],s)]));
  const type=answers.step2?.icpType;
  if(!answers.step2||!answers.step4||!answers.step5||!answers.step6||((type==="b2b"||type==="mixed")&&!answers.step3_b2b)||((type==="b2c"||type==="freelancer")&&!answers.step3_b2c))throw new Error("incomplete_draft");
  if(type==="b2b"||type==="mixed")answers.step3_b2c=null;else answers.step3_b2b=null;
  const s=answers.step6;
  if(answers.step2.businessName.length<2||answers.step2.oneLiner.length<8||s.ownerName.length<2||s.ownerEmail.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.ownerEmail)||s.ownerPhone.replace(/\D/g,"").length<10||s.productDescription.length<8||!(allowPendingEconomics?validAdmissionTicketInput(s.clientValue,answers.step2.priceRange):validTicketInput(s.clientValue,answers.step2.priceRange))||(!allowPendingEconomics&&(s.saleType==="unknown"||s.renewalFrequency==="unknown"))||(s.saleType!=="one_time"&&s.saleType!=="unknown"&&s.renewalFrequency===null))throw new Error("incomplete_draft");
  return {currentStep:6,answers,commercial:{source:"growth_early_access_v1",lang:input.lang,requestedPlan:input.plan,intent:input.intent,consent:true,emailVerified:false}};
}
export function canEditCommercialSession(row,guestHash,expectedVersion){
  return Boolean(row&&typeof guestHash==="string"&&/^[a-f0-9]{64}$/.test(guestHash)&&row.guest_hash===guestHash&&row.owner_user_id===null&&row.version===expectedVersion&&row.draft?.commercial?.source==="growth_early_access_v1"&&row.plan===null&&row.diagnostic===null&&row.provision?.status==="not_started"&&!row.provision?.createAttempted&&!row.provision?.locationId&&row.functional_ready_at===null&&row.commercial_trial_started_at===null&&row.commercial_trial_ends_at===null&&Array.isArray(row.evidence)&&row.evidence.length===0);
}

// Confirmed-stage snapshots. Discard inactive branches and answers after gaps.
export function validateCommercialProgress(input){
 const invalid=()=>{throw new Error('invalid_progress')};
 const keys=['answers','lang','plan','intent','consent','currentStep','completedSteps','websiteUrl'];
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==keys.length||Object.keys(input).some(k=>!keys.includes(k)))invalid();
 if(input.consent!==true||!['es','en'].includes(input.lang)||!['growth','scale',''].includes(input.plan)||!['growth','scale','multi','solo','neutral'].includes(input.intent))invalid();
 if(!Number.isInteger(input.currentStep)||input.currentStep<1||input.currentStep>6||!Array.isArray(input.completedSteps)||input.completedSteps.length>6||input.completedSteps.some(x=>!Number.isInteger(x)||x<1||x>6)||new Set(input.completedSteps).size!==input.completedSteps.length)invalid();
 let websiteUrl=input.websiteUrl;
 if(websiteUrl!==null){
  if(typeof websiteUrl!=='string'||websiteUrl.length>2048||/[\u0000-\u0020\u007f]/.test(websiteUrl))invalid();
  if(!websiteUrl)websiteUrl=null;
  else {try{const u=new URL(/^https?:\/\//i.test(websiteUrl)?websiteUrl:'https://'+websiteUrl);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||!u.hostname.includes('.')||/^[a-z][a-z0-9+.-]*:/i.test(websiteUrl)&&!/^https?:\/\//i.test(websiteUrl))invalid();}catch{invalid();}}
 }
 const raw=input.answers;
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==Object.keys(specs).length||Object.keys(raw).some(k=>!Object.hasOwn(specs,k)))invalid();
 const answers=Object.fromEntries(Object.entries(specs).map(([k,s])=>[k,raw[k]===null?null:check(raw[k],s)]));
 const type=answers.step2?.icpType;
 const branch=type==='b2b'||type==='mixed'?'step3_b2b':type==='b2c'||type==='freelancer'?'step3_b2c':null;
 for(const k of ['step3_b2b','step3_b2c'])if(k!==branch)answers[k]=null;
 const completed=[];
 if(input.completedSteps.includes(1))completed.push(1);
 for(const [step,key] of [[2,'step2'],[3,branch],[4,'step4'],[5,'step5'],[6,'step6']]){
  const value=key?answers[key]:null;
  if(completed.length===step-1&&value){if(step===2&&(value.businessName.length<2||value.oneLiner.length<8))invalid();completed.push(step);}else if(key)answers[key]=null;
 }
 if(completed.length===6)validateCommercialDraft({answers,lang:input.lang,plan:input.plan,intent:input.intent,consent:true},{allowPendingEconomics:true});
 return {currentStep:Math.min(input.currentStep,Math.min(6,completed.length+1)),completedSteps:completed,websiteUrl,answers,commercial:{source:'growth_early_access_v2',lang:input.lang,requestedPlan:input.plan,intent:input.intent,consent:true,emailVerified:false}};
}
