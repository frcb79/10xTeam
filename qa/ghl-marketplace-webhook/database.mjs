import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, sign, generateKeyPairSync } from "node:crypto";
import assert from "node:assert/strict";
import { receiveMarketplaceWebhook } from "../../growth.10xteam.com/src/lib/ghl/webhook.ts";
const root = new URL(
  "../../growth.10xteam.com/docs/project/migrations/",
  import.meta.url,
);
const pg = new EmbeddedPostgres({
  user: "qa_user",
  password: randomBytes(20).toString("hex"),
  databaseDir: await mkdtemp(join(tmpdir(), "ghl-webhook-test-")),
  port: 59438,
  postgresFlags: [
    "-c",
    "unix_socket_directories=",
    "-c",
    "listen_addresses=127.0.0.1",
  ],
  persistent: false,
  autoRehydrateSymlinks: true,
  onLog: () => {},
});
const keys = generateKeyPairSync("ed25519");
const testKeys = [{ name: "local", key: keys.publicKey }];
const clients = [];
async function connect() {
  const c = pg.getPgClient();
  await c.connect();
  clients.push(c);
  return c;
}
const context = { company: "A", locations: "L1,L2", app: "app" };
async function run(c, fields) {
  const bytes = Buffer.from(
    JSON.stringify({
      type: "AppointmentCreate",
      locationId: "L1",
      appId: "app",
      diagnosticId: "D",
      webhookId: "one",
      ...fields,
    }),
  );
  return (
    await receiveMarketplaceWebhook(
      new Request("https://fixture.invalid/", {
        method: "POST",
        body: bytes,
        headers: {
          "x-ghl-signature": sign(null, bytes, keys.privateKey).toString(
            "base64",
          ),
        },
      }),
      context,
      async (r) => {
        await c.query(
          "select public.record_ghl_marketplace_webhook($1,$2,$3,$4,$5)",
          [r.p_company, r.p_location, r.p_digest, r.p_event, r.p_diagnostic],
        );
      },
      testKeys,
    )
  ).status;
}
await pg.initialise();
await pg.start();
try {
  const owner = await connect();
  const q = async (sql) => (await owner.query(sql)).rows;
  console.log("Engine", await q("show server_version"));
  await q(
    "create role anon; create role authenticated; create role service_role bypassrls",
  );
  for (const name of [
    "11_create_diagnostic_records.sql",
    "12_create_ghl_sessions.sql",
    "14_ghl_marketplace_webhook.sql",
  ])
    await q(await readFile(new URL(name, root), "utf8"));
  await q(
    "grant select,insert,update on public.ghl_sessions,public.diagnostic_records to service_role",
  );
  await q(
    "insert into public.ghl_sessions(company_id,location_id,access_token,refresh_token,expires_at) values ('A','L1','fixture','fixture',now()),('B','L2','fixture','fixture',now()); insert into public.diagnostic_records(id,status,business_name,payload,company_id,location_id) values ('D','call_pending','fixture','{}','A','L1'),('other','call_pending','fixture','{}','B','L2'),('legacy','call_pending','fixture','{}',null,null);",
  );
  const workers = await Promise.all(
    Array.from({ length: 6 }, async () => {
      const c = await connect();
      await c.query("set role service_role");
      return c;
    }),
  );
  const worker = workers[0];
  const count = async () =>
    Number(
      (await q("select count(*) as n from public.ghl_marketplace_receipts"))[0]
        .n,
    );
  const check = async (name, cb) => {
    await cb();
    console.log("PASS", name);
  };
  await check("LocationUpdate and its retry leave all three tables untouched", async () => {
    const versions = () => q(`
      select 'receipt' as kind, digest as id, xmin::text as version from public.ghl_marketplace_receipts
      union all select 'session', location_id, xmin::text from public.ghl_sessions
      union all select 'diagnostic', id, xmin::text from public.diagnostic_records
      order by kind, id
    `);
    const before = await versions();
    const fields = { type: "LocationUpdate", id: "L1", companyId: "A", locationId: undefined };
    assert.equal(await run(worker, fields), 204);
    assert.equal(await run(worker, fields), 204);
    assert.equal(await run(worker, { ...fields, companyId: "B" }), 403);
    assert.equal(await run(worker, { ...fields, id: "L3" }), 403);
    assert.deepEqual(await versions(), before);
  });
  await check(
    "six concurrent deliveries leave one committed receipt and matching scoped status",
    async () => {
      assert.deepEqual(
        await Promise.all(workers.map((c) => run(c, {}))),
        [204, 204, 204, 204, 204, 204],
      );
      assert.equal(await count(), 1);
      assert.deepEqual(
        await q(
          "select status,payload->>'status' as embedded from public.diagnostic_records where id='D'",
        ),
        [{ status: "call_booked", embedded: "call_booked" }],
      );
    },
  );
  await check(
    "lost response and redelivery leave heartbeat unchanged",
    async () => {
      const snapshot = () =>
        q(
          "select metadata,updated_at::text from public.ghl_sessions where location_id='L1'",
        );
      const before = await snapshot();
      assert.equal(await run(worker, {}), 204);
      assert.deepEqual(await snapshot(), before);
    },
  );
  await check("late appointment cannot demote activation", async () => {
    assert.equal(await run(worker, { type: "INSTALL", webhookId: "two" }), 204);
    assert.equal(await run(worker, { webhookId: "three" }), 204);
    assert.equal(
      (await q("select status from public.diagnostic_records where id='D'"))[0]
        .status,
      "activated",
    );
  });
  await check("other tenant diagnostic and heartbeat untouched", async () => {
    assert.equal(
      await run(worker, {
        locationId: "L2",
        diagnosticId: "other",
        webhookId: "four",
      }),
      204,
    );
    assert.equal(
      (
        await q("select status from public.diagnostic_records where id='other'")
      )[0].status,
      "call_pending",
    );
    assert.deepEqual(
      (
        await q("select metadata from public.ghl_sessions where company_id='B'")
      )[0].metadata,
      {},
    );
  });
  await check("unbound historical diagnostic unaffected", async () => {
    assert.equal(
      await run(worker, { diagnosticId: "legacy", webhookId: "five" }),
      204,
    );
    assert.equal(
      (
        await q(
          "select status from public.diagnostic_records where id='legacy'",
        )
      )[0].status,
      "call_pending",
    );
  });
  await check(
    "failure after receipt rolls transaction back and retry commits once",
    async () => {
      await q(
        "create function public.qa_fail() returns trigger language plpgsql as $$begin raise exception 'fixture'; end$$; create trigger qa_fail before update on public.ghl_sessions for each row execute function public.qa_fail()",
      );
      const before = await count();
      assert.equal(await run(worker, { webhookId: "retry" }), 503);
      assert.equal(await count(), before);
      await q("drop trigger qa_fail on public.ghl_sessions");
      assert.equal(await run(worker, { webhookId: "retry" }), 204);
      assert.equal(await count(), before + 1);
    },
  );
  await check(
    "public client roles cannot call RPC or read/write receipts",
    async () => {
      for (const role of ["anon", "authenticated"]) {
        await owner.query("set role " + role);
        for (const sql of [
          "select public.record_ghl_marketplace_webhook('A','L1','test','INSTALL','D')",
          "select * from public.ghl_marketplace_receipts",
          "insert into public.ghl_marketplace_receipts(digest) values ('test')",
        ])
          await assert.rejects(() => owner.query(sql), { code: "42501" });
        await owner.query("reset role");
      }
    },
  );
} finally {
  await Promise.all(clients.map((c) => c.end()));
  await pg.stop();
}
