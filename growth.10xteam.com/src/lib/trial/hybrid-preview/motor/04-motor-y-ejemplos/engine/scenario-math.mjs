/**
 * Deterministic code-only economic scenario engine (`scenario-v2-editable`).
 * Aligns `growth.10xteam.com/src/lib/utils/opportunity.ts` (scenario-v2)
 * with V0.4.1 interactive editable calculator & invalid-print guards.
 *
 * ZERO LLM arithmetic. Never infers USD from locale. Never blends Mixed cohorts.
 */

export const SCENARIO_LIMITS = Object.freeze({
  monthlyLeads: 1_000_000,
  ticket: 1_000_000_000,
  conversionPct: 100,
  upliftPp: 100
});

const MARGIN_BANDS = Object.freeze({
  under_20: { low: 0, high: 0.2 },
  '20_40': { low: 0.2, high: 0.4 },
  '40_60': { low: 0.4, high: 0.6 },
  over_60: { low: 0.6, high: 1.0 }
});

const VALID_CURRENCIES = new Set(['MXN', 'USD']);

function round2(n) {
  return Math.round(n * 100) / 100;
}

export function calculateEditableScenario(params = {}) {
  const locale = params.locale === 'en' ? 'en' : 'es';
  const buyerProfile = params.buyerProfile || 'B2C';
  const isMixed = buyerProfile === 'Mixed';
  const activeSegment = isMixed ? (params.activeSegment === 'B2B' ? 'B2B' : 'B2C') : 'single';

  // Never infer USD from English locale — defaults to MXN unless explicitly declared
  const ticketCurrency = params.ticketCurrency ?? 'MXN';
  const currency = params.currency ?? ticketCurrency;

  const basisMode = params.basisMode === 'declared' ? 'declared' : 'illustrative';
  const monthlyLeads = params.monthlyLeads !== undefined ? params.monthlyLeads : (basisMode === 'illustrative' ? 100 : null);
  const ticket = params.ticket !== undefined ? params.ticket : (basisMode === 'illustrative' ? 10000 : null);
  const conversionPct = params.conversionPct !== undefined ? params.conversionPct : (basisMode === 'illustrative' ? 10 : null);
  const upliftPp = params.upliftPp !== undefined ? params.upliftPp : 2;
  const grossMarginBand = params.grossMarginBand ?? null;

  const disclaimer = locale === 'en'
    ? 'Editable mathematical scenario calculated in code—not measured company data, net profit, cost savings, guarantee, or ROI. Assumes constant cohort volume, capacity, and ticket.'
    : 'Escenario matemático editable calculado por código —no es dato medido de tu empresa, utilidad neta, ahorro de costos, garantía ni ROI. Supone volumen, capacidad y ticket constantes.';

  const invalidPrintNotice = locale === 'en'
    ? 'Economic scenario not calculated: one or more inputs are out of valid range. Fix the inputs or reset the example before exporting.'
    : 'Escenario económico no calculado: existen valores fuera de rango. Corrige los campos o restablece el ejemplo antes de exportar.';

  const cohortScope = isMixed
    ? (locale === 'en'
      ? `Single isolated segment (${activeSegment} only) — never mix B2C and B2B cohorts`
      : `Un solo segmento aislado (únicamente ${activeSegment}) — nunca mezclar cohortes B2C y B2B`)
    : (locale === 'en'
      ? 'Same monthly inquiry-to-sale cohort and currency'
      : 'Misma cohorte mensual (consultas a ventas cerradas) y misma moneda');

  const base = {
    formulaVersion: 'scenario-v2-editable',
    computedBy: 'deterministic_code',
    currency: VALID_CURRENCIES.has(currency) ? currency : 'MXN',
    ticketCurrency: VALID_CURRENCIES.has(ticketCurrency) ? ticketCurrency : 'MXN',
    period: 'monthly',
    cohortScope,
    segmentIsolationRequired: isMixed,
    activeSegment,
    inputs: {
      monthlyLeads,
      ticket,
      conversionPct,
      upliftPp,
      grossMarginBand
    },
    computed: null,
    disclaimer,
    invalidPrintNotice
  };

  if (!VALID_CURRENCIES.has(currency) || !VALID_CURRENCIES.has(ticketCurrency)) {
    return { ...base, status: 'invalid' };
  }

  if (currency !== ticketCurrency) {
    return { ...base, status: 'currency_mismatch' };
  }

  if (monthlyLeads === null || ticket === null || conversionPct === null || upliftPp === null) {
    return { ...base, status: 'insufficient' };
  }

  const invalidRange =
    typeof monthlyLeads !== 'number' || !Number.isFinite(monthlyLeads) || monthlyLeads < 0 || monthlyLeads > SCENARIO_LIMITS.monthlyLeads ||
    typeof ticket !== 'number' || !Number.isFinite(ticket) || ticket < 0 || ticket > SCENARIO_LIMITS.ticket ||
    typeof conversionPct !== 'number' || !Number.isFinite(conversionPct) || conversionPct < 0 || conversionPct > SCENARIO_LIMITS.conversionPct ||
    typeof upliftPp !== 'number' || !Number.isFinite(upliftPp) || upliftPp < 0 || upliftPp > SCENARIO_LIMITS.upliftPp;

  if (invalidRange) {
    return { ...base, status: 'invalid' };
  }

  // Ceiling clamp matching scenario-v2 & V0.4.1 calc(): conversion + effectiveUplift <= 100
  const effectiveUpliftPp = round2(Math.min(upliftPp, 100 - conversionPct));
  const clampedAtCeiling = effectiveUpliftPp < upliftPp;
  const simulatedConversionPct = round2(conversionPct + effectiveUpliftPp);
  const baseSalesMonthly = round2((monthlyLeads * conversionPct) / 100);
  const additionalSalesMonthly = round2((monthlyLeads * effectiveUpliftPp) / 100);
  const baseRevenueMonthly = round2(baseSalesMonthly * ticket);
  const incrementalRevenueMonthly = round2(additionalSalesMonthly * ticket);
  const incrementalRevenueAnnualized = round2(incrementalRevenueMonthly * 12);

  let grossContributionMonthly = null;
  if (grossMarginBand && Object.prototype.hasOwnProperty.call(MARGIN_BANDS, grossMarginBand)) {
    const band = MARGIN_BANDS[grossMarginBand];
    grossContributionMonthly = {
      low: round2(incrementalRevenueMonthly * band.low),
      high: round2(incrementalRevenueMonthly * band.high)
    };
  }

  return {
    ...base,
    status: basisMode === 'declared' ? 'declared' : 'illustrative',
    computed: {
      effectiveUpliftPp,
      simulatedConversionPct,
      clampedAtCeiling,
      baseSalesMonthly,
      additionalSalesMonthly,
      baseRevenueMonthly,
      incrementalRevenueMonthly,
      incrementalRevenueAnnualized,
      grossContributionMonthly
    }
  };
}
