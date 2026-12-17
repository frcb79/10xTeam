// Internal server-side extension to existing buildPlan, NOT a provisioning executor.
// Reuses the already-integrated P1.1 motor without duplicating engine files.
import { generateDiagnosticV11 } from './motor/04-motor-y-ejemplos/engine/prototype-engine-v1.1.mjs';
import { proposeArchetype } from './selector.mjs';
import catalog from './archetype-proposals.json' with { type: 'json' };

const tr = (l, es, en) => (l === 'en' ? en : es);
const validVersion = (x) => Number.isSafeInteger(x) && x > 0;
const allowedPlans = new Set(['growth', 'scale', '']);
const gates = [
  'verified_owner',
  'country_currency_timezone',
  'current_plan_and_explicit_consent',
  'channel_permissions_and_connections',
  'functional_ready_and_kickoff',
];

// These values must come from recovered, confirmed server state, not the browser.
export function prepareExtension({
  intake,
  sourceVersion,
  selectionVersion,
  contextRevision,
  selectionRevision,
  requestedPlan = '',
  selectedKeys = [],
  precomputedDiagnostic = null,
}) {
  if (!validVersion(sourceVersion) || selectionVersion !== sourceVersion) {
    throw new Error('stale_source');
  }
  if (
    !Number.isSafeInteger(contextRevision) ||
    contextRevision < 0 ||
    selectionRevision !== contextRevision
  ) {
    throw new Error('stale_context');
  }
  if (!allowedPlans.has(requestedPlan)) {
    throw new Error('invalid_plan');
  }
  if (
    !Array.isArray(selectedKeys) ||
    selectedKeys.length > 3 ||
    new Set(selectedKeys).size !== selectedKeys.length ||
    selectedKeys.some((k) => typeof k !== 'string')
  ) {
    throw new Error('invalid_selection');
  }

  const diagnostic = precomputedDiagnostic ?? generateDiagnosticV11(intake);
  const c = diagnostic.businessContext;
  const proposals = proposeArchetype(c, intake);
  const blocked =
    !c.offerSufficiency.sufficient ||
    c.contradictionsDetected.length > 0 ||
    ['ambiguous_industry_clarification', 'insufficient_offer_orientation'].includes(c.sectorId);
  const locale = intake.locale === 'en' ? 'en' : 'es';
  const map = new Map(proposals.map((p) => [p.key, p]));

  if (selectedKeys.some((k) => !map.has(k))) {
    throw new Error('selection_not_applicable');
  }

  const selected = selectedKeys.map((k) => map.get(k));
  const status = blocked
    ? 'clarification_required'
    : !proposals.length
      ? 'delegate_existing_plan'
      : !selected.length
        ? 'selection_pending'
        : 'draft_only';

  const capabilities = new Map();
  for (const p of selected) {
    for (const id of p.capabilityIds) {
      const cap = catalog.capabilities[id];
      if (!cap) throw new Error('unknown_capability');
      let entry = capabilities.get(id);
      if (!entry) {
        const historical = requestedPlan ? cap[requestedPlan] : null;
        entry = {
          id,
          historicalPlanCondition: historical,
          commercialStatus:
            historical === '✓'
              ? 'historically_listed_verify_current'
              : historical
                ? 'conditional_verify_current'
                : 'plan_pending',
          certification: 'not_run',
          availabilityVerified: false,
          active: false,
          opportunityKeys: [],
        };
        capabilities.set(id, entry);
      }
      entry.opportunityKeys.push(p.key);
    }
  }

  return {
    schemaVersion: 'growth-preparation-extension/0.1',
    status,
    sourceVersion,
    contextRevision,
    requestedPlan: requestedPlan || null,
    opportunities: proposals.map((p) => ({
      key: p.key,
      title: p.title,
      selected: selectedKeys.includes(p.key),
    })),
    workItems: selected.map((p) => ({
      key: p.key,
      title: p.title,
      proposal: p.example,
      prerequisites: p.dependencies,
      measurement: p.indicator,
      baseline: null,
      target: null,
      commercialCondition: p.condition,
      mode: 'review_only',
      state: 'not_started',
      capabilityIds: p.capabilityIds,
    })),
    capabilityChecks: [...capabilities.values()],
    prerequisites: gates.map((id) => ({ id, verified: false })),
    note: tr(
      locale,
      'Propuesta para revisión; no es una orden de activación ni una confirmación de disponibilidad.',
      'Review proposal; not an activation order or availability confirmation.'
    ),
    executionAllowed: false,
    activationAllowed: false,
    operationalPreparationStarted: false,
    trialStarted: false,
    functionalReady: false,
    saved: false,
    aiUsed: false,
  };
}
