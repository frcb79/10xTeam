import "server-only";
import {
  resolveLabProviderConfig,
  resolveServerAiConfig,
  assertCommercialReservationCapability,
} from "./transports.mjs";

export function getServerAiPilotStatus() {
  const lab = resolveLabProviderConfig(process.env);
  const server = resolveServerAiConfig(process.env);
  const commercial = assertCommercialReservationCapability(null);
  return {
    labEnabled: lab.labEnabled,
    commercialExecutionEnabled: false,
    commercialFlagConfigured: server.commercialExecutionEnabled,
    configuredProvider: server.configuredProvider,
    configuredModel: server.configuredModel,
    availableModels: server.availableModels,
    primaryCandidateModel: server.primaryCandidateModel,
    alternativeCandidateModel: server.alternativeCandidateModel,
    candidateApprovalStatus: server.candidateApprovalStatus,
    modelAssignedByPlan: false,
    configStatus: server.reason,
    commercialExecutionAllowed: commercial.commercialExecutionAllowed,
    commercialBlockReason: commercial.reason,
    historicalReferenceModels: server.historicalReferenceModels,
  };
}
