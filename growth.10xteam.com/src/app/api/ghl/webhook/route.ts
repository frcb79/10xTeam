import { receiveMarketplaceWebhook } from "@/lib/ghl/webhook";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";

export function POST(request: Request) {
  return receiveMarketplaceWebhook(
    request,
    {
      company: process.env.GHL_COMPANY_ID,
      locations: process.env.GHL_WEBHOOK_LOCATION_IDS,
      app: process.env.GHL_WEBHOOK_APP_ID,
    },
    async (receipt) => {
      const db = createServiceClient();
      if (!db) throw new Error("Storage unavailable");
      const { error } = await db.rpc("record_ghl_marketplace_webhook", receipt);
      if (error) throw new Error("Storage unavailable");
    },
  );
}
