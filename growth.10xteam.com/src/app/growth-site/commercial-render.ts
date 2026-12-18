import { readFile } from "node:fs/promises";
import path from "node:path";
import { localizeGrowthHtml } from "./localize";
import translations from "./translations-en.json";
import { localizeCommercialScripts } from "./commercial-script-en";
import { EARLY_ACCESS_STYLES, EARLY_ACCESS_MODAL } from "./early-access";
import { addCommercialCustomerLogin } from "./commercial-login.mjs";

type Page = "growth" | "precios" | "comparador" | "soluciones";
const CASES = new Set(["casos","clinicas","inmobiliarias","despachos","comercio","academias","servicios","b2b","sucursales"]);
const PATHS: Record<Page,string> = {growth:"/",precios:"/precios",comparador:"/comparador",soluciones:"/soluciones"};
const TITLES: Record<Page,[string,string]> = {
 growth:["10xteam Growth OS | CRM, marketing, ventas e IA","10xteam Growth OS | CRM, marketing, sales and AI"],
 precios:["10xteam Growth OS | Precios","10xteam Growth OS | Pricing"],
 comparador:["10xteam Growth OS | Comparador de funcionalidades","10xteam Growth OS | Feature comparison"],
 soluciones:["10xteam Growth OS | Soluciones por industria","10xteam Growth OS | Industry solutions"],
};
const ORIGIN = "https://growth.10xteam.com.mx";
const SAME = new Set(["growth.10xteam.com.mx","growth.10xteam.com"]);
function navHref(raw:string, lang:string, page:Page, addon:boolean):string {
 if(!raw || raw.startsWith("#") || /^(mailto|tel):/i.test(raw))return raw;
 let u:URL;try{u=new URL(raw,ORIGIN+PATHS[page]);}catch{return raw;}
 if(!SAME.has(u.hostname))return raw;
 if(!["http:","https:"].includes(u.protocol))return raw;
 if(u.pathname==="/growth.html"||u.pathname==="/growth-site")u.pathname="/";
 if(["/precios.html","/pricing-canon"].includes(u.pathname)){u.pathname=CASES.has(u.hash.slice(1))?"/soluciones":"/precios";}
 if(u.pathname==="/comparador.html")u.pathname="/comparador";
 if(addon)u.searchParams.set("addon","ia");
 u.searchParams.set("lang",lang);
 return u.pathname+u.search+u.hash;
}
function switcher(requestUrl:URL,page:Page,lang:"es"|"en"){
 function href(l:string){const p=new URLSearchParams();p.set("lang",l);const plan=requestUrl.searchParams.get("plan");if(page==="comparador"&&plan&&["growth","scale","compare"].includes(plan))p.set("plan",plan);if(requestUrl.searchParams.get("addon")==="ia"&&page==="precios")p.set("addon","ia");return PATHS[page]+"?"+p.toString().replaceAll("&","&amp;");}
 return '<span id="growth-language-switch" role="group" aria-label="Language / Idioma"><span aria-hidden="true">🌐</span><a class="growth-lang" href="'+href("es")+'" lang="es"'+(lang==="es"?' aria-current="true"':'')+'>ES</a><span aria-hidden="true">|</span><a class="growth-lang" href="'+href("en")+'" lang="en"'+(lang==="en"?' aria-current="true"':'')+'>EN</a></span>';
}

