export interface Reading {
  rsi: number;
  filtered: number;
}

export function validateIndicator(count: number, period: number, gamma: number) {
  if (!Number.isSafeInteger(period) || period < 1) {
    throw new RangeError("period must be a positive integer");
  }
  if (!Number.isFinite(gamma) || gamma < 0 || gamma >= 1) {
    throw new RangeError("gamma must be at least 0 and less than 1");
  }
  if (count <= period) throw new RangeError(`need at least ${period + 1} closes`);
}

/** Chronological Wilder RSI and its Laguerre filter. Result i corresponds to closes[i + period]. */
export function laguerreRsi(closes: readonly number[], period = 14, gamma = 0.5): Reading[] {
  validateIndicator(closes.length, period, gamma);
  if (closes.some((price) => !Number.isFinite(price) || price <= 0)) {
    throw new RangeError("expected finite positive prices");
  }
  const readings: Reading[] = [];
  let gain = 0;
  let loss = 0;
  let l0 = 0,
    l1 = 0,
    l2 = 0,
    l3 = 0;

  for (let i = 1; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    // Running arithmetic means for the seed, then Wilder's fixed 1/period weight.
    const divisor = Math.min(i, period);
    gain += (Math.max(0, change) - gain) / divisor;
    loss += (Math.max(0, -change) - loss) / divisor;
    if (i < period) continue;

    const rsi = gain + loss === 0 ? 50 : 100 * (gain / (gain + loss));
    if (i === period) {
      l0 = l1 = l2 = l3 = rsi;
    } else {
      const next0 = (1 - gamma) * rsi + gamma * l0;
      const next1 = l0 + gamma * (l1 - next0);
      const next2 = l1 + gamma * (l2 - next1);
      const next3 = l2 + gamma * (l3 - next2);
      [l0, l1, l2, l3] = [next0, next1, next2, next3];
    }
    readings.push({ rsi, filtered: (l0 + 2 * l1 + 2 * l2 + l3) / 6 });
  }
  return readings;
}
