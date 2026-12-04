// Proposed limits for discussion; no production connection or provider.
// Port must reserve every bucket atomically or reserve none. No memory fallback.
import { createHmac } from 'node:crypto';
const limits={registration:[['network',20,600],['email',3,3600]],verify:[['network',30,600],['email',5,900]],save:[['lead',30,600],['session',15,600]],recover:[['lead',30,600],['session',15,600]]};
export function createBudget({store,key,now=Date.now}){
  if(typeof key!=='string'||key.length<32)throw Error('budget_key_required');
  const tag=(kind,value)=>createHmac('sha256',key).update('commercial-budget/v1\0'+kind+'\0'+value).digest('hex');
  return async function reserve(operation,identities){
    if(!Object.hasOwn(limits,operation))throw Error('invalid_operation');
    const second=Math.floor(now()/1000);
    if(!Number.isSafeInteger(second)||second<0)throw Error('invalid_clock');
    const buckets=limits[operation].map(([kind,limit,window])=>{
      const v=identities[kind];if(typeof v!=='string'||!v.trim()||v.length>512)throw Error('missing_identity');
      const start=Math.floor(second/window)*window;
      return {key:tag(operation+':'+kind,kind==='email'?v.trim().toLowerCase():v),start,expiresAt:start+window,limit};
    }).sort((a,b)=>a.key.localeCompare(b.key));
    const result=await store.reserveAll(buckets,second);
    if(result!==true&&result!==false)throw Error('budget_unavailable');
    return result;
  };
}
