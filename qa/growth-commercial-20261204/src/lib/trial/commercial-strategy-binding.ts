import "server-only";
import { draftSchema } from "@/lib/onboarding/schema";
import { buildPlan } from "@/lib/onboarding/plan";
import { strategicRecord } from "@/lib/onboarding/strategy";
import { prepareStrategicProposal } from "./commercial-strategy-bridge.mjs";

// Integration candidate: requires reviewed PR #1 schema, model, plan, strategy
// and their pinned dependencies. Not imported by any route. Never expose scope,
// recovery, or review as arbitrary browser arguments.
export function prepareReviewedStrategy(input: Parameters<typeof prepareStrategicProposal>[0]) {
  return prepareStrategicProposal(input, {
    validateDraft: (draft: unknown) => draftSchema.safeParse(draft),
    buildPlan,
    strategicRecord,
  });
}
