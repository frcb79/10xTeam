// Isolated LAB budget guard reused from Piloto-Preflight-Acceso-20261213/guard.mjs.
// IMPORTANT: Local file locking is strictly for single-host LAB runs and is NOT
// distributed transactional production control. Commercial execution stays blocked
// unless a verified distributed transactional reservation store is provided.
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import plan from './plan.json' with { type: 'json' };
import hist from './historico.json' with { type: 'json' };

const planSignature = JSON.stringify(plan);
const integer = (v) => {
  if (!Number.isSafeInteger(v) || v < 0) throw new Error('invalid_usage');
  return v;
};
const rate = (model) => {
  if (!Object.hasOwn(plan.models, model)) throw new Error('model_denied');
  return plan.models[model].reserve;
};

export const ALLOWED_PILOT_MODELS = Object.freeze(Object.keys(plan.models));
export const HISTORICAL_REFERENCE_MODELS = Object.freeze([
  'claude-haiku-5-5',
  'claude-sonnet-5-5',
]);

export function normalize(model, u) {
  rate(model);
  if (!u || typeof u !== 'object') throw new Error('invalid_usage');
  if (model.startsWith('gpt-')) {
    const input = integer(u.prompt_tokens);
    const output = integer(u.completion_tokens);
    if (
      integer(u.total_tokens) !== input + output ||
      integer(u.completion_tokens_details?.reasoning_tokens ?? 0) > output
    ) {
      throw new Error('inconsistent_usage');
    }
    return { input, output };
  }
  const input = integer(u.promptTokenCount);
  const visible = integer(u.candidatesTokenCount);
  const thought = integer(u.thoughtsTokenCount ?? 0);
  const total = integer(u.totalTokenCount);
  if (total < input + visible + thought) throw new Error('inconsistent_usage');
  return { input, output: total - input };
}

const cost = (model, input, output) => {
  const [i, o] = rate(model);
  return Math.ceil(i * integer(input) + o * integer(output));
};

export function reserveFor(model, kind) {
  if (!['canary', 'diagnostic'].includes(kind)) throw new Error('kind_denied');
  return cost(model, plan[kind].input, plan[kind].billableOutput);
}

