// Local offline LAB candidate route. Closed by default unless isolated LAB and hybrid flag are explicitly enabled.
// Commercial AI execution stays STRICTLY DISABLED BY DEFAULT (`GROWTH_AI_COMMERCIAL_ENABLED !== 'true'`)
// and requires TRIPLE-LOCK: server env `GROWTH_AI_COMMERCIAL_ENABLED=true`, certified migration flag
// `GROWTH_AI_PG_BUDGET_MIGRATION_CERTIFIED=true`, AND PostgreSQL policy `commercial_execution_enabled = true`.
// `full_candidate` and `save_context` NEVER block on LLM calls; enrichment is decoupled via `enrichment_run`/`status`/`cancel`.
// Fluid Compute `maxDuration = 120` aligns with `95s` commercial timeout + `25s` settlement/commit headroom.
// Do not enable this flag in production or expose team endpoints to prospects.
import "server-only";
import { cookies } from "next/headers";
import { admissionService } from "@/lib/trial/commercial-admission.server";
import { progressLabEnabled } from "@/lib/trial/commercial-progress-http.mjs";
import { createPartialHandler } from "@/lib/trial/hybrid-preview/partial-preview.mjs";

export const runtime = "nodejs";
export const maxDuration = 120;

export const POST = createPartialHandler({
  enabled: () =>
    progressLabEnabled(process.env) &&
    process.env.GROWTH_HYBRID_OFFLINE_LAB_ENABLED === "true",
  readCookie: async (name: string) => (await cookies()).get(name)?.value,
  service: admissionService,
  aiOptions: ({ service }: { service?: ReturnType<typeof admissionService> } = {}) => ({
    env: process.env,
    // P0-6: Real PostgreSQL transactional budget store (06) & durable enrichment job store (07)
    // wired through admissionService(), strictly dormant (0 RPC calls) while commercial AI is OFF by default.
    budgetStore: service?.aiBudgetStore ?? null,
    enrichmentStore: service?.aiEnrichmentStore ?? null,
    requireDbRevisionCheck: true,
  }),
});
