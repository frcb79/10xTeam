// Local offline LAB candidate route. Closed by default unless isolated LAB and hybrid flag are explicitly enabled.
// Do not enable this flag in production or expose team endpoints to prospects.
import "server-only";
import { cookies } from "next/headers";
import { admissionService } from "@/lib/trial/commercial-admission.server";
import { progressLabEnabled } from "@/lib/trial/commercial-progress-http.mjs";
import { createPartialHandler } from "@/lib/trial/hybrid-preview/partial-preview.mjs";

export const runtime = "nodejs";

export const POST = createPartialHandler({
  enabled: () =>
    progressLabEnabled(process.env) &&
    process.env.GROWTH_HYBRID_OFFLINE_LAB_ENABLED === "true",
  readCookie: async (name: string) => (await cookies()).get(name)?.value,
  service: admissionService,
});
