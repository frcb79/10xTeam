import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const DATA_DIR = path.join(ROOT, "data/pricing-v11");
const PUBLIC_DIR = path.join(ROOT, "public");

const catalog = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "catalog.json"), "utf8"));
const editorialCopy = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "editorial-copy.json"), "utf8"));

const esc = (s = "") =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Crisp custom inline SVGs (zero emojis, zero AI slop)
const ICONS = {
  check: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.2 8.4L6.4 11.6L13 4.6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  arrow: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 8H12.5M8.8 4.2L12.6 8L8.8 11.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  magnet: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 4V10A5 5 0 0 0 15 10V4M5 4H8V10A2 2 0 0 0 12 10V4H15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  crm: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 4V16M12.5 4V16" stroke="currentColor" stroke-width="1.5"/></svg>`,
  mail: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="4.5" width="15" height="11" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 6L10 10.8L16.5 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  spark: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2.5L11.8 7.8L17.2 9.5L11.8 11.3L10 16.8L8.2 11.3L2.8 9.5L8.2 7.8L10 2.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  edu: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M2.5 7.5L10 4L17.5 7.5L10 11L2.5 7.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M5.5 9V13.5C5.5 14.8 7.5 16 10 16C12.5 16 14.5 14.8 14.5 13.5V9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  chart: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 16.5H16.5M5.5 16.5V10.5M10 16.5V6.5M14.5 16.5V8.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  plug: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7.5 3.5V7M12.5 3.5V7M5.5 7H14.5V10A4.5 4.5 0 0 1 10 14.5A4.5 4.5 0 0 1 5.5 10V7ZM10 14.5V17.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  shield: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2.5L16 5V9.8C16 13.5 13.4 16.4 10 17.5C6.6 16.4 4 13.5 4 9.8V5L10 2.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.5 10.2L9.2 11.9L12.8 8.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  store: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 7.5L4.8 4H15.2L16.5 7.5M3.5 7.5H16.5M4.5 7.5V16H15.5V7.5M8.5 16V11.5H11.5V16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  layers: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3L17 6.8L10 10.6L3 6.8L10 3Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 10.5L10 14.3L17 10.5M3 14L10 17.5L17 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  calendar: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12.5" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M6.5 2.5V5.5M13.5 2.5V5.5M3 8.5H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  card: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="4.5" width="15" height="11" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M2.5 8.5H17.5M6 12.5H9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  plus: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 3.2V12.8M3.2 8H12.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
};

const LOGO_SVG = `
<svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
  <rect width="28" height="28" rx="8" fill="#F1EEFF"/>
  <rect x="0.75" y="0.75" width="26.5" height="26.5" rx="7.25" stroke="#D8CEFF" stroke-width="1.5"/>
  <path d="M7.5 18.5L12.5 9.5L16.5 16L20.5 9.5" stroke="#5238D6" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="20.5" cy="18.5" r="2.2" fill="#077A4E"/>
</svg>`;


function interpolateCounts(obj, totalCaps, totalInts) {
  const json = JSON.stringify(obj)
    .replaceAll("{{TOTAL_CAPABILITIES}}", String(totalCaps))
    .replaceAll("{{TOTAL_INTEGRATIONS}}", String(totalInts));
  return JSON.parse(json);
}

function getCopy(lang) {
  const totalCaps = catalog.capabilities.length;
  const totalInts = catalog.capabilities.filter((c) => c.integrations?.is_integration).length;
  const raw = editorialCopy[lang === "en" ? "en" : "es"];
  return interpolateCounts(raw, totalCaps, totalInts);
}

