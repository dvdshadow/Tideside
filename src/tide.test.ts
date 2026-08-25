import { describe, expect, it } from "vitest";
import {
  convertHeight,
  heightLabel,
  interpolateHeight,
  nextExtreme,
  tideSlope,
  yBounds,
} from "./tide.ts";

const curve = [
  { t: 0, v: 1 },
  { t: 1000, v: 3 },
  { t: 2000, v: 2 },
];

describe("interpolateHeight", () => {
  it("interpolates between samples", () => {
    expect(interpolateHeight(curve, 500)).toBeCloseTo(2);
    expect(interpolateHeight(curve, -10)).toBe(1);
    expect(interpolateHeight(curve, 9000)).toBe(2);
  });
});

describe("nextExtreme and slope", () => {
  it("returns the next high or low after now", () => {
    const extremes = [
      { t: 100, v: 4, type: "H" as const },
      { t: 400, v: 0.5, type: "L" as const },
    ];
    expect(nextExtreme(extremes, 150)?.type).toBe("L");
  });

  it("detects a falling tide", () => {
    const slope = tideSlope(curve, 1200, 400);
    expect(slope?.rising).toBe(false);
  });
});

describe("units", () => {
  it("labels feet and metres", () => {
    expect(heightLabel(4.18, "english")).toBe("4.18 ft");
    expect(convertHeight(10, "metric")).toBeCloseTo(3.048);
  });
});

describe("yBounds", () => {
  it("pads a range so the curve has room", () => {
    const { min, max } = yBounds([0, 5]);
    expect(min).toBeLessThan(0);
    expect(max).toBeGreaterThan(5);
  });
});