function openPersistentFileLedger(
  file,
  {
    mode = 'simulation_only',
    cap = plan.proposedAdditionalCapMicroUSD,
    authorizedMicroUSD = 0,
  } = {}
) {
  if (!['simulation_only', 'lab_authorized_pilot'].includes(mode)) {
    throw new Error('invalid_ledger_mode');
  }
  if (!Number.isSafeInteger(cap) || cap < 0 || cap > plan.proposedAdditionalCapMicroUSD) {
    throw new Error('cap_denied');
  }
  if (
    !Number.isSafeInteger(authorizedMicroUSD) ||
    authorizedMicroUSD < 0 ||
    authorizedMicroUSD > plan.proposedAdditionalCapMicroUSD
  ) {
    throw new Error('authorization_denied');
  }
  if (mode === 'simulation_only' && authorizedMicroUSD !== 0) {
    throw new Error('simulation_cannot_authorize_spend');
  }
  if (mode === 'lab_authorized_pilot' && (authorizedMicroUSD <= 0 || cap > authorizedMicroUSD)) {
    throw new Error('owner_spend_authorization_required');
  }

  const lock = file + '.lock';
  const fd = fs.openSync(lock, 'wx', 0o600);
  let closed = false;
  let s;

  function persist() {
    const tmp = file + '.' + randomUUID() + '.tmp';
    const f = fs.openSync(tmp, 'wx', 0o600);
    try {
      fs.writeFileSync(f, JSON.stringify(s, null, 2));
      fs.fsyncSync(f);
    } finally {
      fs.closeSync(f);
    }
    fs.renameSync(tmp, file);
  }

  function close() {
    if (!closed) {
      closed = true;
      fs.closeSync(fd);
      fs.unlinkSync(lock);
    }
  }

  function active() {
    if (closed) throw new Error('closed');
  }

  try {
    if (fs.existsSync(file)) {
      s = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (
        s.mode !== mode ||
        s.planSignature !== planSignature ||
        s.cap !== cap ||
        s.realAuthorizedMicroUSD !== authorizedMicroUSD ||
        s.historicalLedgerSHA !== hist.originalLedgerSHA256 ||
        s.historicalExposure !== hist.exposure ||
        !Array.isArray(s.rows)
      ) {
        throw new Error('ledger_mismatch');
      }
    } else {
      s = {
        mode,
        guardScope: 'local_file_lab_only_not_distributed',
        distributedTransactionalControl: false,
        commercialExecutionAllowed: false,
        planSignature,
        finalists: null,
        realAuthorizedMicroUSD: authorizedMicroUSD,
        cap,
        historicalExposure: hist.exposure,
        historicalLedgerSHA: hist.originalLedgerSHA256,
        halted: false,
        rows: [],
      };
      persist();
    }
    for (const row of s.rows) {
      if (row.status === 'reserved') {
        row.status = 'at_risk';
        s.halted = true;
        persist();
      } else if (row.status === 'billed_pending_validation') {
        row.status = 'billed_unclassified';
        s.halted = true;
        persist();
      }
    }
  } catch (e) {
    close();
    throw e;
  }

  const exposure = () =>
    s.rows.reduce((a, r) => a + (['reserved', 'at_risk'].includes(r.status) ? r.reserve : r.billed ?? 0), 0);

  function selectFinalists(models, reviewRef) {
    active();
    if (
      s.halted ||
      s.finalists ||
      s.rows.some((r) => ['reserved', 'billed_pending_validation'].includes(r.status))
    ) {
      throw new Error('selection_closed');
    }
    if (
      !Array.isArray(models) ||
      models.length !== 2 ||
      new Set(models).size !== 2 ||
      typeof reviewRef !== 'string' ||
      !reviewRef.trim()
    ) {
      throw new Error('selection_invalid');
    }
    for (const model of models) {
      rate(model);
      if (!s.rows.some((r) => r.model === model && r.caseId === plan.round1 && r.status === 'accepted')) {
        throw new Error('round1_required');
      }
    }
    for (const model of Object.keys(plan.models)) {
      const rows = s.rows.filter((r) => r.model === model);
      if (
        !rows.some((r) => r.caseId === plan.round1 && ['accepted', 'rejected_billed'].includes(r.status)) &&
        !rows.some((r) => r.kind === 'canary' && r.status === 'rejected_billed')
      ) {
        throw new Error('round1_incomplete');
      }
    }
    if (exposure() + models.reduce((a, m) => a + reserveFor(m, 'diagnostic'), 0) > cap) {
      throw new Error('pair_cap_exceeded');
    }
    s.finalists = { models: [...models], reviewRef };
    persist();
  }

  function reserve({ id, model, kind, caseId }) {
    active();
    if (s.halted) throw new Error('halted');
    if (!/^[a-z0-9-]{1,120}$/.test(id) || s.rows.some((r) => r.id === id)) {
      throw new Error('duplicate_or_invalid_id');
    }
    if (s.rows.some((r) => ['reserved', 'billed_pending_validation'].includes(r.status))) {
      throw new Error('in_flight');
    }
    const amount = reserveFor(model, kind);
    if (exposure() + amount > cap) throw new Error('cap_exceeded');
    const existing = s.rows.filter((r) => r.model === model);
    if (kind === 'canary') {
      if (s.finalists || caseId !== 'canary' || existing.length) throw new Error('canary_once');
    } else {
      if (
        !existing.some((r) => r.kind === 'canary' && r.status === 'accepted') ||
        existing.some((r) => r.kind === 'diagnostic' && r.status !== 'accepted')
      ) {
        throw new Error('canary_or_previous_failed');
      }
      if (caseId !== plan.round1 && !plan.round2.includes(caseId) && caseId !== plan.round3Optional) {
        throw new Error('case_denied');
      }
      if (existing.some((r) => r.caseId === caseId)) throw new Error('case_once');
      if (caseId !== plan.round1) {
        if (!existing.some((r) => r.caseId === plan.round1 && r.status === 'accepted')) {
          throw new Error('round1_required');
        }
        if (!s.finalists?.models.includes(model)) throw new Error('finalist_required');
        if (
          caseId === plan.round3Optional &&
          !s.finalists.models.every((m) =>
            s.rows.some((r) => r.model === m && r.caseId === plan.round2[0] && r.status === 'accepted')
          )
        ) {
          throw new Error('round2_pair_required');
        }
        const pending = s.finalists.models.filter(
          (m) => !s.rows.some((r) => r.model === m && r.caseId === caseId)
        );
        if (exposure() + pending.reduce((a, m) => a + reserveFor(m, 'diagnostic'), 0) > cap) {
          throw new Error('pair_cap_exceeded');
        }
      } else if (s.finalists) {
        throw new Error('selection_closed');
      }
    }
    s.rows.push({ id, model, kind, caseId, reserve: amount, status: 'reserved' });
    persist();
    return amount;
  }

  function row(id, status) {
    active();
    const r = s.rows.find((x) => x.id === id);
    if (!r || r.status !== status) throw new Error('invalid_transition');
    return r;
  }

  function risk(id) {
    const r = row(id, 'reserved');
    r.status = 'at_risk';
    s.halted = true;
    persist();
  }

  function settle(id, usage) {
    const r = row(id, 'reserved');
    let u;
    try {
      u = normalize(r.model, usage);
    } catch (e) {
      risk(id);
      throw e;
    }
    r.billed = cost(r.model, u.input, u.output);
    r.status = 'billed_pending_validation';
    if (r.billed > r.reserve || u.input > plan[r.kind].input || u.output > plan[r.kind].billableOutput) {
      s.halted = true;
      r.status = 'billed_overrun';
      persist();
      throw new Error('overrun');
    }
    persist();
    return { ...u, costUSD: r.billed / 1e6 };
  }

  function finalize(id, ok) {
    const r = row(id, 'billed_pending_validation');
    r.status = ok === true ? 'accepted' : 'rejected_billed';
    persist();
  }

  return {
    distributedTransactionalControl: false,
    commercialExecutionAllowed: false,
    reserve,
    selectFinalists,
    risk,
    settle,
    finalize,
    close,
    summary: () => ({
      mode: s.mode,
      guardScope: s.guardScope,
      distributedTransactionalControl: false,
      commercialExecutionAllowed: false,
      realAuthorizedMicroUSD: s.realAuthorizedMicroUSD,
      historicalExposure: s.historicalExposure,
      simulatedExposure: exposure(),
      combinedScenarioExposure: s.historicalExposure + exposure(),
      halted: s.halted,
      finalists: structuredClone(s.finalists),
      rows: structuredClone(s.rows),
    }),
  };
}

