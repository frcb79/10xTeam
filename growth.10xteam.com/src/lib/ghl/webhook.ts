import {
  createHash,
  createPublicKey,
  verify,
  type KeyObject,
} from "node:crypto";

// https://marketplace.gohighlevel.com/docs/webhook/WebhookIntegrationGuide/
export const signingKeys = [
  {
    name: "2026-12",
    key: publicKey(
      "MCowBQYDK2VwAyEAzhX2Zu2n99HuGVhwjXS13e9gkypdaI/p6YN8XLpFLOY=",
    ),
  },
  // Retire after HighLevel completes the 2026-12-21 07:30 UTC rotation.
  {
    name: "previous",
    key: publicKey(
      "MCowBQYDK2VwAyEAi2HR1srL4o18O8BRa7gVJY7G7bupbN3H9AwJrHCDiOg=",
    ),
  },
] as const;

function publicKey(spki: string) {
  return createPublicKey({
    key: Buffer.from(spki, "base64"),
    format: "der",
    type: "spki",
  });
}

const limit = 100_000;
const supported = new Set([
  "AppointmentCreate",
  "ContactCreate",
  "OpportunityCreate",
  "INSTALL",
  "UNINSTALL",
]);

export type Receipt = {
  p_company: string;
  p_location: string;
  p_digest: string;
  p_event: string;
  p_diagnostic: string | null;
};

type Context = {
  company?: string;
  locations?: string;
  app?: string;
};

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

async function readBody(request: Request): Promise<Buffer | null> {
  if (Number(request.headers.get("content-length")) > limit) return null;
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    reader.releaseLock();
  }
}

function reply(status: number) {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function receiveMarketplaceWebhook(
  request: Request,
  context: Context,
  persist: (receipt: Receipt) => Promise<void>,
  keys: ReadonlyArray<{ name: string; key: KeyObject }> = signingKeys,
) {
  const encoded = request.headers.get("x-ghl-signature");
  if (!encoded || !/^[A-Za-z0-9+/]{86}==$/.test(encoded)) return reply(401);
  const signature = Buffer.from(encoded, "base64");
  if (signature.toString("base64") !== encoded) return reply(401);

  let decoded: unknown;
  let raw: Buffer;
  let signer: { name: string; key: KeyObject } | undefined;
  try {
    const bytes = await readBody(request);
    if (!bytes) return reply(413);
    raw = bytes;
    signer = keys.find(({ key }) => verify(null, raw, key, signature));
    if (!signer) return reply(401);
    decoded = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    return reply(400);
  }
  if (!decoded || Array.isArray(decoded) || typeof decoded !== "object")
    return reply(400);
  const event = decoded as Record<string, unknown>;
  if (typeof event.type !== "string") return reply(400);
  if (!supported.has(event.type)) return reply(204);

  const { company, app } = context;
  const locations = context.locations?.split(",").map((id) => id.trim());
  if (!validId(company) || !locations?.length || !locations.every(validId))
    return reply(503);

  const lifecycle = event.type === "INSTALL" || event.type === "UNINSTALL";
  if ((lifecycle || event.appId !== undefined) && !validId(app))
    return reply(503);
  if (event.companyId !== undefined && event.companyId !== company)
    return reply(403);
  if ((event.appId !== undefined || lifecycle) && event.appId !== app)
    return reply(403);
  // Agency-wide installs have no location to update.
  if (lifecycle && !event.locationId && event.companyId === company)
    return reply(204);
  if (!validId(event.locationId)) return reply(400);
  if (!locations.includes(event.locationId)) return reply(403);
  if (event.webhookId !== undefined && !validId(event.webhookId))
    return reply(400);
  if (event.diagnosticId !== undefined && !validId(event.diagnosticId))
    return reply(400);

  const hash = createHash("sha256");
  hash.update(
    JSON.stringify([
      company,
      event.locationId,
      event.type,
      event.webhookId ?? null,
    ]),
  );
  if (!event.webhookId) hash.update(raw);
  try {
    await persist({
      p_company: company,
      p_location: event.locationId,
      p_digest: hash.digest("hex"),
      p_event: event.type,
      p_diagnostic: event.diagnosticId ?? null,
    });
  } catch {
    return reply(503);
  }
  // Log only the public key generation to verify the rotation in delivery logs.
  console.info("ghl.webhook.accepted", signer.name);
  return reply(204);
}
