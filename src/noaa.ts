import type { Extreme, ExtremeType, Prediction, TideStation, Units } from "./types.ts";
import { parseNoaaGmt } from "./time.ts";

const APP = "Tideside";
const DATA = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter";
const META = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json";
const STATION = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations";

type NoaaPrediction = { t: string; v: string; type?: string };
type NoaaStation = {
  id: string;
  name: string;
  state?: string;
  lat: number;
  lng: number;
  timezonecorr?: number;
  observedst?: boolean;
  timezone?: string;
  tideType?: string;
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`NOAA request failed (${response.status})`);
  }
  return (await response.json()) as T;
}

function asStation(raw: NoaaStation): TideStation | null {
  if (!raw?.id || !raw.name || typeof raw.lat !== "number" || typeof raw.lng !== "number") {
    return null;
  }
  return {
    id: raw.id,
    name: raw.name,
    state: raw.state ?? "",
    lat: raw.lat,
    lng: raw.lng,
    timezonecorr: raw.timezonecorr ?? 0,
    observedst: raw.observedst,
    timezone: raw.timezone,
    tideType: raw.tideType,
  };
}

export async function fetchStations(): Promise<TideStation[]> {
  const data = await getJson<{ stations: NoaaStation[] }>(
    `${META}?type=tidepredictions`,
  );
  return (data.stations ?? []).map(asStation).filter((s): s is TideStation => s != null);
}

export async function fetchStation(id: string): Promise<TideStation | null> {
  const data = await getJson<{ stations: NoaaStation[] }>(`${STATION}/${id}.json`);
  const raw = data.stations?.[0];
  return raw ? asStation(raw) : null;
}

function mapPredictions(rows: NoaaPrediction[] | undefined): Prediction[] {
  return (rows ?? []).map((row) => ({
    t: parseNoaaGmt(row.t),
    v: Number(row.v),
  }));
}

function mapExtremes(rows: NoaaPrediction[] | undefined): Extreme[] {
  return (rows ?? [])
    .filter((row) => row.type === "H" || row.type === "L")
    .map((row) => ({
      t: parseNoaaGmt(row.t),
      v: Number(row.v),
      type: row.type as ExtremeType,
    }));
}

export async function fetchPredictions(options: {
  stationId: string;
  begin: string;
  end: string;
  units: Units;
  interval?: "h" | "6";
}): Promise<{ curve: Prediction[]; extremes: Extreme[] }> {
  const units = options.units;
  const shared = `station=${encodeURIComponent(options.stationId)}&product=predictions&datum=MLLW&time_zone=gmt&units=${units}&format=json&application=${APP}&begin_date=${options.begin}&end_date=${options.end}`;
  const interval = options.interval === "h" ? "&interval=h" : "";
  const [curveJson, hiloJson] = await Promise.all([
    getJson<{ predictions?: NoaaPrediction[]; error?: { message: string } }>(
      `${DATA}?${shared}${interval}`,
    ),
    getJson<{ predictions?: NoaaPrediction[]; error?: { message: string } }>(
      `${DATA}?${shared}&interval=hilo`,
    ),
  ]);
  if (curveJson.error) throw new Error(curveJson.error.message);
  if (hiloJson.error) throw new Error(hiloJson.error.message);
  return {
    curve: mapPredictions(curveJson.predictions),
    extremes: mapExtremes(hiloJson.predictions),
  };
}
