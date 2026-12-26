import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import {
  receiveMarketplaceWebhook,
  signingKeys,
} from "../src/lib/ghl/webhook.ts";

const previous = generateKeyPairSync("ed25519");
const current = generateKeyPairSync("ed25519");
const other = generateKeyPairSync("ed25519");
const testKeys = [
  { name: "new-test-key", key: current.publicKey },
  { name: "old-test-key", key: previous.publicKey },
];
const context = {
  company: "agency",
  locations: "location-A, location-B",
  app: "app",
};
const event = {
  type: "AppointmentCreate",
  locationId: "location-A",
  webhookId: "delivery-1",
};
const raw = Buffer.from(JSON.stringify(event, null, 2) + "\n");
const signature = (bytes, key) =>
  sign(null, bytes, key.privateKey).toString("base64");

async function deliver(options = {}) {
  const bytes = options.bytes ?? raw;
  const headers = new Headers(options.headers);
  if (options.sig !== null)
    headers.set(
      "x-ghl-signature",
      options.sig ?? signature(bytes, options.key ?? current),
    );
  const request = new Request("https://local.invalid/", {
    method: "POST",
    headers,
    body: bytes,
  });
  const receipts = [];
  const response = await receiveMarketplaceWebhook(
    request,
    options.context ?? context,
    options.persist ??
      (async (value) => {
        receipts.push(value);
      }),
    options.keys ?? testKeys,
  );
  assert.equal(await response.text(), "");
  assert.equal(response.headers.get("set-cookie"), null);
  const correlation = response.headers.get("x-webhook-correlation");
  if (response.status === 204) assert.match(correlation, /^[a-f0-9]{64}$/);
  else assert.equal(correlation, null);
  if (options.onResponse) options.onResponse(response);
  return { status: response.status, receipts };
}

test("official signingKeys contains exclusively 2026-12 and retires the previous key", () => {
  const expectedNewSpki =
    "MCowBQYDK2VwAyEAzhX2Zu2n99HuGVhwjXS13e9gkypdaI/p6YN8XLpFLOY=";
  const retiredSpki =
    "MCowBQYDK2VwAyEAi2HR1srL4o18O8BRa7gVJY7G7bupbN3H9AwJrHCDiOg=";
  assert.equal(signingKeys.length, 1);
  assert.equal(signingKeys[0].name, "2026-12");
  const activeSpki = signingKeys[0].key
    .export({ type: "spki", format: "der" })
    .toString("base64");
  assert.equal(activeSpki, expectedNewSpki);
  assert.notEqual(activeSpki, retiredSpki);
});

for (const [name, key] of [
  ["previous", previous],
  ["new", current],
]) {
  test("accepts the " + name + " local key on the original bytes", async () => {
    const result = await deliver({ key });
    assert.equal(result.status, 204);
    assert.equal(result.receipts.length, 1);
  });
}
for (const [name, options, status] of [
  [
    "missing signature despite shared header",
    { sig: null, headers: { "x-ghl-webhook-secret": "fixture" } },
    401,
  ],
  ["foreign key", { key: other }, 401],
  [
    "reserialized JSON",
    { bytes: Buffer.from(JSON.stringify(event)), sig: signature(raw, current) },
    401,
  ],
  [
    "unsigned invalid JSON",
    { bytes: Buffer.from("!"), sig: signature(raw, current) },
    401,
  ],
  ["malformed base64", { sig: "N/A" }, 401],
  ["signed invalid UTF-8", { bytes: Buffer.from([0x22, 0xff, 0x22]) }, 400],
  ["signed invalid JSON", { bytes: Buffer.from("{") }, 400],
  [
    "oversize bytes without content-length",
    { bytes: Buffer.alloc(100001) },
    413,
  ],
  ["declared oversize", { headers: { "content-length": "100001" } }, 413],
  ["missing binding configuration", { context: {} }, 503],
  [
    "foreign location",
    { context: { ...context, locations: "location-C" } },
    403,
  ],
  ["official keyring rejects a local signature", { keys: signingKeys }, 401],
  ["retired test key", { keys: testKeys.slice(0, 1), key: previous }, 401],
]) {
  test(name, async () =>
    assert.deepEqual(await deliver(options), { status, receipts: [] }),
  );
}
for (const [name, fields, status, writes] of [
  ["other company", { companyId: "foreign" }, 403, 0],
  ["other app", { type: "INSTALL", appId: "foreign" }, 403, 0],
  ["missing lifecycle app", { type: "INSTALL" }, 403, 0],
  [
    "location uninstall without company",
    { type: "UNINSTALL", appId: "app" },
    204,
    1,
  ],
  [
    "company lifecycle",
    {
      type: "INSTALL",
      appId: "app",
      companyId: "agency",
      locationId: undefined,
    },
    204,
    0,
  ],
  ["unknown signed event", { type: "Unknown" }, 403, 0],
  ["custom workflow event", { type: "trial_activated" }, 403, 0],
  ["invalid delivery id", { webhookId: {} }, 400, 0],
  ["missing location", { locationId: undefined }, 400, 0],
]) {
  test(name, async () => {
    const result = await deliver({
      bytes: Buffer.from(JSON.stringify({ ...event, ...fields })),
    });
    assert.equal(result.status, status);
    assert.equal(result.receipts.length, writes);
  });
}
test("identical delivery ID survives reformatting and a key change", async () => {
  const a = await deliver({ key: previous });
  const b = await deliver({ bytes: Buffer.from(JSON.stringify(event)) });
  assert.deepEqual(a.receipts, b.receipts);
});
test("digest is scoped to the location and falls back to raw bytes without a delivery ID", async () => {
  async function digest(locationId, webhookId, marker) {
    const bytes = Buffer.from(
      JSON.stringify({ ...event, locationId, webhookId, marker }),
    );
    return (await deliver({ bytes })).receipts[0].p_digest;
  }
  assert.notEqual(
    await digest("location-A", "id", 1),
    await digest("location-B", "id", 1),
  );
  assert.equal(
    await digest("location-A", undefined, 1),
    await digest("location-A", undefined, 1),
  );
  assert.notEqual(
    await digest("location-A", undefined, 1),
    await digest("location-A", undefined, 2),
  );
});
test("transient storage failure asks for retry and the retry can succeed", async () => {
  assert.equal(
    (
      await deliver({
        persist: async () => {
          throw Error("private detail");
        },
      })
    ).status,
    503,
  );
  assert.equal((await deliver()).status, 204);
});

