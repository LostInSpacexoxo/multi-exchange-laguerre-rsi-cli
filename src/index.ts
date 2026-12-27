import { closedCloses } from "./candles.js";
import { laguerreRsi, type Reading, validateIndicator } from "./indicator.js";
import { fetchCandles, type Interval, intervals, symbolFor, type Venue, venues } from "./venues.js";

export { type Interval, laguerreRsi, type Reading, type Venue, venues };

export interface Options {
  base?: string;
  interval?: Interval;
  history?: number;
  period?: number;
  gamma?: number;
  venues?: readonly Venue[];
}

export type Result = { venue: Venue; symbol: string } & (
  | ({ ok: true; close: number } & Reading)
  | { ok: false; error: string }
);

export interface Comparison {
  base: string;
  interval: Interval;
  history: number;
  period: number;
  gamma: number;
  closedAt: string;
  results: Result[];
}

function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "code" in error)
    return `SDK request failed (code ${error.code})`;
  return "SDK request failed";
}

/** Compare a single closed UTC bucket across venues. Failures stay local to the venue. */
export async function compare(options: Options = {}): Promise<Comparison> {
  const {
    base = "BTC",
    interval = "1h",
    history = 100,
    period = 14,
    gamma = 0.5,
    venues: selected = venues,
  } = options;
  if (!/^[A-Z0-9]{1,15}$/.test(base))
    throw new RangeError("base must be an uppercase asset symbol");
  if (!Object.hasOwn(intervals, interval))
    throw new RangeError("interval must be 1m, 5m, 15m or 1h");
  if (!Number.isInteger(history) || history < 2 || history > 200)
    throw new RangeError("history must be an integer from 2 to 200");
  if (
    !selected.length ||
    selected.some((v) => !venues.includes(v)) ||
    new Set(selected).size !== selected.length
  )
    throw new RangeError(`choose distinct venues from ${venues.join(",")}`);
  validateIndicator(history, period, gamma);

  const step = intervals[interval].minutes * 60_000;
  const cutoff = Math.floor(Date.now() / step) * step;
  const results = await Promise.all(
    selected.map(async (venue): Promise<Result> => {
      const symbol = symbolFor(venue, base);
      try {
        const candles = await fetchCandles(venue, symbol, interval, cutoff, history);
        const closes = closedCloses(candles, cutoff, step, history);
        const readings = laguerreRsi(closes, period, gamma);
        return {
          venue,
          symbol,
          ok: true,
          close: closes[history - 1],
          ...readings[readings.length - 1],
        };
      } catch (error) {
        return { venue, symbol, ok: false, error: describe(error) };
      }
    }),
  );
  return {
    base,
    interval,
    history,
    period,
    gamma,
    closedAt: new Date(cutoff).toISOString(),
    results,
  };
}
