// Read-only browser instrumentation. No API interception, data mutation, or hosted access.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,appendFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
export const viewports=[[360,800],[390,844],[768,1024],[1024,768],[1280,800],[1366,768],[1440,900],[1920,1080]];
const dir=process.env.QA_UX_DIR;
const root='http://localhost:3102';
const records=[],failures=[];
if(dir){
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.equal(resolve(dir),resolve(process.env.RUNNER_TEMP,'growth-ux-evidence'));
 mkdirSync(dir,{recursive:true});
 writeFileSync(join(dir,'manifest.json'),JSON.stringify({sha:process.env.GITHUB_SHA,environment:'disposable local Next + Supabase + Chromium; synthetic only',viewports,notes:['External browser requests blocked, including external fonts/assets.','Screenshots are real rendered pages, not design mocks.','OTP captured before entering any code.','Keyboard sample is not a complete manual WCAG audit.','Contrast is a computed solid-background estimate; gradients, images, translucent overlays and non-text contrast require manual review.','Measurements are observations, not a visual approval.']},null,2));
}
function flush(){if(dir)writeFileSync(join(dir,'measurements.json'),JSON.stringify({records,failures},null,2));}
export async function evidence(page,profile,lang,state,{fullPage=true}={}){
 if(!dir)return;
 assert.match(profile,/^(b2b|b2c|mixed|freelancer|commercial|anonymous)$/);
 assert.match(lang,/^(es|en)$/);assert.match(state,/^[a-z0-9-]+$/);
 assert.equal(new URL(page.url()).origin,root);
 const original=page.viewportSize();
 const position=await page.evaluate(()=>({x:scrollX,y:scrollY}));
 const focus=await page.evaluateHandle(()=>document.activeElement);
 try{
  for(const [width,height] of viewports){
   const key=[profile,lang,state,width].join('-');
   try{
    await page.setViewportSize({width,height});
    await page.evaluate(async()=>{window.scrollTo(0,0);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    // Never capture a populated one-time-code field; never export DOM/HTML, storage, tokens or response bodies.
    const otp=page.locator('input[autocomplete="one-time-code"]');
    if(await otp.count())assert.equal(await otp.first().inputValue(),'','refusing to capture populated OTP');
    const metrics=await page.evaluate(()=>{
     const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('[hidden],[inert],[aria-hidden="true"]');};
     const controls=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button]')].filter(visible);
     const label=e=>(e.getAttribute('aria-label')||Array.from(e.labels||[]).map(x=>x.textContent).join(' ')||e.getAttribute('aria-labelledby')||e.textContent||e.getAttribute('title')||'').trim().replace(/\s+/g,' ').slice(0,100);
     const describe=e=>({tag:e.tagName.toLowerCase(),type:e.getAttribute('type'),label:label(e)});
     const small=[],outside=[],clipped=[],missingLabels=[],disabled=[];
     for(const e of controls){
      const r=e.getBoundingClientRect();
      if(r.width<44||r.height<44)small.push({...describe(e),w:Math.round(r.width),h:Math.round(r.height)});
      if(r.left< -1||r.right>innerWidth+1)outside.push({...describe(e),left:Math.round(r.left),right:Math.round(r.right)});
      for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){
       const s=getComputedStyle(p),b=p.getBoundingClientRect();
       if(['hidden','clip'].includes(s.overflowX)&&(r.left<b.left-1||r.right>b.right+1)){clipped.push(describe(e));break;}
      }
      if(!label(e))missingLabels.push(describe(e));
      if(e.disabled||e.getAttribute('aria-disabled')==='true')disabled.push(describe(e));
     }
     // Solid-background contrast estimate only. Any gradient/image, opacity or backdrop-filter is explicitly unresolved.
     const rgba=s=>{const m=s.match(/^rgba?\(\s*([\d.]+)[, ]+\s*([\d.]+)[, ]+\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/);return m?[+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]]:null;};
     const blend=(a,b)=>a.slice(0,3).map((v,i)=>v*a[3]+b[i]*(1-a[3])).concat(1);
     const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
     let contrastChecked=0,contrastUnresolved=0;const lowContrast=[];
     for(const e of document.querySelectorAll('h1,h2,h3,p,span,label,button,a,input,select,textarea,dt,dd')){
      if(!visible(e)||(!e.textContent.trim()&&!e.matches('input,select,textarea'))||(!e.matches('input,select,textarea')&&![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())))continue;
      let bg=[255,255,255,1],chain=[],unresolved=false;
      for(let p=e;p;p=p.parentElement){const s=getComputedStyle(p),b=rgba(s.backgroundColor);if(s.backgroundImage!=='none'||Number(s.opacity)<1||(s.backdropFilter&&s.backdropFilter!=='none')||!b){unresolved=true;break;}chain.push(b);if(b[3]===1)break;}
      const s=getComputedStyle(e),fg=rgba(s.color);
      if(unresolved||!fg){contrastUnresolved++;continue;}
      for(const b of chain.reverse())bg=blend(b,bg);
      const f=blend(fg,bg),ratio=(Math.max(lum(f),lum(bg))+.05)/(Math.min(lum(f),lum(bg))+.05);
      const threshold=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&parseInt(s.fontWeight)>=700)?3:4.5;
      contrastChecked++;if(ratio+0.01<threshold)lowContrast.push({tag:e.tagName.toLowerCase(),text:e.textContent.trim().replace(/\s+/g,' ').slice(0,80),ratio:Number(ratio.toFixed(2)),threshold});
     }
     return {width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,documentHeight:document.documentElement.scrollHeight,horizontalOverflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),controls:controls.length,small,outside,clipped,missingLabels,disabled,contrastChecked,contrastUnresolved,lowContrast,headings:[...document.querySelectorAll('h1,h2')].filter(visible).map(e=>({tag:e.tagName,text:e.textContent.trim().slice(0,100)})),sticky:[...document.querySelectorAll('header,nav,footer')].filter(visible).map(e=>({tag:e.tagName,position:getComputedStyle(e).position,height:Math.round(e.getBoundingClientRect().height)})),alerts:[...document.querySelectorAll('[role=alert],[role=status],[aria-live]')].filter(visible).length};
    });
    // Chromium accessibility tree: retain only roles/counts, never values or raw tree.
    const cdp=await page.context().newCDPSession(page);
    try{
     const {nodes}=await cdp.send('Accessibility.getFullAXTree');
     const relevant=nodes.filter(n=>!n.ignored&&['button','link','textbox','combobox','checkbox','radio','spinbutton','searchbox'].includes(n.role?.value));
     metrics.axControls=relevant.length;
     metrics.axUnnamed=relevant.filter(n=>!String(n.name?.value??'').trim()).map(n=>n.role.value);
    }finally{await cdp.detach();}
    // Capture first, before keyboard sampling changes focus/scroll.
    const filename=key+'.jpg';
    await page.screenshot({path:join(dir,filename),type:'jpeg',quality:72,fullPage,animations:'disabled',timeout:20000});
    await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);});
    const keyboard=[];
    for(let i=0;i<5;i++){
     await page.keyboard.press('Tab');
     keyboard.push(await page.evaluate(()=>{
      const e=document.activeElement,s=getComputedStyle(e),r=e.getBoundingClientRect();
      return {tag:e.tagName.toLowerCase(),focusVisible:e.matches(':focus-visible'),outlineStyle:s.outlineStyle,outlineWidth:s.outlineWidth,boxShadow:s.boxShadow,withinViewport:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth};
     }));
    }
    records.push({key,profile,lang,state,width,height,filename,fullPage,metrics,keyboard});
   }catch(e){failures.push({key,kind:e?.name||'Error'});console.log('UX EVIDENCE FAILED '+key+' '+(e?.name||'Error'));}
  }
 }finally{
  if(original)await page.setViewportSize(original);
  await focus.evaluate(e=>{if(e instanceof HTMLElement&&e.isConnected)e.focus({preventScroll:true});}).catch(()=>{});
  await focus.dispose();
  await page.evaluate(({x,y})=>window.scrollTo(x,y),position);
  flush();
 }
}
export async function commercialEvidence(browser){
 if(!dir)return;
 for(const lang of ['es','en'])for(const [slug,path] of [['growth','/'],['precios','/precios'],['comparador','/comparador']]){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  try{
   await page.route(u=>!u.href.startsWith(root+'/'),r=>r.abort());
   await page.goto(root+path+'?lang='+lang,{waitUntil:'domcontentloaded'});
   await evidence(page,'commercial',lang,slug+'-top',{fullPage:false});
   const trigger=page.locator('[data-cta]:visible, [data-pick-plan]:visible, a[href="#early-access"]:visible').first();
   await trigger.click({timeout:10000});
   await page.locator('#early-access-modal').waitFor({state:'visible',timeout:5000});
   await evidence(page,'commercial',lang,slug+'-early-access',{fullPage:false});
   // Do not submit a commercial form or navigate to external login.
   await page.keyboard.press('Escape');
  }catch(e){failures.push({key:'commercial-'+lang+'-'+slug,kind:e?.name||'Error'});flush();}
  finally{await page.close();}
 }
}
export function finishEvidence(){
 if(!dir)return;
 flush();
 const counts={captured:records.length,captureFailures:failures.length,overflow:records.filter(r=>r.metrics.horizontalOverflow>1).length,outsideControls:records.filter(r=>r.metrics.outside.length).length,clippedControls:records.filter(r=>r.metrics.clipped.length).length,unnamedAX:records.filter(r=>r.metrics.axUnnamed.length).length,solidContrastFlags:records.filter(r=>r.metrics.lowContrast.length).length,smallMobileTargets:records.filter(r=>r.width<=390&&r.metrics.small.length).length};
 writeFileSync(join(dir,'summary.json'),JSON.stringify(counts,null,2));
 const summary='## UX evidence (observations, not visual approval)\n\n'+Object.entries(counts).map(([k,v])=>'- '+k+': '+v).join('\n')+'\n\nActual screenshots and detailed measurements: growth-ux-evidence artifact.\n';
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
 console.log('UX EVIDENCE SUMMARY '+JSON.stringify(counts));
 // Measurement findings are not functional failures. Missing evidence is a failure of this QA task.
 assert.equal(failures.length,0,'UX capture failures; consult measurements.json');
 assert.equal(records.length, (13*8+12+2)*8,'incomplete UX screenshot matrix');
}
