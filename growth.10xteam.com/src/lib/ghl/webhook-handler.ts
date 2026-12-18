import type { KeyObject } from "node:crypto";
import { receiveMarketplaceWebhook, signingKeys } from "@/lib/ghl/webhook";
import {
  assertIsolatedSupabaseTarget,
  assertStatelessWebhookEnv,
  type EnvRecord,
} from "@/lib/security/env-isolation";

function unavailable(): Response {
  return new Response(null, {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function handleMarketplaceWebhookPost(
  request: Request,
  env: EnvRecord = process.env,
  keys: ReadonlyArray<{ name: string; key: KeyObject }> = signingKeys,
): Promise<Response> {
  let guard: ReturnType<typeof assertStatelessWebhookEnv>;
  try {
    guard = assertStatelessWebhookEnv(env);
  } catch {
    return unavailable();
  }

  return receiveMarketplaceWebhook(
    request,
    {
      company: env.GHL_COMPANY_ID,
      locations: env.GHL_WEBHOOK_LOCATION_IDS,
      app: env.GHL_WEBHOOK_APP_ID,
      mode: guard.mode,
    },
    async (receipt) => {
      if (guard.mode === "location_update_only") {
        throw new Error("Persistence disabled in location_update_only mode");
      }
      assertIsolatedSupabaseTarget(env);
      const { createServiceClient } = await import("@/lib/supabase/service");
      const db = createServiceClient();
      if (!db) throw new Error("Storage unavailable");
      const { error } = await db.rpc("record_ghl_marketplace_webhook", receipt);
      if (error) throw new Error("Storage unavailable");
    },
    keys,
  );
}
