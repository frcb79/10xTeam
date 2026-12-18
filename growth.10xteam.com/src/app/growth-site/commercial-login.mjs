// Isolated QA candidate: white-label customer login for the shared commercial navigation.
const DESTINATION = 'https://app.growth.10xteam.com.mx/';
const PAGES = new Set(['growth','precios','comparador','soluciones']);
const MARK = 'data-10x-customer-login';
const STYLE = '<style id="10x-customer-login-style">[data-10x-customer-login]{white-space:nowrap;text-decoration:none}[data-10x-customer-login]:focus-visible{outline:2px solid #BCAEFF;outline-offset:3px}</style>';
const LOGIN_ANCHOR = /<a\b[^>]*class="tx-nav-login"[^>]*>[^<]*<\/a>/g;
function exactlyOnce(html, regex, fn) {
  if ([...html.matchAll(regex)].length !== 1) throw new Error('commercial_login_anchor_changed');
  return html.replace(regex, fn);
}
export function addCommercialCustomerLogin(html,page,lang){
  if(!PAGES.has(page))return html;
  if(!['es','en'].includes(lang))throw new Error('invalid_locale');
  if(html.includes(MARK))return html;
  const text=lang==='en'?'Log in':'Iniciar sesión';
  const anchor=()=>'<a '+MARK+'="true" class="tx-nav-login" href="'+DESTINATION+'">'+text+'</a>';
  const output=exactlyOnce(html,/<header\b[^>]*id="commercial-nav"[^>]*>[\s\S]*?<\/header>/g,header=>{
    let next=exactlyOnce(
      header,
      /(<div class="tx-nav-actions">[\s\S]*?)<a\b[^>]*class="tx-nav-login"[^>]*>[^<]*<\/a>([\s\S]*?<a class="tx-nav-cta")/g,
      (_m,before,after)=>before+anchor()+after
    );
    next=exactlyOnce(
      next,
      /(<div class="tx-nav-mobile-links">[\s\S]*?)<a\b[^>]*class="tx-nav-login"[^>]*>[^<]*<\/a>([\s\S]*?<\/div>)/g,
      (_m,before,after)=>before+anchor()+after
    );
    if([...next.matchAll(LOGIN_ANCHOR)].length!==2)throw new Error('commercial_login_anchor_changed');
    return next;
  });
  return exactlyOnce(output,/<\/head>/g,m=>STYLE+m);
}
