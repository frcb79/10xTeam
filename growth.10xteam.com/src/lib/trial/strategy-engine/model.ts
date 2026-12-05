import type {ModuleId,ModuleMode} from "./schema";
export type ModuleState = {
  id: ModuleId;
  mode: ModuleMode;
  required: boolean;
  status:
    | "selected"
    | "waiting_customer"
    | "waiting_provider"
    | "manual_review"
    | "deferred"
    | "tested";
  nextAction: string;
  consent?: { actorId: string; at: string; scope: string; planVersion: number };
};
export type Recommendation = {
  id: string;
  title: string;
  rationale: string;
  evidenceKeys: string[];
  action: string;
  metric: string;
  method: "rules-v1";
  status: "proposed";
};
export type BusinessMemory = {
  schemaVersion: 1;
  businessAccountId: string;
  facts: Array<{
    key: string;
    value: unknown;
    source: "customer" | "wizard";
    status: "confirmed" | "pending" | "inferred";
    recordedAt: string;
  }>;
  recommendations: Recommendation[];
  unknowns: string[];
  agentPolicy: {
    crossAccountData: false;
    execution: "approval_required";
    paidAI: "disabled";
  };
};
export type ConfigurationPlan = {
  version: number;
  archetype: "b2b" | "consumer" | "appointments";
  snapshotKey: string;
  pipelineStages: string[];
  customValues: Record<string, string>;
  modules: ModuleState[];
  kpis: string[];
  workflows: string[];
  memory: BusinessMemory;
  coreTest: string;
  generatedAt: string;
};
