import type { TideStation } from "./types.ts";

const NO_DST = new Set(["HI", "AZ", "PR", "VI", "AS", "GU", "MP", "UM"]);

function nthWeekdayOfMonth(
  year: number,
  monthIndex: number,
  weekday: number,
  nth: number,
): Date {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const firstWeekday = first.getUTCDay();
  const offset = (weekday - firstWeekday + 7) % 7;
  return new Date(Date.UTC(year, monthIndex, 1 + offset + (nth - 1) * 7));
}

export function observesDst(station: Pick<TideStation, "state" | "observedst">): boolean {
  if (typeof station.observedst === "boolean") return station.observedst;
  return !NO_DST.has((station.state || "").toUpperCase());
}

/**
 * US civil DST in effect at `utcMs` for a station whose standard offset is `stdHours`.
 * Uses second Sunday in March 02:00 standard through first Sunday in November 02:00 daylight.
 */
export function isUsDst(utcMs: number, stdHours: number): boolean {
  const utc = new Date(utcMs);
  const year = utc.getUTCFullYear();
  const march = nthWeekdayOfMonth(year, 2, 0, 2);
  const november = nthWeekdayOfMonth(year, 10, 0, 1);
  const start = march.getTime() - stdHours * 3600000 + 2 * 3600000;
  const end = november.getTime() - (stdHours + 1) * 3600000 + 2 * 3600000;
  return utcMs >= start && utcMs < end;
}

export function stationOffsetHours(
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
  utcMs: number,
): number {
  const std = station.timezonecorr;
  if (observesDst(station) && isUsDst(utcMs, std)) return std + 1;
  return std;
}

export function stationOffsetMs(
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
  utcMs: number,
): number {
  return stationOffsetHours(station, utcMs) * 3600000;
}

export function toStationParts(
  utcMs: number,
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
} {
  const shifted = new Date(utcMs + stationOffsetMs(station, utcMs));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  };
}

export function stationMidnightUtc(
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
  utcMs: number,
): number {
  const parts = toStationParts(utcMs, station);
  return wallTimeToUtc(station, parts.year, parts.month, parts.day, 0, 0);
}

export function wallTimeToUtc(
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): number {
  const guess = Date.UTC(year, month - 1, day, hour, minute) - station.timezonecorr * 3600000;
  const offset = stationOffsetMs(station, guess);
  return Date.UTC(year, month - 1, day, hour, minute) - offset;
}

export function addStationDays(
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
  utcMs: number,
  days: number,
): number {
  const parts = toStationParts(utcMs, station);
  const next = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return wallTimeToUtc(
    station,
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
    0,
    0,
  );
}

export function parseNoaaGmt(value: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (!match) throw new Error(`Unrecognized NOAA timestamp: ${value}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] || "0");
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

export function formatClock(
  utcMs: number,
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
): string {
  const { hour, minute } = toStationParts(utcMs, station);
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${pad2(minute)} ${suffix}`;
}

export function formatHourTick(
  utcMs: number,
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
): string {
  const { hour } = toStationParts(utcMs, station);
  if (hour === 0) return "12 AM";
  if (hour === 12) return "12 PM";
  return hour > 12 ? `${hour - 12} PM` : `${hour} AM`;
}

export function formatLongDate(
  utcMs: number,
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
): string {
  const { weekday, month, day } = toStationParts(utcMs, station);
  return `${WEEKDAYS[weekday]}, ${MONTHS[month - 1]} ${day}`;
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return "now";
  const totalMinutes = Math.round(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 48) {
    const days = Math.round(hours / 24);
    return `${days}d`;
  }
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function noaaDateStamp(
  utcMs: number,
  station: Pick<TideStation, "timezonecorr" | "state" | "observedst">,
): string {
  const { year, month, day } = toStationParts(utcMs, station);
  return `${year}${pad2(month)}${pad2(day)}`;
}

export function gmtDateStamp(utcMs: number): string {
  const d = new Date(utcMs);
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
}
