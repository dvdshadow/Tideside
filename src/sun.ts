/** Compact sunrise/sunset in UTC using the NOAA solar-noon approximation. */

function toJulian(ms: number): number {
  return ms / 86400000 + 2440587.5;
}

function fromJulian(jd: number): number {
  return (jd - 2440587.5) * 86400000;
}

function sinDeg(d: number): number {
  return Math.sin((d * Math.PI) / 180);
}

function cosDeg(d: number): number {
  return Math.cos((d * Math.PI) / 180);
}

function acosDeg(x: number): number {
  return (Math.acos(Math.min(1, Math.max(-1, x))) * 180) / Math.PI;
}

export type SunTimes = {
  sunrise: number;
  sunset: number;
};

export function sunTimes(lat: number, lng: number, dayUtcMs: number): SunTimes | null {
  const day = new Date(dayUtcMs);
  const y = day.getUTCFullYear();
  const m = day.getUTCMonth();
  const d = day.getUTCDate();
  const noon = Date.UTC(y, m, d, 12, 0, 0);

  const n = Math.ceil(toJulian(noon) - 2451545 + 0.0008);
  const Jstar = n - lng / 360;
  const M = (357.5291 + 0.98560028 * Jstar) % 360;
  const C = 1.9148 * sinDeg(M) + 0.02 * sinDeg(2 * M) + 0.0003 * sinDeg(3 * M);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const Jtransit = 2451545 + Jstar + 0.0053 * sinDeg(M) - 0.0069 * sinDeg(2 * lambda);
  const delta = Math.asin(sinDeg(lambda) * sinDeg(23.4397)) * (180 / Math.PI);
  const cosH =
    (sinDeg(-0.833) - sinDeg(lat) * sinDeg(delta)) /
    (cosDeg(lat) * cosDeg(delta));
  if (cosH < -1 || cosH > 1) return null;
  const w0 = acosDeg(cosH);
  const sunrise = fromJulian(Jtransit - w0 / 360);
  const sunset = fromJulian(Jtransit + w0 / 360);
  return { sunrise, sunset };
}

export function nightBands(
  lat: number,
  lng: number,
  startMs: number,
  endMs: number,
): { start: number; end: number }[] {
  const bands: { start: number; end: number }[] = [];
  const startDay = Date.UTC(
    new Date(startMs).getUTCFullYear(),
    new Date(startMs).getUTCMonth(),
    new Date(startMs).getUTCDate() - 1,
  );
  for (let t = startDay; t <= endMs + 86400000; t += 86400000) {
    const today = sunTimes(lat, lng, t);
    const tomorrow = sunTimes(lat, lng, t + 86400000);
    if (!today || !tomorrow) continue;
    const dusk = today.sunset;
    const dawn = tomorrow.sunrise;
    const start = Math.max(dusk, startMs);
    const end = Math.min(dawn, endMs);
    if (end > start) bands.push({ start, end });
  }
  return bands;
}
