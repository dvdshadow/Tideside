import type { Extreme, TideStation, Units } from "./types.ts";
import { formatClock, formatHourTick, toStationParts } from "./time.ts";
import { heightLabel, yBounds } from "./tide.ts";

export type ChartPoint = { t: number; v: number };

export type TideChartModel = {
  points: ChartPoint[];
  extremes: Extreme[];
  station: TideStation;
  units: Units;
  now: number;
  nowHeight: number | null;
  rangeStart: number;
  rangeEnd: number;
  night: { start: number; end: number }[];
  scrub: number | null;
  scrubHeight: number | null;
};

const PAD = { top: 28, right: 18, bottom: 36, left: 48 };

function xOf(t: number, start: number, end: number, width: number): number {
  const span = Math.max(1, end - start);
  return PAD.left + ((t - start) / span) * (width - PAD.left - PAD.right);
}

function yOf(v: number, min: number, max: number, height: number): number {
  const span = Math.max(0.01, max - min);
  return PAD.top + (1 - (v - min) / span) * (height - PAD.top - PAD.bottom);
}

function linePath(
  points: ChartPoint[],
  start: number,
  end: number,
  min: number,
  max: number,
  width: number,
  height: number,
): string {
  if (points.length === 0) return "";
  return points
    .map((point, i) => {
      const x = xOf(point.t, start, end, width);
      const y = yOf(point.v, min, max, height);
      return `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

function areaPath(
  line: string,
  start: number,
  end: number,
  min: number,
  width: number,
  height: number,
): string {
  if (!line) return "";
  const yBase = yOf(min, min, min + 1, height);
  const x0 = xOf(start, start, end, width);
  const x1 = xOf(end, start, end, width);
  return `${line} L${x1.toFixed(2)} ${yBase.toFixed(2)} L${x0.toFixed(2)} ${yBase.toFixed(2)} Z`;
}

function hourTicks(
  start: number,
  end: number,
  station: TideStation,
): number[] {
  const spanHours = (end - start) / 3600000;
  const step = spanHours > 80 ? 12 : spanHours > 40 ? 6 : spanHours > 20 ? 3 : 2;
  const ticks: number[] = [];
  let t = start;
  const limit = 400;
  let i = 0;
  while (t <= end && i < limit) {
    const parts = toStationParts(t, station);
    const minutesIntoHour = parts.minute;
    const toNextHour = ((60 - minutesIntoHour) % 60) * 60000;
    const aligned = minutesIntoHour === 0 ? t : t + toNextHour;
    if (aligned > end) break;
    const hour = toStationParts(aligned, station).hour;
    if (hour % step === 0) ticks.push(aligned);
    t = aligned + 3600000;
    i += 1;
  }
  return ticks;
}

export function timeFromX(
  x: number,
  width: number,
  start: number,
  end: number,
): number {
  const inner = width - PAD.left - PAD.right;
  const u = Math.min(1, Math.max(0, (x - PAD.left) / inner));
  return start + u * (end - start);
}

export function renderTideChart(svg: SVGSVGElement, model: TideChartModel): void {
  const width = svg.clientWidth || 960;
  const height = svg.clientHeight || 420;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    `Tide chart for ${model.station.name} from ${formatClock(model.rangeStart, model.station)} to ${formatClock(model.rangeEnd, model.station)}`,
  );

  const values = model.points.map((p) => p.v);
  const { min, max } = yBounds(values);
  const line = linePath(
    model.points,
    model.rangeStart,
    model.rangeEnd,
    min,
    max,
    width,
    height,
  );
  const area = areaPath(line, model.rangeStart, model.rangeEnd, min, width, height);
  const yZero = min < 0 && max > 0 ? yOf(0, min, max, height) : null;
  const xNow = xOf(model.now, model.rangeStart, model.rangeEnd, width);
  const nowOnChart = model.now >= model.rangeStart && model.now <= model.rangeEnd;
  const scrubT = model.scrub;
  const xScrub =
    scrubT != null ? xOf(scrubT, model.rangeStart, model.rangeEnd, width) : null;

  const nights = model.night
    .map((band) => {
      const x0 = xOf(band.start, model.rangeStart, model.rangeEnd, width);
      const x1 = xOf(band.end, model.rangeStart, model.rangeEnd, width);
      return `<rect class="night" x="${x0.toFixed(1)}" y="${PAD.top}" width="${Math.max(0, x1 - x0).toFixed(1)}" height="${(height - PAD.top - PAD.bottom).toFixed(1)}" />`;
    })
    .join("");

  const ticks = hourTicks(model.rangeStart, model.rangeEnd, model.station)
    .map((t) => {
      const x = xOf(t, model.rangeStart, model.rangeEnd, width);
      const label = formatHourTick(t, model.station);
      const parts = toStationParts(t, model.station);
      const showDate = parts.hour === 0 || (model.rangeEnd - model.rangeStart > 36 * 3600000 && parts.hour === 12);
      const dateBit = showDate ? `${parts.month}/${parts.day}` : "";
      return `<g class="tick">
        <line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${(height - PAD.bottom).toFixed(1)}" y2="${(height - PAD.bottom + 6).toFixed(1)}" />
        <text x="${x.toFixed(1)}" y="${(height - 14).toFixed(1)}">${label}</text>
        ${dateBit ? `<text class="tick-date" x="${x.toFixed(1)}" y="${(height - 2).toFixed(1)}">${dateBit}</text>` : ""}
      </g>`;
    })
    .join("");

  const yLabels = [max, min < 0 && max > 0 ? 0 : (min + max) / 2, min]
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .map((v) => {
      const y = yOf(v, min, max, height);
      return `<g class="y-tick">
        <text x="${PAD.left - 8}" y="${y.toFixed(1)}">${heightLabel(v, model.units)}</text>
      </g>`;
    })
    .join("");

  const showLabels = model.rangeEnd - model.rangeStart < 60 * 3600000;
  const extremes = model.extremes
    .filter((item) => item.t >= model.rangeStart && item.t <= model.rangeEnd)
    .map((item) => {
      const x = xOf(item.t, model.rangeStart, model.rangeEnd, width);
      const y = yOf(item.v, min, max, height);
      const labelY = item.type === "H" ? y - 14 : y + 18;
      const tag = item.type === "H" ? "High" : "Low";
      const label = showLabels
        ? `<text x="${x.toFixed(1)}" y="${labelY.toFixed(1)}">${tag} ${heightLabel(item.v, model.units)}</text>`
        : "";
      return `<g class="extreme extreme-${item.type.toLowerCase()}">
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" />
        ${label}
      </g>`;
    })
    .join("");

  const nowMark = nowOnChart && model.nowHeight != null
    ? `<g class="now">
        <line x1="${xNow.toFixed(1)}" x2="${xNow.toFixed(1)}" y1="${PAD.top}" y2="${(height - PAD.bottom).toFixed(1)}" />
        <circle cx="${xNow.toFixed(1)}" cy="${yOf(model.nowHeight, min, max, height).toFixed(1)}" r="6" />
      </g>`
    : "";

  const scrubMark =
    xScrub != null && model.scrubHeight != null
      ? `<g class="scrub">
          <line x1="${xScrub.toFixed(1)}" x2="${xScrub.toFixed(1)}" y1="${PAD.top}" y2="${(height - PAD.bottom).toFixed(1)}" />
          <circle cx="${xScrub.toFixed(1)}" cy="${yOf(model.scrubHeight, min, max, height).toFixed(1)}" r="5.5" />
          <g class="scrub-label">
            <rect x="${(xScrub - 54).toFixed(1)}" y="${(PAD.top - 22).toFixed(1)}" width="108" height="22" rx="11" />
            <text x="${xScrub.toFixed(1)}" y="${(PAD.top - 7).toFixed(1)}">${formatClock(scrubT!, model.station)} · ${heightLabel(model.scrubHeight, model.units)}</text>
          </g>
        </g>`
      : "";

  svg.innerHTML = `
    <defs>
      <linearGradient id="waterFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#7ee7ff" stop-opacity="0.55" />
        <stop offset="42%" stop-color="#1f8fb8" stop-opacity="0.42" />
        <stop offset="100%" stop-color="#042433" stop-opacity="0.92" />
      </linearGradient>
      <linearGradient id="waterStroke" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#b9f4ff" />
        <stop offset="50%" stop-color="#5ce1c5" />
        <stop offset="100%" stop-color="#d7b07a" />
      </linearGradient>
      <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="2.2" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
    <rect class="chart-bg" x="0" y="0" width="${width}" height="${height}" />
    ${nights}
    ${yZero != null ? `<line class="msl" x1="${PAD.left}" x2="${width - PAD.right}" y1="${yZero.toFixed(1)}" y2="${yZero.toFixed(1)}" />` : ""}
    <path class="water-area" d="${area}" />
    <path class="water-line" d="${line}" filter="url(#glow)" />
    ${yLabels}
    ${ticks}
    ${nowMark}
    ${extremes}
    ${scrubMark}
  `;
}
