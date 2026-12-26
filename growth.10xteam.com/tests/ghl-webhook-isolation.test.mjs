import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  IsolationError,
  assertIsolatedSupabaseTarget,
  assertStatelessWebhookEnv,
  parseStrictPublicOrigin,
  resolveRuntimeEnv,
  validOAuthReturnStrict,
} from "../src/lib/security/env-isolation.ts";
import { receiveMarketplaceWebhook } from "../src/lib/ghl/webhook.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "..");

const PROD_REF = "rasnxpsmzmdyradclxtb";
const LAB_REF = "labfreeproj000000001";

const previous = generateKeyPairSync("ed25519");
const current = generateKeyPairSync("ed25519");
const testKeys = [
  { name: "2026-12", key: current.publicKey },
  { name: "previous", key: previous.publicKey },
];

const signBytes = (bytes, keyPair) =>
  sign(null, bytes, keyPair.privateKey).toString("base64");

test("ChatGPT V2 #1: production without ONBOARDING_PUBLIC_ORIGIN fails closed (503)", () => {
  const base = {
    VERCEL_ENV: "production",
    NEXT_PUBLIC_SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
    PRODUCTION_SUPABASE_REF: PROD_REF,
  };
  assert.throws(
    () => assertIsolatedSupabaseTarget(base),
    (e) => e instanceof IsolationError && e.status === 503 && e.code === "MISSING_PUBLIC_ORIGIN",
  );
  assert.throws(
    () => assertIsolatedSupabaseTarget({ ...base, ONBOARDING_PUBLIC_ORIGIN: "" }),
    (e) => e instanceof IsolationError && e.status === 503 && e.code === "MISSING_PUBLIC_ORIGIN",
  );
  assert.equal(
    validOAuthReturnStrict(
      "https://growth.10xteam.com.mx/api/connections/callback",
      "https://growth.10xteam.com.mx/api/connections/callback",
      { runtimeEnv: "production", expectedPublicOrigin: "" },
    ),
    false,
  );
});

test("ChatGPT V2 #2: HTTP/HTTPS localhost/loopback callback in production or preview fails closed", () => {
  const loopbacks = [
    "http://localhost:3000/api/connections/callback",
    "https://localhost:3000/api/connections/callback",
    "http://127.0.0.1:3000/api/connections/callback",
    "http://[::1]:3000/api/connections/callback",
    "http://[::ffff:127.0.0.1]:3000/api/connections/callback",
    "http://0.0.0.0:3000/api/connections/callback",
    "http://sub.localhost:3000/api/connections/callback",
  ];
  for (const url of loopbacks) {
    const origin = new URL(url).origin;
    assert.equal(
      validOAuthReturnStrict(url, url, {
        runtimeEnv: "production",
        requireHttps: true,
        allowLoopback: true,
        expectedPublicOrigin: origin,
      }),
      false,
    );
    assert.equal(
      validOAuthReturnStrict(url, url, {
        runtimeEnv: "preview",
        requireHttps: true,
        allowLoopback: true,
        expectedPublicOrigin: origin,
      }),
      false,
    );
  }
  assert.throws(
    () =>
      assertIsolatedSupabaseTarget(
        {
          VERCEL_ENV: "production",
          NEXT_PUBLIC_SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
          PRODUCTION_SUPABASE_REF: PROD_REF,
          ONBOARDING_PUBLIC_ORIGIN: "http://localhost:3000",
        },
        {
          requireCallbackMatch: true,
          requestUrl: "http://localhost:3000/api/connections/callback",
          redirectUri: "http://localhost:3000/api/connections/callback",
        },
      ),
    (e) => e instanceof IsolationError && e.status === 503 && e.code === "PROD_LOOPBACK_ORIGIN_FORBIDDEN",
  );
});

test("ChatGPT V2 #3: unknown VERCEL_ENV or missing runtime env fails closed (503) and never defaults to LAB", () => {
  for (const unknown of ["staging", "prod", "canary", "qa", "custom", "", "   "]) {
    assert.throws(
      () =>
        assertIsolatedSupabaseTarget({
          VERCEL_ENV: unknown,
          NEXT_PUBLIC_SUPABASE_URL: `https://${LAB_REF}.supabase.co`,
          PRODUCTION_SUPABASE_REF: PROD_REF,
          LAB_SUPABASE_ALLOWED_REFS: LAB_REF,
        }),
      (e) => e instanceof IsolationError && e.status === 503 && e.code === "UNKNOWN_VERCEL_ENV",
    );
    assert.throws(
      () => assertStatelessWebhookEnv({ VERCEL_ENV: unknown, GHL_WEBHOOK_MODE: "location_update_only" }),
      (e) => e instanceof IsolationError && e.status === 503 && e.code === "UNKNOWN_VERCEL_ENV",
    );
  }
  assert.throws(
    () => resolveRuntimeEnv({ VERCEL: "1", NODE_ENV: "development" }),
    (e) => e instanceof IsolationError && e.status === 503 && e.code === "MISSING_VERCEL_ENV",
  );
  assert.throws(
    () => resolveRuntimeEnv({}),
    (e) => e instanceof IsolationError && e.status === 503 && e.code === "UNKNOWN_RUNTIME_ENV",
  );
  assert.throws(
    () => parseStrictPublicOrigin("http://[::ffff:127.0.0.1]:3000", { runtimeEnv: "production" }),
    (e) => e instanceof IsolationError && e.status === 503 && e.code === "PROD_LOOPBACK_ORIGIN_FORBIDDEN",
  );
});

