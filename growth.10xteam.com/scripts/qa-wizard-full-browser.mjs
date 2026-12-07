// Built UI, all steps and profiles; intercepted HTTP using real progress validator. No real Auth/DB in this browser job.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateCommercialProgress} from '../src/lib/trial/commercial-draft-core.mjs';
const require=createRequire('/tmp/growth-browser/growth.10xteam.com/package.json');
const {chromium}=require('playwright');
const dictionary=JSON.parse(readFileSync(new URL('../src/lib/trial/wizard-en.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true}),root='http://127.0.0.1:3101',email='fixture@example.invalid';
try{
 for(const profile of ['b2b','b2c','mixed','freelancer'])for(const lang of ['es','en']){
  const en=lang==='en',t=s=>en?dictionary[s]??s:s,L=(es,english)=>en?english:es;
  const registration={name:'Fixture '+profile,company:'Fixture Company '+profile,phone:profile==='freelancer'?'':'5512345678'};
  const page=await browser.newPage({viewport:en?{width:1280,height:800}:{width:390,height:844}});
  page.setDefaultTimeout(12000);
  let verified=false,version=0,stored=null;const errors=[],bad=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(u=>!u.href.startsWith(root+'/'),route=>route.abort());
  await page.route('**/api/wizard/admission-*',async route=>{
   const b=route.request().postDataJSON(),url=route.request().url();
   if(url.endsWith('admission-otp')){
    if(b.action==='request'){assert.equal(b.registration.email,email);assert.equal(b.registration.company,registration.company);assert.equal(b.registration.phone,registration.phone);return route.fulfill({json:{accepted:true,expiresIn:600}});}
    if(b.action==='verify'&&b.code==='123456'){verified=true;return route.fulfill({json:{verified:true,lang}});}
    return route.fulfill({status:401,json:{error:'verification_failed'}});
   }
   if(!verified)return route.fulfill({status:401,json:{error:'registration_required'}});
   if(b.action==='recover')return route.fulfill({json:{found:!!stored,version,plan:'growth',intent:'growth',email,emailVerified:true,registration,...(stored??{})}});
   if(b.action==='save'){
    try{assert.equal(b.version,version);const checked=validateCommercialProgress(b.progress);assert.equal(checked.currentStep,b.progress.currentStep);assert.deepEqual(checked.completedSteps,b.progress.completedSteps);assert.equal(b.progress.lang,lang);assert.equal(b.progress.plan,'growth');if(checked.answers.step6)assert.equal(checked.answers.step6.ownerEmail,email);stored={...b.progress,answers:checked.answers};version++;return route.fulfill({json:{saved:true,version}});}
    catch(e){bad.push(String(e));return route.fulfill({status:409,json:{error:'invalid_fixture_progress'}});}
   }
   throw Error('unexpected '+b.action);
  });
  await page.route('**/api/wizard/strategy-preview',route=>route.fulfill({json:{found:false,revision:0}}));
  const sync=async n=>{await page.waitForURL('**/wizard/step/'+n+'?early_access=1&lang='+lang+'&plan=growth&intent=growth');await page.getByRole('status').filter({hasText:L('Sesión y progreso sincronizados','Session and progress synchronized')}).waitFor();};
  const next=async (s='Continuar')=>page.getByRole('button',{name:t(s),exact:true}).click();
  const main=page.locator('main');
  await page.goto(root+'/admission?lang='+lang+'&plan=growth&intent=growth');
  await page.getByLabel(L('Correo','Email'),{exact:true}).fill(email);
  await page.getByLabel(L('Nombre','Name'),{exact:true}).fill(registration.name);
  await page.getByLabel(L('Empresa','Company'),{exact:true}).fill(registration.company);
  await page.getByLabel(L('Teléfono (opcional)','Phone (optional)'),{exact:true}).fill(registration.phone);
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:L('Solicitar código','Request code')}).click();
  await page.getByLabel(L('Código de 6 dígitos','6-digit code')).fill('123456');await page.getByRole('button',{name:L('Verificar y continuar','Verify and continue')}).click();
  await sync(1);await next('Llenar manualmente');await sync(2);
  assert.equal(await main.locator('input').first().inputValue(),registration.company);
  const description=L('Ayudamos a clientes a mejorar ventas con consultoría especializada.','We help customers improve sales through specialized consulting.');
  await main.locator('textarea').first().fill(description);
  const currency=en&&profile==='b2c'?'USD':'MXN';
  const options=['consultoria','servicio',profile==='freelancer'?'unknown':'venta_unica',currency,profile==='freelancer'?'unknown':'3000_10000',profile==='freelancer'?'unknown':'40_60',profile==='freelancer'?'unknown':'unica'];
  assert.equal(await main.locator('select').count(),options.length);
  for(let i=0;i<options.length;i++)await main.locator('select').nth(i).selectOption(options[i]);
  await main.getByRole('button').filter({hasText:t(profile).toUpperCase()}).click();
  await next();await sync(3);assert.equal(stored.answers.step2.icpType,profile);assert.equal(stored.answers.step2.ticketCurrency,currency);
  const persona=profile==='freelancer'?main.locator('textarea').first():main.locator('input').first();
  await persona.fill('Fixture target buyer');
  const offset=profile==='freelancer'?1:0;
  await main.locator('textarea').nth(offset).fill('Slow follow-up causes lost sales');
  await main.locator('textarea').nth(offset+1).fill('Increase qualified sales and customer retention');
  await next();await sync(4);
  const b2b=profile==='b2b'||profile==='mixed';assert.ok(stored.answers[b2b?'step3_b2b':'step3_b2c']);assert.equal(stored.answers[b2b?'step3_b2c':'step3_b2b'],null);
  const buyer=stored.answers[b2b?'step3_b2b':'step3_b2c'];
  assert.equal(buyer[b2b?'geographyPriority':'geography'],'');
  assert.equal(buyer.outcomeTimeline,'');
  if(b2b){assert.equal(buyer.companySizeRange,'unknown');assert.equal(buyer.budgetType,'unknown');assert.equal(buyer.decisionAuthority,'unknown');}
  else assert.equal(buyer.paysFromOwnPocket,null);
  await page.reload();await sync(4);assert.equal(stored.completedSteps.length,3);
  if(profile==='b2b'){
   const before=structuredClone(stored.answers.step3_b2b);
   await next('Atrás');await sync(3);await next('Atrás');await sync(2);
   const savedVersion=version,original=await main.locator('input').first().inputValue();
   await main.locator('input').first().fill(original+' changed');
   let warning='';
   page.once('dialog',async d=>{warning=d.message();await d.dismiss();});
   await next();assert.match(warning,/3/);assert.equal(version,savedVersion);
   assert.equal(stored.answers.step2.businessName,original);assert.deepEqual(stored.answers.step3_b2b,before);
   await main.locator('input').first().fill(original);
   await next();await sync(3);assert.deepEqual(stored.answers.step3_b2b,before);
   await next('Atrás');await sync(2);
   await main.locator('input').first().fill(original+' changed');
   page.once('dialog',d=>d.accept());await next();await sync(3);
   assert.deepEqual(stored.completedSteps,[1,2]);assert.equal(stored.answers.step3_b2b,null);
   await main.locator('input').first().fill('Fixture target buyer');
   await main.locator('textarea').nth(0).fill('Slow follow-up causes lost sales');
   await main.locator('textarea').nth(1).fill('Increase qualified sales and customer retention');
   await next();await sync(4);
   console.log('PASS edit warning cancel, unchanged revisit, confirmed invalidation '+lang);
  }

  const competitorInputs=main.locator('input');assert.equal(await competitorInputs.count(),1);
  assert.equal(await main.locator('select').first().inputValue(),'unknown');
  assert.equal(await main.locator('textarea').first().inputValue(),'');
  if(profile==='b2b'){
   await competitorInputs.first().fill('Fixture competitor 1');
   await page.getByRole('button',{name:t('Agregar competidor'),exact:true}).click();
   await competitorInputs.nth(1).fill('Fixture competitor 2');
  }
  for(let i=1;i<await main.locator('textarea').count();i++)await main.locator('textarea').nth(i).fill('Fixture process answer '+i);
  await next();await sync(5);
  assert.equal(stored.answers.step4.mainCompetitors.length,profile==='b2b'?2:0);
  assert.equal(stored.answers.step4.salesCycleDuration,'unknown');
  assert.equal(stored.answers.step4.topObjection,'');
  assert.equal(await page.getByRole('button',{name:t('Continuar a economia'),exact:true}).isDisabled(),true);
  assert.equal(await main.locator('button[aria-pressed="true"]').count(),0);
  // Freelancer has no defined channels; mixed has a partial selection; the other paths confirm all choices.
  if(profile!=='freelancer')await main.getByRole('button',{name:new RegExp('^WhatsApp '+t('Cierre y acompañamiento'))}).click();
  if(profile==='b2b'||profile==='b2c'){
   await main.getByRole('button',{name:new RegExp('^WhatsApp '+t('El canal que más facilita la respuesta'))}).click();
   await main.getByRole('button',{name:new RegExp('^'+t('Prospecto frío'))}).click();
   await next('Continuar a economia');
  }else await next('Continuar con datos pendientes');
  await sync(6);
  assert.deepEqual(stored.answers.step5.activeChannels.map(c=>c.channel),profile==='freelancer'?[]:['whatsapp']);
  assert.equal(stored.answers.step5.preferredContactMethod,profile==='b2b'||profile==='b2c'?'whatsapp':null);
  assert.deepEqual(stored.answers.step5.selectedFlows,profile==='b2b'||profile==='b2c'?['cold_prospect']:[]);
  assert.deepEqual(stored.answers.step5.contentFormats,[]);
  for(const channel of stored.answers.step5.activeChannels){assert.equal(channel.activityLevel,'unknown');assert.equal(channel.useForProspecting,null);assert.equal(channel.useForContent,null);}
  const sale=main.locator('select').filter({has:page.locator('option[value="one_time"]')});
  assert.equal(await sale.inputValue(),profile==='freelancer'?'':'one_time');
  if(profile==='freelancer')await sale.selectOption('unknown');
  const controls=main.locator('input');
  assert.equal(await main.locator('textarea').first().inputValue(),description);
  assert.equal(await controls.nth(1).inputValue(),registration.name);
  assert.equal(await controls.nth(2).inputValue(),email);assert.equal(await controls.nth(2).getAttribute('readonly'),'');
  assert.equal(await controls.nth(3).inputValue(),registration.phone);
  if(!registration.phone)await controls.nth(3).fill('5512345678');
  if(profile!=='freelancer')await controls.first().fill('7500');await next('Calcular oportunidad y crear reporte');
  await page.getByRole('heading',{name:L('Definamos la dirección de tu negocio','Define the direction of your business')}).waitFor();
  assert.deepEqual(stored.completedSteps,[1,2,3,4,5,6]);assert.equal(stored.answers.step6.productDescription,description);assert.equal(stored.answers.step6.ownerName,registration.name);assert.equal(stored.answers.step6.ownerEmail,email);assert.equal(stored.answers.step6.clientValue,profile==='freelancer'?'':'7500');assert.equal(stored.answers.step6.saleType,profile==='freelancer'?'unknown':'one_time');
  for(const k of ['ownerRole','manualMarketingHours','leadResponseTime','monthlyNewClients'])assert.equal(stored.answers.step6[k],'unknown');
  assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('growth.wizardState.v1')),null);
  await page.reload();await page.getByRole('heading',{name:L('Definamos la dirección de tu negocio','Define the direction of your business')}).waitFor();
  console.log('PASS full six-stage browser '+profile+' '+lang+' (intercepted HTTP, real validation, profile reuse, reload)');await page.close();
 }
}finally{await browser.close();}
