import assert from 'node:assert/strict';
import { addCommercialCustomerLogin } from '../src/app/growth-site/commercial-login.mjs';

const DESTINATION = 'https://app.growth.10xteam.com.mx/';
const NAV_ROUTES = [
  ['/', 'growth', 'tx-nav'],
  ['/precios', 'precios', 'tx-nav top'],
  ['/comparador', 'comparador', 'tx-nav top'],
  ['/soluciones', 'soluciones', 'tx-nav d-nav'],
];

// Unit fail-closed invariants for addCommercialCustomerLogin on the shared commercial navigation.
{
  const sample = '<html><head></head><body><header id="commercial-nav" class="tx-nav"><div class="tx-nav-inner"><nav class="tx-nav-links"></nav><div class="tx-nav-actions"><span id="growth-language-switch"></span><a class="tx-nav-login" href="/wizard?lang=es">Acceder</a><a class="tx-nav-cta" href="#early-access">CTA</a><details class="tx-nav-mobile"><summary>☰</summary><div class="tx-nav-mobile-links"><a class="tx-nav-login" href="/wizard?lang=es">Acceder</a></div></details></div></div></header></body></html>';
  const once = addCommercialCustomerLogin(sample, 'growth', 'es');
  assert.equal(addCommercialCustomerLogin(once, 'growth', 'es'), once, 'idempotent login transform');
  assert.throws(() => addCommercialCustomerLogin(sample, 'growth', 'fr'), /invalid_locale/);
  assert.throws(() => addCommercialCustomerLogin('<html><head></head><body></body></html>', 'precios', 'es'), /commercial_login_anchor_changed/);
  assert.throws(() => addCommercialCustomerLogin(sample.replace('<div class="tx-nav-mobile-links"><a class="tx-nav-login" href="/wizard?lang=es">Acceder</a></div>', '<div class="tx-nav-mobile-links"></div>'), 'comparador', 'en'), /commercial_login_anchor_changed/);
  assert.equal(addCommercialCustomerLogin(sample, 'other', 'es'), sample, 'non-commercial page untouched');
  console.log('PASS addCommercialCustomerLogin unit invariants');
}

for (const [route, pageKey, expectedClass] of NAV_ROUTES) {
  for (const lang of ['es', 'en']) {
    const response = await fetch('http://127.0.0.1:3100' + route + '?lang=' + lang, {
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(response.status, 200, route + ' ' + lang);
    const html = await response.text();

    // Shared navigation chrome rendered cleanly across all four commercial routes.
    assert.ok(!html.includes('<!--commercial-navigation-->'), route + ' ' + lang + ' unresolved nav placeholder');
    const headers = [...html.matchAll(/<header\b[^>]*id="commercial-nav"[^>]*class="([^"]+)"[^>]*>([\s\S]*?)<\/header>/g)];
    assert.equal(headers.length, 1, route + ' ' + lang + ' header count');
    assert.equal(headers[0][1], expectedClass, route + ' ' + lang + ' header class');
    const headerHtml = headers[0][0];

    // Existing customer login points strictly to White Label in both desktop actions and mobile menu.
    const links = [...headerHtml.matchAll(/<a data-10x-customer-login="true" class="tx-nav-login" href="([^"]+)">([^<]*)<\/a>/g)];
    assert.equal(links.length, 2, route + ' ' + lang + ' login link count');
    const expectedLabel = lang === 'en' ? 'Log in' : 'Iniciar sesión';
    for (const link of links) {
      assert.equal(link[1], DESTINATION, route + ' ' + lang + ' login destination');
      assert.equal(link[2], expectedLabel, route + ' ' + lang + ' login label');
    }
    assert.ok(!headerHtml.includes('/wizard'), route + ' ' + lang + ' stale /wizard link in shared nav');

    // Verify one login link sits in desktop actions before CTA and one sits inside mobile menu.
    const actionsSection = headerHtml.match(/<div class="tx-nav-actions">([\s\S]*?)<details class="tx-nav-mobile">/);
    assert.ok(actionsSection, route + ' ' + lang + ' desktop actions');
    assert.equal([...actionsSection[1].matchAll(/data-10x-customer-login="true"/g)].length, 1, route + ' ' + lang + ' desktop login');
    assert.ok(actionsSection[1].includes('id="growth-language-switch"'), route + ' ' + lang + ' language switch');
    const expectedCta = lang === 'en' ? 'Join Early Access' : 'Únete al Early Access';
    assert.ok(actionsSection[1].includes('<a class="tx-nav-cta" href="#early-access">' + expectedCta + '</a>'), route + ' ' + lang + ' prospect CTA');

    const mobileSection = headerHtml.match(/<div class="tx-nav-mobile-links">([\s\S]*?)<\/div>/);
    assert.ok(mobileSection, route + ' ' + lang + ' mobile menu');
    assert.equal([...mobileSection[1].matchAll(/data-10x-customer-login="true"/g)].length, 1, route + ' ' + lang + ' mobile login');

    // Canonical 7 links preserved in both desktop and mobile navigation, including Comparador.
    const desktopNav = headerHtml.match(/<nav class="tx-nav-links"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(desktopNav, route + ' ' + lang + ' desktop nav');
    assert.equal([...desktopNav[1].matchAll(/<a\b[^>]*>/g)].length, 7, route + ' ' + lang + ' desktop 7 links');
    assert.equal([...mobileSection[1].matchAll(/<a\b[^>]*>/g)].length, 8, route + ' ' + lang + ' mobile 7 links + login');
    assert.ok(desktopNav[1].includes('/comparador?plan=compare&amp;lang=' + lang + '#matriz'), route + ' ' + lang + ' comparador link');

    // Language switcher preserves current route and active locale.
    assert.ok(html.includes('href="' + route + '?lang=' + lang + '" lang="' + lang + '" aria-current="true"'), route + ' ' + lang + ' active lang');
    assert.ok(html.includes('id="commercial-chrome-style"'), route + ' ' + lang + ' chrome style');
    assert.ok(html.includes('id="commercial-chrome-runtime"'), route + ' ' + lang + ' chrome runtime');
    assert.ok(html.includes('id="10x-customer-login-style"'), route + ' ' + lang + ' login style');
    assert.ok(html.includes('early-access-modal'), route + ' ' + lang + ' early access modal');

    if (pageKey === 'growth') {
      assert.ok(!html.includes('<template id="growth-cards-en">'), 'growth ' + lang + ' cards fragment resolved');
      assert.ok(
        html.includes(lang === 'en' ? 'Request Early Access — Growth' : 'Solicitar Early Access — Growth'),
        'growth ' + lang + ' bilingual plan cards'
      );
    }
    console.log('PASS rendered route ' + route + ' ' + lang);
  }
}

// Legacy example is a server-only template, not a public promise or customer report.
for (const route of ['/diagnostico-estrategico-10x-template.html', '/src/lib/diagnostics/templates/diagnostico-estrategico-10x-template.html']) {
  const response = await fetch('http://127.0.0.1:3100' + route, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 404, route);
  assert.ok(!(await response.text()).includes('Clínica Dental Sonrisa Plus'));
  console.log('PASS private template not publicly served ' + route);
}