/** Canonical commercial navigation, shared across all four public pages. */
const COMMERCIAL_LINKS = [
 {path:"/",hash:"#funcionalidades",es:"Funcionalidades",en:"Features"},
 {path:"/",hash:"#calculadora-ahorro",es:"Calcula tu ahorro",en:"Calculate your savings"},
 {path:"/",hash:"#resultados",es:"Soluciones",en:"Solutions"},
 {path:"/",hash:"#precios",es:"Planes",en:"Plans"},
 {path:"/precios",hash:"",es:"Precios",en:"Pricing"},
 {path:"/comparador",hash:"#matriz",es:"Comparador",en:"Compare"},
 {path:"/",hash:"#faq",es:"FAQ",en:"FAQ"},
] as const;
function commercialLink(index:number,lang:"es"|"en",page?:Page){
 const item=COMMERCIAL_LINKS[index];
 const query=item.path==="/comparador"?"?plan=compare&amp;lang=":"?lang=";
 const active=(page==="precios"&&index===4)||(page==="comparador"&&index===5);
 return '<a href="'+item.path+query+lang+item.hash+'"'+(active?' aria-current="page"':'')+'>'+item[lang]+'</a>';
}
function commercialNavigation(url:URL,page:Page,lang:"es"|"en"){
 const links=COMMERCIAL_LINKS.map((_item,index)=>commercialLink(index,lang,page)).join("");
 const login='<a class="tx-nav-login" href="/wizard?lang='+lang+'" target="_blank" rel="noopener noreferrer">'+(lang==="en"?"Log in":"Acceder")+'</a>';
 const cls=page==="growth"?"tx-nav":page==="soluciones"?"tx-nav d-nav":"tx-nav top";
 return '<header id="commercial-nav" class="'+cls+'"><div class="tx-nav-inner"><a class="tx-nav-logo" href="/?lang='+lang+'" aria-label="10xteam"><img alt="10xteam" src="/Logo_10xteam.png"></a><nav class="tx-nav-links" aria-label="'+(lang==="en"?"Main navigation":"Navegación principal")+'">'+links+'</nav><div class="tx-nav-actions">'+switcher(url,page,lang)+login+'<a class="tx-nav-cta" href="#early-access">'+(lang==="en"?"Join Early Access":"Únete al Early Access")+'</a><details class="tx-nav-mobile"><summary aria-label="'+(lang==="en"?"Menu":"Menú")+'">☰</summary><div class="tx-nav-mobile-links">'+links+login+'</div></details></div></div></header>';
}
function commercialFooter(html:string,lang:"es"|"en"){
 const links=(indices:number[])=>indices.map(index=>commercialLink(index,lang)).join("");
 const contact='<a href="#early-access">'+(lang==="en"?"Contact":"Contacto")+'</a>';
 return html.replace("<!--commercial-footer-product-->",links([0,3,4,5])).replace("<!--commercial-footer-company-->",links([1,2,6])+contact).replace("<!--commercial-footer-simple-->",'<div class="commercial-footer-nav">'+links([0,1,2,3,4,5,6])+contact+'</div>');
}
const COMMERCIAL_CHROME_STYLE = "<style id=\"commercial-chrome-style\">\n/* Shared commercial navigation: same DOM and breakpoints on all four pages. */\n#commercial-nav{position:sticky;top:0;z-index:50;background:#0b0d12;color:#f4f5f7;color-scheme:dark;border-bottom:1px solid #262b38;backdrop-filter:none;box-shadow:none;padding:0;margin:0;width:100%;box-sizing:border-box;font-family:Inter,Arial,sans-serif;line-height:1.35}\n#commercial-nav *{box-sizing:border-box}\n#commercial-nav .tx-nav-inner{max-width:1450px;margin:auto;padding:8px 20px;min-height:70px;display:flex;flex-wrap:nowrap;align-items:center;justify-content:space-between;gap:14px}\n#commercial-nav .tx-nav-logo{flex:none;display:block;line-height:0}\n#commercial-nav .tx-nav-logo img{width:130px;height:52px;object-fit:contain;display:block}\n#commercial-nav .tx-nav-links,#commercial-nav .tx-nav-actions{display:flex;align-items:center;gap:clamp(10px,1.15vw,18px);min-width:0}\n#commercial-nav .tx-nav-actions{flex:none;gap:11px}\n#commercial-nav a{font-size:13px;font-weight:500;color:#cbd2dd;text-decoration:none;white-space:nowrap}\n#commercial-nav a:hover,#commercial-nav a[aria-current=\"page\"]{color:#fff}\n#commercial-nav a:focus-visible,#commercial-nav summary:focus-visible{outline:2px solid #b69aff;outline-offset:3px}\n#commercial-nav .tx-nav-cta{display:inline-flex;align-items:center;justify-content:center;min-height:38px;background:#3ddc97;color:#071b13;border-radius:9px;padding:9px 12px;font-size:13px;font-weight:750}\n#commercial-nav #growth-language-switch{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;flex:none;margin:0;font-size:11px;color:#cbd2dd}\n#commercial-nav #growth-language-switch a{font-size:11px;padding:4px 1px}\n#commercial-nav #growth-language-switch a[aria-current=\"true\"]{color:#72d7ad;font-weight:700}\n#commercial-nav .tx-nav-mobile{display:none;position:relative;flex:none}\n#commercial-nav .tx-nav-mobile summary{cursor:pointer;list-style:none;color:white;font-size:22px;display:grid;place-items:center;width:34px;height:38px}\n#commercial-nav .tx-nav-mobile summary::-webkit-details-marker{display:none}\n#commercial-nav .tx-nav-mobile-links{position:absolute;right:0;top:calc(100% + 6px);background:#171c28;padding:14px;min-width:218px;max-width:calc(100vw - 24px);max-height:calc(100dvh - 80px);overflow:auto;border:1px solid #384154;border-radius:10px;display:grid;gap:0;box-shadow:0 10px 30px #0005}\n#commercial-nav .tx-nav-mobile-links a{display:block;padding:9px 6px;color:#e5eaf4;font-size:14px}\n@media(max-width:1250px){#commercial-nav .tx-nav-links{display:none}#commercial-nav .tx-nav-mobile{display:block}}\n@media(max-width:620px){#commercial-nav .tx-nav-inner{padding:6px 10px;gap:6px;min-height:58px}#commercial-nav .tx-nav-logo img{width:96px;height:40px}#commercial-nav .tx-nav-actions{gap:6px}#commercial-nav .tx-nav-actions>.tx-nav-login{display:none}#commercial-nav .tx-nav-cta{font-size:10px;padding:8px 9px;min-height:34px}#commercial-nav #growth-language-switch{font-size:10px;gap:2px}#commercial-nav #growth-language-switch a{font-size:10px}#commercial-nav .tx-nav-mobile summary{width:30px;height:36px}}\n@media(max-width:360px){#commercial-nav .tx-nav-logo img{width:82px}#commercial-nav .tx-nav-inner{padding-inline:8px;gap:4px}#commercial-nav .tx-nav-actions{gap:4px}#commercial-nav #growth-language-switch>span:first-child{display:none}#commercial-nav .tx-nav-cta{padding-inline:6px}}\n.commercial-footer-nav{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 16px;margin-bottom:12px}.commercial-footer-nav a{color:inherit;text-decoration:none}.commercial-footer-nav a:hover{text-decoration:underline}\n/* Fit the approved hero in a landscape viewport without hiding any content. */\n@media(min-width:1051px){.txhero{--hero-pad:clamp(20px,4vh,50px);padding-block:var(--hero-pad);min-height:calc(100svh - var(--commercial-nav-h,74px));display:grid;align-items:center}.txhero .txhero-inner{width:100%;min-width:0}.txhero .txhero-globe{max-width:min(650px,max(240px,calc(100svh - var(--commercial-nav-h,74px) - var(--hero-pad) - var(--hero-pad) - 30px)))}.txhero .txhero-guarantee{margin-bottom:0}}\n@media(min-width:1051px) and (max-height:800px){.txhero .product-id{margin-bottom:12px}.txhero h1{font-size:clamp(30px,min(3.65vw,6.7vh),60px);margin-bottom:15px}.txhero .txhero-sub{font-size:clamp(15px,min(1.32vw,2.5vh),20px);line-height:1.43;margin-bottom:12px}.txhero .txhero-benefit{font-size:clamp(15px,min(1.32vw,2.5vh),20px);line-height:1.38;margin-bottom:16px}.txhero .txhero-cta-row{gap:8px;margin-bottom:10px}.txhero .txhero-cta-row a{min-height:44px;padding:10px 14px}.txhero .txhero-guarantee{font-size:12px;line-height:1.35}}\n@media(min-width:1051px) and (max-height:570px){.txhero{min-height:0;--hero-pad:18px}}\n</style>";
const COMMERCIAL_CHROME_RUNTIME = "<script id=\"commercial-chrome-runtime\">(()=>{const n=document.getElementById('commercial-nav');if(!n)return;const d=n.querySelector('.tx-nav-mobile');const resize=()=>document.documentElement.style.setProperty('--commercial-nav-h',n.offsetHeight+'px');resize();if('ResizeObserver' in window)new ResizeObserver(resize).observe(n);else window.addEventListener('resize',resize);n.querySelectorAll('.tx-nav-mobile a').forEach(a=>a.addEventListener('click',()=>d.open=false));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&d.open){d.open=false;d.querySelector('summary').focus()}});document.addEventListener('click',e=>{if(d.open&&!d.contains(e.target))d.open=false});})();</script>";