export function openSimulationLedger(file, { cap = plan.proposedAdditionalCapMicroUSD } = {}) {
  return openPersistentFileLedger(file, {
    mode: 'simulation_only',
    cap,
    authorizedMicroUSD: 0,
  });
}

export function openLabPilotLedger(file, { cap = plan.proposedAdditionalCapMicroUSD, authorizedMicroUSD = 0 } = {}) {
  return openPersistentFileLedger(file, {
    mode: 'lab_authorized_pilot',
    cap,
    authorizedMicroUSD,
  });
}

export function mockBridgeProvider({ model, caseId, ledger, simulate }) {
  rate(model);
  if (typeof simulate !== 'function') throw new Error('mock_required');
  return {
    simulatedOnly: true,
    isLiveNetwork: false,
    modelKey: model,
    async generateWithAI(request) {
      const id = model.replaceAll('.', '-') + '-' + caseId;
      ledger.reserve({ id, model, kind: 'diagnostic', caseId });
      let response;
      try {
        response = await simulate(request);
      } catch {
        ledger.risk(id);
        throw new Error('simulated_provider_failure');
      }
      const u = ledger.settle(id, response.usage);
      return {
        content: response.content,
        usage: { inputTokens: u.input, outputTokens: u.output, costUSD: u.costUSD },
        provider: model.startsWith('gpt-') ? 'openai' : 'google',
        model,
        _budgetCallId: id,
      };
    },
    finalizeValidationOutcome(id, status) {
      ledger.finalize(id, status === 'accepted');
    },
  };
}
