import assert from "node:assert/strict";
import test from "node:test";
import { closedCloses } from "../dist/candles.js";
import { laguerreRsi } from "../dist/indicator.js";

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);
}

test("Wilder seed, recursive averages and four-stage Laguerre smoothing", () => {
  const prices = [10, 12, 11, 13, 12];
  const seed = 200 / 3;
  const second = 600 / 7;
  const third = 600 / 11;
  const series = laguerreRsi(prices, 2, 0.5);
  assert.equal(series.length, 3);
  near(series[0].rsi, seed);
  near(series[0].filtered, seed);
  near(series[1].rsi, second);
  near(series[1].filtered, seed + (second - seed) / 32);
  near(series[2].rsi, third);
  near(series[2].filtered, 31175 / 462);
  // With zero feedback the stages simply delay the RSI samples.
  near(laguerreRsi(prices, 2, 0)[2].filtered, (third + 2 * second + 3 * seed) / 6);
});

test("warm-up takes period + 1 closes, including flat and one-sided markets", () => {
  const flat = Array(15).fill(10);
  assert.throws(() => laguerreRsi(flat.slice(1)), /closes/);
  assert.deepEqual(laguerreRsi(flat), [{ rsi: 50, filtered: 50 }]);
  assert.deepEqual(laguerreRsi([2, 3, 4], 2), [{ rsi: 100, filtered: 100 }]);
  assert.deepEqual(laguerreRsi([4, 3, 2], 2), [{ rsi: 0, filtered: 0 }]);
});

test("reject invalid periods, gamma and prices", () => {
  for (const n of [0, -1, 1.5, NaN]) assert.throws(() => laguerreRsi([1, 2], n), /period/);
  for (const g of [-1, 1, NaN]) assert.throws(() => laguerreRsi([1, 2], 1, g), /gamma/);
  for (const p of [0, -1, Infinity, NaN]) assert.throws(() => laguerreRsi([1, p], 1), /price/);
});

const step = 60_000;
const cutoff = Date.UTC(2026, 0, 1);
const bars = [1, 2, 3].map((i) => ({ openTime: cutoff - i * step, close: 10 - i }));
const select = (rows) => closedCloses(rows, cutoff, step, 3);

test("select a fixed closed window, ignoring forming, older and repeated candles", () => {
  assert.deepEqual(
    select([
      { openTime: cutoff, close: 1000 },
      ...bars,
      bars[2],
      { openTime: cutoff - 4 * step, close: 1 },
    ]),
    [7, 8, 9],
  );
});

test("reject stale, unconfirmed, conflicting, missing or misaligned buckets", () => {
  assert.throws(() => select(bars.slice(1)), /missing.*23:59/);
  assert.throws(() => select([{ ...bars[0], confirmed: false }, ...bars.slice(1)]), /missing/);
  assert.throws(() => select([...bars, { ...bars[0], close: 100 }]), /conflict/);
  assert.throws(() => select([bars[0], bars[2]]), /missing.*23:58/);
  assert.throws(() => select([{ ...bars[0], openTime: cutoff - 1 }, ...bars]), /timestamp/);
});
