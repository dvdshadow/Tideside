import type { Extreme, Prediction, Units } from "./types.ts";

export function interpolateHeight(points: Prediction[], atMs: number): number | null {
  if (points.length === 0) return null;
  if (atMs <= points[0].t) return points[0].v;
  if (atMs >= points[points.length - 1].t) return points[points.length - 1].v;
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t <= atMs) lo = mid;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[hi];
  const span = b.t - a.t;
  if (span <= 0) return a.v;
  const u = (atMs - a.t) / span;
  return a.v + (b.v - a.v) * u;
}

export function nextExtreme(extremes: Extreme[], afterMs: number): Extreme | null {
  return extremes.find((item) => item.t > afterMs) ?? null;
}

export function upcomingExtremes(extremes: Extreme[], afterMs: number, count = 4): Extreme[] {
  return extremes.filter((item) => item.t > afterMs).slice(0, count);
}

export function tideSlope(points: Prediction[], atMs: number, windowMs = 20 * 60 * 1000): {
  rising: boolean;
  delta: number;
} | null {
  const now = interpolateHeight(points, atMs);
  const later = interpolateHeight(points, atMs + windowMs);
  if (now == null || later == null) return null;
  return { rising: later >= now, delta: later - now };
}

export function heightLabel(value: number, units: Units): string {
  const abs = Math.abs(value);
  const digits = units === "metric" ? (abs >= 10 ? 1 : 2) : abs >= 10 ? 1 : 2;
  const number = value.toFixed(digits);
  return units === "metric" ? `${number} m` : `${number} ft`;
}

export function convertHeight(valueFt: number, units: Units): number {
  return units === "metric" ? valueFt * 0.3048 : valueFt;
}

export function unitSuffix(units: Units): string {
  return units === "metric" ? "m" : "ft";
}

export function yBounds(values: number[]): { min: number; max: number } {
  if (values.length === 0) return { min: -1, max: 1 };
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.16;
  return { min: min - pad, max: max + pad };
}
