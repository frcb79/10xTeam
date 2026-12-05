import assert from 'node:assert/strict';
for(const [route,count] of [['/',2],['/precios',1],['/comparador',1]]){
 for(const lang of ['es','en']){
  const response=await fetch('http://127.0.0.1:3100'+route+'?lang='+lang,{redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.equal(response.status,200,route+' '+lang);
  const html=await response.text();
  const links=[...html.matchAll(/<a data-10x-customer-login="true"[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)];
  assert.equal(links.length,count,route+' '+lang);
  for(const link of links){assert.equal(link[1],'https://app.growth.10xteam.com.mx/');assert.equal(link[2],lang==='en'?'Log in':'Iniciar sesión');}
  assert.ok(html.includes('early-access-modal'));
  console.log('PASS rendered route '+route+' '+lang);
 }
}