test("wave1a mode=location_update_only accepts signed LocationUpdate without persistence and rejects persistent events (503)", async (t) => {
  t.mock.method(console, "info", () => {});
  let persistCalls = 0;
  const ctx = {
    company: "agency-lab-1",
    locations: "loc-sandbox-1",
    app: "app-test-1",
    mode: "location_update_only",
  };

  const locPayload = Buffer.from(
    JSON.stringify({
      type: "LocationUpdate",
      id: "loc-sandbox-1",
      companyId: "agency-lab-1",
      webhookId: "wh-loc-1",
    }),
  );
  const resOk = await receiveMarketplaceWebhook(
    new Request("https://preview.invalid/api/ghl/webhook", {
      method: "POST",
      headers: { "x-ghl-signature": signBytes(locPayload, previous) },
      body: locPayload,
    }),
    ctx,
    async () => {
      persistCalls += 1;
    },
    testKeys,
  );
  assert.equal(resOk.status, 204);
  assert.equal(persistCalls, 0);

  for (const persistentEvent of [
    { type: "AppointmentCreate", locationId: "loc-sandbox-1", webhookId: "w1" },
    { type: "ContactCreate", locationId: "loc-sandbox-1", webhookId: "w2" },
    { type: "OpportunityCreate", locationId: "loc-sandbox-1", webhookId: "w3" },
    { type: "INSTALL", locationId: "loc-sandbox-1", appId: "app-test-1", webhookId: "w4" },
    { type: "UNINSTALL", locationId: "loc-sandbox-1", appId: "app-test-1", webhookId: "w5" },
  ]) {
    const bytes = Buffer.from(JSON.stringify(persistentEvent));
    const res = await receiveMarketplaceWebhook(
      new Request("https://preview.invalid/api/ghl/webhook", {
        method: "POST",
        headers: { "x-ghl-signature": signBytes(bytes, current) },
        body: bytes,
      }),
      ctx,
      async () => {
        persistCalls += 1;
      },
      testKeys,
    );
    assert.equal(res.status, 503, `Persistent event ${persistentEvent.type} must return 503 in location_update_only`);
    assert.equal(res.headers.get("x-webhook-correlation"), null);
  }
  assert.equal(persistCalls, 0);

  // Invalid mode fails closed
  const resBadMode = await receiveMarketplaceWebhook(
    new Request("https://preview.invalid/api/ghl/webhook", {
      method: "POST",
      headers: { "x-ghl-signature": signBytes(locPayload, current) },
      body: locPayload,
    }),
    { ...ctx, mode: "invalid_mode" },
    async () => {
      persistCalls += 1;
    },
    testKeys,
  );
  assert.equal(resBadMode.status, 503);
  assert.equal(persistCalls, 0);
});

