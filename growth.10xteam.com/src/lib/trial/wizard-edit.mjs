// JSONB may reorder object keys; arrays retain their order. Compare semantic answers.
function stable(value){
 if(Array.isArray(value))return value.map(stable);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));
 return value;
}
export const sameAnswer=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
export const answerStages=Object.freeze({step2:2,step3_b2b:3,step3_b2c:3,step4:4,step5:5,step6:6});
export const answerFields=Object.freeze({UPDATE_STEP2:'step2',UPDATE_STEP3_B2B:'step3_b2b',UPDATE_STEP3_B2C:'step3_b2c',UPDATE_STEP4:'step4',UPDATE_STEP5:'step5',UPDATE_STEP6:'step6'});
export function editImpact(state,action){
 const key=answerFields[action.type];
 if(!key||sameAnswer(state.answers[key],action.payload))return {changed:false,discard:[]};
 const stage=answerStages[key];
 return {changed:true,discard:state.completedSteps.filter(n=>n>stage)};
}
