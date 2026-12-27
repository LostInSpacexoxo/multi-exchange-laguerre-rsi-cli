export interface Candle {
  openTime: number;
  close: number;
  confirmed?: boolean;
}

/** All timestamps are UTC milliseconds. The cutoff is the first excluded bucket. */
export function closedCloses(
  rows: Candle[],
  cutoff: number,
  step: number,
  count: number,
): number[] {
  const first = cutoff - count * step;
  const byTime = new Map<number, number>();
  for (const { openTime, close, confirmed } of rows) {
    if (!Number.isSafeInteger(openTime) || openTime % step !== 0) {
      throw new Error("invalid or unaligned candle timestamp");
    }
    if (openTime < first || openTime >= cutoff || confirmed === false) continue;
    if (byTime.has(openTime) && byTime.get(openTime) !== close) {
      throw new Error(`conflicting closes at ${new Date(openTime).toISOString()}`);
    }
    byTime.set(openTime, close);
  }
  const closes = [];
  for (let time = first; time < cutoff; time += step) {
    const close = byTime.get(time);
    if (close === undefined)
      throw new Error(`missing closed candle at ${new Date(time).toISOString()}`);
    closes.push(close);
  }
  return closes;
}
