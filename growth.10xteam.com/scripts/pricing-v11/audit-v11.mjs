import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const DATA_DIR = path.join(ROOT, "data/pricing-v11");
const PUBLIC_DIR = path.join(ROOT, "public");

const VALID_STATES = new Set(["incluido", "consumo", "opcional", "beta", "pendiente", "no_incluido"]);
const VALID_CERT = new Set(["certificado", "prueba en demo", "documentación", "integración propia pendiente"]);
const BANNED_PUBLIC_RE = /\b(GoHighLevel|HighLevel|LeadConnector|GHL|Shopify|WooCommerce|Calendly|Zapier|Jobber|HubSpot|Salesforce|Zoho|Odoo|Systeme\.io|Wix|Typeform|AdEspresso|Manychat|PandaDoc|Mailchimp|Buffer|NiceJob|Copilot Studio|Asana|Freshdesk|Brand24|Adalo|Booqable|Klaviyo|Zendesk|Pipedrive|ClickUp|parconfirmado|forconfirmed)\b/gi;
const DARK_BG_RE = /background(?:-color)?:\s*(?:#0[0-9a-f]{5}|#1[0-9a-f]{5}|#000\b|black\b|rgb\(\s*[0-3]?[0-9]\s*,)/gi;
const INTERNAL_VISIBLE_RE = /\b(V10\.2|V10\.1|V10|V11|rd-\d+|V11-F\d+|V11-C\d+)\b/g;

export function runAudit() {
  const errors = [];
  const catalog = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "catalog.json"), "utf8"));
  const caps = catalog.capabilities || [];
  const familyIds = new Set((catalog.families || []).map((f) => f.id));
  const intGroupIds = new Set((catalog.integration_groups || []).map((g) => g.id));

  // 1. Catalog schema & uniqueness checks
  const seenIds = new Set();
  const seenEsNames = new Set();
  const seenEsBenefits = new Set();
  const seenEsExamples = new Set();

  for (const c of caps) {
    if (!c.id || seenIds.has(c.id)) errors.push(`Duplicate or missing capability ID: ${c.id}`);
    seenIds.add(c.id);
    if (!familyIds.has(c.family)) errors.push(`${c.id}: unknown family ${c.family}`);
    if (!VALID_STATES.has(c.commercial_availability?.growth?.state)) errors.push(`${c.id}: invalid growth state`);
    if (!VALID_STATES.has(c.commercial_availability?.scale?.state)) errors.push(`${c.id}: invalid scale state`);
    if (!VALID_CERT.has(c.certification_status)) errors.push(`${c.id}: invalid certification_status ${c.certification_status}`);
    if (c.integrations?.is_integration && !intGroupIds.has(c.integrations.group)) {
      errors.push(`${c.id}: unknown integration group ${c.integrations.group}`);
    }
    const nEs = (c.content?.es?.name || "").trim().toLowerCase();
    const bEs = (c.content?.es?.benefit || "").trim().toLowerCase();
    const eEs = (c.content?.es?.example || "").trim().toLowerCase();
    if (!nEs || seenEsNames.has(nEs)) errors.push(`${c.id}: duplicate or empty ES name`);
    if (!bEs || seenEsBenefits.has(bEs)) errors.push(`${c.id}: duplicate or empty ES benefit`);
    if (!eEs || seenEsExamples.has(eEs)) errors.push(`${c.id}: duplicate or empty ES example`);
    seenEsNames.add(nEs);
    seenEsBenefits.add(bEs);
    seenEsExamples.add(eEs);
  }

  // 2. Public HTML hygiene checks
  const htmlFiles = [
    "propuesta-editorial-v11-es.html",
    "propuesta-editorial-v11-en.html",
    "propuesta-comparador-v11-es.html",
    "propuesta-comparador-v11-en.html",
  ];

  for (const fname of htmlFiles) {
    const full = path.join(PUBLIC_DIR, fname);
    if (!fs.existsSync(full)) {
      errors.push(`Missing generated HTML: ${fname}`);
      continue;
    }
    const html = fs.readFileSync(full, "utf8");
    const banned = html.match(BANNED_PUBLIC_RE) || [];
    const darkBg = html.match(DARK_BG_RE) || [];
    const visibleText = html
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]+>/g, " ");
    const internalVisible = visibleText.match(INTERNAL_VISIBLE_RE) || [];

    if (banned.length) errors.push(`${fname}: banned terms found: ${[...new Set(banned)].join(", ")}`);
    if (darkBg.length) errors.push(`${fname}: dark background rules found (${darkBg.length})`);
    if (internalVisible.length) errors.push(`${fname}: internal tokens visible: ${[...new Set(internalVisible)].join(", ")}`);
  }

  if (errors.length) {
    console.error("[audit] FAILED:\n - " + errors.join("\n - "));
    process.exit(1);
  }

  const intCount = caps.filter((c) => c.integrations?.is_integration).length;
  console.log(
    `[audit] PASSED: ${caps.length} unique capabilities, ${catalog.families.length} families, ${intCount} cross-indexed integrations, 4 HTML files clean (0 banned terms, 0 dark backgrounds, 0 internal strings).`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runAudit();
}