const update = {
  type: "LocationUpdate",
  id: "location-A",
  companyId: "agency",
  name: "Synthetic Business",
  email: "fixture@example.invalid",
};

for (const [name, fields, status] of [
  ["foreign company", { companyId: "other" }, 403],
  ["foreign id", { id: "other" }, 403],
  ["foreign id plus allowed alias", { id: "other", locationId: "location-A" }, 403],
  ["conflicting locationId", { locationId: "location-B" }, 403],
  ["missing id despite alias", { id: undefined, locationId: "location-A" }, 400],
  ["malformed id", { id: ["location-A"] }, 400],
  ["missing company", { companyId: undefined }, 400],
  ["malformed company", { companyId: null }, 400],
  ["invalid webhookId", { webhookId: ["invalid"] }, 400],
  ["foreign app", { appId: "other" }, 403],
]) {
  test("LocationUpdate: " + name, async (t) => {
    const log = t.mock.method(console, "info", () => {});
    const result = await deliver({ bytes: Buffer.from(JSON.stringify({ ...update, ...fields })) });
    assert.deepEqual(result, { status, receipts: [] });
    assert.equal(log.mock.callCount(), 0);
  });
}

test("LocationUpdate fails closed without an explicit tenant binding", async (t) => {
  const bytes = Buffer.from(JSON.stringify(update));
  const log = t.mock.method(console, "info", () => {});
  for (const binding of [{ company: "agency" }, { locations: "location-A" }]) {
    assert.deepEqual(await deliver({ bytes, context: binding }), { status: 503, receipts: [] });
  }
  assert.equal(log.mock.callCount(), 0);
});

test("LocationUpdate logs only the verified generation and scoped delivery digest, without persistence", async (t) => {
  const log = t.mock.method(console, "info", () => {});
  const payload = { ...update, webhookId: "synthetic-delivery" };
  const digest = createHash("sha256")
    .update(JSON.stringify([payload.companyId, payload.id, payload.type, payload.webhookId]))
    .digest("hex");
  for (const [key, label, spacing] of [[previous, "old-test-key", 0], [current, "new-test-key", 2]]) {
    const result = await deliver({
      key,
      bytes: Buffer.from(JSON.stringify(payload, null, spacing)),
      headers: { "x-webhook-correlation": "untrusted", "x-request-id": "untrusted" },
      onResponse: (r) => assert.equal(r.headers.get("x-webhook-correlation"), digest),
    });
    assert.deepEqual(result, { status: 204, receipts: [] });
    assert.deepEqual(log.mock.calls.at(-1).arguments, ["ghl.webhook.accepted", label, digest]);
  }
  assert.equal(log.mock.callCount(), 2);
});

test("LocationUpdate without webhookId correlates identical bytes and separates distinct signed content", async (t) => {
  const log = t.mock.method(console, "info", () => {});
  const ids = [];
  for (const name of [update.name, update.name, "Another fixture"]) {
    const bytes = Buffer.from(JSON.stringify({ ...update, name }));
    const result = await deliver({
      bytes, onResponse: (r) => ids.push(r.headers.get("x-webhook-correlation")),
    });
    assert.deepEqual(result, { status: 204, receipts: [] });
  }
  assert.equal(ids[0], ids[1]);
  assert.notEqual(ids[0], ids[2]);
  assert.deepEqual(log.mock.calls.map((call) => call.arguments),
    ids.map((id) => ["ghl.webhook.accepted", "new-test-key", id]));
});

test("every supported location-level schema rejects foreign location and company", async (t) => {
  const log = t.mock.method(console, "info", () => {});
  for (const type of ["INSTALL", "UNINSTALL", "AppointmentCreate", "ContactCreate", "OpportunityCreate"]) {
    for (const [companyId, locationId] of [["agency", "other"], ["other", "location-A"]]) {
      const bytes = Buffer.from(JSON.stringify({ type, companyId, locationId, appId: "app" }));
      assert.deepEqual(await deliver({ bytes }), { status: 403, receipts: [] });
    }
  }
  assert.equal(log.mock.callCount(), 0);
});

test("agency lifecycle requires absent location and a matching company and app before acknowledgment", async (t) => {
  const log = t.mock.method(console, "info", () => {});
  for (const type of ["INSTALL", "UNINSTALL"]) {
    for (const [locationId, companyId, appId, status] of [
      [undefined, "agency", "app", 204], [null, "agency", "app", 400],
      ["", "agency", "app", 400], [undefined, "other", "app", 403],
      [undefined, "agency", "other", 403], [undefined, undefined, "app", 400],
    ]) {
      const bytes = Buffer.from(JSON.stringify({ type, companyId, locationId, appId }));
      assert.deepEqual(await deliver({ bytes }), { status, receipts: [] });
    }
  }
  assert.equal(log.mock.callCount(), 2);
});
