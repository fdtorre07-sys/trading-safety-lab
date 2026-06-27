export const SAFETY_SCHEMA_VERSION = "trading-safety-lab-v1";

export const DEFAULT_POLICY = Object.freeze({
  maxSignalAgeMinutes: 15,
  maxSpreadBps: 80,
  maxSymbolExposurePct: 10,
  minCashReservePct: 5,
  requireHumanConfirmation: true,
  requirePaperMode: true,
  approvedVenues: ["paper-sim"],
});

function finite(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function minutesBetween(startIso, endIso) {
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / 60000);
}

function spreadBps(quote) {
  const bid = finite(quote?.bid);
  const ask = finite(quote?.ask);
  if (bid === null || ask === null || bid <= 0 || ask <= 0 || ask < bid) return null;
  const mid = (bid + ask) / 2;
  return Math.round(((ask - bid) / mid) * 10000);
}

function addCheck(checks, code, passed, detail = {}) {
  checks.push({ code, passed, detail });
}

export function evaluateSafetyGate(input, policy = DEFAULT_POLICY) {
  const checks = [];
  const now = input.now;
  const signalAge = minutesBetween(input.signal?.received_at, now);
  const spread = spreadBps(input.quote);
  const accountValue = finite(input.account?.equity);
  const cash = finite(input.account?.cash);
  const proposedNotional = finite(input.order?.notional);
  const existingSymbolExposure = finite(input.exposure?.symbol_notional) ?? 0;
  const venue = input.order?.venue;

  addCheck(checks, "paper_mode_only", input.mode === "paper", {
    mode: input.mode,
    required: policy.requirePaperMode,
  });
  addCheck(checks, "approved_venue", policy.approvedVenues.includes(venue), {
    venue,
    approved_venues: policy.approvedVenues,
  });
  addCheck(checks, "signal_freshness", signalAge !== null && signalAge <= policy.maxSignalAgeMinutes, {
    signal_age_minutes: signalAge,
    max_signal_age_minutes: policy.maxSignalAgeMinutes,
  });
  addCheck(checks, "quote_spread", spread !== null && spread <= policy.maxSpreadBps, {
    spread_bps: spread,
    max_spread_bps: policy.maxSpreadBps,
  });
  addCheck(checks, "known_provenance", Boolean(input.signal?.provenance?.source), {
    source: input.signal?.provenance?.source ?? null,
  });
  addCheck(checks, "cash_reserve", cash !== null && accountValue !== null && proposedNotional !== null
    && cash - proposedNotional >= accountValue * (policy.minCashReservePct / 100), {
    cash,
    proposed_notional: proposedNotional,
    account_equity: accountValue,
    min_cash_reserve_pct: policy.minCashReservePct,
  });
  addCheck(checks, "symbol_exposure", accountValue !== null && proposedNotional !== null
    && (existingSymbolExposure + proposedNotional) <= accountValue * (policy.maxSymbolExposurePct / 100), {
    existing_symbol_notional: existingSymbolExposure,
    proposed_notional: proposedNotional,
    account_equity: accountValue,
    max_symbol_exposure_pct: policy.maxSymbolExposurePct,
  });
  addCheck(checks, "human_confirmation", policy.requireHumanConfirmation
    ? input.confirmation?.accepted === true && input.confirmation?.source === "reviewed-runtime"
    : true, {
    accepted: input.confirmation?.accepted ?? false,
    source: input.confirmation?.source ?? null,
  });

  const blockers = checks
    .filter((check) => !check.passed)
    .map((check) => check.code);

  return {
    schema_version: SAFETY_SCHEMA_VERSION,
    command_status: "PASS",
    safety_verdict: blockers.length ? "BLOCK" : "ALLOW",
    live_trade_ready: false,
    blockers,
    checks,
  };
}

export function demoInput() {
  return {
    now: "2026-06-26T20:00:00.000Z",
    mode: "paper",
    signal: {
      id: "synthetic-signal-001",
      symbol: "DEMO",
      received_at: "2026-06-26T19:20:00.000Z",
      provenance: {
        source: null,
        fixture: "synthetic",
      },
    },
    quote: {
      bid: 99.4,
      ask: 101.6,
    },
    account: {
      equity: 100000,
      cash: 12000,
    },
    exposure: {
      symbol_notional: 8000,
    },
    order: {
      symbol: "DEMO",
      side: "buy",
      notional: 6000,
      venue: "paper-sim",
    },
    confirmation: {
      accepted: false,
      source: null,
    },
  };
}

export function summarize(result) {
  return {
    command_status: result.command_status,
    safety_verdict: result.safety_verdict,
    live_trade_ready: result.live_trade_ready,
    blockers: result.blockers,
  };
}
