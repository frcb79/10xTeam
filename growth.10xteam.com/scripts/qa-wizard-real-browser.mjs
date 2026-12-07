// Real browser -> actual Next routes -> local Supabase Auth/PostgREST/PostgreSQL. No API response mocks.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {evidence,commercialEvidence,finishEvidence} from './qa-ux-evidence.mjs';
assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(process.env.QA_API_URL,'http://127.0.0.1:54321');assert.equal(process.env.QA_MAIL_URL,'http://127.0.0.1:54324');
const dbUrl=process.env.QA_DB_URL,dbAddress=new URL(dbUrl);assert.equal(dbAddress.hostname,'127.0.0.1');assert.equal(dbAddress.port,'54322');assert.equal(dbAddress.pathname,'/postgres');
const sql=q=>execFileSync('psql',[dbUrl,'-X','-qAt','-v','ON_ERROR_STOP=1','-c',q],{encoding:'utf8'}).trim();
const snapshot=email=>JSON.parse(sql("select coalesce((select d.draft from public.onboarding_sessions d join growth_admission_private.binding b on b.draft_id=d.id where b.email='"+email+"')::text,'null')"));
const review=email=>JSON.parse(sql("select coalesce((select jsonb_build_object('revision',s.revision,'sourceVersion',s.source_version,'context',s.context) from growth_admission_private.strategy_review s join growth_admission_private.binding b on b.draft_id=s.draft_id where b.email='"+email+"')::text,'null')"));
async function capture(email){for(let i=0;i<40;i++){const list=await fetch(process.env.QA_MAIL_URL+'/api/v1/messages');assert.equal(list.status,200);const m=((await list.json()).messages??[]).find(x=>x.To?.some(y=>y.Address.toLowerCase()===email));if(m){const r=await fetch(process.env.QA_MAIL_URL+'/api/v1/message/'+encodeURIComponent(m.ID));assert.equal(r.status,200);const d=await r.json(),match=(d.Text??'').match(/Growth QA code:\s*(\d{6})\b/)||(d.HTML??'').match(/Growth QA code:\s*(\d{6})\b/);assert.ok(match,'missing captured OTP');return match[1];}await delay(500);}throw Error('mail capture timed out');}
// Guard the actual Mailpit extraction pattern before launching the expensive browser matrix.
assert.equal('Growth QA code: 123456'.match(/Growth QA code:\s*(\d{6})\b/)?.[1],'123456');
const require=createRequire(process.env.QA_BROWSER_PACKAGE);
const {chromium}=require('playwright');
const dictionary=JSON.parse(readFileSync(new URL('../src/lib/trial/wizard-en.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true}),root='http://localhost:3102';
try{
 await commercialEvidence(browser);
 for(const profile of ['b2b','b2c','mixed','freelancer'])for(const lang of ['es','en']){
  const en=lang==='en',t=s=>en?dictionary[s]??s:s,L=(es,english)=>en?english:es;
  const email='browser-'+profile+'-'+lang+'@example.invalid';
  const registration={name:'Fixture '+profile,company:'Fixture Company '+profile,phone:profile==='freelancer'?'':'5512345678'};
  const page=await browser.newPage({viewport:en?{width:1280,height:800}:{width:390,height:844},extraHTTPHeaders:{'x-forwarded-for':'192.0.2.20'}});
  page.setDefaultTimeout(20000);
  let stored=null;const errors=[],bad=[];
  console.log('START real browser '+profile+' '+lang);
  try{
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',async r=>{if(r.url().startsWith(root+'/api/wizard/')&&r.status()>=400){const failure={route:new URL(r.url()).pathname,status:r.status()};bad.push(failure);try{const body=await r.json();if(typeof body.error==='string'&&/^[a-z_]{1,60}$/.test(body.error))failure.code=body.error;}catch{}}});
  // Block all browser egress except the local app; allow actual app responses, never fulfill API requests.
  await page.route(u=>!u.href.startsWith(root+'/'),route=>route.abort());
  const sync=async n=>{await page.waitForURL('**/wizard/step/'+n+'?early_access=1&lang='+lang+'&plan=growth&intent=growth');await page.getByRole('status').filter({hasText:L('Sesión y progreso sincronizados','Session and progress synchronized')}).waitFor();stored=snapshot(email);};
  const next=async (s='Continuar')=>page.getByRole('button',{name:t(s),exact:true}).click();
  const main=page.locator('main');
  await page.goto(root+'/admission?lang='+lang+'&plan=growth&intent=growth');
  await evidence(page,profile,lang,'register');
  if(process.env.QA_UX_DIR){
   await page.getByRole('button',{name:L('Recuperar mi registro','Resume registration'),exact:true}).click();
   await evidence(page,profile,lang,'recovery');
   await page.getByRole('button',{name:L('Registrarme','Register'),exact:true}).click();
  }
  await page.getByLabel(L('Correo','Email'),{exact:true}).fill(email);
  await page.getByLabel(L('Nombre','Name'),{exact:true}).fill(registration.name);
  await page.getByLabel(L('Empresa','Company'),{exact:true}).fill(registration.company);
  await page.getByLabel(L('Teléfono (opcional)','Phone (optional)'),{exact:true}).fill(registration.phone);
  await page.getByRole('checkbox').check();
  const otpRequested=page.waitForResponse(r=>r.url()===root+'/api/wizard/admission-otp'&&r.request().method()==='POST');
  await page.getByRole('button',{name:L('Solicitar código','Request code')}).click();
  const otpResponse=await otpRequested,otpResult=await otpResponse.json();
  assert.equal(otpResponse.status(),200,'OTP request rejected: '+(/^[a-z_]{1,60}$/.test(otpResult.error??'')?otpResult.error:'unexpected response'));
  assert.equal(otpResult.accepted,true);
  await evidence(page,profile,lang,'otp');
  const code=await capture(email);
  assert.equal(sql("select count(*) from growth_admission_private.binding where email='"+email+"'"),'0');
  await page.getByLabel(L('Código de 6 dígitos','6-digit code')).fill(code);
  const otpVerified=page.waitForResponse(r=>r.url()===root+'/api/wizard/admission-otp'&&r.request().method()==='POST');
  await page.getByRole('button',{name:L('Verificar y continuar','Verify and continue')}).click();
  // Successful verification navigates immediately; Chromium can discard the old body.
  // HTTP status plus actual cookie, confirmed Auth user and binding below prove success.
  const verifiedResponse=await otpVerified;
  assert.equal(verifiedResponse.status(),200,'OTP verification rejected');

  await sync(1);
  const cookie=(await page.context().cookies()).find(x=>x.name==='growth_admission_v2');assert.ok(cookie?.httpOnly&&cookie.secure&&cookie.sameSite==='Lax','browser did not retain secure opaque session');
  assert.equal(sql("select count(*) from auth.users where email='"+email+"' and email_confirmed_at is not null"),'1');
  assert.equal(sql("select count(*) from growth_admission_private.binding where email='"+email+"'"),'1');
  console.log('PASS actual OTP verification and secure session '+profile+' '+lang);
  await evidence(page,profile,lang,'step-1');
  await next('Llenar manualmente');await sync(2);
  await evidence(page,profile,lang,'step-2');
  assert.equal(await main.locator('input').first().inputValue(),registration.company);
  const description=L('Ayudamos a clientes a mejorar ventas con consultoría especializada.','We help customers improve sales through specialized consulting.');
  await main.locator('textarea').first().fill(description);
  const currency=en&&profile==='b2c'?'USD':'MXN';
  const options=['consultoria','servicio',profile==='freelancer'?'unknown':'venta_unica',currency,profile==='freelancer'?'unknown':'3000_10000',profile==='freelancer'?'unknown':'40_60',profile==='freelancer'?'unknown':'unica'];
  assert.equal(await main.locator('select').count(),options.length);
  for(let i=0;i<options.length;i++)await main.locator('select').nth(i).selectOption(options[i]);
  await main.getByRole('button').filter({hasText:t(profile).toUpperCase()}).click();
  await next();await sync(3);assert.equal(stored.answers.step2.icpType,profile);assert.equal(stored.answers.step2.ticketCurrency,currency);
  await evidence(page,profile,lang,'step-3');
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
  await evidence(page,profile,lang,'step-4');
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
  await evidence(page,profile,lang,'step-5');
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
  await evidence(page,profile,lang,'step-6');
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
  stored=snapshot(email);
  assert.deepEqual(stored.completedSteps,[1,2,3,4,5,6]);assert.equal(stored.answers.step6.productDescription,description);assert.equal(stored.answers.step6.ownerName,registration.name);assert.equal(stored.answers.step6.ownerEmail,email);assert.equal(stored.answers.step6.clientValue,profile==='freelancer'?'':'7500');assert.equal(stored.answers.step6.saleType,profile==='freelancer'?'unknown':'one_time');
  for(const k of ['ownerRole','manualMarketingHours','leadResponseTime','monthlyNewClients'])assert.equal(stored.answers.step6[k],'unknown');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('growth.wizardState.v1')),null);
  await evidence(page,profile,lang,'strategy-form');
  await page.getByLabel(L('Objetivo principal','Primary goal'),{exact:true}).selectOption('sales');
  await page.getByLabel(L('Meta concreta a 90 días','Specific 90-day target'),{exact:true}).fill('20 sales in 90 days');
  await page.getByLabel(L('¿Qué debemos conservar?','What should we preserve?'),{exact:true}).fill('Existing website');
  await page.getByLabel(L('Zona horaria (ej. America/Mexico_City)','Time zone (e.g. America/New_York)'),{exact:true}).fill('America/Mexico_City');
  await page.getByLabel(L('Prospectos al mes (opcional)','Monthly leads (optional)'),{exact:true}).fill('100');
  await page.getByLabel(L('Conversión a ventas % (opcional)','Lead-to-sale conversion % (optional)'),{exact:true}).fill('10');
  await page.getByLabel(L('Confirmo país, moneda, zona horaria y si compartimos identidad de redes.','I confirm country, currency, time zone and whether we share social identity.')).check();
  await page.getByRole('button',{name:L('Generar recomendaciones','Generate recommendations')}).click();
  const economic=page.getByRole('article',{name:L('Escenario económico','Economic scenario')});await economic.waitFor();
  if(profile==='freelancer'){assert.match(await economic.innerText(),/Pendiente|Pending/);assert.doesNotMatch(await economic.innerText(),/10% → 12%/);}
  else{assert.match(await economic.innerText(),/10% → 12%/);assert.match(await economic.innerText(),new RegExp(currency));assert.match(await economic.innerText(),/15,000/);}
  await evidence(page,profile,lang,'strategy-generated');
  await page.getByLabel(L('¿Qué dirección prefieres?','What direction do you prefer?')).fill(L('Necesito agendar más citas','We need to book more appointments'));
  await page.getByRole('button',{name:L('Interpretar mi objetivo','Interpret my goal')}).click();
  await page.getByText(L('Recomendaciones provisionales:','Provisional recommendations:'),{exact:false}).waitFor();
  assert.ok(await page.getByRole('button',{name:L('Sí, confirmar esta dirección','Yes, confirm this direction')}).isDisabled());
  await evidence(page,profile,lang,'strategy-provisional');
  await page.getByLabel(L('Meta concreta a 90 días','Specific 90-day target'),{exact:true}).fill('30 bookings in 90 days');
  await page.getByLabel(L('Quién atiende las citas y en qué horarios','Who handles appointments and when'),{exact:true}).fill('QA team Mondays');
  await page.getByRole('button',{name:L('Generar recomendaciones','Generate recommendations')}).click();
  await page.getByRole('button',{name:L('Sí, confirmar esta dirección','Yes, confirm this direction')}).click();
  await page.getByText(L('Dirección revisada y guardada.','Direction reviewed and saved.'),{exact:false}).waitFor();
  const saved=review(email);assert.equal(saved.revision,1);assert.equal(saved.context.goal,'appointments');assert.equal(saved.context.currency,currency);
  assert.equal(sql("select count(*) from public.onboarding_events e join growth_admission_private.binding b on b.draft_id=e.session_id where b.email='"+email+"' and e.event_type='commercial_strategy_reviewed'"),'1');
  await page.reload();await page.getByText(L('Dirección revisada y guardada.','Direction reviewed and saved.'),{exact:false}).waitFor();
  assert.equal(await page.getByLabel(L('Meta concreta a 90 días','Specific 90-day target'),{exact:true}).inputValue(),'30 bookings in 90 days');
  await evidence(page,profile,lang,'strategy-confirmed-reload');
  assert.deepEqual(review(email),saved);assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);
  console.log('PASS real browser + OTP + six stages + strategy review + reload '+profile+' '+lang);
  }catch(e){console.error('FAIL real browser '+profile+' '+lang+'; path='+new URL(page.url()).pathname+'; failed API statuses='+JSON.stringify(bad)+'; page errors='+errors.length);throw e;}finally{await page.close();}
 }
  assert.equal(sql("select count(*) from growth_admission_private.strategy_review s join growth_admission_private.binding b on b.draft_id=s.draft_id where b.email like 'browser-%@example.invalid'"),'8');
  assert.equal(sql("select count(*) from public.onboarding_sessions where plan is not null or diagnostic is not null or commercial_trial_started_at is not null or functional_ready_at is not null"),'0');
  assert.equal(sql('select count(*) from public.onboarding_form_outbox'),'0');
  const denied=await browser.newPage();await denied.route(u=>!u.href.startsWith(root+'/'),route=>route.abort());await denied.goto(root+'/wizard/step/6?early_access=1&lang=en&plan=growth&intent=growth');await denied.getByRole('heading',{name:'Verify your email to continue'}).waitFor();await evidence(denied,'anonymous','en','direct-access-denied');await denied.close();
  const deniedEs=await browser.newPage();await deniedEs.route(u=>!u.href.startsWith(root+'/'),route=>route.abort());await deniedEs.goto(root+'/wizard/step/6?early_access=1&lang=es&plan=growth&intent=growth');await deniedEs.getByRole('heading',{name:'Verifica tu correo para continuar'}).waitFor();await evidence(deniedEs,'anonymous','es','direct-access-denied');await deniedEs.close();
  console.log('PASS no unverified access, no provision, no commercial trial, no outbound jobs');
  finishEvidence();
}finally{await browser.close();}
