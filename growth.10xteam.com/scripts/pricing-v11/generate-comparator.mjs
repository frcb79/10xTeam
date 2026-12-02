import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const DATA_DIR = path.join(ROOT, "data/pricing-v11");
const PUBLIC_DIR = path.join(ROOT, "public");

const catalog = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "catalog.json"), "utf8"));

// Derive live stats directly from catalog.json (single source of truth)
function buildViewModel(cat) {
  const rows = cat.capabilities.map((cap) => ({
    id: cap.id,
    fam: cap.family,
    modEs: cap.module.es,
    modEn: cap.module.en,
    integrationGroup: cap.integrations?.is_integration ? cap.integrations.group : null,
    gState: cap.commercial_availability.growth.state,
    gLabelEs: cap.commercial_availability.growth.label_es,
    gLabelEn: cap.commercial_availability.growth.label_en,
    sState: cap.commercial_availability.scale.state,
    sLabelEs: cap.commercial_availability.scale.label_es,
    sLabelEn: cap.commercial_availability.scale.label_en,
    isDiff: cap.commercial_availability.differs_by_plan,
    es: {
      name: cap.content.es.name,
      what: cap.content.es.what,
      allows: cap.content.es.allows,
      benefit: cap.content.es.benefit,
      example: cap.content.es.example,
      cond: cap.content.es.conditions,
      ref: cap.content.es.generic_market_reference,
    },
    en: {
      name: cap.content.en.name,
      what: cap.content.en.what,
      allows: cap.content.en.allows,
      benefit: cap.content.en.benefit,
      example: cap.content.en.example,
      cond: cap.content.en.conditions,
      ref: cap.content.en.generic_market_reference,
    },
    kw: cap.search_keywords || "",
  }));

  const growth_by_state = {};
  const scale_by_state = {};
  for (const r of rows) {
    growth_by_state[r.gState] = (growth_by_state[r.gState] || 0) + 1;
    scale_by_state[r.sState] = (scale_by_state[r.sState] || 0) + 1;
  }

  return {
    families: cat.families,
    integration_groups: cat.integration_groups,
    refs_methodology: cat.refs_methodology,
    rows,
    stats: {
      total_canonical_rows: rows.length,
      total_families: cat.families.length,
      total_cross_indexed_integrations: rows.filter((r) => Boolean(r.integrationGroup)).length,
      growth_by_state,
      scale_by_state,
    },
  };
}

const inv = buildViewModel(catalog);

const esc = (s = "") =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const LOGO_SVG = `
<svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
  <rect width="28" height="28" rx="8" fill="#F1EEFF"/>
  <rect x="0.75" y="0.75" width="26.5" height="26.5" rx="7.25" stroke="#D8CEFF" stroke-width="1.5"/>
  <path d="M7.5 18.5L12.5 9.5L16.5 16L20.5 9.5" stroke="#5238D6" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="20.5" cy="18.5" r="2.2" fill="#077A4E"/>
</svg>`;

// 6 distinct state icons (NEVER color alone!)
const STATE_ICONS = {
  incluido: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.2 8.4L6.4 11.6L13 4.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  consumo: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.7"/><path d="M8 5V8.2L10.3 9.7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  opcional: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M8 5.2V10.8M5.2 8H10.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  beta: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.2L9.5 6.3L13.6 7.8L9.5 9.3L8 13.4L6.5 9.3L2.4 7.8L6.5 6.3L8 2.2Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  pendiente: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.5 2.5H11.5M4.5 13.5H11.5M5.5 2.5C5.5 5.8 8 6.4 8 8C8 9.6 5.5 10.2 5.5 13.5M10.5 2.5C10.5 5.8 8 6.4 8 8C8 9.6 10.5 10.2 10.5 13.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  no_incluido: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 8H12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
};

const FAM_ICONS = {
  "comp-captacion": `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 4V10A5 5 0 0 0 15 10V4M5 4H8V10A2 2 0 0 0 12 10V4H15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  "comp-crm": `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 4V16M12.5 4V16" stroke="currentColor" stroke-width="1.5"/></svg>`,
  "comp-marketing": `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="4.5" width="15" height="11" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 6L10 10.8L16.5 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  "comp-ia": `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2.5L11.8 7.8L17.2 9.5L11.8 11.3L10 16.8L8.2 11.3L2.8 9.5L8.2 7.8L10 2.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  "comp-clientes": `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M2.5 7.5L10 4L17.5 7.5L10 11L2.5 7.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M5.5 9V13.5C5.5 14.8 7.5 16 10 16C12.5 16 14.5 14.8 14.5 13.5V9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  "comp-commerce": `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 7.5L4.8 4H15.2L16.5 7.5M3.5 7.5H16.5M4.5 7.5V16H15.5V7.5M8.5 16V11.5H11.5V16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  "comp-operacion": `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 16.5H16.5M5.5 16.5V10.5M10 16.5V6.5M14.5 16.5V8.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  "comp-complementos": `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3L17 6.8L10 10.6L3 6.8L10 3Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 10.5L10 14.3L17 10.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
};

const INFO_SVG = `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="1.5"/><path d="M8 7.2V11.2M8 4.8H8.01" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
const CHEV_SVG = `<svg class="chev" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.2 6.2L8 10L11.8 6.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function renderStateCell(state, label, isEn) {
  const icon = STATE_ICONS[state] || STATE_ICONS.pendiente;
  const text = state === "no_incluido" && (label === "—" || label === "-")
    ? (isEn ? "Not included" : "No incluido")
    : label;
  return `<span class="st-pill st-${state}">${icon}<span>${esc(text)}</span></span>`;
}

