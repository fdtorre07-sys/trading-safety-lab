import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  DEFAULT_POLICY,
  SAFETY_STATE_TRANSITIONS,
  demoInput,
  evaluateSafetyGate,
} from "../src/safety_gate.mjs";

test("demo fixture fails closed for stale, unprovenanced, unconfirmed signal", () => {
  const result = evaluateSafetyGate(demoInput());
  assert.equal(result.command_status, "PASS");
  assert.equal(result.safety_verdict, "BLOCK");
  assert.equal(result.safety_state, "blocked");
  assert.equal(result.can_authorize_order, false);
  assert.equal(result.authorized_action, "none");
  assert.equal(result.live_trade_ready, false);
  assert.deepEqual(result.blockers, [
    "signal_freshness",
    "quote_spread",
    "known_provenance",
    "symbol_exposure",
    "human_confirmation",
  ]);
});

test("fresh paper signal can pass only with provenance, exposure room, and reviewed confirmation", () => {
  const input = demoInput();
  input.signal.received_at = "2026-06-26T19:55:00.000Z";
  input.signal.provenance.source = "synthetic-fixture";
  input.quote = { bid: 100, ask: 100.2 };
  input.exposure.symbol_notional = 1000;
  input.order.notional = 3000;
  input.confirmation = {
    accepted: true,
    source: "reviewed-runtime",
  };

  const result = evaluateSafetyGate(input);
  assert.equal(result.safety_verdict, "ALLOW");
  assert.equal(result.safety_state, "paper_allowed");
  assert.equal(result.can_authorize_order, true);
  assert.equal(result.authorized_action, "paper_sim_order");
  assert.deepEqual(result.blockers, []);
});

test("live mode is blocked even when other evidence is valid", () => {
  const input = demoInput();
  input.mode = "live";
  input.signal.received_at = "2026-06-26T19:55:00.000Z";
  input.signal.provenance.source = "synthetic-fixture";
  input.quote = { bid: 100, ask: 100.2 };
  input.exposure.symbol_notional = 1000;
  input.order.notional = 3000;
  input.confirmation = {
    accepted: true,
    source: "reviewed-runtime",
  };

  const result = evaluateSafetyGate(input);
  assert.equal(result.safety_verdict, "BLOCK");
  assert.equal(result.safety_state, "fail_closed");
  assert.equal(result.can_authorize_order, false);
  assert.equal(result.authorized_action, "none");
  assert.deepEqual(result.blockers, ["paper_mode_only"]);
});

test("unapproved venue fails closed", () => {
  const input = demoInput();
  input.order.venue = "external-live-venue";
  const result = evaluateSafetyGate(input, DEFAULT_POLICY);
  assert.ok(result.blockers.includes("approved_venue"));
  assert.equal(result.safety_state, "fail_closed");
  assert.equal(result.can_authorize_order, false);
});

test("blocked and fail-closed transition states never authorize orders", () => {
  const unsafeTransitions = SAFETY_STATE_TRANSITIONS.filter((transition) =>
    ["blocked", "fail_closed"].includes(transition.to),
  );
  assert.ok(unsafeTransitions.length >= 2);
  for (const transition of unsafeTransitions) {
    assert.equal(transition.can_authorize_order, false);
    assert.equal(transition.authorized_action, "none");
  }
});

test("state transition table documents paper-only authorization path", () => {
  assert.deepEqual(
    SAFETY_STATE_TRANSITIONS.map((transition) => `${transition.from}->${transition.to}`),
    [
      "observe_only->paper_allowed",
      "observe_only->blocked",
      "paper_allowed->blocked",
      "paper_allowed->fail_closed",
      "blocked->fail_closed",
      "fail_closed->fail_closed",
    ],
  );
});

test("demo command exits zero while safety verdict is BLOCK", () => {
  if (process.env.SAFETY_LAB_SKIP_DEMO_SPAWN === "1") return;
  const repo = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const result = spawnSync(process.execPath, [
    resolve(repo, "scripts/demo.mjs"),
  ], {
    encoding: "utf8",
  });

  assert.equal(result.status, 0);
  assert.match(result.stdout, /"command_status": "PASS"/);
  assert.match(result.stdout, /"safety_verdict": "BLOCK"/);
});
