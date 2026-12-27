# multi-exchange-laguerre-rsi-cli

Version 0.1.0 · MIT · Node.js 22.14 or newer · ESM

Compare Wilder RSI and its Laguerre-smoothed value across ten venues at the
same UTC candle close. The CLI and library use keyless public REST market data.
They have no trading commands, credential configuration or order placement.

## Install and run

From the repository root with Node.js and npm installed, build and inspect the CLI.

```sh
npm ci
npm run build
node dist/cli.js --help
```

These commands request current public data from the exchanges.

```sh
node dist/cli.js
node dist/cli.js --base ETH --interval 15m --venues coinbase,kraken --period 10 --gamma 0.4 --history 120 --json
```

To install the local release into a new project, run the following from the
repository root after `npm ci`. The installed binary uses the package name.

```sh
npm pack
mkdir -p .scratch/example
cd .scratch/example
npm init -y
npm install ../../multi-exchange-laguerre-rsi-cli-0.1.0.tgz
npx --no-install multi-exchange-laguerre-rsi-cli --help
npx --no-install multi-exchange-laguerre-rsi-cli --venues coinbase,kraken --json
cd ../..
```

## Reproducible output

Run this example from the built checkout. It sends identical synthetic prices
through all ten real SDKs using intercepted responses and a fixed clock. This
is the captured CLI output from that run. Live prices and timestamps will vary.

```sh
node --import ./test/offline.mjs dist/cli.js
```

```text
BTC 1h closed 2026-01-01T12:00:00.000Z | 100 closes | RSI(14) | gamma 0.5
Venue        Symbol    Close      RSI  Laguerre RSI
gateio       BTC_USDT    104  48.9182  49.6709
kucoin       BTC-USDT    104  48.9182  49.6709
coinbase     BTC-USD     104  48.9182  49.6709
hyperliquid  BTC         104  48.9182  49.6709
kraken       XBTUSD      104  48.9182  49.6709
htx          btcusdt     104  48.9182  49.6709
binance      BTCUSDT     104  48.9182  49.6709
bybit        BTCUSDT     104  48.9182  49.6709
okx          BTC-USDT    104  48.9182  49.6709
bitget       BTCUSDT     104  48.9182  49.6709
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--base` | `BTC` | Base ticker. The CLI converts it to uppercase. |
| `--interval` | `1h` | One of `1m`, `5m`, `15m`, `1h`. |
| `--history` | `100` | Number of consecutive closed candles, from 2 to 200. |
| `--period` | `14` | Positive integer below history, in candles. |
| `--gamma` | `0.5` | Laguerre feedback coefficient from 0 inclusive to 1 exclusive. |
| `--venues` | All ten | Comma-separated venue IDs from the table below. |
| `--json` | Off | Emit one JSON report with full precision and per-venue `ok` fields. |
| `-h`, `--help` | | Print usage without reading market data. |

Exit status 0 means success, 1 means at least one venue failed, and 2 means
invalid arguments. Successful rows remain available when another venue fails.
A venue can fail because a symbol is unavailable, an endpoint is restricted
or a candle has yet to arrive.

## ESM library

The package exports `compare`, `laguerreRsi`, `venues` and TypeScript types.
This example works in the built checkout or an installed consumer project.

```sh
node --input-type=module -e 'import {laguerreRsi} from "multi-exchange-laguerre-rsi-cli"; console.log(laguerreRsi([10,12,11,13,12],2,0.5).at(-1))'
```

```text
{ rsi: 54.54545454545454, filtered: 67.47835497835497 }
```

`laguerreRsi(closes, period, gamma)` takes finite positive closes in chronological
order. It returns one `{ rsi, filtered }` pair per bar starting at index `period`.
The caller supplies closed prices for this pure function.

`compare` retrieves and validates the candles. It accepts the same settings as
the CLI, with uppercase `base` and an array of `venues`. Invalid options reject
the promise. An individual request or data failure produces a row with
`ok: false` and `error`.

```js
import { compare } from "multi-exchange-laguerre-rsi-cli";

const { closedAt, results } = await compare({
  base: "BTC",
  interval: "1h",
  venues: ["coinbase", "kraken"],
});

for (const row of results) {
  if (row.ok) console.log(closedAt, row.symbol, row.close, row.rsi, row.filtered);
  else console.error(row.venue, row.error);
}
```