function renderPricingHtml(lang) {
  const c = getCopy(lang);
  return `<!DOCTYPE html>
<html lang="${c.lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(c.title)}</title>
  <meta name="description" content="${esc(c.metaDesc)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #FFFFFF;
      --bg-soft: #F5F7FA;
      --bg-violet: #F1EEFF;
      --bg-green: #EAF8F1;
      --border: #E2E7F0;
      --border-strong: #CBD3E1;
      --border-violet: #D4C8FF;
      --border-green: #B2E6CE;
      --ink: #0B0D12;
      --body: #363E4F;
      --muted: #525D73;
      --brand-violet: #7B5CFF;
      --violet-cta: #5238D6;
      --violet-hover: #4228C2;
      --brand-green: #3DDC97;
      --green-cta: #077A4E;
      --green-hover: #05613E;
      --amber-bg: #FEF6E6;
      --amber-border: #F5D491;
      --amber-ink: #825104;
      --font-display: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
      --font-body: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      --radius-sm: 10px;
      --radius-md: 16px;
      --radius-lg: 22px;
      --shadow-xs: 0 1px 2px rgba(11, 13, 18, 0.05);
      --shadow-sm: 0 6px 20px rgba(11, 13, 18, 0.06);
      --shadow-md: 0 14px 36px rgba(11, 13, 18, 0.08);
      --max-w: 1180px;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--body);
      font-family: var(--font-body);
      font-size: 15.5px;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
      overflow-x: hidden;
    }
    h1, h2, h3, h4 {
      margin: 0;
      color: var(--ink);
      font-family: var(--font-display);
      letter-spacing: -0.02em;
    }
    p { margin: 0; }
    a { color: var(--violet-cta); text-decoration: none; }
    a:hover { text-decoration: underline; }
    a:focus-visible, button:focus-visible, summary:focus-visible {
      outline: 2.5px solid var(--violet-cta);
      outline-offset: 2px;
    }
    .wrap { width: min(var(--max-w), calc(100% - 36px)); margin: 0 auto; }

    /* ===== TOP NAV (100% LIGHT) ===== */
    .topbar {
      position: sticky; top: 0; z-index: 60;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
    }
    .topbar-in {
      display: flex; align-items: center; justify-content: space-between;
      gap: 16px; min-height: 66px;
    }
    .brand {
      display: inline-flex; align-items: center; gap: 10px;
      color: var(--ink); font-family: var(--font-display);
      font-weight: 700; font-size: 17px; letter-spacing: -0.02em;
      text-decoration: none; flex-shrink: 0;
    }
    .brand:hover { text-decoration: none; }
    .brand-tag {
      font-family: var(--font-body); font-size: 11.5px; font-weight: 600;
      color: var(--violet-cta); background: var(--bg-violet);
      border: 1px solid var(--border-violet);
      padding: 2px 8px; border-radius: 999px;
    }
    .nav-links { display: flex; align-items: center; gap: 22px; }
    .nav-links a {
      color: var(--body); font-size: 14px; font-weight: 500;
      padding: 6px 2px; border-bottom: 2px solid transparent;
    }
    .nav-links a:hover, .nav-links a.is-active {
      color: var(--violet-cta); text-decoration: none; border-bottom-color: var(--violet-cta);
    }
    .nav-actions { display: flex; align-items: center; gap: 10px; }
    .lang-pill {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 38px; height: 36px; padding: 0 10px;
      border-radius: 9px; border: 1px solid var(--border-strong);
      background: var(--bg); color: var(--ink);
      font-size: 12.5px; font-weight: 700; text-decoration: none;
    }
    .lang-pill:hover { background: var(--bg-soft); text-decoration: none; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      min-height: 44px; padding: 10px 18px; border-radius: 11px;
      font-family: var(--font-body); font-size: 14.5px; font-weight: 600;
      border: 1px solid transparent; cursor: pointer; text-decoration: none;
      transition: background 0.16s ease, border-color 0.16s ease, transform 0.12s ease;
      white-space: nowrap;
    }
    .btn:hover { text-decoration: none; transform: translateY(-1px); }
    .btn-sm { min-height: 38px; padding: 8px 15px; font-size: 13.5px; }
    .btn-violet { background: var(--violet-cta); color: #FFFFFF; }
    .btn-violet:hover { background: var(--violet-hover); color: #FFFFFF; }
    .btn-green { background: var(--green-cta); color: #FFFFFF; }
    .btn-green:hover { background: var(--green-hover); color: #FFFFFF; }
    .btn-outline { background: var(--bg); color: var(--ink); border-color: var(--border-strong); }
    .btn-outline:hover { background: var(--bg-soft); border-color: var(--violet-cta); color: var(--violet-cta); }
    .btn-soft-violet { background: var(--bg-violet); color: var(--violet-cta); border-color: var(--border-violet); }
    .btn-soft-violet:hover { background: #E7E0FF; color: var(--violet-hover); }
    .btn-soft-green { background: var(--bg-green); color: var(--green-cta); border-color: var(--border-green); }
    .btn-soft-green:hover { background: #D7F2E4; color: var(--green-hover); }

    /* ===== A. HERO + BALANCED PLAN CARDS ===== */
    .hero {
      padding: 52px 0 46px;
      background: linear-gradient(180deg, #F8F7FF 0%, #FFFFFF 46%, #FFFFFF 100%);
      border-bottom: 1px solid var(--border);
    }
    .hero-head { text-align: center; max-width: 760px; margin: 0 auto 24px; }
    .hero-head h1 {
      font-size: clamp(32px, 5vw, 50px);
      line-height: 1.08;
      margin-bottom: 14px;
    }
    .hero-sub {
      font-size: clamp(16px, 2vw, 19px);
      color: var(--body);
      max-width: 620px;
      margin: 0 auto;
    }
    .launch-strip {
      max-width: 820px;
      margin: 22px auto 32px;
      background: var(--bg);
      border: 1px solid var(--border-violet);
      border-radius: 14px;
      padding: 12px 18px;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 12px 18px;
      box-shadow: var(--shadow-xs);
    }
    .launch-lead {
      display: inline-flex; align-items: center; gap: 9px;
      color: var(--ink); font-size: 13.5px; font-weight: 600;
    }
    .launch-dot {
      width: 9px; height: 9px; border-radius: 999px;
      background: var(--violet-cta); flex-shrink: 0;
    }
    .counter-box {
      display: flex; align-items: center; gap: 10px;
      font-size: 13px; color: var(--muted);
    }
    .counter-pill {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 4px 10px; border-radius: 999px;
      background: var(--bg-green); border: 1px solid var(--border-green);
      color: var(--green-cta); font-weight: 600; font-size: 12.5px;
    }
    .counter-bar { width: 64px; height: 6px; border-radius: 99px; background: #D7E8DF; overflow: hidden; }
    .counter-fill { height: 100%; width: 0%; background: var(--green-cta); transition: width 0.35s ease; }
    #tx-fomo-count { visibility: visible; }
    .tx-fomo-suffix { font-weight: 500; }

    /* Plan Grid — Equal Visual Authority */
    .plans-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 24px;
      align-items: stretch;
    }
    .plan-card {
      background: var(--bg);
      border-radius: var(--radius-lg);
      display: flex; flex-direction: column;
      overflow: hidden;
      box-shadow: var(--shadow-sm);
    }
    .plan-card.is-growth { border: 2px solid var(--border-violet); }
    .plan-card.is-scale { border: 2px solid var(--border-green); }
    .plan-head {
      padding: 24px 26px 22px;
      border-bottom: 1px solid var(--border);
    }
    .is-growth .plan-head { background: var(--bg-violet); border-bottom-color: var(--border-violet); }
    .is-scale .plan-head { background: var(--bg-green); border-bottom-color: var(--border-green); }
    .plan-badge {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 12.5px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase;
      margin-bottom: 8px;
    }
    .is-growth .plan-badge { color: var(--violet-cta); }
    .is-scale .plan-badge { color: var(--green-cta); }
    .plan-tagline {
      font-size: clamp(20px, 2.3vw, 24px);
      line-height: 1.2;
      margin-bottom: 16px;
    }
    .plan-price-row {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 14px;
    }
    .plan-price-wrap { display: flex; align-items: baseline; gap: 7px; }
    .plan-price {
      font-family: var(--font-display);
      font-size: clamp(34px, 3.6vw, 42px);
      font-weight: 700; color: var(--ink); line-height: 1;
    }
    .plan-unit { font-size: 14px; font-weight: 600; color: var(--muted); }
    .plan-regular { margin-top: 10px; font-size: 12.5px; color: var(--muted); }
    .plan-body {
      padding: 22px 26px 24px;
      display: flex; flex-direction: column; flex: 1;
      gap: 16px;
    }
    .plan-desc { font-size: 14.5px; color: var(--body); }
    .plan-list {
      list-style: none; margin: 0; padding: 0;
      display: flex; flex-direction: column; gap: 10px;
    }
    .plan-list li {
      display: flex; align-items: flex-start; gap: 10px;
      font-size: 14px; line-height: 1.48; color: var(--ink);
    }
    .plan-list .ico {
      flex-shrink: 0; margin-top: 2px;
      width: 20px; height: 20px; border-radius: 6px;
      display: grid; place-items: center;
    }
    .is-growth .plan-list .ico { background: var(--bg-violet); color: var(--violet-cta); }
    .is-scale .plan-list .ico { background: var(--bg-green); color: var(--green-cta); }
    .plan-foot {
      margin-top: auto; padding-top: 14px; border-top: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
    }
    .plan-foot a {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 13.5px; font-weight: 600;
    }
    .is-scale .plan-foot a { color: var(--green-cta); }

    /* Under-cards common terms & secondary pathways */
    .common-bar {
      margin-top: 26px;
      background: var(--bg-soft);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 20px 24px;
    }
    .common-top {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 16px; padding-bottom: 16px; border-bottom: 1px solid var(--border);
    }
    .common-list {
      list-style: none; margin: 14px 0 0; padding: 0;
      display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
      gap: 8px 18px;
    }
    .common-list li {
      display: flex; align-items: flex-start; gap: 7px;
      font-size: 13px; color: var(--body);
    }
    .common-list li svg { color: var(--green-cta); flex-shrink: 0; margin-top: 2px; }
    .common-secondary {
      margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--border);
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 12px 24px; font-size: 13.5px; color: var(--muted);
    }
    .common-secondary a { font-weight: 600; margin-left: 6px; }

    /* ===== SHARED SECTION CHROME ===== */
    .sec { padding: 68px 0; border-bottom: 1px solid var(--border); }
    .sec-soft { background: var(--bg-soft); }
    .sec-head { max-width: 740px; margin-bottom: 34px; }
    .eyebrow {
      display: inline-block;
      font-size: 12.5px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase;
      color: var(--violet-cta); margin-bottom: 8px;
    }
    .eyebrow-green { color: var(--green-cta); }
    .sec-head h2 { font-size: clamp(26px, 3.4vw, 38px); line-height: 1.14; margin-bottom: 10px; }
    .sec-head p { font-size: 16px; color: var(--body); }

    /* ===== B. PLATFORM SYSTEM (RESCUED SECTION 02 RAIL + PANEL, 100% LIGHT) ===== */
    .rail-layout {
      display: grid;
      grid-template-columns: 270px minmax(0, 1fr);
      gap: 24px;
      align-items: start;
    }
    .rail-layout > * { min-width: 0; }
    .rail-nav {
      display: flex; flex-direction: column; gap: 8px;
      position: sticky; top: 86px;
      max-width: 100%;
    }
    .rail-btn {
      display: flex; align-items: center; gap: 11px;
      width: 100%; text-align: left;
      padding: 13px 15px; border-radius: 12px;
      background: var(--bg); border: 1.5px solid var(--border);
      color: var(--body); font-family: var(--font-body);
      font-size: 14.5px; font-weight: 600; cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .rail-btn:hover { background: var(--bg-soft); color: var(--ink); border-color: var(--border-strong); }
    .rail-btn[aria-selected="true"] {
      background: var(--bg-violet);
      border-color: var(--violet-cta);
      color: var(--violet-cta);
      box-shadow: var(--shadow-xs);
    }
    .rail-ico {
      width: 32px; height: 32px; border-radius: 9px;
      display: grid; place-items: center; flex-shrink: 0;
      background: var(--bg-soft); color: var(--muted);
    }
    .rail-btn[aria-selected="true"] .rail-ico {
      background: var(--violet-cta); color: #FFFFFF;
    }
    .rail-panel {
      background: var(--bg);
      border: 1.5px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 28px 30px;
      box-shadow: var(--shadow-xs);
    }
    .rail-panel[hidden] { display: none; }
    .panel-title { font-size: clamp(21px, 2.5vw, 26px); line-height: 1.22; margin-bottom: 8px; }
    .panel-desc { font-size: 15px; color: var(--body); margin-bottom: 20px; }
    .panel-feats {
      list-style: none; margin: 0 0 22px; padding: 0;
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px 18px;
    }
    .panel-feats li {
      display: flex; align-items: flex-start; gap: 9px;
      font-size: 14px; color: var(--ink); line-height: 1.45;
    }
    .panel-feats li svg { color: var(--violet-cta); flex-shrink: 0; margin-top: 3px; }
    .panel-flow {
      background: var(--bg-soft); border: 1px solid var(--border);
      border-radius: 14px; padding: 16px 18px; margin-bottom: 20px;
    }
    .mini-label {
      font-size: 12px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.05em; color: var(--muted); margin-bottom: 10px;
    }
    .flow-steps {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .flow-step {
      background: var(--bg); border: 1px solid var(--border);
      border-radius: 10px; padding: 11px 12px;
      font-size: 13px; font-weight: 600; color: var(--ink);
      display: flex; align-items: center; gap: 8px;
    }
    .flow-n {
      width: 22px; height: 22px; border-radius: 999px; flex-shrink: 0;
      background: var(--bg-violet); color: var(--violet-cta);
      display: grid; place-items: center; font-size: 11.5px; font-weight: 700;
    }
    .panel-meta-grid {
      display: grid; grid-template-columns: 1.15fr 1fr;
      gap: 16px; margin-bottom: 20px;
    }
    .meta-box {
      background: var(--bg); border: 1px solid var(--border);
      border-radius: 12px; padding: 14px 16px;
    }
    .meta-box ul { margin: 0; padding-left: 17px; font-size: 13.5px; color: var(--body); }
    .meta-box li + li { margin-top: 5px; }
    .metric-chips { display: flex; flex-wrap: wrap; gap: 7px; }
    .metric-chip {
      display: inline-flex; padding: 5px 10px; border-radius: 8px;
      background: var(--bg-green); border: 1px solid var(--border-green);
      color: var(--green-cta); font-size: 12.5px; font-weight: 600;
    }
    .panel-foot {
      display: flex; align-items: center; justify-content: flex-end;
      padding-top: 14px; border-top: 1px solid var(--border);
    }

    /* ===== C. EXPANSION BLOCK (100% LIGHT) ===== */
    .exp-grid {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 20px;
    }
    .exp-card {
      background: var(--bg); border: 1.5px solid var(--border);
      border-radius: var(--radius-lg); padding: 24px;
      display: flex; flex-direction: column; gap: 14px;
      box-shadow: var(--shadow-xs);
    }
    .exp-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .exp-ico {
      width: 40px; height: 40px; border-radius: 11px;
      display: grid; place-items: center;
      background: var(--bg-violet); color: var(--violet-cta);
    }
    .exp-card:nth-child(2) .exp-ico { background: var(--bg-green); color: var(--green-cta); }
    .exp-card:nth-child(3) .exp-ico { background: #EEF2FF; color: #3730A3; }
    .status-pill {
      display: inline-flex; align-items: center;
      padding: 4px 10px; border-radius: 999px;
      font-size: 11.5px; font-weight: 700;
      background: var(--amber-bg); border: 1px solid var(--amber-border);
      color: var(--amber-ink);
    }
    .exp-card h3 { font-size: 21px; line-height: 1.2; }
    .exp-problem { font-size: 14px; color: var(--body); }
    .exp-points {
      list-style: none; margin: 0; padding: 0;
      display: flex; flex-direction: column; gap: 8px;
    }
    .exp-points li {
      display: flex; align-items: flex-start; gap: 8px;
      font-size: 13.5px; color: var(--ink);
    }
    .exp-points li svg { color: var(--green-cta); flex-shrink: 0; margin-top: 2px; }
    .exp-mini-flow {
      background: var(--bg-soft); border: 1px solid var(--border);
      border-radius: 11px; padding: 11px 12px;
      display: flex; flex-direction: column; gap: 6px;
    }
    .exp-mini-step {
      font-size: 12.5px; font-weight: 600; color: var(--ink);
      display: flex; align-items: center; gap: 8px;
    }
    .exp-mini-step span {
      width: 19px; height: 19px; border-radius: 99px;
      background: var(--bg); border: 1px solid var(--border-strong);
      color: var(--violet-cta); font-size: 11px; font-weight: 700;
      display: grid; place-items: center; flex-shrink: 0;
    }
    .exp-note { font-size: 12px; color: var(--muted); line-height: 1.5; margin-top: auto; }

    /* ===== D. INTEGRATIONS COMPATIBILITY SECTION ===== */
    .int-grid {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px; margin-bottom: 24px;
    }
    .int-card {
      background: var(--bg); border: 1.5px solid var(--border);
      border-radius: var(--radius-md); padding: 18px 20px;
      display: flex; flex-direction: column; gap: 11px;
    }
    .int-head { display: flex; align-items: center; gap: 10px; }
    .int-head .ico {
      width: 34px; height: 34px; border-radius: 9px;
      background: var(--bg-violet); color: var(--violet-cta);
      display: grid; place-items: center; flex-shrink: 0;
    }
    .int-head h3 { font-size: 16px; }
    .tool-tags { display: flex; flex-wrap: wrap; gap: 6px; }
    .tool-tag {
      display: inline-flex; padding: 4px 9px; border-radius: 8px;
      background: var(--bg-soft); border: 1px solid var(--border);
      color: var(--ink); font-size: 12.5px; font-weight: 600;
    }
    .int-note { font-size: 12.5px; color: var(--muted); }
    .int-examples {
      background: var(--bg-soft); border: 1px solid var(--border);
      border-radius: var(--radius-md); padding: 20px 22px; margin-bottom: 16px;
    }
    .int-ex-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px; margin-top: 12px;
    }
    .int-ex {
      background: var(--bg); border: 1px solid var(--border);
      border-radius: 11px; padding: 12px 14px;
      font-size: 13.5px; color: var(--body);
    }
    .int-ex strong { display: block; color: var(--ink); margin-bottom: 3px; font-size: 13.5px; }
    .int-foot {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 14px; padding-top: 6px;
    }
    .disclaimer-text { font-size: 12.5px; color: var(--muted); max-width: 780px; line-height: 1.55; }

    /* ===== E. BRANDED EMAIL & USAGE ===== */
    .split-2 {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 24px; align-items: stretch;
    }
    .info-card {
      background: var(--bg); border: 1.5px solid var(--border);
      border-radius: var(--radius-lg); padding: 26px 28px;
      display: flex; flex-direction: column; gap: 14px;
    }
    .info-card h3 { font-size: 22px; }
    .tier-stack { display: flex; flex-direction: column; gap: 11px; }
    .tier-box {
      background: var(--bg-soft); border: 1px solid var(--border);
      border-radius: 12px; padding: 14px 16px;
    }
    .tier-box strong { display: block; color: var(--ink); font-size: 14px; margin-bottom: 4px; }
    .tier-box p { font-size: 13.5px; color: var(--body); }
    .callout-light {
      margin-top: auto;
      background: var(--bg-violet); border: 1px solid var(--border-violet);
      border-radius: 12px; padding: 13px 15px;
      font-size: 12.5px; color: var(--ink); line-height: 1.55;
    }

    /* ===== F. VERTICALS & SEPARATE EXTERNAL SERVICES ===== */
    .vert-grid {
      display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 14px; margin: 18px 0 12px;
    }
    .vert-card {
      background: var(--bg); border: 1.5px solid var(--border);
      border-radius: 14px; padding: 16px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .vert-card h4 { font-size: 15.5px; }
    .vert-card p { font-size: 13px; color: var(--body); line-height: 1.48; }
    .vert-tag {
      align-self: flex-start; font-size: 11px; font-weight: 700;
      padding: 3px 8px; border-radius: 999px;
      background: var(--bg-violet); color: var(--violet-cta);
      border: 1px solid var(--border-violet);
    }
    .vert-tag.is-beta { background: #FBF0FF; color: #7E22CE; border-color: #E9D5FF; }
    .premium-box {
      margin-top: 24px;
      background: var(--bg); border: 1.5px dashed var(--border-strong);
      border-radius: var(--radius-md); padding: 22px 24px;
    }
    .premium-pills { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .premium-pill {
      padding: 6px 12px; border-radius: 9px;
      background: var(--bg-soft); border: 1px solid var(--border);
      font-size: 13px; font-weight: 600; color: var(--ink);
    }
    .multi-strip {
      margin-top: 18px;
      background: var(--bg-green); border: 1.5px solid var(--border-green);
      border-radius: var(--radius-md); padding: 20px 24px;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 16px;
    }
    .multi-strip h4 { font-size: 18px; margin-bottom: 4px; }
    .multi-strip p { font-size: 14px; color: var(--body); max-width: 680px; }

    /* ===== G. SCENARIOS ===== */
    .scen-grid {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 18px;
    }
    .scen-card {
      background: var(--bg); border: 1.5px solid var(--border);
      border-radius: var(--radius-md); padding: 20px 22px;
      display: flex; flex-direction: column; gap: 10px;
    }
    .scen-card.is-scale { border-color: var(--border-green); }
    .scen-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .scen-plan {
      font-size: 11.5px; font-weight: 700; padding: 4px 9px; border-radius: 999px;
      background: var(--bg-violet); color: var(--violet-cta); border: 1px solid var(--border-violet);
    }
    .scen-card.is-scale .scen-plan { background: var(--bg-green); color: var(--green-cta); border-color: var(--border-green); }
    .scen-price { font-family: var(--font-display); font-size: 18px; font-weight: 700; color: var(--ink); }
    .scen-card h3 { font-size: 17.5px; line-height: 1.25; }
    .scen-needs { font-size: 13.5px; color: var(--body); }
    .scen-setup { font-size: 12.5px; color: var(--muted); padding-top: 8px; border-top: 1px solid var(--border); margin-top: auto; }
    .scen-econ {
      background: var(--bg-green); border: 1px solid var(--border-green);
      border-radius: 10px; padding: 10px 12px;
      font-size: 12.5px; color: var(--green-cta); font-weight: 500;
    }
    .calc-link-bar {
      margin-top: 22px;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 12px; padding: 16px 20px; border-radius: 14px;
      background: var(--bg-soft); border: 1px solid var(--border);
      font-size: 14px; color: var(--ink); font-weight: 500;
    }

    /* ===== H. FAQ + NEUTRAL CLOSING BAND (100% LIGHT) ===== */
    .faq-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    .faq-item {
      background: var(--bg); border: 1.5px solid var(--border);
      border-radius: 14px; padding: 0; overflow: hidden;
    }
    .faq-item summary {
      list-style: none; cursor: pointer;
      padding: 16px 18px; font-weight: 600; font-size: 14.5px; color: var(--ink);
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
    }
    .faq-item summary::-webkit-details-marker { display: none; }
    .faq-item[open] summary { border-bottom: 1px solid var(--border); background: var(--bg-soft); }
    .faq-item p { padding: 14px 18px 16px; font-size: 13.8px; color: var(--body); line-height: 1.6; }

    .closing-sec { padding: 64px 0 72px; background: var(--bg); }
    .closing-card {
      background: linear-gradient(135deg, #F1EEFF 0%, #FFFFFF 52%, #EAF8F1 100%);
      border: 1.5px solid var(--border-violet);
      border-radius: 26px;
      padding: 44px 36px;
      text-align: center;
      box-shadow: var(--shadow-sm);
    }
    .closing-card h2 { font-size: clamp(28px, 3.8vw, 40px); margin-bottom: 12px; }
    .closing-card p { font-size: 16px; color: var(--body); max-width: 640px; margin: 0 auto 26px; }
    .closing-ctas {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: center;
      gap: 12px; margin-bottom: 16px;
    }
    .closing-sub-links {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: center;
      gap: 18px; font-size: 14px; font-weight: 600;
    }

    /* Dormant video slots (hidden when empty — zero fake play buttons) */
    [data-video-slot][hidden] { display: none !important; }

    /* ===== FOOTER (100% LIGHT) ===== */
    .footer {
      border-top: 1px solid var(--border);
      background: var(--bg-soft);
      padding: 28px 0 36px;
      font-size: 13px; color: var(--muted);
    }
    .footer-in {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 14px 24px;
    }
    .footer-links { display: flex; flex-wrap: wrap; gap: 16px; }
    .footer-links a { color: var(--body); font-weight: 500; }

    /* ===== RESPONSIVE ===== */
    @media (max-width: 1024px) {
      .rail-layout { grid-template-columns: 1fr; }
      .rail-nav { position: static; flex-direction: row; overflow-x: auto; padding-bottom: 4px; }
      .rail-btn { width: auto; flex-shrink: 0; white-space: nowrap; }
      .exp-grid, .int-grid, .scen-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .vert-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 820px) {
      .nav-links { display: none; }
      .plans-grid, .split-2, .faq-grid, .panel-feats, .panel-meta-grid, .flow-steps, .int-ex-grid {
        grid-template-columns: 1fr;
      }
      .exp-grid, .int-grid, .scen-grid, .vert-grid { grid-template-columns: 1fr; }
      .hero { padding: 34px 0 36px; }
      .sec { padding: 48px 0; }
      .plan-head, .plan-body { padding: 20px 18px; }
      .rail-panel, .info-card, .closing-card { padding: 22px 18px; }
      .plan-price-row { flex-direction: column; align-items: stretch; }
      .plan-price-row .btn { width: 100%; }
    }
    @media (max-width: 520px) {
      .wrap { width: min(var(--max-w), calc(100% - 24px)); }
      .brand-tag { display: none; }
      .topbar-in { gap: 10px; }
      .btn { white-space: normal; text-align: center; }
      .nav-actions .btn { white-space: nowrap; padding: 7px 12px; font-size: 13px; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="wrap topbar-in">
      <a class="brand" href="${esc(c.nav.homeUrl)}">
        ${LOGO_SVG}
        <span>10xteam</span>
        <span class="brand-tag">Growth OS</span>
      </a>
      <nav class="nav-links" aria-label="Navegación principal">
        <a href="${esc(c.nav.homeUrl)}">${esc(c.nav.home)}</a>
        <a href="#planes" class="is-active">${esc(c.nav.plans)}</a>
        <a href="${esc(c.nav.compUrl)}">${esc(c.nav.compare)}</a>
        <a href="#integraciones">${esc(c.nav.integrations)}</a>
        <a href="#faq">${esc(c.nav.faq)}</a>
      </nav>
      <div class="nav-actions">
        <a class="lang-pill" href="${esc(c.nav.switchUrl)}">${esc(c.nav.switchLabel)}</a>
        <a class="btn btn-sm btn-violet" href="#early-access" data-pick-source="pricing_nav_neutral">${esc(c.nav.cta)}</a>
      </div>
    </div>
  </header>

  <main>
    <!-- A. HERO & BALANCED PLAN CARDS -->
    <section class="hero" id="planes">
      <div class="wrap">
        <div class="hero-head">
          <h1>${esc(c.hero.h1)}</h1>
          <p class="hero-sub">${esc(c.hero.sub)}</p>
        </div>

        <div class="launch-strip" role="region" aria-label="${esc(c.hero.counterLabel)}">
          <div class="launch-lead">
            <span class="launch-dot" aria-hidden="true"></span>
            <span>${esc(c.hero.launchLead)}</span>
          </div>
          <div class="counter-box">
            <span class="counter-pill">
              <span id="tx-fomo-count">1,000 <span class="tx-fomo-suffix">${c.lang === "en" ? "launch spots available" : "lugares disponibles · etapa abierta"}</span></span>
            </span>
            <div class="counter-bar" aria-hidden="true"><div class="counter-fill" id="tx-fomo-fill"></div></div>
          </div>
        </div>

        <div class="plans-grid">
          <!-- GROWTH CARD -->
          <article class="plan-card is-growth">
            <div class="plan-head">
              <div class="plan-badge">${esc(c.plans.growth.badge)}</div>
              <h2 class="plan-tagline">${esc(c.plans.growth.tagline)}</h2>
              <div class="plan-price-row">
                <div class="plan-price-wrap">
                  <span class="plan-price">${esc(c.plans.growth.price)}</span>
                  <span class="plan-unit">${esc(c.plans.growth.unit)}</span>
                </div>
                <a class="btn btn-violet" href="#early-access" data-pick-plan="growth" data-pick-source="pricing_card_growth">
                  ${esc(c.plans.growth.cta)} ${ICONS.arrow}
                </a>
              </div>
              <p class="plan-regular">${esc(c.plans.growth.regular)}</p>
            </div>
            <div class="plan-body">
              <p class="plan-desc">${esc(c.plans.growth.desc)}</p>
              <ul class="plan-list">
                ${c.plans.growth.bullets.map((b) => `<li><span class="ico">${ICONS.check}</span><span>${esc(b)}</span></li>`).join("")}
              </ul>
              <div class="plan-foot">
                <a href="${esc(c.plans.growth.compHref)}">${esc(c.plans.growth.compLabel)} ${ICONS.arrow}</a>
              </div>
            </div>
          </article>

          <!-- SCALE CARD -->
          <article class="plan-card is-scale">
            <div class="plan-head">
              <div class="plan-badge">${esc(c.plans.scale.badge)}</div>
              <h2 class="plan-tagline">${esc(c.plans.scale.tagline)}</h2>
              <div class="plan-price-row">
                <div class="plan-price-wrap">
                  <span class="plan-price">${esc(c.plans.scale.price)}</span>
                  <span class="plan-unit">${esc(c.plans.scale.unit)}</span>
                </div>
                <a class="btn btn-green" href="#early-access" data-pick-plan="scale" data-pick-source="pricing_card_scale">
                  ${esc(c.plans.scale.cta)} ${ICONS.arrow}
                </a>
              </div>
              <p class="plan-regular">${esc(c.plans.scale.regular)}</p>
            </div>
            <div class="plan-body">
              <p class="plan-desc">${esc(c.plans.scale.desc)}</p>
              <ul class="plan-list">
                ${c.plans.scale.bullets.map((b) => `<li><span class="ico">${ICONS.check}</span><span>${esc(b)}</span></li>`).join("")}
              </ul>
              <div class="plan-foot">
                <a href="${esc(c.plans.scale.compHref)}">${esc(c.plans.scale.compLabel)} ${ICONS.arrow}</a>
              </div>
            </div>
          </article>
        </div>

        <div class="common-bar">
          <div class="common-top">
            <div>
              <strong style="color:var(--ink);font-size:15px;">${esc(c.plans.commonTitle)}</strong>
              <p style="font-size:12.5px;color:var(--muted);margin-top:2px;">${esc(c.plans.compareAllMeta)}</p>
            </div>
            <a class="btn btn-outline" href="${esc(c.nav.compUrl)}">
              ${esc(c.plans.compareAllBtn)} ${ICONS.arrow}
            </a>
          </div>
          <ul class="common-list">
            ${c.plans.commonItems.map((it) => `<li>${ICONS.check}<span>${esc(it)}</span></li>`).join("")}
          </ul>
          <div class="common-secondary">
            <div>${esc(c.plans.soloText)} <a href="${esc(c.plans.soloUrl)}">${esc(c.plans.soloLink)} →</a></div>
            <div>${esc(c.plans.multiText)} <a href="#early-access" data-pick-plan="multi" data-pick-source="pricing_common_multi">${esc(c.plans.multiLink)} →</a></div>
          </div>
        </div>
      </div>
    </section>

    <!-- B. WHAT YOUR SUBSCRIPTION INCLUDES (RESCUED SECTION 02 RAIL + PANEL) -->
    <section class="sec" id="plataforma">
      <div class="wrap">
        <div class="sec-head">
          <span class="eyebrow">${esc(c.platform.eyebrow)}</span>
          <h2>${esc(c.platform.title)}</h2>
          <p>${esc(c.platform.sub)}</p>
        </div>

        <div class="rail-layout">
          <div class="rail-nav" role="tablist" aria-label="${esc(c.platform.eyebrow)}">
            ${c.platform.tabs.map((t, i) => `
              <button type="button" class="rail-btn" role="tab" id="tab-${t.id}" aria-controls="panel-${t.id}" aria-selected="${i === 0 ? "true" : "false"}" data-tab-target="${t.id}">
                <span class="rail-ico">${ICONS[t.icon]}</span>
                <span>${esc(t.label)}</span>
              </button>`).join("")}
          </div>

          <div>
            ${c.platform.tabs.map((t, i) => `
              <div class="rail-panel" role="tabpanel" id="panel-${t.id}" aria-labelledby="tab-${t.id}" ${i === 0 ? "" : "hidden"}>
                <h3 class="panel-title">${esc(t.headline)}</h3>
                <p class="panel-desc">${esc(t.desc)}</p>
                <ul class="panel-feats">
                  ${t.features.map((f) => `<li>${ICONS.check}<span>${esc(f)}</span></li>`).join("")}
                </ul>
                <div class="panel-flow">
                  <div class="mini-label">${esc(c.platform.flowLabel)}</div>
                  <div class="flow-steps">
                    ${t.flow.map((st, idx) => `<div class="flow-step"><span class="flow-n">${idx + 1}</span><span>${esc(st)}</span></div>`).join("")}
                  </div>
                </div>
                <div class="panel-meta-grid">
                  <div class="meta-box">
                    <div class="mini-label">${esc(c.platform.benefitsLabel)}</div>
                    <ul>${t.benefits.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
                  </div>
                  <div class="meta-box">
                    <div class="mini-label">${esc(c.platform.metricsLabel)}</div>
                    <div class="metric-chips">${t.metrics.map((m) => `<span class="metric-chip">${esc(m)}</span>`).join("")}</div>
                  </div>
                </div>
                <div data-video-slot="platform-${t.id}" hidden></div>
                <div class="panel-foot">
                  <a class="btn btn-sm btn-soft-violet" href="${esc(t.compHref)}">${esc(c.platform.deepLinkLabel)} ${ICONS.arrow}</a>
                </div>
              </div>`).join("")}
          </div>
        </div>
      </div>
    </section>

    <!-- C. EXPANSION BLOCK (UNIFIED, 100% LIGHT) -->
    <section class="sec sec-soft" id="expansion">
      <div class="wrap">
        <div class="sec-head">
          <span class="eyebrow eyebrow-green">${esc(c.expansion.eyebrow)}</span>
          <h2>${esc(c.expansion.title)}</h2>
          <p>${esc(c.expansion.sub)}</p>
        </div>

        <div class="exp-grid">
          ${c.expansion.cards.map((card) => `
            <article class="exp-card">
              <div class="exp-top">
                <div class="exp-ico">${ICONS[card.icon]}</div>
                <span class="status-pill">${esc(card.statusPill)}</span>
              </div>
              <div>
                <div style="font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px;">${esc(card.tag)}</div>
                <h3>${esc(card.name)}</h3>
              </div>
              <p class="exp-problem">${esc(card.problem)}</p>
              <ul class="exp-points">
                ${card.points.map((p) => `<li>${ICONS.check}<span>${esc(p)}</span></li>`).join("")}
              </ul>
              <div class="exp-mini-flow">
                ${card.flow.map((st, idx) => `<div class="exp-mini-step"><span>${idx + 1}</span>${esc(st)}</div>`).join("")}
              </div>
              <p class="exp-note">${esc(card.note)}</p>
              <div>
                <a style="font-size:13.5px;font-weight:600;display:inline-flex;align-items:center;gap:5px;" href="${esc(card.compHref)}">
                  ${c.lang === "en" ? "View module details" : "Ver detalle en el comparador"} ${ICONS.arrow}
                </a>
              </div>
            </article>`).join("")}
        </div>
      </div>
    </section>

    <!-- D. NEW: EXTERNAL INTEGRATIONS COMPATIBILITY -->
    <section class="sec" id="integraciones">
      <div class="wrap">
        <div class="sec-head">
          <span class="eyebrow">${esc(c.integrations.eyebrow)}</span>
          <h2>${esc(c.integrations.title)}</h2>
          <p>${esc(c.integrations.sub)}</p>
        </div>

        <div class="int-grid">
          ${c.integrations.groups.map((g) => `
            <article class="int-card">
              <div class="int-head">
                <span class="ico">${ICONS[g.icon]}</span>
                <h3>${esc(g.name)}</h3>
              </div>
              <div class="tool-tags">
                ${g.tools.map((t) => `<span class="tool-tag">${esc(t)}</span>`).join("")}
              </div>
              <p class="int-note">${esc(g.note)}</p>
            </article>`).join("")}
        </div>

        <div class="int-examples">
          <div class="mini-label">${esc(c.integrations.examplesTitle)}</div>
          <div class="int-ex-grid">
            ${c.integrations.examples.map((ex) => `
              <div class="int-ex">
                <strong>${esc(ex.trigger)} →</strong>
                <span>${esc(ex.result)}</span>
              </div>`).join("")}
          </div>
        </div>

        <div class="int-foot">
          <p class="disclaimer-text">${esc(c.integrations.disclaimer)}</p>
          <a class="btn btn-soft-violet" href="${esc(c.integrations.ctaHref)}">${esc(c.integrations.cta)} ${ICONS.arrow}</a>
        </div>
      </div>
    </section>

    <!-- E. BRANDED EMAIL & TRANSPARENT AI / USAGE -->
    <section class="sec sec-soft" id="correo-consumos">
      <div class="wrap">
        <div class="sec-head">
          <span class="eyebrow">${esc(c.brandEmail.eyebrow)}</span>
          <h2>${esc(c.brandEmail.title)}</h2>
        </div>

        <div class="split-2">
          <article class="info-card">
            <div style="display:flex;align-items:center;gap:10px;color:var(--violet-cta);">
              ${ICONS.shield}
              <h3>${esc(c.brandEmail.emailCard.title)}</h3>
            </div>
            <p style="font-size:14.5px;color:var(--body);">${esc(c.brandEmail.emailCard.lead)}</p>
            <ul class="plan-list">
              ${c.brandEmail.emailCard.items.map((it) => `<li><span class="ico" style="background:var(--bg-violet);color:var(--violet-cta);">${ICONS.check}</span><span>${esc(it)}</span></li>`).join("")}
            </ul>
            <div class="callout-light">${esc(c.brandEmail.emailCard.note)}</div>
          </article>

          <article class="info-card">
            <div style="display:flex;align-items:center;gap:10px;color:var(--green-cta);">
              ${ICONS.spark}
              <h3>${esc(c.brandEmail.usageCard.title)}</h3>
            </div>
            <p style="font-size:14.5px;color:var(--body);">${esc(c.brandEmail.usageCard.lead)}</p>
            <div class="tier-stack">
              ${c.brandEmail.usageCard.tiers.map((t) => `
                <div class="tier-box">
                  <strong>${esc(t.label)}</strong>
                  <p>${esc(t.detail)}</p>
                </div>`).join("")}
            </div>
            <div style="margin-top:auto;padding-top:8px;">
              <a class="btn btn-sm btn-soft-green" href="${esc(c.brandEmail.usageCard.linkHref)}">${esc(c.brandEmail.usageCard.linkLabel)} ${ICONS.arrow}</a>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- F. CUSTOMIZE YOUR PLAN: 5 VERTICALS vs SEPARATE EXTERNAL PREMIUM SERVICES -->
    <section class="sec" id="personaliza">
      <div class="wrap">
        <div class="sec-head">
          <span class="eyebrow">${esc(c.customize.eyebrow)}</span>
          <h2>${esc(c.customize.title)}</h2>
          <p>${esc(c.customize.sub)}</p>
        </div>

        <div style="display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px 18px;">
          <h3 style="font-size:20px;">${esc(c.customize.verticalsTitle)}</h3>
          <span style="font-size:13.5px;font-weight:600;color:var(--violet-cta);">${esc(c.customize.verticalsPrice)}</span>
        </div>

        <div class="vert-grid">
          ${c.customize.verticals.map((v) => `
            <article class="vert-card">
              <span class="vert-tag ${v.tag.toLowerCase().includes("beta") ? "is-beta" : ""}">${esc(v.tag)}</span>
              <h4>${esc(v.name)}</h4>
              <p>${esc(v.desc)}</p>
            </article>`).join("")}
        </div>
        <p style="font-size:12.5px;color:var(--muted);">${esc(c.customize.verticalsNote)}</p>

        <div class="premium-box">
          <h3 style="font-size:18px;margin-bottom:6px;">${esc(c.customize.premiumTitle)}</h3>
          <p style="font-size:13.8px;color:var(--body);">${esc(c.customize.premiumLead)}</p>
          <div class="premium-pills">
            ${c.customize.premiumItems.map((it) => `<span class="premium-pill">${esc(it)}</span>`).join("")}
          </div>
        </div>

        <div class="multi-strip">
          <div>
            <h4>${esc(c.customize.multiTitle)}</h4>
            <p>${esc(c.customize.multiDesc)}</p>
          </div>
          <a class="btn btn-green" href="#early-access" data-pick-plan="multi" data-pick-source="pricing_multi_section">${esc(c.customize.multiCta)} ${ICONS.arrow}</a>
        </div>
      </div>
    </section>

    <!-- G. CONCRETE CONFIGURATION SCENARIOS -->
    <section class="sec sec-soft" id="ejemplos">
      <div class="wrap">
        <div class="sec-head">
          <span class="eyebrow eyebrow-green">${esc(c.scenarios.eyebrow)}</span>
          <h2>${esc(c.scenarios.title)}</h2>
          <p>${esc(c.scenarios.sub)}</p>
        </div>

        <div class="scen-grid">
          ${c.scenarios.items.map((s) => `
            <article class="scen-card ${s.tone === "scale" ? "is-scale" : ""}">
              <div class="scen-head">
                <span class="scen-plan">${esc(s.plan)}</span>
                <span class="scen-price">${esc(s.price)}</span>
              </div>
              <h3>${esc(s.profile)}</h3>
              <p class="scen-needs">${esc(s.needs)}</p>
              ${s.contextualEcon ? `<div class="scen-econ">${esc(s.contextualEcon)}</div>` : ""}
              <p class="scen-setup">${esc(s.setup)}</p>
            </article>`).join("")}
        </div>

        <div class="calc-link-bar">
          <span>${esc(c.scenarios.calcPrompt)}</span>
          <a class="btn btn-sm btn-outline" href="${esc(c.scenarios.calcUrl)}">${esc(c.scenarios.calcLink)} ${ICONS.arrow}</a>
        </div>
      </div>
    </section>

    <!-- H. FAQ & NEUTRAL CLOSING CTA -->
    <section class="sec" id="faq">
      <div class="wrap">
        <div class="sec-head">
          <span class="eyebrow">${esc(c.faq.eyebrow)}</span>
          <h2>${esc(c.faq.title)}</h2>
        </div>

        <div class="faq-grid">
          ${c.faq.items.map((f, idx) => `
            <details class="faq-item" ${idx < 2 ? "open" : ""}>
              <summary><span>${esc(f.q)}</span>${ICONS.plus}</summary>
              <p>${esc(f.a)}</p>
            </details>`).join("")}
        </div>
      </div>
    </section>

    <section class="closing-sec">
      <div class="wrap">
        <div class="closing-card">
          <span class="eyebrow">${esc(c.closing.eyebrow)}</span>
          <h2>${esc(c.closing.title)}</h2>
          <p>${esc(c.closing.sub)}</p>
          <div class="closing-ctas">
            <a class="btn btn-violet" href="#early-access" data-pick-source="pricing_closing_neutral">
              ${esc(c.closing.neutralCta)} ${ICONS.arrow}
            </a>
            <a class="btn btn-soft-violet" href="#early-access" data-pick-plan="growth" data-pick-source="pricing_closing_growth">
              ${esc(c.closing.growthCta)}
            </a>
            <a class="btn btn-soft-green" href="#early-access" data-pick-plan="scale" data-pick-source="pricing_closing_scale">
              ${esc(c.closing.scaleCta)}
            </a>
          </div>
          <div class="closing-sub-links">
            <a href="${esc(c.nav.compUrl)}">${esc(c.closing.compareLink)} →</a>
          </div>
          <div data-video-slot="closing-overview" hidden></div>
        </div>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="wrap footer-in">
      <span>${esc(c.footer.copy)}</span>
      <div class="footer-links">
        ${c.footer.links.map((l) => `<a href="${esc(l.href)}"${l.ext ? ' target="_blank" rel="noopener"' : ""}>${esc(l.label)}</a>`).join("")}
      </div>
    </div>
  </footer>

  <script>
  (function(){
    var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-tab-target]'));
    var panels = Array.prototype.slice.call(document.querySelectorAll('.rail-panel'));
    function activate(id) {
      tabs.forEach(function(btn) {
        var on = btn.getAttribute('data-tab-target') === id;
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
        btn.setAttribute('tabindex', on ? '0' : '-1');
      });
      panels.forEach(function(p) {
        p.hidden = p.id !== 'panel-' + id;
      });
    }
    tabs.forEach(function(btn, idx) {
      btn.addEventListener('click', function() { activate(btn.getAttribute('data-tab-target')); });
      btn.addEventListener('keydown', function(e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          var next = tabs[(idx + 1) % tabs.length];
          next.focus();
          activate(next.getAttribute('data-tab-target'));
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          var prev = tabs[(idx - 1 + tabs.length) % tabs.length];
          prev.focus();
          activate(prev.getAttribute('data-tab-target'));
        }
      });
    });
  })();
  </script>
</body>
</html>`;
}


export function generatePricingPages() {
  const written = [];
  for (const lang of ["es", "en"]) {
    const html = renderPricingHtml(lang);
    const outPath = path.join(PUBLIC_DIR, `propuesta-editorial-v11-${lang}.html`);
    fs.writeFileSync(outPath, html, "utf8");
    written.push({ lang, outPath, bytes: html.length });
    console.log(`[pricing] Wrote ${path.relative(ROOT, outPath)} (${html.length} bytes)`);
  }
  return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generatePricingPages();
}
