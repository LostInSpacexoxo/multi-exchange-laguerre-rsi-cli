import nock from "nock";

nock.disableNetConnect();
export const cutoff = Date.UTC(2026, 0, 1, 12);
const hour = 3600000;
const start = cutoff - 101 * hour;
const end = cutoff - 1;
export const prices = Array.from({ length: 100 }, (_, i) => 100 + ((i * 7) % 13));
const bars = [...prices, 999].map((price, i) => {
  const ms = cutoff + (i - 100) * hour;
  return { ms, sec: ms / 1000, close: String(price), done: ms < cutoff };
});
export const coinbaseRows = bars
  .map(({ sec, close }) => ({
    start: String(sec),
    open: "98",
    low: "90",
    high: "120",
    close,
    volume: "5",
  }))
  .reverse();

export function mockCoinbase(candles = coinbaseRows) {
  nock("https://api.coinbase.com")
    .get("/api/v3/brokerage/market/products/BTC-USD/candles")
    .query({
      start: start / 1000,
      end: Math.floor(end / 1000),
      granularity: "ONE_HOUR",
      limit: 102,
    })
    .reply(200, { candles });
}

export function mockAll() {
  mockCoinbase();
  nock("https://api.gateio.ws")
    .get("/api/v4/spot/candlesticks")
    .query({ currency_pair: "BTC_USDT", interval: "1h", limit: 102 })
    .reply(
      200,
      bars.map(({ sec, close, done }) => [
        String(sec),
        "11",
        close,
        "120",
        "90",
        "98",
        "5",
        String(done),
      ]),
    );
  nock("https://api.kucoin.com")
    .get("/api/v1/market/candles")
    .query({
      symbol: "BTC-USDT",
      type: "1hour",
      startAt: start / 1000,
      endAt: Math.floor(end / 1000),
    })
    .reply(200, {
      code: "200000",
      data: bars
        .map(({ sec, close }) => [String(sec), "98", close, "120", "90", "5", "11"])
        .reverse(),
    });
  const hyper = nock("https://api.hyperliquid.xyz");
  hyper
    .post("/info", { type: "allPerpMetas" })
    .reply(200, [{ universe: [{ name: "BTC", szDecimals: 5 }] }]);
  hyper.post("/info", { type: "spotMeta" }).reply(200, { tokens: [], universe: [] });
  hyper.post("/info", { type: "perpDexs" }).reply(200, [null]);
  hyper
    .post("/info", {
      type: "candleSnapshot",
      req: { coin: "BTC", interval: "1h", startTime: start, endTime: end },
    })
    .reply(
      200,
      bars.map(({ ms, close }) => ({ t: ms, T: ms + hour - 1, c: close, i: "1h", s: "BTC" })),
    );
  nock("https://api.kraken.com")
    .get("/0/public/OHLC")
    .query({ pair: "XBTUSD", interval: 60, since: start / 1000 })
    .reply(200, {
      error: [],
      result: {
        last: cutoff / 1000,
        XXBTZUSD: bars.map(({ sec, close }) => [sec, "98", "120", "90", close, "93", "5", 12]),
      },
    });
  nock("https://api-aws.huobi.pro")
    .get("/market/history/kline")
    .query({ symbol: "btcusdt", period: "60min", size: 102 })
    .reply(200, {
      status: "ok",
      data: bars.map(({ sec, close }) => ({ id: sec, close: Number(close) })).reverse(),
    });
  const common = ({ ms, close }) => [String(ms), "98", "120", "90", close, "5", "11"];
  nock("https://api.binance.com")
    .get("/api/v3/klines")
    .query({ symbol: "BTCUSDT", interval: "1h", limit: 102 })
    .reply(
      200,
      bars.map(({ ms, close }) => [
        ms,
        "98",
        "120",
        "90",
        close,
        "5",
        ms + hour - 1,
        "11",
        12,
        "2",
        "3",
        "0",
      ]),
    );
  nock("https://api.bybit.com")
    .get("/v5/market/kline")
    .query({ category: "spot", symbol: "BTCUSDT", interval: "60", limit: 102 })
    .reply(200, {
      retCode: 0,
      retMsg: "OK",
      result: { category: "spot", symbol: "BTCUSDT", list: bars.map(common).reverse() },
    });
  nock("https://www.okx.com")
    .get("/api/v5/market/candles")
    .query({ instId: "BTC-USDT", bar: "1H", limit: 102 })
    .reply(200, {
      code: "0",
      msg: "",
      data: bars.map((b) => [...common(b), "11", b.done ? "1" : "0"]).reverse(),
    });
  nock("https://api.bitget.com")
    .get("/api/v2/spot/market/candles")
    .query({ symbol: "BTCUSDT", granularity: "1h", limit: 102 })
    .reply(200, { code: "00000", msg: "success", data: bars.map((b) => [...common(b), "11"]) });
}
