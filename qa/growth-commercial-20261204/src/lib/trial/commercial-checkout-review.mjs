// Internal offline review only. Never a payment authorization, entitlement or
// webhook handler. No I/O. All observations are synthetic in this package.
import {prepareStrategicProposal} from './commercial-strategy-bridge.mjs';
import {prepareCapabilityReview} from './commercial-capabilities.mjs';
import {monthlyCreditScenario} from './commercial-consumption-simulation.mjs';
const pricing=Object.freeze({growth:Object.freeze({launch:299000,regular:399000}),scale:Object.freeze({launch:429000,regular:549000})});
const fail=code=>{throw new Error(code)};
const disabled=()=>({checkout:false,charge:false,provision:false,trial:false,wallet:false,entitlements:false});
// FAQ, approved Precios V4a, PR20 head. Promotion eligibility is not derived
// from URL parameters or a supplied email. Review scenario only, never a quote
// to be sent externally. No tax calculation; no specialized add-ons selected.
export function reviewCommercialJourney({strategyInput,capabilityIds,scenario},engine){
 if(!['regular','direct_launch','eligible_partner_launch'].includes(scenario))fail('invalid_scenario');
 const strategic=prepareStrategicProposal(strategyInput,engine);
 const plan=strategic.commercial.requestedPlan;
 const capabilities=prepareCapabilityReview(capabilityIds,plan);
 const p=pricing[plan];
 const promoMonths=scenario==='direct_launch'?9:scenario==='eligible_partner_launch'?12:0;
 const baseMonthlyCents=promoMonths?p.launch:p.regular;
 const blockers=new Set(['native_billing_architecture_unverified','verified_subscription_binding_required','provider_product_price_unverified','tax_review_required','checkout_authorization_required','functional_ready_trial_sequence_unverified','provider_permission_review_required','live_admission_and_persistence_required']);
 if(strategic.status!=='internal_proposal_only')blockers.add('strategic_review_incomplete');
 for(const b of strategic.commercial.blockers)blockers.add(b);
 for(const b of strategic.blockers??[])blockers.add(b);
 if(promoMonths)blockers.add('launch_eligibility_unverified');
 if(scenario==='eligible_partner_launch')blockers.add('partner_eligibility_unverified');
 if(capabilities.items.some(c=>['not_certified','not_included','custom_quote_required','optional_quote_required','specialized_selection_required','addon_quote_required'].includes(c.commercial)))blockers.add('capability_commercial_review_required');
 if(capabilities.items.length)blockers.add('capability_technical_review_required');
 // Only model base plan, not add-ons or a payable invoice. Extra requirements
 // remain in strategic.commercial and cannot be silently added to a bill.
 return {status:'internal_review_only',strategyStatus:strategic.status,plan,scenario,currency:'MXN',baseMonthlyCents,regularMonthlyCents:p.regular,promoMonths,activationFeeScenarioCents:promoMonths?0:199000,taxes:'excluded_pending_review',addons:strategic.commercial.addons,capabilities,creditScenario:monthlyCreditScenario(plan),blockers:[...blockers],execution:disabled()};
}
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(x);
const cents=x=>Number.isSafeInteger(x)&&x>=0&&x<=1_000_000_000;
const known=['billingAccountId','clientLocationId','subscriptionId','priceId','invoiceId','currency','amountCents'];
// Compare normalized snapshots for ONE synthetic invoice against an exact
// binding. The adapter to native provider APIs and signed event ingress does
// not exist. No sorting by timestamp or accepting latest arrival as truth.
// Identical duplicates are harmless; different observations need review.
export function compareSyntheticInvoice(expected,observations){
 if(!expected||Object.keys(expected).length!==known.length||Object.keys(expected).some(k=>!known.includes(k))||!known.slice(0,5).every(k=>safeId(expected[k]))||!['MXN','USD'].includes(expected.currency)||!cents(expected.amountCents)||expected.amountCents===0)fail('invalid_expected_binding');
 if(!Array.isArray(observations)||observations.length>1000)fail('invalid_observations');
 const seen=new Map(), states=new Set(),issues=new Set();
 let matching=0, duplicates=0;
 for(const o of observations){
  if(!o||Object.keys(o).length!==known.length+2||Object.keys(o).some(k=>![...known,'observationId','status'].includes(k))||!safeId(o.observationId)||!known.slice(0,5).every(k=>safeId(o[k]))||!['MXN','USD'].includes(o.currency)||!cents(o.amountCents)||!['paid','pending','failed','refunded','partially_paid'].includes(o.status)){issues.add('invalid_observation');continue;}
  const canonical=JSON.stringify([...known.map(k=>o[k]),o.status]);
  if(seen.has(o.observationId)){
   if(seen.get(o.observationId)===canonical)duplicates++;else issues.add('conflicting_observation_id');
   continue;
  }
  seen.set(o.observationId,canonical);
  if(known.some(k=>o[k]!==expected[k])){issues.add('binding_or_amount_mismatch');continue;}
  matching++;states.add(o.status);
 }
 if(states.size>1)issues.add('conflicting_invoice_states');
 const status=issues.size?'manual_review':matching===0?'no_matching_observation':states.has('paid')?'synthetic_paid_match':'not_paid_match';
 return {status,matching,duplicates,issues:[...issues],synthetic:true,providerVerified:false,paymentConfirmed:false,execution:disabled()};
}
