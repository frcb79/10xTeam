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

// Legacy example is a server-only template, not a public promise or customer report.
for(const route of ['/diagnostico-estrategico-10x-template.html','/src/lib/diagnostics/templates/diagnostico-estrategico-10x-template.html']){
 const response=await fetch('http://127.0.0.1:3100'+route,{redirect:'manual',signal:AbortSignal.timeout(15000)});
 assert.equal(response.status,404,route);
 assert.ok(!(await response.text()).includes('Clínica Dental Sonrisa Plus'));
 console.log('PASS private template not publicly served '+route);
}