function earlyModal(){
 return EARLY_ACCESS_MODAL.split("<script>")[0]
 .replace("Lugares Early Access","Progreso de campaña")
 .replace("El acceso se está liberando progresivamente durante el lanzamiento. Los beneficios de esta etapa desaparecen al llegar al límite.","Consulta las condiciones de lanzamiento.")
 .replace("Solicita Early Access y continúa directamente al wizard. Las condiciones de lanzamiento desaparecen cuando esta etapa llega a su límite.","Registra tu interés y completa el Wizard para preparar la configuración de tu negocio.")
 .replace('<form class="ea-form"','<p id="ea-selection" class="ea-kicker" hidden></p><form class="ea-form"')
 .replace("No necesitas esperar un correo: al registrarte entras inmediatamente al wizard.","Al registrarte entras al Wizard. La prueba comienza cuando tu plataforma esté funcionalmente lista.")
 .replace("Quiero asegurar mi lugar →","Continuar al Wizard →");
}
export async function renderCommercialPage(request:Request,page:Page){
 const url=new URL(request.url),lang=url.searchParams.get("lang")==="en"?"en":"es";
 let html=await readFile(path.join(process.cwd(),"commercial-views",page+".html"),"utf8");
 // Only Growth contains the approved bilingual plan-card fragment. Select before URL normalization.
 if(page==="growth")html=html.replace(/<!--growth-cards:es-->([\s\S]*?)<!--\/growth-cards:es--><template id="growth-cards-en">([\s\S]*?)<\/template>/,(_match,es:string,en:string)=>lang==="en"?en:es);
 // Keep approved templates intact; remove review-only notices and align launch availability.
 html=html.replace(/<div class="review">Vista de revisión comercial[^<]*<\/div>/g,"").replace(/<p class="preview-note">Vista de revisión cromática local[^<]*<\/p>/g,"");
 html=html.replaceAll("Acceso inmediato al completar el Wizard","Acceso cuando tu cuenta esté lista");
 html=html.replaceAll("<span>Términos y condiciones</span>",'<a href="https://10xteam.com.mx/legal/terminos">Términos y condiciones</a>');
 html=html.replaceAll("<span>Cookies</span>",'<a href="https://10xteam.com.mx/legal/aviso">Cookies y privacidad</a>');
 // Port approved view templates; preserve original production source files and server endpoints.
 html=html.replace(/<a\b[^>]*>/gi,tag=>{
  if(page==="precios"&&/class="brand official-brand"/.test(tag))tag=tag.replace(/href="[^"]+"/,'href="/"');
  return tag.replace(/href="([^"]+)"/i,(_,href:string)=>'href="'+navHref(href.replaceAll("&amp;","&"),lang,page,tag.includes('data-preview-addon="ia"')).replaceAll("&","&amp;")+'"');
 });
 // Add the English title to the existing bilingual search index for every row,
 // including late-added capabilities. Keep original Spanish search terms.
 if(page==="comparador"){
  const en=translations as Record<string,string>;
  html=html.replace(/(<div class="cmp-row"[^>]*\bdata-search=")([^"]*)("[^>]*>[\s\S]*?<span class="row-name">)([^<]+)(<\/span>)/g,(_m,before:string,search:string,between:string,name:string,after:string)=>{
   const title=en[name.replace(/\s+/g," ").trim()];
   if(!title)return before+search+between+name+after;
   const safe=title.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
   return before+search+" "+safe+between+name+after;
  });
 }
 // Campaign progress is a promotional indicator, not occupied places.
 html=html.replaceAll("Early Access · cupo limitado","Early Access · progreso de campaña").replaceAll("Early Access · Cupo limitado","Early Access · progreso de campaña");
 html=html.replaceAll("/ 1,000 lugares · Vista de referencia de la campaña","/ 1,000");
 html=html.replaceAll("/ 1,000 lugares","/ 1,000");
 html=html.replace(/<span class="fomo-message">[^<]*<\/span>/g,"");
 html=html.replace('<div class="tx-fomo-count">187','<div class="tx-fomo-count">187');
 html=html.replace('<div class="tx-fomo"><div class="tx-fomo-count">','<div class="tx-fomo"><span class="campaign-progress-label">Progreso de campaña</span><div class="tx-fomo-count">');
 const previewNote = process.env.VERCEL_ENV !== "production" ? '<p class="ea-stage-note" style="color:#a4e7cc">'+(lang==="en"?"Preview: no lead data is saved or billing activated.":"Preview: no se guardan prospectos ni se activa ningún cobro.")+'</p>' : "";
 html=html.replace("</head>",EARLY_ACCESS_STYLES+STYLE+"</head>").replace("</body>",earlyModal().replace('<form class="ea-form"',previewNote+'<form class="ea-form"')+"</body>");
 if(page==="growth"&&lang==="en")html=html.replace("Ejemplos sujetos a la configuración de cada plan","Examples depend on each plan's configuration");
 if(lang==="en")html=localizeCommercialScripts(html);
 html=localizeGrowthHtml(html,lang);
 // Native localization currently defaults canonical and switch links to home; make them page-aware.
 html=html.replace("<!--commercial-navigation-->",commercialNavigation(url,page,lang));
 html=commercialFooter(html,lang);
 html=html.replace("</head>",COMMERCIAL_CHROME_STYLE+"</head>").replace("</body>",COMMERCIAL_CHROME_RUNTIME+"</body>");
 html=html.replace(/<html\b[^>]*\blang="[^"]*"/,'<html lang="'+(lang==="en"?"en":"es-MX")+'"');
 html=html.replace(/<title>[^<]*<\/title>/,"<title>"+TITLES[page][lang==="en"?1:0]+"</title>");
 html=html.replace(/(href="https:\/\/growth\.10xteam\.com\.mx\/)\?lang=(es|en)"/g,(_,prefix:string,l:string)=>prefix+PATHS[page].slice(1)+"?lang="+l+'"');
 // English dictionary extends the original native dictionary. Full catalogue translation is a separate QA gate.

 html=addCommercialCustomerLogin(html,page,lang);
 html=html.replace("</body>","<script>"+RUNTIME+"</script></body>");
 return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});
}
const STYLE = "<style>\n#early-access-modal{--tx-font-body:Inter,Arial,sans-serif;--tx-font-display:Inter,Arial,sans-serif;--tx-font-mono:monospace;color-scheme:dark}\n#early-access-modal input,#early-access-modal button{font-family:inherit}\n.ea-bar,.tx-fomo-bar,.fomo-progress{min-height:8px}\n.campaign-progress-label{display:block;font-size:12px;font-weight:600;margin-bottom:4px}\n#growth-language-switch .growth-lang{color:inherit}#growth-language-switch{color:inherit}\n#growth-language-switch .growth-lang[aria-current=true]{color:#72d7ad}\n@media(max-width:760px){#growth-language-switch{margin-inline:4px}}\n</style>";
const RUNTIME = "(function(){\nconst modal=document.getElementById('early-access-modal'),form=document.getElementById('early-access-form');\nif(!modal||!form)return;\nconst lang=document.documentElement.lang==='en'?'en':'es',en=lang==='en',q=new URLSearchParams(location.search);\nconst validPlan=p=>['growth','scale'].includes(p)?p:'',validIntent=i=>['growth','scale','multi','solo','neutral'].includes(i)?i:'neutral';\nlet intent='neutral',plan='',focusBefore=null,realTotal=0,recent=0;\nconst base=187,capacity=1000,start=Date.parse('2026-10-05T06:00:00Z');\nfunction campaignTotal(real){let n=base;const days=Math.min(3660,Math.max(0,Math.floor((Date.now()-start)/86400000)));for(let d=0;d<days;d++){const raw=Math.sin((d+1)*12.9898)*43758.5453;n+=4+Math.floor((raw-Math.floor(raw))*6);if(n>=capacity)break}return Math.min(capacity,n+Math.max(0,real||0))}\nfunction paint(){const n=campaignTotal(realTotal),fmt=new Intl.NumberFormat(en?'en-US':'es-MX'),suffix=' / 1,000';\ndocument.querySelectorAll('.fomo-count,#ea-taken').forEach(el=>{el.textContent=fmt.format(n);el.style.visibility='visible'});\ndocument.querySelectorAll('.tx-fomo-count').forEach(el=>{el.textContent=fmt.format(n)+suffix;el.style.visibility='visible'});\ndocument.querySelectorAll('.fomo-progress-fill,.tx-fomo-fill,#ea-fill').forEach(el=>el.style.width=n/capacity*100+'%');\nconst note=document.getElementById('ea-recent');if(note){note.hidden=recent<1;note.textContent=recent+(en?' verified registrations in the last 24 hours.':' registros verificados en las últimas 24 horas.')}\n}\nasync function load(){try{const r=await fetch('/api/waitlist',{cache:'no-store',headers:{Accept:'application/json'}});if(r.ok){const j=await r.json();if(Number.isFinite(j.total)&&j.total>=0)realTotal=j.total;if(Number.isFinite(j.recent24h)&&j.recent24h>=0)recent=j.recent24h;}}catch{}paint()}\nconst title=document.getElementById('ea-title'),submit=document.getElementById('ea-submit'),error=document.getElementById('ea-error'),selection=document.getElementById('ea-selection');\nconst submitLabel=en?'Continue to Wizard →':'Continuar al Wizard →';\nfunction open(trigger){focusBefore=trigger;intent=validIntent((trigger.dataset.cta||trigger.dataset.pickPlan||'neutral').toLowerCase());plan=validPlan(intent)||validPlan(q.get('plan'));if(intent==='multi'||intent==='solo')plan='';\nif(selection){selection.hidden=!plan;selection.textContent=plan?'10x '+(plan==='scale'?'Scale':'Growth'):''}\nif(title)title.textContent=intent==='multi'?(en?'Request a multi-business quote':'Solicita una cotización multinegocio'):intent==='solo'?(en?'Join the independent business program':'Únete al programa para independientes'):(en?'Get started with 10xteam':'Comienza con 10xteam');\nif(submit)submit.textContent=submitLabel;modal.hidden=false;document.body.style.overflow='hidden';document.getElementById('ea-name')?.focus();load()}\nfunction close(){modal.hidden=true;document.body.style.overflow='';focusBefore?.focus()}\ndocument.addEventListener('click',e=>{const a=e.target.closest('[data-cta],a[href=\"#early-access\"],a[data-pick-plan]');if(a){e.preventDefault();open(a)}},true);\nmodal.querySelector('.ea-close')?.addEventListener('click',close);modal.addEventListener('click',e=>{if(e.target===modal)close()});\ndocument.addEventListener('keydown',e=>{if(modal.hidden)return;if(e.key==='Escape'){e.preventDefault();close()}if(e.key==='Tab'){const els=[...modal.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href]')].filter(x=>x.getClientRects().length);if(!els.length)return;const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});\nform.addEventListener('submit',async e=>{e.preventDefault();if(!form.reportValidity())return;if(error){error.style.display='none';error.textContent=''}if(submit){submit.disabled=true;submit.textContent=en?'Saving…':'Guardando…'}const fd=new FormData(form);try{const r=await fetch('/api/waitlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:fd.get('name'),company:fd.get('company'),email:fd.get('email'),phone:fd.get('phone'),plan,intent,lang,consent:form.querySelector('input[type=checkbox]')?.checked===true})});const j=await r.json();if(!r.ok)throw new Error(j.error||'Registration failed');const next=new URL(j.nextUrl||'/wizard/step/1?early_access=1',location.origin);if(next.origin!==location.origin||next.pathname!=='/wizard/step/1')throw new Error('Invalid next step');location.assign(next.href)}catch(err){if(error){error.style.display='block';error.textContent=en?'Registration could not be completed. Please try again.':'No pudimos completar tu registro. Intenta de nuevo.'}if(submit){submit.disabled=false;submit.textContent=submitLabel}}});\npaint();load();window.addEventListener('focus',load);document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});setInterval(()=>{if(!document.hidden)load()},60000);\nif(q.get('addon')==='ia'){const tab=[...document.querySelectorAll('[id^=\"addon-tab-\"]')].find(b=>/inteligencia artificial|recargas|créditos|artificial intelligence|top.up|credits/i.test(b.textContent));tab?.click()}\nif(location.pathname==='/pricing-canon'){const old=location.hash.slice(1);if(['casos','clinicas','inmobiliarias','despachos','comercio','academias','servicios','b2b','sucursales'].includes(old))location.replace('/soluciones?lang='+lang+'#'+old);else if(old==='comparacion')location.replace('/comparador?lang='+lang+'&plan=compare#matriz');else if(old==='funciones')location.hash='plataforma';else if(old==='ia')location.replace('/precios?lang='+lang+'&addon=ia#complementos');else if(['growth','scale'].includes(old))location.hash='planes';else if(old==='negocio-adicional')location.hash='planes'}\n})();";
