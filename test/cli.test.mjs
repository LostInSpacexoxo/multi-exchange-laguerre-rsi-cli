import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

function run(...args) {
  const result = spawnSync(process.execPath, ["--import", "./test/offline.mjs", ...args], {
    encoding: "utf8",
    env: { ...process.env, RUN_LIVE_TESTS: "" },
    timeout: 15000,
  });
  assert.ifError(result.error);
  return result;
}

test("CLI prints a table and an aligned timestamp", () => {
  const { status, stdout, stderr } = run("dist/cli.js");
  assert.equal(status, 0, stderr);
  assert.match(stdout, /2026-01-01T12:00:00.000Z/);
  assert.match(stdout, /coinbase\s+BTC-USD\s+104\s+48.9182\s+49.6709/);
  assert.match(stdout, /hyperliquid/);
  assert.equal(stdout.trim().split("\n").length, 12);
});
test("JSON includes user settings and only the requested venues in order", () => {
  const { status, stdout, stderr } = run(
    "dist/cli.js",
    "--venues",
    "kraken,coinbase",
    "--period",
    "7",
    "--gamma",
    "0",
    "--json",
  );
  assert.equal(status, 0, stderr);
  const report = JSON.parse(stdout);
  assert.equal(report.period, 7);
  assert.equal(report.gamma, 0);
  assert.deepEqual(
    report.results.map((r) => r.symbol),
    ["XBTUSD", "BTC-USD"],
  );
});
test("venue failures return exit 1 and machine-readable results", () => {
  const { status, stdout } = run("dist/cli.js", "--venues", "coinbase", "--base", "ETH", "--json");
  assert.equal(status, 1);
  assert.equal(JSON.parse(stdout).results[0].ok, false);
});
test("invalid arguments return exit 2 with usage guidance", () => {
  for (const args of [["--period", "3.5"], ["--gamma", ""], ["--venues", "unknown"], ["--live"]]) {
    const { status, stderr } = run("dist/cli.js", ...args);
    assert.equal(status, 2, stderr);
    assert.match(stderr, /--help/);
  }
});
test("live script skips by default", () => {
  const { status, stdout } = run("test/live.mjs");
  assert.equal(status, 0);
  assert.match(stdout, /SKIP.*RUN_LIVE_TESTS=1/);
});
