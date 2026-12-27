import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import nock from "nock";
import { compare, laguerreRsi } from "../dist/index.js";
import { coinbaseRows, cutoff, mockAll, mockCoinbase, prices } from "./fixtures.mjs";

afterEach(() => nock.cleanAll());

test("all ten SDKs request public candles and agree at the exact UTC boundary", async (t) => {
  t.mock.method(Date, "now", () => cutoff);
  mockAll();
  const report = await compare();
  assert.equal(report.closedAt, "2026-01-01T12:00:00.000Z");
  assert.deepEqual(
    report.results.map((r) => r.venue),
    [
      "gateio",
      "kucoin",
      "coinbase",
      "hyperliquid",
      "kraken",
      "htx",
      "binance",
      "bybit",
      "okx",
      "bitget",
    ],
  );
  assert.deepEqual(nock.pendingMocks(), []);
  const expected = laguerreRsi(prices).at(-1);
  for (const row of report.results) {
    assert.ok(row.ok, `${row.venue}: ${row.error}`);
    assert.equal(row.close, prices.at(-1), row.venue);
    assert.equal(row.rsi, expected.rsi, row.venue);
    assert.equal(row.filtered, expected.filtered, row.venue);
  }
});

test("Coinbase uses start seconds in either order and ignores the open candle", async (t) => {
  t.mock.method(Date, "now", () => cutoff + 1234567);
  for (const rows of [coinbaseRows, coinbaseRows.toReversed()]) {
    mockCoinbase(rows);
    const report = await compare({ venues: ["coinbase"] });
    assert.equal(report.results[0].close, prices.at(-1));
    assert.equal(report.results[0].symbol, "BTC-USD");
  }
});

test("a missing Coinbase bucket or rejected request is a venue failure", async (t) => {
  t.mock.method(Date, "now", () => cutoff + 1);
  mockCoinbase(coinbaseRows.slice(2));
  nock("https://api.binance.com").get("/api/v3/klines").query(true).reply(503);
  const { results } = await compare({ venues: ["coinbase", "binance"] });
  assert.match(results[0].error, /missing.*11:00/);
  assert.equal(results[1].ok, false);
  assert.deepEqual(nock.pendingMocks(), []);
});

test("invalid options fail before any SDK request", async () => {
  for (const options of [
    { venues: [] },
    { venues: ["unknown"] },
    { venues: ["kraken", "kraken"] },
    { interval: "3d" },
    { base: "BTC/USD" },
    { history: 201 },
    { history: 14 },
    { period: 0 },
    { gamma: 1 },
  ]) {
    await assert.rejects(compare(options), RangeError);
  }
});

test("respect finality flags even when the clock says a candle closed", async (t) => {
  t.mock.method(Date, "now", () => cutoff + 5000);
  const last = cutoff - 300_000;
  const times = [last - 300_000, last];
  nock("https://api.gateio.ws")
    .get("/api/v4/spot/candlesticks")
    .query({ currency_pair: "ETH_USDT", interval: "5m", limit: 4 })
    .reply(
      200,
      times.map((ms) => [String(ms / 1000), "75", "11", "12", "9", "10", "3", ms !== last]),
    );
  nock("https://www.okx.com")
    .get("/api/v5/market/candles")
    .query({ instId: "ETH-USDT", bar: "5m", limit: 4 })
    .reply(200, {
      code: "0",
      msg: "",
      data: times.map((ms) => [
        String(ms),
        "10",
        "12",
        "9",
        "11",
        "3",
        "75",
        "75",
        ms === last ? "0" : "1",
      ]),
    });
  const report = await compare({
    venues: ["gateio", "okx"],
    base: "ETH",
    interval: "5m",
    history: 2,
    period: 1,
  });
  assert.deepEqual(nock.pendingMocks(), []);
  for (const row of report.results) assert.match(row.error, /missing.*11:55/);
});

test("one rejected request preserves the other venue's confirmed reading", async (t) => {
  t.mock.method(Date, "now", () => cutoff + 1);
  nock("https://api.binance.com").get("/api/v3/klines").query(true).reply(503);
  mockCoinbase();
  const { results } = await compare({ venues: ["binance", "coinbase"] });
  assert.deepEqual(nock.pendingMocks(), []);
  assert.equal(results[0].ok, false);
  assert.equal(results[1].ok, true);
  assert.equal(results[1].close, prices.at(-1));
});
