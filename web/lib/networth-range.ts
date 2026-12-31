import { isPrivacyHidden, MASKED_INR_COMPACT } from "./privacy";

type Point = { invested: number; current: number };

/** Change in gain (current − invested) from the first to the last point; null with fewer than 2 points. */
export function rangeGrowth(points: Point[]): number | null {
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  return last.current - last.invested - (first.current - first.invested);
}

/** Y axis domain: min and max over current and invested, padded, lower bound floored at 0. */
export function chartDomain(points: Point[]): [number, number] {
  if (points.length === 0) return [0, 0];
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    min = Math.min(min, p.current, p.invested);
    max = Math.max(max, p.current, p.invested);
  }
  const span = max - min;
  const pad = span === 0 ? Math.abs(max) * 0.02 : span * 0.08;
  return [Math.max(0, min - pad), max + pad];
}

/** Compact Indian units with enough precision for the tick spacing. */
export function formatYAxisTick(value: number, ticks: number[]): string {
  if (isPrivacyHidden()) return MASKED_INR_COMPACT;
  const step = ticks.length >= 2 ? Math.abs(ticks[1] - ticks[0]) : 0;

  function format(tick: number): string {
    const sign = tick < 0 ? "-" : "";
    const amount = Math.abs(tick);
    const [divisor, suffix] = amount >= 1e7 ? [1e7, "Cr"] as const
      : amount >= 1e5 ? [1e5, "L"] as const
      : amount >= 1e3 ? [1e3, "K"] as const
      : [1, ""] as const;
    const scaledStep = step / divisor;
    let precision = scaledStep > 0 && Number.isFinite(scaledStep)
      ? Math.max(0, Math.ceil(-Math.log10(scaledStep)))
      : divisor === 1 ? 0 : 1;
    // The 2.5-family of nice steps can require one extra decimal place.
    if (precision > 99) return `${sign}₹${amount}`;
    if (Math.abs(scaledStep - Number(scaledStep.toFixed(precision))) > scaledStep * 1e-9) {
      precision++;
    }
    const label = (amount / divisor).toFixed(precision).replace(/\.0+$/, "");
    return `${sign}₹${label}${suffix}`;
  }

  // Extremely large finite values can lose precision during compact-unit scaling.
  const labels = ticks.map(format);
  if (new Set(labels).size < new Set(ticks).size) {
    return `${value < 0 ? "-" : ""}₹${Math.abs(value)}`;
  }
  return format(value);
}

/** Padded Y axis with evenly spaced, rounded ticks that cover both series. */
export function niceYAxis(
  points: Point[],
  maxTicks = 4,
): { domain: [number, number]; ticks: number[] } {
  const fallback = { domain: [0, 0] as [number, number], ticks: [0] };
  if (points.length === 0) return fallback;
  let min = Infinity;
  let max = -Infinity;
  for (const { current, invested } of points) {
    if (!Number.isFinite(current) || !Number.isFinite(invested)) return fallback;
    min = Math.min(min, current, invested);
    max = Math.max(max, current, invested);
  }

  // An extreme finite range may be wider than a representable number.
  const rawDomain: [number, number] = min !== max
    ? [min, max]
    : [Math.min(0, min), Math.max(0, max)];
  const finiteFallback = min === 0 && max === 0
    ? { domain: [0, 1] as [number, number], ticks: [0, 1] }
    : { domain: rawDomain, ticks: rawDomain };
  if (!Number.isSafeInteger(maxTicks) || maxTicks < 1 || maxTicks > 1000) {
    return finiteFallback;
  }

  const span = max - min;
  const pad = span === 0 ? (max === 0 ? 1 : Math.abs(max) * 0.02) : span * 0.08;
  const loRaw = min >= 0 ? Math.max(0, min - pad) : min - pad;
  const hiRaw = max + pad;
  const target = (hiRaw - loRaw) / maxTicks;
  if (!Number.isFinite(target) || target <= 0) return finiteFallback;

  const startExponent = Math.floor(Math.log10(target));
  for (let exponent = startExponent; exponent < startExponent + 20; exponent++) {
    for (const factor of [1, 2, 2.5, 5]) {
      const step = Number(`${factor}e${exponent}`);
      if (!Number.isFinite(step) || step <= 0) continue;
      const loIndex = Math.floor(loRaw / step);
      const hiIndex = Math.ceil(hiRaw / step);
      const count = hiIndex - loIndex + 1;
      if (
        !Number.isSafeInteger(loIndex) ||
        !Number.isSafeInteger(hiIndex) ||
        count < 2 ||
        count > maxTicks + 1
      ) {
        continue;
      }

      // Build each tick in decimal space to avoid artifacts such as 0.30000000000000004.
      const ticks = Array.from({ length: count }, (_, i) =>
        Number(`${(loIndex + i) * factor}e${exponent}`),
      );
      const lo = ticks[0];
      const hi = ticks[count - 1];
      if (
        lo > min || hi < max ||
        !ticks.every((tick, i) => Number.isFinite(tick) && (i === 0 || tick > ticks[i - 1]))
      ) {
        continue;
      }
      return { domain: [lo, hi], ticks };
    }
  }
  return finiteFallback;
}
