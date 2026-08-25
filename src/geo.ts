import type { TideStation } from "./types.ts";

const EARTH_KM = 6371;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function nearestStation(
  stations: TideStation[],
  lat: number,
  lng: number,
): { station: TideStation; km: number } | null {
  if (stations.length === 0) return null;
  let best = stations[0];
  let bestKm = haversineKm(lat, lng, best.lat, best.lng);
  for (let i = 1; i < stations.length; i++) {
    const station = stations[i];
    const km = haversineKm(lat, lng, station.lat, station.lng);
    if (km < bestKm) {
      best = station;
      bestKm = km;
    }
  }
  return { station: best, km: bestKm };
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function searchStations(
  stations: TideStation[],
  query: string,
  limit = 12,
): TideStation[] {
  const q = normalize(query);
  if (!q) return stations.slice(0, limit);

  const scored: { station: TideStation; score: number }[] = [];
  for (const station of stations) {
    const name = normalize(station.name);
    const state = normalize(station.state);
    const id = station.id.toLowerCase();
    const haystack = `${name} ${state} ${id}`;
    if (!haystack.includes(q) && !id.startsWith(q)) continue;

    let score = 0;
    if (id === q) score += 400;
    if (id.startsWith(q)) score += 120;
    if (name.startsWith(q)) score += 80;
    if (name.includes(q)) score += 40;
    if (state === q || state.startsWith(q)) score += 20;
    scored.push({ station, score });
  }

  scored.sort((a, b) => b.score - a.score || a.station.name.localeCompare(b.station.name));
  return scored.slice(0, limit).map((entry) => entry.station);
}

export function stationLabel(station: TideStation): string {
  return station.state ? `${station.name}, ${station.state}` : station.name;
}

export function formatDistanceKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m away`;
  if (km < 10) return `${km.toFixed(1)} km away`;
  return `${Math.round(km)} km away`;
}