## Alignment and calculation

1. Read the local clock once and round down to the UTC interval boundary
   `closedAt`. For an hourly run at 12:07 UTC, the final candle spans
   11:00 up to 12:00 UTC. Keep the system clock accurate.
2. Convert venue timestamps to bucket opens in milliseconds. Use each venue's
   close field and honor completion flags. For example, the
   [Coinbase public candle endpoint](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles)
   returns objects with `start` in seconds and a `close` field. The request
   ends one second before the boundary. Lookup by opening time handles both
   newest-first and oldest-first responses.
3. Require the exact same `history` buckets at each venue, oldest first.
   Ignore current and future candles, extra history and identical duplicates.
   Reject conflicting duplicates, invalid timestamps, invalid prices and gaps.
   A missing bucket fails that venue without filling prices or moving its
   comparison back to an older candle.
4. Calculate positive gains and absolute losses from successive closes. Seed
   each average with the arithmetic mean of the first `period` changes.
   Thereafter update each average with `avg += (sample - avg) / period`.
   RSI is `100 × avgGain / (avgGain + avgLoss)`, with 50 for two zero averages.
   All gains give 100 and all losses give 0.
5. Seed all four Laguerre stages with the first RSI. For each later RSI, use
   `g = gamma` and the previous stages `L0` through `L3` to compute the new
   stages in order.

```text
A = (1 - g) × RSI + g × L0
B = L0 + g × (L1 - A)
C = L1 + g × (L2 - B)
D = L2 + g × (L3 - C)
filtered = (A + 2B + 2C + D) / 6
(L0, L1, L2, L3) ← (A, B, C, D)
```

The first reading needs `period + 1` closes (15 by default). A 100-close
window produces 86 readings, including the seed. The comparison uses the last
one. Each run starts fresh. Increasing history reduces the influence of the
seed, especially for gamma near 1. This computes a filter over RSI, distinct
from oscillators that apply a Laguerre transform directly to price.

## Markets and SDKs

This project uses the Siebly SDKs because their typed clients make venue
parameters and response formats easy to work with. They handle request
serialization and signing for authenticated methods. All calls here use
public methods with no keys. The SDK broker and referral defaults stay intact.

The quotes differ across venues. Hyperliquid uses the native perpetual,
Coinbase and Kraken use USD spot, and the other venues use USDT spot.
The comparison synchronizes time only. Check the displayed instrument when
interpreting price and indicator differences.

| Venue ID | Default instrument | npm | GitHub |
| --- | --- | --- | --- |
| gateio | BTC_USDT | [gateio-api](https://www.npmjs.com/package/gateio-api) | [Source](https://github.com/sieblyio/gateio-api) |
| kucoin | BTC-USDT | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [Source](https://github.com/sieblyio/kucoin-api) |
| coinbase | BTC-USD | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [Source](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | BTC | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [Source](https://github.com/sieblyio/hyperliquid-api) |
| kraken | XBTUSD | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [Source](https://github.com/sieblyio/kraken-api) |
| htx | btcusdt | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [Source](https://github.com/sieblyio/htx-api) |
| binance | BTCUSDT | [binance](https://www.npmjs.com/package/binance) | [Source](https://github.com/sieblyio/binance) |
| bybit | BTCUSDT | [bybit-api](https://www.npmjs.com/package/bybit-api) | [Source](https://github.com/sieblyio/bybit-api) |
| okx | BTC-USDT | [okx-api](https://www.npmjs.com/package/okx-api) | [Source](https://github.com/sieblyio/okx-api) |
| bitget | BTCUSDT | [bitget-api](https://www.npmjs.com/package/bitget-api) | [Source](https://github.com/sieblyio/bitget-api) |

## Verification

Run the following checks in the checkout. The tests block outbound exchange
connections and intercept SDK requests, including Hyperliquid metadata calls.
Package verification requires npm registry access and `tar`. It builds and
packs, scans the archive for unexpected files, common secrets and private
paths, then checks an isolated install, ESM import, calculation and CLI help.

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

`npm run test:live` skips by default. The opt-in command below makes real
public production requests to all ten venues and reports `PASS` or `FAIL`
for each. Any failure sets a nonzero exit status.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```
