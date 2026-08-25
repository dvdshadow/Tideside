import { describe, expect, it } from "vitest";
import {
  formatCountdown,
  isUsDst,
  parseNoaaGmt,
  stationOffsetHours,
  toStationParts,
  wallTimeToUtc,
} from "./time.ts";

const sf = { timezonecorr: -8, state: "CA", observedst: true };
const honolulu = { timezonecorr: -10, state: "HI", observedst: false };

describe("parseNoaaGmt", () => {
  it("parses NOAA GMT timestamps as UTC", () => {
    expect(parseNoaaGmt("2026-08-25 16:30")).toBe(Date.UTC(2026, 7, 25, 16, 30));
  });
});

describe("US DST offset", () => {
  it("puts San Francisco on PDT in August", () => {
    const august = Date.UTC(2026, 7, 25, 20, 0);
    expect(isUsDst(august, -8)).toBe(true);
    expect(stationOffsetHours(sf, august)).toBe(-7);
    expect(toStationParts(august, sf).hour).toBe(13);
  });

  it("puts San Francisco on PST in January", () => {
    const january = Date.UTC(2026, 0, 15, 20, 0);
    expect(isUsDst(january, -8)).toBe(false);
    expect(stationOffsetHours(sf, january)).toBe(-8);
  });

  it("never applies DST in Hawaii", () => {
    const august = Date.UTC(2026, 7, 25, 20, 0);
    expect(stationOffsetHours(honolulu, august)).toBe(-10);
  });
});

describe("wallTimeToUtc", () => {
  it("round-trips a station-local afternoon", () => {
    const utc = wallTimeToUtc(sf, 2026, 8, 25, 13, 0);
    const parts = toStationParts(utc, sf);
    expect(parts.hour).toBe(13);
    expect(parts.day).toBe(25);
  });
});

describe("formatCountdown", () => {
  it("formats hours and minutes", () => {
    expect(formatCountdown(2 * 3600000 + 14 * 60000)).toBe("2h 14m");
    expect(formatCountdown(45 * 60000)).toBe("45m");
    expect(formatCountdown(0)).toBe("now");
  });
});
