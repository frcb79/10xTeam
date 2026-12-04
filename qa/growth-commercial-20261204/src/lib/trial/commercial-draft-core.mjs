// Pure commercial draft contract; no network, database, or provider calls.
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
      "personal",
      "business",
      "both"
    ],
    "decisionAuthority": [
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
    "paysFromOwnPocket": "b"
  },
  "step4": {
    "salesCycleDuration": [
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
          "high",
          "medium",
          "low"
        ],
        "useForProspecting": "b",
        "useForContent": "b"
      },
      "max": 15
    },
    "preferredContactMethod": [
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
      "owner_operator",
      "has_team",
      "uses_agencies"
    ],
    "manualMarketingHours": [
      "less_2hrs",
      "2_5hrs",
      "5_10hrs",
      "more_10hrs"
    ],
    "leadResponseTime": [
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
      "one_time",
      "monthly_recurring",
      "annual_recurring",
      "package_renewal",
      "mixed"
    ],
    "renewalFrequency": {
      "nullable": [
        "weekly",
        "monthly",
        "quarterly",
        "semiannual",
        "annual"
      ]
    },
    "monthlyNewClients": [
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
export function validateCommercialDraft(input){
  if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["answers","lang","plan","intent","consent"].includes(k)))throw new Error("invalid_draft");
  if(input.consent!==true||!["en","es"].includes(input.lang)||!["growth","scale",""].includes(input.plan)||!["growth","scale","multi","solo","neutral"].includes(input.intent))throw new Error("invalid_draft");
  if(!input.answers||typeof input.answers!=="object"||Array.isArray(input.answers)||Object.keys(input.answers).some(k=>!Object.hasOwn(specs,k)))throw new Error("invalid_draft");
  const answers=Object.fromEntries(Object.entries(specs).map(([k,s])=>[k,input.answers[k]===null?null:check(input.answers[k],s)]));
  const type=answers.step2?.icpType;
  if(!answers.step2||!answers.step4||!answers.step5||!answers.step6||((type==="b2b"||type==="mixed")&&!answers.step3_b2b)||((type==="b2c"||type==="freelancer")&&!answers.step3_b2c))throw new Error("incomplete_draft");
  if(type==="b2b"||type==="mixed")answers.step3_b2c=null;else answers.step3_b2b=null;
  const s=answers.step6;
  if(answers.step2.businessName.length<2||answers.step2.oneLiner.length<8||s.ownerName.length<2||s.ownerEmail.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.ownerEmail)||s.ownerPhone.replace(/\D/g,"").length<10||s.productDescription.length<8||!s.clientValue||(s.saleType!=="one_time"&&s.renewalFrequency===null))throw new Error("incomplete_draft");
  return {currentStep:6,answers,commercial:{source:"growth_early_access_v1",lang:input.lang,requestedPlan:input.plan,intent:input.intent,consent:true,emailVerified:false}};
}
export function canEditCommercialSession(row,guestHash,expectedVersion){
  return Boolean(row&&typeof guestHash==="string"&&/^[a-f0-9]{64}$/.test(guestHash)&&row.guest_hash===guestHash&&row.owner_user_id===null&&row.version===expectedVersion&&row.draft?.commercial?.source==="growth_early_access_v1"&&row.plan===null&&row.diagnostic===null&&row.provision?.status==="not_started"&&!row.provision?.createAttempted&&!row.provision?.locationId&&row.functional_ready_at===null&&row.commercial_trial_started_at===null&&row.commercial_trial_ends_at===null&&Array.isArray(row.evidence)&&row.evidence.length===0);
}
