import { describe, expect, it } from "vitest";
import { haversineKm, nearestStation, searchStations } from "./geo.ts";
import type { TideStation } from "./types.ts";

const stations: TideStation[] = [
  { id: "9414290", name: "San Francisco", state: "CA", lat: 37.806, lng: -122.465, timezonecorr: -8 },
  { id: "8518750", name: "The Battery, New York", state: "NY", lat: 40.7, lng: -74.014, timezonecorr: -5 },
  { id: "8454000", name: "Providence", state: "RI", lat: 41.807, lng: -71.401, timezonecorr: -5 },
];

describe("haversineKm", () => {
  it("is ~0 for the same point", () => {
    expect(haversineKm(37.8, -122.4, 37.8, -122.4)).toBeCloseTo(0, 6);
  });

  it("measures SF to NYC as a transcontinental hop", () => {
    const km = haversineKm(37.806, -122.465, 40.7, -74.014);
    expect(km).toBeGreaterThan(4000);
    expect(km).toBeLessThan(5000);
  });
});

describe("nearestStation", () => {
  it("picks San Francisco from a Bay Area point", () => {
    const found = nearestStation(stations, 37.77, -122.42);
    expect(found?.station.id).toBe("9414290");
    expect(found?.km).toBeLessThan(10);
  });
});

describe("searchStations", () => {
  it("matches name fragments and ids", () => {
    expect(searchStations(stations, "san fran")[0].id).toBe("9414290");
    expect(searchStations(stations, "8518750")[0].name).toContain("Battery");
    expect(searchStations(stations, "providence")[0].state).toBe("RI");
  });
});
