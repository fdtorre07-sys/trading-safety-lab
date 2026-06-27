# Trading Safety Lab

**Research-first quant infrastructure focused on validation, provenance, risk
gates, and fail-closed trading safety.**

[![CI](https://github.com/fdtorre07-sys/trading-safety-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/fdtorre07-sys/trading-safety-lab/actions)

A synthetic safety-gate demo for paper/sim trading research. The point is not to
place trades. The point is to prove a candidate can be blocked when required
evidence is stale, missing, too concentrated, too wide, or not explicitly
reviewed.

This is not a trading bot, not an execution UI, not investment advice, and not a
live trading system. There are no broker credentials, no live endpoints, no
account data, and no private infrastructure identifiers in this repo.

## Quickstart

```bash
npm test
npm run demo
```

## Evidence Demos

- [README](README.md)
- [Sample report](reports/sample.html)
- [Test output](docs/demo-output/test-output.txt)
- [CI badge](https://github.com/fdtorre07-sys/trading-safety-lab/actions/workflows/ci.yml)
- [Tests](tests/)
- [Safety verdict panel](docs/screenshots/safety-verdict.svg)
- [Provenance gate panel](docs/screenshots/provenance-gates.svg)

## Failure As A Feature

The included fixture intentionally returns:

- `command_status: "PASS"`: the program ran correctly.
- `safety_verdict: "BLOCK"`: the setup fails strict safety gates.
- `live_trade_ready: false`: this repository has no live execution path.

The demo blocks the setup for stale signal data, wide bid/ask spread, missing
provenance, excess symbol exposure, and missing reviewed confirmation.
It also emits an explicit state transition table:
`observe_only -> paper_allowed -> blocked -> fail_closed`. Only
`paper_allowed` can authorize a paper/sim order; `blocked` and `fail_closed`
authorize nothing.

## Reviewer Audit Map

| Review question | Evidence in this repo | Boundary |
|---|---|---|
| Look-ahead bias | No historical alpha backtest is performed; the gate evaluates only the supplied paper/sim signal, quote, account snapshot, and confirmation state. | Not an empirical strategy validator. |
| Survivorship bias | Not applicable because this is a synthetic safety-gate demo, not a market-universe backtest. | No delisted-asset or real-universe claim. |
| Fees, slippage, spreads | The gate blocks quotes wider than the configured max spread bps. | Does not model fills or net PnL. |
| Drawdown / risk limits | Blocks stale signals, missing provenance, insufficient cash reserve, excessive symbol exposure, live mode, unapproved venue, and missing reviewed confirmation. | Safety contract only; no portfolio optimizer. |
| State transitions | The result includes `safety_state`, `can_authorize_order`, `authorized_action`, and a transition table. Tests prove `blocked` and `fail_closed` never authorize orders. | Does not place orders; it only evaluates authorization state. |
| Broker execution | Intentionally absent. No async broker calls, order placement, websocket recovery, or broker reconciliation exist in this repo. | This is the point: fail closed before execution infrastructure. |

## Architecture

```mermaid
flowchart LR
  A["Synthetic signal"] --> B["Provenance gate"]
  A --> C["Freshness gate"]
  D["Synthetic quote"] --> E["Spread gate"]
  F["Synthetic account state"] --> G["Cash and exposure gates"]
  H["Reviewed confirmation"] --> I["Confirmation gate"]
  B --> J["Safety state machine"]
  C --> J
  E --> J
  G --> J
  I --> J
  J --> K["Fail-closed verdict"]
```

## What This Is Not

- Not a profit claim.
- Not a live trading bot.
- Not a broker integration.
- Not an order ticket or execution UI.
- Not a recommendation engine.
- Not investment advice.

## Why This Exists

Trading-adjacent research fails in production when safety checks are treated as
docs instead of executable contracts. This repo keeps the public surface narrow:
synthetic inputs, deterministic tests, explicit blockers, and a sample report a
reviewer can inspect without trusting hidden infrastructure.
