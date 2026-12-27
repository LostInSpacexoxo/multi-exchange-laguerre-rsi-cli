if (process.env.RUN_LIVE_TESTS !== "1") {
  console.log("SKIP public venue reads require RUN_LIVE_TESTS=1");
} else {
  const { compare } = await import("../dist/index.js");
  const { closedAt, results } = await compare();
  for (const row of results) {
    if (row.ok && [row.close, row.rsi, row.filtered].every(Number.isFinite)) {
      console.log(
        `PASS ${row.venue} ${row.symbol} ${closedAt} close=${row.close} RSI=${row.rsi.toFixed(4)} filtered=${row.filtered.toFixed(4)}`,
      );
    } else {
      console.log(
        `FAIL ${row.venue} ${row.symbol} ${closedAt} ${row.error ?? "non-finite reading"}`,
      );
      process.exitCode = 1;
    }
  }
}
