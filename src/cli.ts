#!/usr/bin/env node
import { parseArgs } from "node:util";
import { type Comparison, compare, type Interval, type Venue, venues } from "./index.js";

const help = `Usage: multi-exchange-laguerre-rsi-cli [options]

Compare Laguerre-filtered RSI on the latest closed UTC candle.
Uses keyless public market data. Hyperliquid uses perpetuals, the others spot.

  --base SYMBOL       Base asset (default BTC)
  --interval SIZE     1m, 5m, 15m or 1h (default 1h)
  --history COUNT     Closed candles, 2 to 200 (default 100)
  --period COUNT      RSI period, positive and below history (default 14)
  --gamma VALUE       Laguerre coefficient, 0 <= gamma < 1 (default 0.5)
  --venues LIST       Comma-separated venues (default all)
  --json              Write JSON with full precision
  -h, --help          Display this help

Venues: ${venues.join(", ")}`;

function table(report: Comparison) {
  const { base, interval, closedAt, history, period, gamma, results } = report;
  console.log(
    `${base} ${interval} closed ${closedAt} | ${history} closes | RSI(${period}) | gamma ${gamma}`,
  );
  const rows = [
    ["Venue", "Symbol", "Close", "RSI", "Laguerre RSI"],
    ...results.map((r) =>
      r.ok
        ? [r.venue, r.symbol, String(r.close), r.rsi.toFixed(4), r.filtered.toFixed(4)]
        : [r.venue, r.symbol, "-", "-", `FAIL ${r.error}`],
    ),
  ];
  const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => row[i].length)));
  for (const row of rows) {
    console.log(
      row
        .map((s, i) => (i < 2 ? s.padEnd(widths[i]) : i === 4 ? s : s.padStart(widths[i])))
        .join("  "),
    );
  }
}

function numeric(value?: string) {
  if (value === undefined) return undefined;
  return value.trim() ? Number(value) : NaN;
}

async function main() {
  const { values } = parseArgs({
    options: {
      base: { type: "string" },
      interval: { type: "string" },
      history: { type: "string" },
      period: { type: "string" },
      gamma: { type: "string" },
      venues: { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(help);
    return;
  }
  const report = await compare({
    base: values.base?.toUpperCase(),
    interval: values.interval as Interval | undefined,
    history: numeric(values.history),
    period: numeric(values.period),
    gamma: numeric(values.gamma),
    venues: values.venues?.split(",").map((v) => v.trim() as Venue),
  });
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else table(report);
  if (report.results.some((r) => !r.ok)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`${error.message}\nRun with --help for usage.`);
  process.exitCode = 2;
});
