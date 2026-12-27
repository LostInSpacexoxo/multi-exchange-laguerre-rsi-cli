import { SpotClient as Htx } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { SpotClient as Kraken } from "@siebly/kraken-api";
import { MainClient as Binance } from "binance";
import { RestClientV2 as Bitget } from "bitget-api";
import { RestClientV5 as Bybit } from "bybit-api";
import { CBAdvancedTradeClient as Coinbase } from "coinbase-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as Kucoin } from "kucoin-api";
import { RestClient as Okx } from "okx-api";
import type { Candle } from "./candles.js";

export const venues = [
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
] as const;
export type Venue = (typeof venues)[number];
export const intervals = {
  "1m": { minutes: 1, bybit: "1", bitget: "1min", kucoin: "1min", coinbase: "ONE_MINUTE" },
  "5m": { minutes: 5, bybit: "5", bitget: "5min", kucoin: "5min", coinbase: "FIVE_MINUTE" },
  "15m": { minutes: 15, bybit: "15", bitget: "15min", kucoin: "15min", coinbase: "FIFTEEN_MINUTE" },
  "1h": { minutes: 60, bybit: "60", bitget: "1h", kucoin: "1hour", coinbase: "ONE_HOUR" },
} as const;
export type Interval = keyof typeof intervals;

export function symbolFor(venue: Venue, base: string): string {
  switch (venue) {
    case "gateio":
      return `${base}_USDT`;
    case "kucoin":
    case "okx":
      return `${base}-USDT`;
    case "coinbase":
      return `${base}-USD`;
    case "kraken":
      return `${base === "BTC" ? "XBT" : base}USD`;
    case "hyperliquid":
      return base;
    case "htx":
      return `${base}USDT`.toLowerCase();
    default:
      return `${base}USDT`;
  }
}

function candle(ms: number | string, close: number | string, confirmed?: boolean): Candle {
  return { openTime: Number(ms), close: Number(close), confirmed };
}

const network = { timeout: 15000 };

export async function fetchCandles(
  venue: Venue,
  symbol: string,
  interval: Interval,
  cutoff: number,
  history: number,
): Promise<Candle[]> {
  const spec = intervals[interval];
  // Allow for a forming candle and either inclusive or exclusive range starts.
  const limit = history + 2;
  const startTime = cutoff - (history + 1) * spec.minutes * 60000;
  const endTime = cutoff - 1;
  const startAt = startTime / 1000;
  const endAt = Math.floor(endTime / 1000);
  switch (venue) {
    case "gateio": {
      const rows = await new Gate({}, network).getSpotCandles({
        currency_pair: symbol,
        interval,
        limit,
      });
      // Gate can encode its final flag as a string despite the boolean SDK type.
      return rows.map((row) =>
        candle(Number(row[0]) * 1000, row[2], row[7] === undefined || String(row[7]) === "true"),
      );
    }
    case "kucoin": {
      const { data } = await new Kucoin({}, network).getKlines({
        symbol,
        type: spec.kucoin,
        startAt,
        endAt,
      });
      return data.map((row) => candle(Number(row[0]) * 1000, row[2]));
    }
    case "coinbase": {
      const { candles } = await new Coinbase({}, network).getPublicProductCandles({
        product_id: symbol,
        start: String(startAt),
        end: String(endAt),
        granularity: spec.coinbase,
        limit,
      });
      return candles.map((row) => candle(Number(row.start) * 1000, row.close));
    }
    case "hyperliquid": {
      const rows = await new Hyperliquid({}, network).getCandles({
        coin: symbol,
        interval,
        startTime,
        endTime,
      });
      return rows.map((row) => candle(row.t, row.c, row.T <= cutoff));
    }
    case "kraken": {
      const { result } = await new Kraken({}, network).getCandles({
        pair: symbol,
        interval: spec.minutes,
        since: startAt,
      });
      // Kraken returns a canonical pair key alongside a numeric pagination cursor.
      const rows = Object.values(result).find((value) => Array.isArray(value));
      if (!rows) throw new Error("missing Kraken OHLC series");
      return rows.map((row) => candle(row[0] * 1000, row[4]));
    }
    case "htx": {
      const { data } = await new Htx({}, network).getKlines({
        symbol,
        period: `${spec.minutes}min`,
        size: limit,
      });
      return data.map((row) => candle(row.id * 1000, row.close));
    }
    case "binance": {
      const rows = await new Binance({}, network).getKlines({ symbol, interval, limit });
      return rows.map((row) => candle(row[0], row[4], row[6] < cutoff));
    }
    case "bybit": {
      const { retCode, result } = await new Bybit({}, network).getKline({
        symbol,
        category: "spot",
        interval: spec.bybit,
        limit,
      });
      if (retCode !== 0) throw new Error(`Bybit response code ${retCode}`);
      return result.list.map((row) => candle(row[0], row[4]));
    }
    case "okx": {
      const rows = await new Okx({}, network).getCandles({
        instId: symbol,
        bar: interval === "1h" ? "1H" : interval,
        limit: String(limit),
      });
      return rows.map((row) => candle(row[0], row[4], row[8] === "1"));
    }
    case "bitget": {
      const { data } = await new Bitget({}, network).getSpotCandles({
        symbol,
        granularity: spec.bitget,
        limit: String(limit),
      });
      return data.map((row) => candle(row[0], row[4]));
    }
  }
}
