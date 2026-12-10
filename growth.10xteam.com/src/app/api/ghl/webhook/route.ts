import { handleMarketplaceWebhookPost } from "@/lib/ghl/webhook-handler";

export const runtime = "nodejs";

export function POST(request: Request) {
  return handleMarketplaceWebhookPost(request);
}
