// Financial simulation ONLY. No wallet, billing, provider calls, auth or writes.
// Published credit and recharge values from PR20 Precios; 3x/2x commercial decisions
// recovered from 2026-11-27 and 2026-12-01. Settlement semantics remain unverified.
const policy=Object.freeze({growth:Object.freeze({monthlyCreditCents:10000,multiplier:3}),scale:Object.freeze({monthlyCreditCents:20000,multiplier:2})});
export const RECHARGE_MXN=Object.freeze([200,500,1000,2000]);
const MAX=1_000_000_000; // cents, simulation bound only
const invalid=code=>{throw new Error(code)};
const money=(n)=>{if(!Number.isSafeInteger(n)||n<0||n>MAX)invalid('invalid_money_cents');return n};
const planPolicy=plan=>Object.hasOwn(policy,plan)?policy[plan]:invalid('invalid_plan');
const scenario='retail_value_credit_hypothesis';
const safety=()=>({simulated:true,canExecute:false,providerCertified:false,walletWrites:false,charges:false,autoRecharge:false});
export function rechargeScenario(plan,mxn){
 const p=planPolicy(plan);if(!RECHARGE_MXN.includes(mxn))invalid('invalid_recharge');
 const credit=mxn*100;
 return {plan,creditCents:credit,providerCapacityCents:Math.floor(credit/p.multiplier),grossMarginRate:(p.multiplier-1)/p.multiplier,revenueRecognizedCents:0,valuation:scenario,...safety()};
}
export function monthlyCreditScenario(plan){
 const p=planPolicy(plan);
 return {plan,creditCents:p.monthlyCreditCents,providerCapacityCents:Math.floor(p.monthlyCreditCents/p.multiplier),maxWholeCentProviderCostCents:Math.floor(p.monthlyCreditCents/p.multiplier),revenueRecognizedCents:0,valuation:scenario,...safety()};
}
// Input explicitly opts into the hypothesis. Only one eligible cost category is
// modeled; other usage and fixed fees are excluded rather than silently charged.
// Origin allocation is supplied by the simulation caller, not chosen automatically.
export function simulateConsumption(input){
 if(!input||typeof input!=='object'||Array.isArray(input))invalid('invalid_input');
 const keys=['plan','valuation','category','providerCostCents','courtesyBalanceCents','purchasedBalanceCents','courtesyAppliedCents'];
 if(Object.keys(input).some(k=>!keys.includes(k)))invalid('invalid_input');
 const p=planPolicy(input.plan);
 if(input.valuation!==scenario)invalid('valuation_unconfirmed');
 if(input.category!=='eligible_ai_hypothesis')invalid('eligibility_unconfirmed');
 const cost=money(input.providerCostCents), courtesy=money(input.courtesyBalanceCents), purchased=money(input.purchasedBalanceCents), applied=money(input.courtesyAppliedCents);
 const retail=cost*p.multiplier;
 if(retail>MAX)invalid('invalid_money_cents');
 if(applied>courtesy||applied>retail)invalid('invalid_allocation');
 const paid=retail-applied;
 const common={plan:input.plan,valuation:scenario,currency:'MXN',providerCostCents:cost,retailValueCents:retail,...safety()};
 if(paid>purchased)return {...common,status:'insufficient_for_selected_allocation',shortfallCents:paid-purchased,courtesyRemainingCents:courtesy,purchasedRemainingCents:purchased,courtesyDebitCents:0,purchasedDebitCents:0,recognizedUsageRevenueCents:0,contributionCents:null};
 return {...common,status:'scenario_covered',shortfallCents:0,courtesyRemainingCents:courtesy-applied,purchasedRemainingCents:purchased-paid,courtesyDebitCents:applied,purchasedDebitCents:paid,recognizedUsageRevenueCents:paid,contributionCents:paid-cost};
}
// Scenario only: no assumption that all credits are spent, or that provider
// wallet has any specific currency, granularity, expiry or debit priority.
export function cohortCourtesyExposure({growth,scale}){
 for(const n of [growth,scale])if(!Number.isSafeInteger(n)||n<0||n>1_000_000)invalid('invalid_count');
 // Bound rounds UP for reserves; not a prediction of supplier billing.
 const growthCost=Math.ceil(growth*policy.growth.monthlyCreditCents/policy.growth.multiplier);
 const scaleCost=Math.ceil(scale*policy.scale.monthlyCreditCents/policy.scale.multiplier);
 return {growth,scale,estimatedReserveCents:growthCost+scaleCost,valuation:scenario,...safety()};
}