test("full LocationUpdate execution path (proxy, next.config, route, handler) is 100% stateless with zero Supabase imports or env vars", async (t) => {
  t.mock.method(console, "info", () => {});

  // 1. Static audit of middleware/proxy, next.config, route.ts, webhook.ts, env-isolation.ts
  const proxySrc = await readFile(path.join(appRoot, "src/proxy.ts"), "utf8");
  assert.match(proxySrc, /matcher:\s*\["\/",\s*"\/team\/:path\*"\]/);
  assert.doesNotMatch(proxySrc, /\/api\/ghl\/webhook|@supabase|supabase\/service/);

  const nextCfgSrc = await readFile(path.join(appRoot, "next.config.ts"), "utf8");
  assert.doesNotMatch(nextCfgSrc, /\/api\/ghl\/webhook|@supabase|supabase/);

  const routeSrc = await readFile(
    path.join(appRoot, "src/app/api/ghl/webhook/route.ts"),
    "utf8",
  );
  assert.doesNotMatch(routeSrc, /supabase/);

  const webhookSrc = await readFile(path.join(appRoot, "src/lib/ghl/webhook.ts"), "utf8");
  assert.doesNotMatch(webhookSrc, /supabase/);

  const isoSrc = await readFile(
    path.join(appRoot, "src/lib/security/env-isolation.ts"),
    "utf8",
  );
  assert.doesNotMatch(isoSrc, /import\s+/);

  // 2. Runtime import trap proving ZERO @supabase or lib/supabase/service loads on LocationUpdate
  let supabaseImportAttempts = 0;
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.includes("supabase")) {
        supabaseImportAttempts += 1;
        throw new Error(`FORBIDDEN_SUPABASE_IMPORT:${specifier}`);
      }
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        const abs = path.join(appRoot, "src", rel.endsWith(".ts") ? rel : `${rel}.ts`);
        return { url: pathToFileURL(abs).href, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });

  try {
    const handlerMod = await import(
      pathToFileURL(path.join(appRoot, "src/lib/ghl/webhook-handler.ts")).href +
        `?statelessCheck=${Date.now()}`
    );
    const routeMod = await import(
      pathToFileURL(path.join(appRoot, "src/app/api/ghl/webhook/route.ts")).href +
        `?statelessCheck=${Date.now()}`
    );

    assert.equal(supabaseImportAttempts, 0, "Importing route.ts & webhook-handler.ts must load ZERO Supabase modules");
    assert.equal(routeMod.runtime, "nodejs");

    const cleanPreviewEnv = {
      VERCEL: "1",
      VERCEL_ENV: "preview",
      GHL_WEBHOOK_MODE: "location_update_only",
      GHL_COMPANY_ID: "agency-lab-1",
      GHL_WEBHOOK_LOCATION_IDS: "loc-sandbox-1",
      GHL_WEBHOOK_APP_ID: "app-test-1",
      // Zero NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / NEXT_PUBLIC_SUPABASE_ANON_KEY
    };

    const payload = {
      type: "LocationUpdate",
      id: "loc-sandbox-1",
      companyId: "agency-lab-1",
      webhookId: "delivery-stateless-001",
    };
    const raw = Buffer.from(JSON.stringify(payload));
    const expectedDigest = createHash("sha256")
      .update(JSON.stringify([payload.companyId, payload.id, payload.type, payload.webhookId]))
      .digest("hex");

    // Pre-cutover (`previous`) and post-cutover (`2026-12`) succeed with ZERO Supabase vars or imports
    for (const keyPair of [previous, current]) {
      const resp = await handlerMod.handleMarketplaceWebhookPost(
        new Request("https://preview.invalid/api/ghl/webhook", {
          method: "POST",
          headers: { "x-ghl-signature": signBytes(raw, keyPair) },
          body: raw,
        }),
        cleanPreviewEnv,
        testKeys,
      );
      assert.equal(resp.status, 204);
      assert.equal(resp.headers.get("x-webhook-correlation"), expectedDigest);
      assert.equal(supabaseImportAttempts, 0);
    }

    // Preview with leaked Supabase env var in location_update_only -> 503 BEFORE verification/persistence
    const leakedResp = await handlerMod.handleMarketplaceWebhookPost(
      new Request("https://preview.invalid/api/ghl/webhook", {
        method: "POST",
        headers: { "x-ghl-signature": signBytes(raw, current) },
        body: raw,
      }),
      {
        ...cleanPreviewEnv,
        NEXT_PUBLIC_SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
      },
      testKeys,
    );
    assert.equal(leakedResp.status, 503);
    assert.equal(supabaseImportAttempts, 0);

    // Unknown VERCEL_ENV -> 503 fail closed
    const unknownEnvResp = await handlerMod.handleMarketplaceWebhookPost(
      new Request("https://preview.invalid/api/ghl/webhook", {
        method: "POST",
        headers: { "x-ghl-signature": signBytes(raw, current) },
        body: raw,
      }),
      { ...cleanPreviewEnv, VERCEL_ENV: "staging" },
      testKeys,
    );
    assert.equal(unknownEnvResp.status, 503);
    assert.equal(supabaseImportAttempts, 0);

    // Control check: persistent event in mode=full with valid LAB env triggers dynamic import trap (proves trap is active!)
    const contactRaw = Buffer.from(
      JSON.stringify({
        type: "ContactCreate",
        locationId: "loc-sandbox-1",
        webhookId: "delivery-control-trap",
      }),
    );
    const trappedResp = await handlerMod.handleMarketplaceWebhookPost(
      new Request("https://preview.invalid/api/ghl/webhook", {
        method: "POST",
        headers: { "x-ghl-signature": signBytes(contactRaw, current) },
        body: contactRaw,
      }),
      {
        VERCEL: "1",
        VERCEL_ENV: "preview",
        GHL_WEBHOOK_MODE: "full",
        GHL_COMPANY_ID: "agency-lab-1",
        GHL_WEBHOOK_LOCATION_IDS: "loc-sandbox-1",
        NEXT_PUBLIC_SUPABASE_URL: `https://${LAB_REF}.supabase.co`,
        PRODUCTION_SUPABASE_REF: PROD_REF,
        LAB_SUPABASE_ALLOWED_REFS: LAB_REF,
      },
      testKeys,
    );
    assert.equal(trappedResp.status, 503);
    assert.equal(supabaseImportAttempts, 1, "Control check confirms dynamic Supabase import trap works");
  } finally {
    hooks.deregister();
  }
});
