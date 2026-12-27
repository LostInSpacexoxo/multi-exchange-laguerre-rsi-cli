# Closed-candle Laguerre RSI v0.1.0

## Goal
Provide a keyless ESM API and CLI comparing Laguerre-filtered Wilder RSI
across Gate.io, KuCoin, Coinbase, Hyperliquid, Kraken, HTX, Binance, Bybit,
OKX and Bitget.

## Decisions
- Use each published Siebly SDK directly for public REST candles. Leave SDK
  defaults for broker and referral parameters intact. No trading or credentials.
- Default to hourly BTC markets, showing the actual instrument at each venue.
  Capture one UTC cutoff per run. Require the same latest closed bucket and
  contiguous history at every successful venue. Reject gaps and stale data.
- Use 100 closes by default. Seed Wilder RSI(14) with arithmetic averages,
  then seed all four Laguerre stages with the first RSI. Default gamma is 0.5.
- Return per-venue failures, preserve successes and use a nonzero CLI exit
  status for partial failure. Support table and JSON output.

## Acceptance criteria
All ten SDKs normalize their own candle shapes and timestamps. Forming bars
never enter calculations. CLI and library agree. The MIT package installs
in isolation and documents reproducible usage, limitations and SDK sources.

## Test plan
Check numerical vectors, warm-up, gaps, newest-first order, cutoff boundaries,
CLI options, failures and real SDK requests with intercepted responses,
including Coinbase. Run lint, typecheck, build, offline tests and tarball checks.
Provide a separate RUN_LIVE_TESTS=1 public smoke test reporting every venue.
The standing production restriction precludes executing production reads here.
