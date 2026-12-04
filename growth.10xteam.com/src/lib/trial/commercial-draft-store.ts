import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createServiceClient } from "@/lib/supabase/service";
import { validateCommercialDraft, canEditCommercialSession } from "./commercial-draft-core.mjs";

// Candidate adapter only: not imported by a public route. The production gate
// stays closed until the registration receipt, abuse controls and LAB QA pass.
const columns = "id,guest_hash,owner_user_id,version,draft,plan,diagnostic,provision,functional_ready_at,commercial_trial_started_at,commercial_trial_ends_at,evidence";

export class CommercialDraftError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// Issue this only on the server, after the separately reviewed registration
// receipt flow. Do not accept a client-chosen token or an email as identity.
export function newCommercialGuestToken(): string {
  return randomBytes(32).toString("base64url");
}

function guestHash(token: string): string {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new CommercialDraftError(401, "unauthorized");
  return createHash("sha256").update("10xteam/commercial-draft/v1\0").update(token).digest("hex");
}

export async function persistCommercialDraft(token: string, expectedVersion: number, input: unknown) {
  if (process.env.VERCEL_ENV !== "production" || process.env.COMMERCIAL_WIZARD_PERSISTENCE_ENABLED !== "true")
    throw new CommercialDraftError(409, "persistence_disabled");
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0)
    throw new CommercialDraftError(400, "invalid_version");
  const hash = guestHash(token);
  let draft: ReturnType<typeof validateCommercialDraft>;
  try {
    if (Buffer.byteLength(JSON.stringify(input) ?? "", "utf8") > 64_000) throw new Error();
    draft = validateCommercialDraft(input);
  } catch {
    throw new CommercialDraftError(400, "invalid_draft");
  }
  const db = createServiceClient();
  if (!db) throw new CommercialDraftError(503, "persistence_unavailable");
  // Query by possession of an opaque secret, never by email or client-provided ID.
  const {data: row, error: readError} = await db.from("onboarding_sessions")
    .select(columns).eq("guest_hash", hash).is("owner_user_id", null).maybeSingle();
  if (readError) throw new CommercialDraftError(503, "persistence_unavailable");
  if (!row) {
    if (expectedVersion !== 0) throw new CommercialDraftError(409, "session_conflict");
    const {data, error} = await db.from("onboarding_sessions")
      .insert({owner_user_id: null, guest_hash: hash, draft})
      .select("id,version").single();
    if (error?.code === "23505") throw new CommercialDraftError(409, "session_conflict");
    if (error || !data) throw new CommercialDraftError(503, "persistence_unavailable");
    return {version: data.version, saved: true as const};
  }
  if (!canEditCommercialSession(row, hash, expectedVersion))
    throw new CommercialDraftError(409, "session_conflict");
  // Existing RPC performs compare-and-swap on version and appends the event
  // transactionally. Never pass through any client-provided patch or event.
  const {data, error} = await db.rpc("save_onboarding", {
    p_id: row.id, p_version: expectedVersion, p_patch: {draft},
    p_event: "commercial_draft_saved", p_actor: "guest:" + row.id,
  });
  if (error?.message.includes("version_conflict"))
    throw new CommercialDraftError(409, "session_conflict");
  if (error || !data || data.version !== expectedVersion + 1)
    throw new CommercialDraftError(503, "persistence_unavailable");
  return {version: data.version, saved: true as const};
}
