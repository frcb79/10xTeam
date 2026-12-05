import assert from 'node:assert/strict';
for(const endpoint of ['admission-otp','admission-progress']){
 const r=await fetch('http://127.0.0.1:3100/api/wizard/'+endpoint,{method:'POST',headers:{'content-type':'application/json',origin:'http://127.0.0.1:3100'},body:'{}'});
 assert.equal(r.status,409);assert.deepEqual(await r.json(),{error:'admission_disabled'});assert.equal(r.headers.get('set-cookie'),null);
 console.log('PASS actual Next route fails closed: '+endpoint);
}

const page=await fetch('http://127.0.0.1:3100/admission?lang=en');assert.equal(page.status,404);console.log('PASS admission page closed without LAB configuration');

const strategy=await fetch('http://127.0.0.1:3100/api/wizard/strategy-preview',{method:'POST',headers:{'content-type':'application/json',origin:'http://127.0.0.1:3100'},body:'{}'});assert.equal(strategy.status,409);console.log('PASS strategy route closed without LAB configuration');
