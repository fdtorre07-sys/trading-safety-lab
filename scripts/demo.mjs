import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  demoInput,
  evaluateSafetyGate,
  summarize,
} from "../src/safety_gate.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const result = evaluateSafetyGate(demoInput());

await writeText(
  resolve(root, "docs/demo-output/safety_summary.json"),
  JSON.stringify(result, null, 2) + "\n",
);
await writeText(
  resolve(root, "docs/demo-output/test-output.txt"),
  testOutput(),
);
await writeText(
  resolve(root, "reports/sample.html"),
  htmlReport(result),
);
await writeText(
  resolve(root, "docs/screenshots/safety-verdict.svg"),
  verdictSvg(result),
);
await writeText(
  resolve(root, "docs/screenshots/provenance-gates.svg"),
  provenanceSvg(result),
);

process.stdout.write(JSON.stringify(summarize(result), null, 2) + "\n");

async function writeText(path, text) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function testOutput() {
  const childEnv = {
    ...process.env,
    SAFETY_LAB_SKIP_DEMO_SPAWN: "1",
  };
  for (const key of Object.keys(childEnv)) {
    if (key.startsWith("NODE_TEST")) delete childEnv[key];
  }
  const testResult = spawnSync(process.execPath, [
    "--test",
    "--test-reporter=tap",
    resolve(root, "tests/safety_gate.test.mjs"),
  ], {
    encoding: "utf8",
    env: childEnv,
  });
  const output = normalizeTestEvidence(`${testResult.stdout}${testResult.stderr}`);
  if (testResult.status !== 0) {
    throw new Error(`test evidence generation failed\n${output}`);
  }
  if (!output.includes("# pass 7")) {
    throw new Error(`test evidence generation did not contain expected pass count\n${output}`);
  }
  return output;
}

function normalizeTestEvidence(output) {
  return output
    .replace(/duration_ms: [0-9.]+/g, "duration_ms: 0")
    .replace(/# duration_ms [0-9.]+/g, "# duration_ms 0");
}

function htmlReport(run) {
  const checks = run.checks.map((check) => `<tr>
    <td>${escapeHtml(check.code)}</td>
    <td>${check.passed ? "PASS" : "BLOCK"}</td>
    <td><code>${escapeHtml(JSON.stringify(check.detail))}</code></td>
  </tr>`).join("\n");
  const transitions = run.transition_table.map((transition) => `<tr>
    <td>${escapeHtml(transition.from)}</td>
    <td>${escapeHtml(transition.to)}</td>
    <td>${escapeHtml(transition.trigger)}</td>
    <td>${escapeHtml(transition.can_authorize_order)}</td>
    <td>${escapeHtml(transition.authorized_action)}</td>
  </tr>`).join("\n");
  const blockers = run.blockers.map((blocker) => `<li>${escapeHtml(blocker)}</li>`).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Trading Safety Lab Demo</title>
  <style>
    body { font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 32px; color: #111827; background: #f8fafc; }
    main { max-width: 1080px; margin: 0 auto; }
    h1, h2 { margin-bottom: 10px; }
    p { line-height: 1.55; max-width: 800px; }
    .notice { border-left: 4px solid #b91c1c; padding-left: 14px; font-weight: 700; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin: 24px 0; }
    .panel { background: #ffffff; border: 1px solid #d1d5db; border-radius: 8px; padding: 16px; }
    .label { color: #4b5563; font-size: 13px; text-transform: uppercase; }
    .value { display: block; margin-top: 8px; font-size: 28px; font-weight: 800; }
    .block { color: #b91c1c; }
    .pass { color: #047857; }
    table { width: 100%; border-collapse: collapse; background: #ffffff; }
    th, td { border: 1px solid #e5e7eb; padding: 10px; text-align: left; vertical-align: top; font-size: 14px; }
    th { background: #f3f4f6; }
    code { font-size: 12px; overflow-wrap: anywhere; }
  </style>
</head>
<body>
<main>
  <h1>Trading Safety Lab Demo</h1>
  <p>Research-first quant infrastructure focused on validation, provenance, risk gates, and fail-closed trading safety.</p>
  <p class="notice">The demo intentionally returns BLOCK to prove unsafe or weak setups are rejected. This is paper/sim research infrastructure, not a trading bot, not an execution UI, and not investment advice.</p>
  <section class="grid">
    <div class="panel"><span class="label">Command status</span><span class="value pass">${escapeHtml(run.command_status)}</span></div>
    <div class="panel"><span class="label">Safety verdict</span><span class="value block">${escapeHtml(run.safety_verdict)}</span></div>
    <div class="panel"><span class="label">Safety state</span><span class="value block">${escapeHtml(run.safety_state)}</span></div>
    <div class="panel"><span class="label">Can authorize</span><span class="value block">${escapeHtml(run.can_authorize_order)}</span></div>
    <div class="panel"><span class="label">Live trade ready</span><span class="value block">${escapeHtml(run.live_trade_ready)}</span></div>
  </section>
  <section class="panel">
    <h2>Blockers</h2>
    <ul>${blockers}</ul>
  </section>
  <section>
    <h2>State Transition Table</h2>
    <table>
      <thead><tr><th>From</th><th>To</th><th>Trigger</th><th>Can authorize</th><th>Authorized action</th></tr></thead>
      <tbody>${transitions}</tbody>
    </table>
  </section>
  <section>
    <h2>Gate Matrix</h2>
    <table>
      <thead><tr><th>Gate</th><th>Status</th><th>Evidence</th></tr></thead>
      <tbody>${checks}</tbody>
    </table>
  </section>
</main>
</body>
</html>
`;
}

function svgFrame({ title, subtitle, rows }) {
  const height = 150 + rows.length * 42;
  const rowText = rows
    .map((row, index) => `<text x="42" y="${142 + index * 42}" font-size="22" fill="${row.color || "#111827"}">${escapeHtml(row.text)}</text>`)
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}" role="img" aria-label="${escapeHtml(title)}">
  <rect width="1200" height="${height}" fill="#f8fafc"/>
  <rect x="24" y="24" width="1152" height="${height - 48}" rx="8" fill="#ffffff" stroke="#d1d5db"/>
  <text x="42" y="70" font-size="34" font-weight="800" fill="#111827">${escapeHtml(title)}</text>
  <text x="42" y="106" font-size="18" fill="#4b5563">${escapeHtml(subtitle)}</text>
  ${rowText}
</svg>
`;
}

function verdictSvg(run) {
  return svgFrame({
    title: "Safety Verdict",
    subtitle: "Command success is separate from safety approval.",
    rows: [
      { text: `command_status: ${run.command_status}`, color: "#047857" },
      { text: `safety_verdict: ${run.safety_verdict}`, color: "#b91c1c" },
      { text: `safety_state: ${run.safety_state}`, color: "#b91c1c" },
      { text: `can_authorize_order: ${run.can_authorize_order}`, color: "#b91c1c" },
      { text: `live_trade_ready: ${run.live_trade_ready}`, color: "#b91c1c" },
      { text: "The demo blocks stale, unprovenanced, overexposed, unconfirmed setups.", color: "#111827" },
    ],
  });
}

function provenanceSvg(run) {
  return svgFrame({
    title: "Provenance And Risk Gates",
    subtitle: "The gate fails closed when required evidence is missing.",
    rows: run.blockers.map((blocker) => ({
      text: blocker,
      color: "#b91c1c",
    })),
  });
}
