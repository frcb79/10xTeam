// Built React + Chromium with deterministic engine, intercepted HTTP; no real Auth/RPC.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createStrategyPreview,recalculateDirection} from "../src/lib/trial/strategy-engine/review";
const require=createRequire("/tmp/growth-browser/growth.10xteam.com/package.json");
const {chromium}=require("playwright");
const browser=await chromium.launch({headless:true});
const root="http://127.0.0.1:3101",email="fixture@example.invalid";
const sample=JSON.parse(readFileSync(new URL("../../qa/growth-commercial-20261204/tests/sample.json",import.meta.url),"utf8"));
try{
 for(const profile of ["b2b","b2c","mixed","freelancer"])for(const lang of ["es","en"]){
  const en=lang==="en",t=(es:string,english:string)=>en?english:es;
  const answers=structuredClone(sample.answers);answers.step2.icpType=profile;answers.step6.ownerEmail=email;answers.step6.clientValue="500";answers.step2.ticketCurrency=en?"USD":"MXN";
  if(profile==="b2b"||profile==="mixed")answers.step3_b2c=null;else answers.step3_b2b=null;
  const recovery={found:true,version:6,plan:"growth",intent:"growth",email,emailVerified:true,registration:{name:'Fixture User',company:'Fixture Business',phone:''},lang,answers,currentStep:6,completedSteps:[1,2,3,4,5,6],websiteUrl:null};
  let stored:any=null;const page=await browser.newPage({viewport:en?{width:1280,height:800}:{width:390,height:844}});
  const errors:string[]=[];page.on("pageerror",(e:Error)=>errors.push(e.message));
  await page.route((u:URL)=>!u.href.startsWith(root+"/"),(route:any)=>route.abort());
  await page.route("**/api/wizard/admission-progress",(route:any)=>route.fulfill({json:recovery}));
  await page.route("**/api/wizard/strategy-preview",async(route:any)=>{
   const b=route.request().postDataJSON();
   if(b.action==="recover_review")return route.fulfill({json:stored??{found:false,revision:0}});
   if(b.action==="preview")return route.fulfill({json:createStrategyPreview(recovery,b.context)});
   if(b.action==="recalculate")return route.fulfill({json:recalculateDirection(recovery,b.direction,b.context)});
   if(b.action==="review"){
    const proposal=createStrategyPreview(recovery,b.context);assert.ok(!("error" in proposal));if("error" in proposal)throw Error("invalid");
    assert.equal(b.digest,proposal.digest);assert.equal(b.sourceVersion,6);assert.equal(b.revision,stored?.revision??0);
    stored={found:true,revision:b.revision+1,digest:b.digest,context:b.context,direction:b.direction,proposal,stale:false};
    return route.fulfill({json:{saved:true,reviewed:true,digest:b.digest,revision:stored.revision,sourceVersion:6,execution:proposal.execution}});
   }
   throw Error("Unexpected "+b.action);
  });
  await page.goto(root+"/wizard/step/6?early_access=1&lang="+lang+"&plan=growth&intent=growth");
  await page.getByRole("heading",{name:t("Definamos la dirección de tu negocio","Define the direction of your business")}).waitFor();
  await page.getByLabel(t("Objetivo principal","Primary goal"),{exact:true}).selectOption("sales");
  await page.getByLabel(t("Meta concreta a 90 días","Specific 90-day target"),{exact:true}).fill("20 sales in 90 days");
  await page.getByLabel(t("¿Qué debemos conservar?","What should we preserve?"),{exact:true}).fill("Existing website");
  await page.getByLabel(t("Zona horaria (ej. America/Mexico_City)","Time zone (e.g. America/New_York)"),{exact:true}).fill("America/Mexico_City");
  await page.getByLabel(t("Prospectos al mes (opcional)","Monthly leads (optional)")).fill("100");
  await page.getByLabel(t("Conversión a ventas % (opcional)","Lead-to-sale conversion % (optional)")).fill("10");
  await page.getByLabel(t("Confirmo país, moneda, zona horaria y si compartimos identidad de redes.","I confirm country, currency, time zone and whether we share social identity.")).check();
  await page.getByRole("button",{name:t("Generar recomendaciones","Generate recommendations")}).click();
  await page.getByRole("heading",{name:new RegExp(t("Medir el avance entre etapas","Measure stage-to-stage conversion"))}).waitFor();
  const economic=page.getByRole("article",{name:t("Escenario económico","Economic scenario")});await economic.waitFor();
  assert.match(await economic.innerText(),en?/USD/:/MXN/);assert.match(await economic.innerText(),/1,000/);assert.match(await economic.innerText(),/10% → 12%/);
  await page.getByLabel(t("¿Qué dirección prefieres?","What direction do you prefer?")).fill(t("Necesito agendar más citas","We need to book more appointments"));
  await page.getByRole("button",{name:t("Interpretar mi objetivo","Interpret my goal")}).click();
  await page.getByText(t("Recomendaciones provisionales:","Provisional recommendations:"),{exact:false}).waitFor();
  await page.getByRole("heading",{name:new RegExp(t("Reducir fricción para reservar","Make booking easier"))}).waitFor();
  assert.equal(await page.getByLabel(t("Meta concreta a 90 días","Specific 90-day target"),{exact:true}).inputValue(),"");
  assert.equal(await page.getByRole("button",{name:t("Sí, confirmar esta dirección","Yes, confirm this direction")}).isDisabled(),true);
  await page.getByLabel(t("Meta concreta a 90 días","Specific 90-day target"),{exact:true}).fill("30 bookings in 90 days");
  await page.getByLabel(t("Quién atiende las citas y en qué horarios","Who handles appointments and when"),{exact:true}).fill("QA team on Mondays");
  await page.getByRole("button",{name:t("Generar recomendaciones","Generate recommendations")}).click();
  await page.getByRole("button",{name:t("Sí, confirmar esta dirección","Yes, confirm this direction")}).click();
  await page.getByText(t("Dirección revisada y guardada.","Direction reviewed and saved."),{exact:false}).waitFor();
  assert.equal(stored.revision,1);assert.equal(stored.context.goal,"appointments");
  await page.reload();
  await page.getByText(t("Dirección revisada y guardada.","Direction reviewed and saved."),{exact:false}).waitFor();
  assert.equal(await page.getByLabel(t("Meta concreta a 90 días","Specific 90-day target"),{exact:true}).inputValue(),"30 bookings in 90 days");
  assert.deepEqual(errors,[]);
  console.log("PASS seeded complete draft strategy screen "+profile+" "+lang+"; provisional recompute, explicit save, reload (intercepted HTTP)");
  await page.close();
 }
}finally{await browser.close();}
