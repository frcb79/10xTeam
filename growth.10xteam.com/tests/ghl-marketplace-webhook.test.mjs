import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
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
  return { status: response.status, receipts };
}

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
  ["unknown signed event", { type: "Unknown" }, 204, 0],
  ["custom workflow event", { type: "trial_activated" }, 204, 0],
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