function renderComparatorHtml(lang) {
  const isEn = lang === "en";
  const pricingUrl = isEn ? "/pricing-canon?lang=en" : "/pricing-canon";
  const homeUrl = isEn ? "/?lang=en" : "/";
  const switchUrl = isEn ? "/pricing-canon/comparar" : "/pricing-canon/comparar?lang=en";

  const t = isEn
    ? {
        title: "10xteam Growth OS | Full Feature Comparator",
        metaDesc: "Compare every cataloged capability, integration, usage rule, and status across Growth and Scale on 10xteam Growth OS.",
        navHome: "Home",
        navPlans: "Plans & pricing",
        navCompare: "Comparator",
        navInt: "Integrations index",
        navCta: "Early Access",
        switchLabel: "ES",
        eyebrow: "Full capability comparator",
        h1: "Every capability, integration, and condition in one place.",
        sub: "Inspect Growth and Scale side by side with clear status labels, cross-indexed integrations, and practical examples on every single row.",
        statLine: `${inv.stats.total_canonical_rows} cataloged capabilities · ${inv.stats.growth_by_state.incluido} included base · ${inv.stats.growth_by_state.consumo} usage-billed · ${inv.stats.total_cross_indexed_integrations} cross-indexed integrations · ${inv.stats.total_families} families`,
        statDisclaimer: "Catalog count reflects documented and demo-reviewed capabilities across all 6 status categories — not all items are included in Growth base or yet certified.",
        searchPh: "Search in English or Spanish (e.g., WhatsApp, Gmail, Stripe, SPF, Slack, Kanban, AI)...",
        diffLabel: "Differences only",
        expandAll: "Expand all",
        collapseAll: "Collapse all",
        allStates: "All states",
        states: {
          incluido: "Included",
          consumo: "Usage-billed",
          opcional: "Optional / license",
          beta: "Limited beta",
          pendiente: "Planned / pending",
          no_incluido: "Not included",
        },
        intTitle: "Transversal integrations index",
        intSub: `Direct reference to all ${inv.stats.total_cross_indexed_integrations} cataloged integrations across families — zero duplicated rows.`,
        intAll: "All groups",
        intJump: "View in family →",
        colFeature: "Capability & module",
        colGrowth: "Growth",
        colGrowthPrice: "$2,990 MXN/mo",
        colGrowthCta: "Choose Growth",
        colScale: "Scale",
        colScalePrice: "$4,290 MXN/mo",
        colScaleCta: "Choose Scale",
        lblWhat: "What it is",
        lblAllows: "What it lets you do",
        lblBenefit: "Business benefit",
        lblExample: "Practical example (illustrative)",
        lblCond: "Limits & conditions",
        lblRef: "Generic market reference",
        noResults: "No capabilities match your search or filters. Clear filters to view the full catalog.",
        clearFilters: "Clear filters",
        methTitle: "Methodology & commercial transparency notes",
        closingTitle: "Ready to validate the best setup for your business?",
        closingNeutral: "Find the right plan for your business",
        closingBack: "Back to Plans & pricing",
      }
    : {
        title: "10xteam Growth OS | Comparador completo de funcionalidades",
        metaDesc: "Compara cada capacidad, integración, regla de consumo y estado entre Growth y Scale en 10xteam Growth OS.",
        navHome: "Inicio",
        navPlans: "Planes y precios",
        navCompare: "Comparador",
        navInt: "Índice integraciones",
        navCta: "Early Access",
        switchLabel: "EN",
        eyebrow: "Comparador exhaustivo de capacidades",
        h1: "Cada capacidad, integración y condición en un solo lugar.",
        sub: "Explora Growth y Scale lado a lado con estados claros por texto e ícono, índice transversal de integraciones y ejemplos prácticos en cada fila.",
        statLine: `${inv.stats.total_canonical_rows} capacidades catalogadas · ${inv.stats.growth_by_state.incluido} en base de ambos planes · ${inv.stats.growth_by_state.consumo} con consumo · ${inv.stats.total_cross_indexed_integrations} integraciones indexadas · ${inv.stats.total_families} familias`,
        statDisclaimer: "El total refleja capacidades catalogadas en sus 6 estados comerciales — no representa funciones incluidas en Growth ni certificación concluida.",
        searchPh: "Buscar en español o inglés sin acentos (ej. WhatsApp, Gmail, Stripe, SPF, Slack, Kanban, IA)...",
        diffLabel: "Solo diferencias",
        expandAll: "Expandir todo",
        collapseAll: "Contraer todo",
        allStates: "Todos los estados",
        states: {
          incluido: "Incluido",
          consumo: "Disponible con consumo",
          opcional: "Opcional con licencia",
          beta: "Beta limitada",
          pendiente: "Previsto / por validar",
          no_incluido: "No incluido",
        },
        intTitle: "Índice transversal de integraciones",
        intSub: `Referencia directa a las ${inv.stats.total_cross_indexed_integrations} integraciones catalogadas en sus familias principales — cero filas duplicadas.`,
        intAll: "Todos los grupos",
        intJump: "Ver en su familia →",
        colFeature: "Capacidad y módulo",
        colGrowth: "Growth",
        colGrowthPrice: "$2,990 MXN/mes",
        colGrowthCta: "Elegir Growth",
        colScale: "Scale",
        colScalePrice: "$4,290 MXN/mes",
        colScaleCta: "Elegir Scale",
        lblWhat: "Qué es",
        lblAllows: "Qué permite hacer",
        lblBenefit: "Cómo beneficia al negocio",
        lblExample: "Ejemplo práctico (ilustrativo)",
        lblCond: "Límites o condiciones",
        lblRef: "Referencia genérica de mercado",
        noResults: "Ninguna capacidad coincide con tu búsqueda o filtros. Restablece los filtros para ver el catálogo completo.",
        clearFilters: "Limpiar filtros",
        methTitle: "Metodología y transparencia comercial",
        closingTitle: "¿Listo para validar la configuración ideal para tu negocio?",
        closingNeutral: "Encuentra el plan para tu negocio",
        closingBack: "Volver a Planes y precios",
      };

  const integrationRows = inv.rows.filter((r) => Boolean(r.integrationGroup));
  const famNameMap = new Map(inv.families.map((f) => [f.id, isEn ? f.shortEn : f.shortEs]));

  // Build families markup
  const familiesHtml = inv.families
    .map((fam) => {
      const fRows = inv.rows.filter((r) => r.fam === fam.id);
      // Group rows by module
      const modOrder = [];
      const byMod = new Map();
      for (const r of fRows) {
        const mKey = isEn ? r.modEn : r.modEs;
        if (!byMod.has(mKey)) {
          modOrder.push(mKey);
          byMod.set(mKey, []);
        }
        byMod.get(mKey).push(r);
      }

      const fTitle = isEn ? fam.nameEn : fam.nameEs;
      const fDesc = isEn ? fam.descEn : fam.descEs;
      const fBen = isEn ? fam.benefitEn : fam.benefitEs;
      const fEx = isEn ? fam.exampleEn : fam.exampleEs;
      const fCond = isEn ? fam.condEn : fam.condEs;

      const modulesHtml = modOrder
        .map((modTitle) => {
          const rows = byMod.get(modTitle);
          const rowsHtml = rows
            .map((r) => {
              const loc = isEn ? r.en : r.es;
              const gLbl = isEn ? r.gLabelEn : r.gLabelEs;
              const sLbl = isEn ? r.sLabelEn : r.sLabelEs;
              const searchBlob = [
                r.id,
                r.modEs,
                r.modEn,
                r.es.name,
                r.en.name,
                r.es.what,
                r.en.what,
                r.kw,
                r.gLabelEs,
                r.sLabelEs,
              ]
                .join(" ")
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase();

              return `
                <div class="cmp-row" id="row-${r.id}" data-canonical-id="${r.id}" data-fam="${fam.id}" data-gstate="${r.gState}" data-sstate="${r.sState}" data-diff="${r.isDiff ? "1" : "0"}" data-int-group="${r.integrationGroup || ""}" data-search="${esc(searchBlob)}">
                  <div class="cmp-cell-name">
                    <div class="row-title-wrap">
                      <span class="row-name">${esc(loc.name)}</span>
                      ${r.integrationGroup ? `<span class="int-mini-badge">${isEn ? "Integration" : "Integración"}</span>` : ""}
                    </div>
                    <button type="button" class="info-btn" aria-expanded="false" aria-controls="info-${r.id}" aria-label="${isEn ? "Details for" : "Información de"} ${esc(loc.name)}" data-info-toggle="info-${r.id}">
                      ${INFO_SVG}
                    </button>
                  </div>
                  <div class="cmp-cell-val is-growth" data-col-label="${esc(t.colGrowth)}">
                    ${renderStateCell(r.gState, gLbl, isEn)}
                  </div>
                  <div class="cmp-cell-val is-scale" data-col-label="${esc(t.colScale)}">
                    ${renderStateCell(r.sState, sLbl, isEn)}
                  </div>
                  <div class="info-drawer" id="info-${r.id}" hidden>
                    <div class="info-grid">
                      <div>
                        <h4>${esc(t.lblWhat)}</h4>
                        <p>${esc(loc.what)}</p>
                        <h4 style="margin-top:12px;">${esc(t.lblAllows)}</h4>
                        <ul>${loc.allows.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
                      </div>
                      <div>
                        <h4>${esc(t.lblBenefit)}</h4>
                        <p>${esc(loc.benefit)}</p>
                        <h4 style="margin-top:12px;">${esc(t.lblExample)}</h4>
                        <p>${esc(loc.example)}</p>
                        <h4 style="margin-top:12px;">${esc(t.lblCond)}</h4>
                        <p class="info-cond">${esc(loc.cond)}</p>
                        ${loc.ref ? `<p class="info-ref"><strong>${esc(t.lblRef)}:</strong> ${esc(loc.ref)}</p>` : ""}
                      </div>
                    </div>
                  </div>
                </div>`;
            })
            .join("");

          return `
            <div class="mod-group" data-mod-group>
              <div class="mod-bar">${esc(modTitle)}</div>
              ${rowsHtml}
            </div>`;
        })
        .join("");

      return `
        <section class="fam-block" id="${fam.id}" data-fam-block="${fam.id}">
          <div class="fam-bar">
            <button type="button" class="fam-toggle" aria-expanded="true" aria-controls="body-${fam.id}" data-fam-toggle="${fam.id}">
              <span class="fam-ico">${FAM_ICONS[fam.id] || ""}</span>
              <span class="fam-title-wrap">
                <span class="fam-title">${esc(fTitle)}</span>
                <span class="fam-count" data-fam-count="${fam.id}">${fRows.length} ${isEn ? "capabilities" : "capacidades"}</span>
              </span>
              ${CHEV_SVG}
            </button>
            <button type="button" class="info-btn fam-info-btn" aria-expanded="false" aria-controls="finfo-${fam.id}" aria-label="${isEn ? "Family overview:" : "Detalle de familia:"} ${esc(fTitle)}" data-info-toggle="finfo-${fam.id}">
              ${INFO_SVG}
            </button>
          </div>
          <div class="info-drawer fam-drawer" id="finfo-${fam.id}" hidden>
            <div class="info-grid">
              <div>
                <h4>${esc(t.lblWhat)}</h4>
                <p>${esc(fDesc)}</p>
                <h4 style="margin-top:12px;">${esc(t.lblBenefit)}</h4>
                <p>${esc(fBen)}</p>
              </div>
              <div>
                <h4>${esc(t.lblExample)}</h4>
                <p>${esc(fEx)}</p>
                <h4 style="margin-top:12px;">${esc(t.lblCond)}</h4>
                <p class="info-cond">${esc(fCond)}</p>
              </div>
            </div>
          </div>
          <div class="fam-body" id="body-${fam.id}">
            ${modulesHtml}
          </div>
        </section>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(t.title)}</title>
  <meta name="description" content="${esc(t.metaDesc)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #FFFFFF;
      --bg-soft: #F5F7FA;
      --bg-zebra: #FAFBFD;
      --bg-violet: #F1EEFF;
      --bg-green: #EAF8F1;
      --border: #E2E7F0;
      --border-strong: #CBD3E1;
      --border-violet: #D4C8FF;
      --border-green: #B2E6CE;
      --ink: #0B0D12;
      --body: #363E4F;
      --muted: #525D73;
      --violet-cta: #5238D6;
      --violet-hover: #4228C2;
      --green-cta: #077A4E;
      --green-hover: #05613E;
      --font-display: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
      --font-body: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      --max-w: 1200px;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0; background: var(--bg); color: var(--body);
      font-family: var(--font-body); font-size: 15px; line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }
    h1, h2, h3, h4 { margin: 0; color: var(--ink); font-family: var(--font-display); letter-spacing: -0.02em; }
    p { margin: 0; }
    a { color: var(--violet-cta); text-decoration: none; }
    a:hover { text-decoration: underline; }
    a:focus-visible, button:focus-visible, input:focus-visible {
      outline: 2.5px solid var(--violet-cta); outline-offset: 2px;
    }
    .wrap { width: min(var(--max-w), calc(100% - 32px)); margin: 0 auto; }

    /* ===== TOPBAR (100% LIGHT) ===== */
    .topbar {
      position: sticky; top: 0; z-index: 60;
      background: rgba(255,255,255,0.97);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
    }
    .topbar-in {
      display: flex; align-items: center; justify-content: space-between;
      gap: 14px; min-height: 64px;
    }
    .brand {
      display: inline-flex; align-items: center; gap: 10px;
      color: var(--ink); font-family: var(--font-display); font-weight: 700; font-size: 17px;
      text-decoration: none;
    }
    .brand:hover { text-decoration: none; }
    .brand-tag {
      font-family: var(--font-body); font-size: 11.5px; font-weight: 600;
      color: var(--violet-cta); background: var(--bg-violet);
      border: 1px solid var(--border-violet); padding: 2px 8px; border-radius: 999px;
    }
    .nav-links { display: flex; align-items: center; gap: 20px; }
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
      background: var(--bg); color: var(--ink); font-size: 12.5px; font-weight: 700;
    }
    .lang-pill:hover { background: var(--bg-soft); text-decoration: none; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      min-height: 38px; padding: 8px 15px; border-radius: 10px;
      font-family: var(--font-body); font-size: 13.5px; font-weight: 600;
      border: 1px solid transparent; cursor: pointer; text-decoration: none; white-space: nowrap;
    }
    .btn:hover { text-decoration: none; }
    .btn-violet { background: var(--violet-cta); color: #FFFFFF; }
    .btn-violet:hover { background: var(--violet-hover); color: #FFFFFF; }
    .btn-green { background: var(--green-cta); color: #FFFFFF; }
    .btn-green:hover { background: var(--green-hover); color: #FFFFFF; }
    .btn-outline { background: var(--bg); color: var(--ink); border-color: var(--border-strong); }
    .btn-outline:hover { background: var(--bg-soft); border-color: var(--violet-cta); color: var(--violet-cta); }

    /* ===== HERO ===== */
    .comp-hero {
      padding: 36px 0 26px;
      background: linear-gradient(180deg, #F8F7FF 0%, #FFFFFF 100%);
      border-bottom: 1px solid var(--border);
    }
    .eyebrow {
      display: inline-block; font-size: 12px; font-weight: 700;
      text-transform: uppercase; letter-spacing: 0.05em; color: var(--violet-cta);
      margin-bottom: 6px;
    }
    .comp-hero h1 { font-size: clamp(26px, 3.8vw, 40px); line-height: 1.12; margin-bottom: 10px; }
    .comp-hero .sub { font-size: 15.5px; color: var(--body); max-width: 760px; margin-bottom: 14px; }
    .stat-strip {
      display: inline-flex; flex-wrap: wrap; align-items: center; gap: 8px;
      padding: 8px 14px; border-radius: 11px;
      background: var(--bg); border: 1px solid var(--border-violet);
      font-size: 13px; font-weight: 600; color: var(--ink);
    }
    .stat-note { margin-top: 8px; font-size: 12.5px; color: var(--muted); }

    /* ===== TRANSVERSAL INTEGRATIONS CROSS-INDEX ===== */
    .int-index {
      margin: 22px 0;
      background: var(--bg-soft); border: 1.5px solid var(--border);
      border-radius: 16px; padding: 18px 20px;
      scroll-margin-top: 90px;
    }
    .int-index-head {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 10px; margin-bottom: 12px;
    }
    .int-index-head h2 { font-size: 19px; }
    .int-index-head p { font-size: 13px; color: var(--muted); }
    .int-group-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .pill-btn {
      display: inline-flex; align-items: center; gap: 6px;
      min-height: 34px; padding: 5px 11px; border-radius: 999px;
      background: var(--bg); border: 1px solid var(--border-strong);
      color: var(--body); font-family: var(--font-body);
      font-size: 12.5px; font-weight: 600; cursor: pointer;
    }
    .pill-btn:hover { border-color: var(--violet-cta); color: var(--violet-cta); }
    .pill-btn.is-on {
      background: var(--bg-violet); border-color: var(--violet-cta); color: var(--violet-cta);
    }
    .int-index-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 8px;
    }
    .int-ref-item {
      background: var(--bg); border: 1px solid var(--border);
      border-radius: 10px; padding: 10px 12px;
      display: flex; flex-direction: column; gap: 5px;
      font-size: 13px;
    }
    .int-ref-item[hidden] { display: none; }
    .int-ref-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .int-ref-fam { font-size: 11px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.03em; }
    .int-ref-name { font-weight: 600; color: var(--ink); line-height: 1.35; }
    .int-ref-link { font-size: 12px; font-weight: 600; color: var(--violet-cta); align-self: flex-start; }

    /* ===== TOOLBAR & FILTERS ===== */
    .controls {
      margin: 20px 0 16px;
      background: var(--bg); border: 1px solid var(--border);
      border-radius: 16px; padding: 16px;
      display: flex; flex-direction: column; gap: 12px;
    }
    .controls-top {
      display: flex; flex-wrap: wrap; align-items: center; gap: 10px;
    }
    .search-box {
      flex: 1 1 280px;
      min-height: 42px; padding: 8px 14px;
      border-radius: 10px; border: 1.5px solid var(--border-strong);
      background: var(--bg); color: var(--ink);
      font-family: var(--font-body); font-size: 14px;
    }
    .search-box:focus { border-color: var(--violet-cta); outline: none; box-shadow: 0 0 0 3px rgba(82,56,214,0.12); }
    .toggle-diff {
      display: inline-flex; align-items: center; gap: 8px;
      min-height: 42px; padding: 8px 14px; border-radius: 10px;
      border: 1.5px solid var(--border-strong); background: var(--bg);
      color: var(--ink); font-size: 13.5px; font-weight: 600; cursor: pointer;
    }
    .toggle-diff.is-on { background: var(--bg-violet); border-color: var(--violet-cta); color: var(--violet-cta); }
    .state-filters { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .fam-jump-bar {
      display: flex; flex-wrap: wrap; gap: 6px;
      padding-top: 8px; border-top: 1px solid var(--border);
    }
    .fam-jump-bar a {
      font-size: 12.5px; font-weight: 600; color: var(--body);
      padding: 5px 10px; border-radius: 8px; background: var(--bg-soft); border: 1px solid var(--border);
    }
    .fam-jump-bar a:hover { border-color: var(--violet-cta); color: var(--violet-cta); text-decoration: none; }

    /* ===== STICKY COMPARISON HEADER (100% LIGHT) ===== */
    .sticky-head {
      position: sticky; top: 64px; z-index: 40;
      display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(175px, 1fr) minmax(175px, 1fr);
      background: var(--bg);
      border: 1.5px solid var(--border-strong);
      border-radius: 14px 14px 0 0;
      overflow: hidden;
      box-shadow: 0 6px 18px rgba(11,13,18,0.06);
    }
    .sh-feat {
      padding: 14px 18px; background: var(--bg);
      display: flex; flex-direction: column; justify-content: center;
      border-right: 1px solid var(--border);
    }
    .sh-feat strong { font-family: var(--font-display); font-size: 15px; color: var(--ink); }
    .sh-feat span { font-size: 12px; color: var(--muted); }
    .sh-plan {
      padding: 12px 16px;
      display: flex; flex-direction: column; gap: 6px;
    }
    .sh-plan.is-growth { background: var(--bg-violet); border-right: 1px solid var(--border-violet); }
    .sh-plan.is-scale { background: var(--bg-green); }
    .sh-plan-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .sh-plan-name { font-family: var(--font-display); font-size: 16px; font-weight: 700; }
    .sh-plan.is-growth .sh-plan-name { color: var(--violet-cta); }
    .sh-plan.is-scale .sh-plan-name { color: var(--green-cta); }
    .sh-plan-price { font-size: 13px; font-weight: 700; color: var(--ink); }
    .sh-plan .btn { min-height: 34px; padding: 6px 12px; font-size: 12.5px; width: 100%; }

    /* ===== MATRIX FAMILIES & ROWS ===== */
    .matrix-wrap {
      border: 1.5px solid var(--border); border-top: 0;
      border-radius: 0 0 16px 16px; overflow: hidden;
      background: var(--bg);
    }
    .fam-block { scroll-margin-top: 165px; border-bottom: 1.5px solid var(--border); }
    .fam-block:last-child { border-bottom: 0; }
    .fam-block[hidden] { display: none; }
    .fam-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      background: #F4F6FA;
      border-bottom: 1px solid var(--border);
      padding: 4px 12px 4px 6px;
    }
    .fam-toggle {
      flex: 1; display: flex; align-items: center; gap: 12px;
      background: transparent; border: 0; padding: 11px 10px;
      cursor: pointer; text-align: left; color: var(--ink);
    }
    .fam-ico {
      width: 34px; height: 34px; border-radius: 9px;
      background: var(--bg-violet); color: var(--violet-cta);
      display: grid; place-items: center; flex-shrink: 0;
    }
    .fam-title-wrap { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 12px; flex: 1; }
    .fam-title { font-family: var(--font-display); font-size: 17px; font-weight: 700; color: var(--ink); }
    .fam-count { font-size: 12.5px; font-weight: 600; color: var(--muted); }
    .fam-toggle .chev { transition: transform 0.18s ease; color: var(--muted); flex-shrink: 0; }
    .fam-toggle[aria-expanded="false"] .chev { transform: rotate(-90deg); }
    .fam-body[hidden] { display: none; }

    .mod-group[hidden] { display: none; }
    .mod-bar {
      background: #F9FAFC;
      border-bottom: 1px solid var(--border);
      padding: 8px 18px;
      font-size: 12px; font-weight: 700; letter-spacing: 0.04em;
      text-transform: uppercase; color: var(--violet-cta);
    }

    .cmp-row {
      display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(175px, 1fr) minmax(175px, 1fr);
      border-bottom: 1px solid var(--border);
      background: var(--bg);
      scroll-margin-top: 170px;
    }
    .cmp-row:nth-of-type(even) { background: var(--bg-zebra); }
    .cmp-row.is-highlight { background: #FFFBEA !important; transition: background 0.6s ease; }
    .cmp-row[hidden] { display: none; }

    .cmp-cell-name {
      padding: 12px 14px 12px 18px;
      border-right: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
    }
    .row-title-wrap { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .row-name { font-size: 14px; font-weight: 500; color: var(--ink); }
    .int-mini-badge {
      font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px;
      background: #EEF2FF; color: #3730A3; border: 1px solid #C7D2FE;
    }
    .cmp-cell-val {
      padding: 11px 14px;
      display: flex; align-items: center;
      border-right: 1px solid var(--border);
    }
    .cmp-cell-val.is-scale { border-right: 0; }

    /* 6-STATE PILLS (ICON + TEXT, AA CONTRAST VERIFIED) */
    .st-pill {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 4px 10px; border-radius: 8px;
      font-size: 12.5px; font-weight: 600; line-height: 1.3;
      border: 1px solid transparent;
    }
    .st-pill svg { flex-shrink: 0; }
    .st-incluido { background: #EAF8F1; border-color: #B2E6CE; color: #066B43; }
    .st-consumo { background: #EBF5FF; border-color: #B6D8FA; color: #164E87; }
    .st-opcional { background: #F1EEFF; border-color: #D4C8FF; color: #4A31C4; }
    .st-beta { background: #FBF0FF; border-color: #E7C8FA; color: #7421A8; }
    .st-pendiente { background: #FEF6E6; border-color: #F4D38E; color: #7D4E03; }
    .st-no_incluido { background: #F5F7FA; border-color: #E2E7F0; color: #525D73; }

    /* INFO BUTTON & DRAWER */
    .info-btn {
      width: 34px; height: 34px; border-radius: 9px; flex-shrink: 0;
      border: 1px solid var(--border-strong); background: var(--bg);
      color: var(--muted); display: grid; place-items: center; cursor: pointer;
    }
    .info-btn:hover, .info-btn[aria-expanded="true"] {
      background: var(--bg-violet); border-color: var(--violet-cta); color: var(--violet-cta);
    }
    .info-drawer {
      grid-column: 1 / -1;
      background: #F8F9FC;
      border-top: 1px solid var(--border);
      padding: 16px 20px;
    }
    .info-drawer[hidden] { display: none; }
    .fam-drawer { border-top: 0; border-bottom: 1px solid var(--border); }
    .info-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px 26px;
    }
    .info-drawer h4 { font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--violet-cta); margin-bottom: 4px; }
    .info-drawer p { font-size: 13.5px; color: var(--body); }
    .info-drawer ul { margin: 4px 0 0; padding-left: 18px; font-size: 13.5px; color: var(--ink); }
    .info-drawer li + li { margin-top: 3px; }
    .info-cond { font-weight: 500; color: var(--ink); }
    .info-ref { margin-top: 10px; padding: 8px 11px; border-radius: 9px; background: var(--bg); border: 1px solid var(--border); font-size: 12.5px; color: var(--muted); }

    .empty-state {
      padding: 40px 20px; text-align: center;
      display: flex; flex-direction: column; align-items: center; gap: 12px;
    }
    .empty-state[hidden] { display: none; }

    /* METHODOLOGY & CLOSING (100% LIGHT) */
    .meth-box {
      margin: 28px 0;
      background: var(--bg-soft); border: 1px solid var(--border);
      border-radius: 16px; padding: 20px 22px;
      font-size: 13px; color: var(--body);
    }
    .meth-box h3 { font-size: 16px; margin-bottom: 8px; }
    .closing-strip {
      margin: 26px 0 48px;
      background: linear-gradient(135deg, #F1EEFF 0%, #FFFFFF 55%, #EAF8F1 100%);
      border: 1.5px solid var(--border-violet);
      border-radius: 20px; padding: 28px 26px;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 16px;
    }
    .closing-strip h2 { font-size: 23px; }
    .closing-btns { display: flex; flex-wrap: wrap; gap: 10px; }

    .footer {
      border-top: 1px solid var(--border); background: var(--bg-soft);
      padding: 24px 0 32px; font-size: 13px; color: var(--muted);
    }
    .footer-in { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }

    /* ===== MOBILE & TABLET RESPONSIVE ===== */
    @media (max-width: 820px) {
      .nav-links { display: none; }
      .sticky-head {
        grid-template-columns: 1fr 1fr;
      }
      .sh-feat { display: none; }
      .cmp-row {
        grid-template-columns: 1fr 1fr;
      }
      .cmp-cell-name {
        grid-column: 1 / -1;
        border-right: 0;
        border-bottom: 1px dashed var(--border);
        padding: 12px 14px;
      }
      .cmp-cell-val {
        flex-direction: column; align-items: flex-start; gap: 5px;
        padding: 10px 12px;
      }
      .cmp-cell-val::before {
        content: attr(data-col-label);
        font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;
        color: var(--muted);
      }
      .cmp-cell-val.is-growth::before { color: var(--violet-cta); }
      .cmp-cell-val.is-scale::before { color: var(--green-cta); }
      .info-grid { grid-template-columns: 1fr; }
      .fam-block { scroll-margin-top: 150px; }
    }
    @media (max-width: 520px) {
      .wrap { width: min(var(--max-w), calc(100% - 20px)); }
      .brand-tag { display: none; }
      .topbar-in { gap: 8px; }
      .nav-actions .btn { padding: 7px 11px; font-size: 12.5px; }
      .sh-plan { padding: 10px 10px; }
      .sh-plan-price { font-size: 11.5px; }
      .btn { white-space: normal; text-align: center; }
      .nav-actions .btn, .sh-plan .btn { white-space: nowrap; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="wrap topbar-in">
      <a class="brand" href="${esc(homeUrl)}">
        ${LOGO_SVG}
        <span>10xteam</span>
        <span class="brand-tag">Growth OS</span>
      </a>
      <nav class="nav-links" aria-label="Navegación principal">
        <a href="${esc(homeUrl)}">${esc(t.navHome)}</a>
        <a href="${esc(pricingUrl)}">${esc(t.navPlans)}</a>
        <a href="#matriz" class="is-active">${esc(t.navCompare)}</a>
        <a href="#integraciones">${esc(t.navInt)}</a>
      </nav>
      <div class="nav-actions">
        <a class="lang-pill" href="${esc(switchUrl)}">${esc(t.switchLabel)}</a>
        <a class="btn btn-violet" href="#early-access" data-pick-source="comparator_nav_neutral">${esc(t.navCta)}</a>
      </div>
    </div>
  </header>

  <section class="comp-hero">
    <div class="wrap">
      <span class="eyebrow">${esc(t.eyebrow)}</span>
      <h1>${esc(t.h1)}</h1>
      <p class="sub">${esc(t.sub)}</p>
      <div class="stat-strip">${esc(t.statLine)}</div>
      <p class="stat-note">${esc(t.statDisclaimer)}</p>
    </div>
  </section>

  <main class="wrap">
    <!-- TRANSVERSAL INTEGRATIONS CROSS-INDEX (CANONICAL ID REFERENCES, ZERO DUPLICATES) -->
    <section class="int-index" id="integraciones">
      <div class="int-index-head">
        <div>
          <h2>${esc(t.intTitle)}</h2>
          <p>${esc(t.intSub)}</p>
        </div>
        <button type="button" class="btn btn-outline" id="toggle-int-index" aria-expanded="false" aria-controls="int-index-body">
          ${isEn ? `Show ${integrationRows.length} integrations` : `Mostrar ${integrationRows.length} integraciones`}
        </button>
      </div>
      <div id="int-index-body" hidden>
        <div class="int-group-pills" role="group" aria-label="${esc(t.intTitle)}">
          <button type="button" class="pill-btn is-on" data-int-filter="all">${esc(t.intAll)} (${integrationRows.length})</button>
          ${inv.integration_groups
            .map((g) => {
              const cnt = integrationRows.filter((r) => r.integrationGroup === g.id).length;
              return `<button type="button" class="pill-btn" data-int-filter="${g.id}">${esc(isEn ? g.en : g.es)} (${cnt})</button>`;
            })
            .join("")}
        </div>
        <div class="int-index-grid">
          ${integrationRows
            .map((r) => {
              const loc = isEn ? r.en : r.es;
              const gLbl = isEn ? r.gLabelEn : r.gLabelEs;
              return `
                <div class="int-ref-item" data-int-card="${r.integrationGroup}">
                  <div class="int-ref-top">
                    <span class="int-ref-fam">${esc(famNameMap.get(r.fam) || "")}</span>
                    ${renderStateCell(r.gState, gLbl, isEn)}
                  </div>
                  <div class="int-ref-name">${esc(loc.name)}</div>
                  <a class="int-ref-link" href="#row-${r.id}" data-jump-row="${r.id}">${esc(t.intJump)}</a>
                </div>`;
            })
            .join("")}
        </div>
      </div>
    </section>

    <!-- CONTROLS: SEARCH, DIFFERENCES, 6-STATE FILTERS, EXPAND/COLLAPSE -->
    <section class="controls" id="matriz" aria-label="${isEn ? "Comparator filters" : "Filtros del comparador"}">
      <div class="controls-top">
        <input type="search" id="cmp-search" class="search-box" placeholder="${esc(t.searchPh)}" aria-label="${esc(t.searchPh)}">
        <button type="button" class="toggle-diff" id="cmp-diff-btn" aria-pressed="false">${esc(t.diffLabel)}</button>
        <button type="button" class="btn btn-outline" id="cmp-expand-all">${esc(t.expandAll)}</button>
        <button type="button" class="btn btn-outline" id="cmp-collapse-all">${esc(t.collapseAll)}</button>
      </div>
      <div class="state-filters" role="group" aria-label="${isEn ? "Filter by status" : "Filtrar por estado"}">
        <button type="button" class="pill-btn is-on" data-state-filter="all">${esc(t.allStates)}</button>
        ${Object.keys(t.states)
          .map(
            (st) => `
            <button type="button" class="pill-btn" data-state-filter="${st}">
              ${STATE_ICONS[st]}<span>${esc(t.states[st])}</span>
            </button>`
          )
          .join("")}
      </div>
      <div class="fam-jump-bar" aria-label="${isEn ? "Jump to family" : "Ir a familia"}">
        ${inv.families
          .map((f) => `<a href="#${f.id}" data-jump-fam="${f.id}">${esc(isEn ? f.shortEn : f.shortEs)}</a>`)
          .join("")}
      </div>
    </section>

    <!-- STICKY LIGHT HEADER -->
    <div class="sticky-head" role="region" aria-label="${isEn ? "Plan columns" : "Columnas de planes"}">
      <div class="sh-feat">
        <strong>${esc(t.colFeature)}</strong>
        <span id="cmp-visible-count">${inv.stats.total_canonical_rows} / ${inv.stats.total_canonical_rows}</span>
      </div>
      <div class="sh-plan is-growth">
        <div class="sh-plan-top">
          <span class="sh-plan-name">${esc(t.colGrowth)}</span>
          <span class="sh-plan-price">${esc(t.colGrowthPrice)}</span>
        </div>
        <a class="btn btn-violet" href="#early-access" data-pick-plan="growth" data-pick-source="comparator_sticky_growth">${esc(t.colGrowthCta)}</a>
      </div>
      <div class="sh-plan is-scale">
        <div class="sh-plan-top">
          <span class="sh-plan-name">${esc(t.colScale)}</span>
          <span class="sh-plan-price">${esc(t.colScalePrice)}</span>
        </div>
        <a class="btn btn-green" href="#early-access" data-pick-plan="scale" data-pick-source="comparator_sticky_scale">${esc(t.colScaleCta)}</a>
      </div>
    </div>

    <!-- MATRIX BODY -->
    <div class="matrix-wrap">
      ${familiesHtml}
      <div class="empty-state" id="cmp-empty" hidden>
        <p>${esc(t.noResults)}</p>
        <button type="button" class="btn btn-outline" id="cmp-clear-btn">${esc(t.clearFilters)}</button>
      </div>
    </div>

    <section class="meth-box">
      <h3>${esc(t.methTitle)}</h3>
      <p>${esc(isEn ? inv.refs_methodology.en : inv.refs_methodology.es)}</p>
      <p style="margin-top:8px;">
        ${isEn
          ? "* Capabilities marked with an asterisk depend on diagnostic validation, technical certification, third-party accounts/permissions, country coverage, or separate usage billing. All prices in MXN before VAT."
          : "* Las capacidades marcadas con asterisco dependen de validación en diagnóstico, certificación técnica, cuentas/permisos de terceros, país o consumo independiente. Todos los precios en MXN antes de IVA."}
      </p>
    </section>

    <section class="closing-strip">
      <div>
        <h2>${esc(t.closingTitle)}</h2>
      </div>
      <div class="closing-btns">
        <a class="btn btn-outline" href="${esc(pricingUrl)}">${esc(t.closingBack)}</a>
        <a class="btn btn-violet" href="#early-access" data-pick-source="comparator_closing_neutral">${esc(t.closingNeutral)}</a>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="wrap footer-in">
      <span>10xteam Growth OS · ${isEn ? "All prices in MXN before VAT" : "Precios en MXN antes de IVA"}</span>
      <div style="display:flex;gap:16px;flex-wrap:wrap;">
        <a href="${esc(homeUrl)}">${esc(t.navHome)}</a>
        <a href="${esc(pricingUrl)}">${esc(t.navPlans)}</a>
      </div>
    </div>
  </footer>

  <script>
  (function(){
    var searchEl = document.getElementById('cmp-search');
    var diffBtn = document.getElementById('cmp-diff-btn');
    var expandBtn = document.getElementById('cmp-expand-all');
    var collapseBtn = document.getElementById('cmp-collapse-all');
    var clearBtn = document.getElementById('cmp-clear-btn');
    var emptyEl = document.getElementById('cmp-empty');
    var visibleCountEl = document.getElementById('cmp-visible-count');
    var stateBtns = Array.prototype.slice.call(document.querySelectorAll('[data-state-filter]'));
    var rows = Array.prototype.slice.call(document.querySelectorAll('.cmp-row'));
    var famBlocks = Array.prototype.slice.call(document.querySelectorAll('[data-fam-block]'));
    var totalRows = rows.length;
    var activeState = 'all';
    var onlyDiff = false;

    function norm(s) {
      return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    }

    function applyFilters() {
      var q = norm(searchEl ? searchEl.value : '');
      var terms = q ? q.split(/\s+/).filter(Boolean) : [];
      var shown = 0;

      rows.forEach(function(r) {
        var okDiff = !onlyDiff || r.getAttribute('data-diff') === '1';
        var okState = activeState === 'all' ||
          r.getAttribute('data-gstate') === activeState ||
          r.getAttribute('data-sstate') === activeState;
        var okSearch = true;
        if (terms.length) {
          var hay = r.getAttribute('data-search') || '';
          for (var i = 0; i < terms.length; i++) {
            if (hay.indexOf(terms[i]) === -1) { okSearch = false; break; }
          }
        }
        var vis = okDiff && okState && okSearch;
        r.hidden = !vis;
        if (vis) shown++;
      });

      famBlocks.forEach(function(fb) {
        var modGroups = fb.querySelectorAll('[data-mod-group]');
        var famShown = 0;
        modGroups.forEach(function(mg) {
          var mgVis = mg.querySelectorAll('.cmp-row:not([hidden])').length;
          mg.hidden = mgVis === 0;
          famShown += mgVis;
        });
        fb.hidden = famShown === 0;
        var cntEl = fb.querySelector('[data-fam-count]');
        if (cntEl) cntEl.textContent = famShown + (${isEn ? "' capabilities'" : "' capacidades'"});
      });

      if (visibleCountEl) visibleCountEl.textContent = shown + ' / ' + totalRows;
      if (emptyEl) emptyEl.hidden = shown > 0;
    }

    if (searchEl) searchEl.addEventListener('input', applyFilters);
    if (diffBtn) diffBtn.addEventListener('click', function() {
      onlyDiff = !onlyDiff;
      diffBtn.classList.toggle('is-on', onlyDiff);
      diffBtn.setAttribute('aria-pressed', onlyDiff ? 'true' : 'false');
      applyFilters();
    });
    stateBtns.forEach(function(b) {
      b.addEventListener('click', function() {
        activeState = b.getAttribute('data-state-filter') || 'all';
        stateBtns.forEach(function(x) { x.classList.toggle('is-on', x === b); });
        applyFilters();
      });
    });
    if (clearBtn) clearBtn.addEventListener('click', function() {
      if (searchEl) searchEl.value = '';
      onlyDiff = false;
      activeState = 'all';
      if (diffBtn) { diffBtn.classList.remove('is-on'); diffBtn.setAttribute('aria-pressed', 'false'); }
      stateBtns.forEach(function(x) { x.classList.toggle('is-on', x.getAttribute('data-state-filter') === 'all'); });
      applyFilters();
    });

    function setFamOpen(famId, open) {
      var btn = document.querySelector('[data-fam-toggle="' + famId + '"]');
      var body = document.getElementById('body-' + famId);
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (body) body.hidden = !open;
    }
    document.querySelectorAll('[data-fam-toggle]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var id = btn.getAttribute('data-fam-toggle');
        setFamOpen(id, btn.getAttribute('aria-expanded') !== 'true');
      });
    });
    if (expandBtn) expandBtn.addEventListener('click', function() {
      famBlocks.forEach(function(fb) { setFamOpen(fb.getAttribute('data-fam-block'), true); });
    });
    if (collapseBtn) collapseBtn.addEventListener('click', function() {
      famBlocks.forEach(function(fb) { setFamOpen(fb.getAttribute('data-fam-block'), false); });
    });

    // Info drawer toggles
    document.querySelectorAll('[data-info-toggle]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var id = btn.getAttribute('data-info-toggle');
        var drawer = document.getElementById(id);
        if (!drawer) return;
        var next = drawer.hidden;
        drawer.hidden = !next;
        btn.setAttribute('aria-expanded', next ? 'true' : 'false');
      });
    });

    // Transversal integrations cross-index toggle & filters
    var intToggle = document.getElementById('toggle-int-index');
    var intBody = document.getElementById('int-index-body');
    var intFilterBtns = Array.prototype.slice.call(document.querySelectorAll('[data-int-filter]'));
    var intCards = Array.prototype.slice.call(document.querySelectorAll('[data-int-card]'));
    function setIntOpen(open) {
      if (!intBody || !intToggle) return;
      intBody.hidden = !open;
      intToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      intToggle.textContent = open
        ? ${isEn ? "'Hide integrations index'" : "'Ocultar índice de integraciones'"}
        : ${isEn ? `'Show ${integrationRows.length} integrations'` : `'Mostrar ${integrationRows.length} integraciones'`};
    }
    if (intToggle) intToggle.addEventListener('click', function() { setIntOpen(intBody.hidden); });
    if (window.location.hash === '#integraciones') setIntOpen(true);

    intFilterBtns.forEach(function(b) {
      b.addEventListener('click', function() {
        var g = b.getAttribute('data-int-filter');
        intFilterBtns.forEach(function(x) { x.classList.toggle('is-on', x === b); });
        intCards.forEach(function(c) {
          c.hidden = g !== 'all' && c.getAttribute('data-int-card') !== g;
        });
      });
    });

    // Jump from integrations cross-index directly to canonical row (expands family + opens info + highlights!)
    document.querySelectorAll('[data-jump-row]').forEach(function(a) {
      a.addEventListener('click', function(e) {
        var id = a.getAttribute('data-jump-row');
        var row = document.getElementById('row-' + id);
        if (!row) return;
        var fam = row.getAttribute('data-fam');
        if (fam) setFamOpen(fam, true);
        if (row.hidden && clearBtn) clearBtn.click();
        row.classList.add('is-highlight');
        setTimeout(function() { row.classList.remove('is-highlight'); }, 2200);
      });
    });
    document.querySelectorAll('[data-jump-fam]').forEach(function(a) {
      a.addEventListener('click', function() {
        var fam = a.getAttribute('data-jump-fam');
        if (fam) setFamOpen(fam, true);
      });
    });
  })();
  </script>
</body>
</html>`;
}


export function generateComparatorPages() {
  const written = [];
  for (const lang of ["es", "en"]) {
    const html = renderComparatorHtml(lang);
    const outPath = path.join(PUBLIC_DIR, `propuesta-comparador-v11-${lang}.html`);
    fs.writeFileSync(outPath, html, "utf8");
    written.push({ lang, outPath, bytes: html.length });
    console.log(`[comparator] Wrote ${path.relative(ROOT, outPath)} (${html.length} bytes)`);
  }
  return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generateComparatorPages();
}
