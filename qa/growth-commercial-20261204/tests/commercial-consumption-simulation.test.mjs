import test from 'node:test';
import assert from 'node:assert/strict';
import {rechargeScenario,monthlyCreditScenario,simulateConsumption,cohortCourtesyExposure,RECHARGE_MXN} from '../src/lib/trial/commercial-consumption-simulation.mjs';
const valuation='retail_value_credit_hypothesis';
const fixture={plan:'growth',valuation,category:'eligible_ai_hypothesis',providerCostCents:1000,courtesyBalanceCents:10000,purchasedBalanceCents:20000,courtesyAppliedCents:0};
for(const plan of ['growth','scale']){
 const m=plan==='growth'?3:2;
 for(const amount of RECHARGE_MXN)test(`${plan} recharge ${amount}`,()=>{const r=rechargeScenario(plan,amount);assert.equal(r.providerCapacityCents,Math.floor(amount*100/m));assert.equal(r.revenueRecognizedCents,0);assert.equal(r.canExecute,false)});
 test(`${plan} courtesy`,()=>{const r=monthlyCreditScenario(plan);assert.equal(r.creditCents,plan==='growth'?10000:20000);assert.equal(r.providerCapacityCents,Math.floor(r.creditCents/m));assert.equal(r.revenueRecognizedCents,0)});
 test(`${plan} paid consumption`,()=>{const r=simulateConsumption({...fixture,plan});assert.equal(r.recognizedUsageRevenueCents,1000*m);assert.equal(r.contributionCents,1000*(m-1));assert.equal(r.purchasedRemainingCents,20000-1000*m)});
 test(`${plan} complimentary consumption costs agency`,()=>{const r=simulateConsumption({...fixture,plan,courtesyAppliedCents:1000*m});assert.equal(r.recognizedUsageRevenueCents,0);assert.equal(r.contributionCents,-1000);assert.equal(r.purchasedDebitCents,0)});
 test(`${plan} mixed consumption`,()=>{const r=simulateConsumption({...fixture,plan,courtesyAppliedCents:1000});assert.equal(r.purchasedDebitCents,1000*(m-1));assert.equal(r.courtesyRemainingCents,9000);assert.equal(r.contributionCents,1000*(m-2))});
}
for(const [label,patch] of Object.entries({
 invalid_plan:{plan:'enterprise'},
 no_assumption:{valuation:'provider_value'},
 no_certification:{category:'unknown'},
 fixed_fee:{category:'license'},
 negative:{providerCostCents:-1},
 fraction:{providerCostCents:0.1},
 float:{purchasedBalanceCents:NaN},
 unsafe:{providerCostCents:Number.MAX_SAFE_INTEGER},
 overbound:{providerCostCents:1_000_000_000},
 wrong_type:{providerCostCents:'100'},
 overspend_courtesy:{courtesyAppliedCents:10001},
 exceeds_charge:{courtesyAppliedCents:3001},
 unexpected_field:{locationId:'test'},
 missing_cost:{providerCostCents:undefined}
}))test(label,()=>assert.throws(()=>simulateConsumption({...fixture,...patch})));
test('insufficient balance makes no debit',()=>{const r=simulateConsumption({...fixture,purchasedBalanceCents:200,courtesyAppliedCents:1000});assert.equal(r.status,'insufficient_for_selected_allocation');assert.equal(r.shortfallCents,1800);assert.equal(r.purchasedDebitCents,0);assert.equal(r.courtesyDebitCents,0);assert.equal(r.courtesyRemainingCents,10000);assert.equal(r.purchasedRemainingCents,200)});
test('exact balance',()=>{const r=simulateConsumption({...fixture,purchasedBalanceCents:3000});assert.equal(r.status,'scenario_covered');assert.equal(r.purchasedRemainingCents,0)});
test('zero usage',()=>{const r=simulateConsumption({...fixture,providerCostCents:0});assert.equal(r.contributionCents,0);assert.equal(r.purchasedDebitCents,0)});
test('reject unsupported recharge',()=>assert.throws(()=>rechargeScenario('growth',300)));
test('reject string recharge',()=>assert.throws(()=>rechargeScenario('growth','200')));
test('cohort 100 + 100',()=>assert.equal(cohortCourtesyExposure({growth:100,scale:100}).estimatedReserveCents,1333334));
test('cohort invalid counts',()=>assert.throws(()=>cohortCourtesyExposure({growth:-1,scale:1})));
test('equal topup Scale has 50 percent more underlying capacity before rounding',()=>{assert.equal(rechargeScenario('growth',1000).providerCapacityCents,33333);assert.equal(rechargeScenario('scale',1000).providerCapacityCents,50000)});
test('all execution flags false even covered',()=>{const r=simulateConsumption(fixture);for(const k of ['canExecute','providerCertified','walletWrites','charges','autoRecharge'])assert.equal(r[k],false)});
