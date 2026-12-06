// Actual built Next/React browser smoke with intercepted admission HTTP, NOT a real Auth/DB E2E.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire('/tmp/growth-browser/growth.10xteam.com/package.json');
const {chromium}=require('playwright');
const browser=await chromium.launch({headless:true});
const root='http://127.0.0.1:3101',email='fixture@example.invalid';
const empty={step2:null,step3_b2b:null,step3_b2c:null,step4:null,step5:null,step6:null};
let verified=false,stored=null,version=0,conflict=false,requests=0;
const page=await browser.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
async function mock(route){
 const req=route.request(),url=new URL(req.url()),b=req.postDataJSON();
 if(url.pathname.endsWith('admission-otp')){
  if(b.action==='request'){assert.equal(b.registration.email,email);requests++;return route.fulfill({json:{accepted:true,expiresIn:600}});}
  if(b.action==='verify'&&b.code==='123456'){verified=true;return route.fulfill({json:{verified:true,lang:'en'}});}
  return route.fulfill({status:401,json:{error:'verification_failed'}});
 }
 if(!verified)return route.fulfill({status:401,json:{error:'registration_required'}});
 if(b.action==='recover')return route.fulfill({json:{found:!!stored,version,plan:'growth',intent:'growth',email,emailVerified:true,registration:{name:'Fixture User',company:'Fixture Business',phone:''},...(stored?{...stored}:{} )}});
 if(b.action==='save'){
  if(conflict||b.version!==version)return route.fulfill({status:409,json:{error:'session_conflict'}});
  stored=b.progress;version++;return route.fulfill({json:{saved:true,version}});
 }
 throw Error('unexpected request '+b.action);
}
await page.route('**/api/wizard/admission-*',mock);
// Block outbound requests from this browser; no provider or real website calls.
await page.route(url=>!url.href.startsWith(root+'/'),route=>route.abort());
try{
 await page.goto(root+'/admission?lang=en&plan=growth&intent=growth');
 await page.getByRole('heading',{name:'Verify your email'}).waitFor();
 await page.getByLabel('Email',{exact:true}).fill(email);
 await page.getByLabel('Name',{exact:true}).fill('Fixture User');
 await page.getByLabel('Company',{exact:true}).fill('Fixture Business');
 await page.getByRole('checkbox').check();
 await page.getByRole('button',{name:'Request code'}).click();
 await page.getByLabel('6-digit code').fill('000000');
 await page.getByRole('button',{name:'Verify and continue'}).click();
 await page.getByRole('alert').getByText('Invalid or expired code.').waitFor();
 await page.getByLabel('6-digit code').fill('123456');
 await page.getByRole('button',{name:'Verify and continue'}).click();
 await page.waitForURL('**/wizard/step/1?early_access=1&lang=en&plan=growth&intent=growth');
 await page.getByRole('status').filter({hasText:'Session and progress synchronized'}).waitFor();
 const manual=page.getByRole('button').filter({hasText:/manual/i});
 await manual.click();
 await page.waitForURL('**/wizard/step/2?early_access=1&lang=en&plan=growth&intent=growth');
 await page.getByRole('status').filter({hasText:'Session and progress synchronized'}).waitFor();
 assert.equal(version,1);assert.deepEqual(stored.completedSteps,[1]);assert.equal(stored.currentStep,2);
 await page.goto(root+'/wizard/step/6?early_access=1&lang=es&plan=scale&intent=scale');
 await page.waitForURL('**/wizard/step/2?early_access=1&lang=en&plan=growth&intent=growth');
 await page.getByRole('status').filter({hasText:'Session and progress synchronized'}).waitFor();
 assert.equal(version,1);assert.equal(requests,1);
 console.log('PASS browser admission, invalid code, recovery, first save, direct URL denial and preserved plan/language');
 // Navigate back to a confirmed prior stage, simulate a conflict, prevent continued editing.
 conflict=true;
 await page.getByRole('button').filter({hasText:/back|previous|atrás|regresar|anterior/i}).first().click();
 await page.getByRole('heading',{name:'Progress could not be confirmed'}).waitFor();
 assert.equal(version,1);
 console.log('PASS browser conflict blocks navigation and does not overwrite');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
