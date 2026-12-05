// Isolated QA candidate: confirm the white-label destination before release.
const DESTINATION = 'https://app.growth.10xteam.com.mx/';
const PAGES = new Set(['growth','precios','comparador']);
const MARK = 'data-10x-customer-login';
const STYLE = '<style id="10x-customer-login-style">[data-10x-customer-login]{white-space:nowrap;text-decoration:none}[data-10x-customer-login]:focus-visible{outline:2px solid #BCAEFF;outline-offset:3px}@media(max-width:680px){.top nav[data-10x-login-nav]{flex-wrap:wrap;justify-content:flex-start;row-gap:9px}.top nav[data-10x-login-nav]>.btn[data-cta="neutral"]{display:inline-flex;white-space:nowrap}}</style>';
function exactlyOnce(html, regex, fn) {
  if ([...html.matchAll(regex)].length !== 1) throw new Error('commercial_login_anchor_changed');
  return html.replace(regex, fn);
}
export function addCommercialCustomerLogin(html,page,lang){
  if(!PAGES.has(page))return html;
  if(!['es','en'].includes(lang))throw new Error('invalid_locale');
  if(html.includes(MARK))return html;
  const text=lang==='en'?'Log in':'Iniciar sesión';
  const anchor=(cls='')=>'<a '+MARK+'="true"'+(cls?' class="'+cls+'"':'')+' href="'+DESTINATION+'">'+text+'</a>';
  let output=html;
  if(page==='growth'){
    output=exactlyOnce(output,/<a\b[^>]*class="tx-nav-login"[^>]*>[^<]*<\/a>/g,()=>anchor('tx-nav-login'));
    output=exactlyOnce(output,/<div class="tx-nav-mobile-links">/g,m=>m+anchor());
  }else{
    output=exactlyOnce(output,/<nav\b[^>]*class="links"[^>]*>[\s\S]*?<\/nav>/g,nav=>{
      const next=exactlyOnce(nav,/<button class="btn" data-cta="neutral">/g,m=>anchor()+m);
      return next.replace('<nav','<nav data-10x-login-nav="true"');
    });
  }
  return exactlyOnce(output,/<\/head>/g,m=>STYLE+m);
}
