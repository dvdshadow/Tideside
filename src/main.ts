import "./styles.css";
import { renderTideChart, timeFromX } from "./chart.ts";
import {
  formatDistanceKm,
  nearestStation,
  searchStations,
  stationLabel,
} from "./geo.ts";
import { fetchPredictions, fetchStation, fetchStations } from "./noaa.ts";
import { loadState, saveState, toggleFavorite } from "./storage.ts";
import { nightBands } from "./sun.ts";
import {
  addStationDays,
  formatClock,
  formatCountdown,
  formatLongDate,
  gmtDateStamp,
  isUsDst,
  observesDst,
  stationMidnightUtc,
} from "./time.ts";
import {
  heightLabel,
  interpolateHeight,
  nextExtreme,
  tideSlope,
  unitSuffix,
  upcomingExtremes,
} from "./tide.ts";
import type { Extreme, Prediction, RangeKind, TideStation, Units } from "./types.ts";

const DEFAULT_STATION_ID = "9414290";

const els = {
  stationName: document.querySelector<HTMLHeadingElement>("#station-name")!,
  stationMeta: document.querySelector<HTMLParagraphElement>("#station-meta")!,
  heightNum: document.querySelector<HTMLSpanElement>("#height-num")!,
  heightUnit: document.querySelector<HTMLSpanElement>("#height-unit")!,
  trend: document.querySelector<HTMLParagraphElement>("#trend")!,
  nextRow: document.querySelector<HTMLDivElement>("#next-row")!,
  tideList: document.querySelector<HTMLDivElement>("#tide-list")!,
  dateLabel: document.querySelector<HTMLDivElement>("#date-label")!,
  chart: document.querySelector<SVGSVGElement>("#chart")!,
  status: document.querySelector<HTMLDivElement>("#status")!,
  overlay: document.querySelector<HTMLDivElement>("#overlay")!,
  searchInput: document.querySelector<HTMLInputElement>("#search-input")!,
  results: document.querySelector<HTMLDivElement>("#results")!,
  openSearch: document.querySelector<HTMLButtonElement>("#open-search")!,
  locate: document.querySelector<HTMLButtonElement>("#locate")!,
  units: document.querySelector<HTMLButtonElement>("#units")!,
  favorite: document.querySelector<HTMLButtonElement>("#favorite")!,
  prevDay: document.querySelector<HTMLButtonElement>("#prev-day")!,
  nextDay: document.querySelector<HTMLButtonElement>("#next-day")!,
  today: document.querySelector<HTMLButtonElement>("#today")!,
};

type AppState = {
  stations: TideStation[];
  station: TideStation | null;
  units: Units;
  range: RangeKind;
  dayOffset: number;
  favorites: string[];
  curve: Prediction[];
  extremes: Extreme[];
  scrub: number | null;
  searchIndex: number;
};

const state: AppState = {
  stations: [],
  station: null,
  units: "english",
  range: "24h",
  dayOffset: 0,
  favorites: [],
  curve: [],
  extremes: [],
  scrub: null,
  searchIndex: 0,
};

function setStatus(message: string, isError = false): void {
  els.status.textContent = message;
  els.status.classList.toggle("error", isError);
}

function rangeDays(range: RangeKind): number {
  if (range === "7d") return 7;
  if (range === "48h") return 2;
  return 1;
}

function currentWindow(station: TideStation, now = Date.now()): { start: number; end: number } {
  const today = stationMidnightUtc(station, now);
  const start = addStationDays(station, today, state.dayOffset);
  const end = addStationDays(station, start, rangeDays(state.range));
  return { start, end };
}

function renderReadout(now = Date.now()): void {
  const station = state.station;
  if (!station) return;
  const height = interpolateHeight(state.curve, now);
  const slope = tideSlope(state.curve, now);
  const next = nextExtreme(state.extremes, now);
  const unit = unitSuffix(state.units);

  els.heightUnit.textContent = unit;
  els.heightNum.textContent = height == null ? "—" : heightLabel(height, state.units).replace(` ${unit}`, "");

  els.trend.classList.toggle("rising", Boolean(slope?.rising));
  els.trend.classList.toggle("falling", Boolean(slope && !slope.rising));
  const strong = els.trend.querySelector("strong")!;
  const span = els.trend.querySelector("span")!;
  if (!slope) {
    strong.textContent = "Waiting";
    span.textContent = "Tide data is loading";
  } else {
    strong.textContent = slope.rising ? "Rising" : "Falling";
    span.textContent = next
      ? `${next.type === "H" ? "High" : "Low"} in ${formatCountdown(next.t - now)}`
      : "Through this window";
  }

  els.nextRow.innerHTML = next
    ? `<span><b>${next.type === "H" ? "High" : "Low"}</b> ${formatClock(next.t, station)} · ${heightLabel(next.v, state.units)}</span>`
    : "";

  const upcoming = upcomingExtremes(state.extremes, now, 5);
  els.tideList.innerHTML = upcoming
    .map(
      (item) => `<div class="tide-row ${item.type === "L" ? "low" : ""}">
        <span class="kind">${item.type === "H" ? "High" : "Low"}</span>
        <span class="when">${formatClock(item.t, station)} · ${heightLabel(item.v, state.units)}</span>
        <span class="wait">${formatCountdown(item.t - now)}</span>
      </div>`,
    )
    .join("");
}

function renderChrome(): void {
  const station = state.station;
  if (!station) return;
  const now = Date.now();
  const { start } = currentWindow(station, now);
  els.stationName.textContent = stationLabel(station);
  const tzName = station.timezone
    ? observesDst(station) && isUsDst(now, station.timezonecorr)
      ? station.timezone.replace(/ST$/, "DT")
      : station.timezone
    : "";
  const tz = tzName ? ` · ${tzName}` : "";
  const kind = station.tideType ? ` · ${station.tideType} tide` : "";
  els.stationMeta.textContent = `NOAA ${station.id}${tz}${kind} · heights MLLW`;
  els.dateLabel.textContent =
    state.dayOffset === 0 ? `Today · ${formatLongDate(start, station)}` : formatLongDate(start, station);
  els.units.textContent = state.units === "metric" ? "m" : "ft";
  const fav = state.favorites.includes(station.id);
  els.favorite.setAttribute("aria-pressed", String(fav));
  els.favorite.textContent = fav ? "★" : "☆";
  for (const chip of document.querySelectorAll<HTMLButtonElement>("[data-range]")) {
    chip.setAttribute("aria-pressed", String(chip.dataset.range === state.range));
  }
}

function renderChart(): void {
  const station = state.station;
  if (!station || state.curve.length === 0) return;
  const now = Date.now();
  const { start, end } = currentWindow(station, now);
  const scrub = state.scrub;
  renderTideChart(els.chart, {
    points: state.curve.filter((point) => point.t >= start - 30 * 60000 && point.t <= end + 30 * 60000),
    extremes: state.extremes,
    station,
    units: state.units,
    now,
    nowHeight: interpolateHeight(state.curve, now),
    rangeStart: start,
    rangeEnd: end,
    night: nightBands(station.lat, station.lng, start, end),
    scrub,
    scrubHeight: scrub == null ? null : interpolateHeight(state.curve, scrub),
  });
}

function render(): void {
  renderChrome();
  renderReadout();
  renderChart();
}

async function loadPredictions(): Promise<void> {
  const station = state.station;
  if (!station) return;
  const now = Date.now();
  const { start, end } = currentWindow(station, now);
  const begin = gmtDateStamp(start);
  const endStamp = gmtDateStamp(end - 1);
  setStatus("Loading NOAA predictions…");
  try {
    const data = await fetchPredictions({
      stationId: station.id,
      begin,
      end: endStamp,
      units: state.units,
      interval: state.range === "7d" ? "h" : "6",
    });
    state.curve = data.curve;
    state.extremes = data.extremes;
    setStatus("NOAA CO-OPS predictions · MLLW");
    render();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load tides";
    setStatus(message, true);
  }
}

async function selectStation(id: string, persist = true): Promise<void> {
  const listed = state.stations.find((item) => item.id === id);
  const detailed = await fetchStation(id);
  state.station = detailed ?? listed ?? null;
  if (!state.station) {
    setStatus(`Station ${id} was not found.`, true);
    return;
  }
  if (persist) saveState({ stationId: id });
  els.openSearch.textContent = stationLabel(state.station);
  renderChrome();
  await loadPredictions();
}

function visibleResults(): TideStation[] {
  const q = els.searchInput.value;
  const favorites = state.stations.filter((s) => state.favorites.includes(s.id));
  if (!q.trim() && favorites.length) {
    const rest = searchStations(
      state.stations.filter((s) => !state.favorites.includes(s.id)),
      "",
      8,
    );
    return [...favorites, ...rest].slice(0, 12);
  }
  return searchStations(state.stations, q, 12);
}

function renderResults(): void {
  const rows = visibleResults();
  if (state.searchIndex >= rows.length) state.searchIndex = 0;
  els.results.innerHTML = rows
    .map((station, i) => {
      const fav = state.favorites.includes(station.id) ? "starred" : "";
      const active = i === state.searchIndex ? "active" : "";
      return `<button class="result ${active} ${fav}" type="button" data-id="${station.id}">
        <span>${stationLabel(station)}</span>
        <small>${station.id}</small>
      </button>`;
    })
    .join("");
}

function openSearch(): void {
  els.overlay.classList.add("open");
  els.searchInput.value = "";
  state.searchIndex = 0;
  renderResults();
  els.searchInput.focus();
}

function closeSearch(): void {
  els.overlay.classList.remove("open");
}

async function useLocation(): Promise<void> {
  if (!navigator.geolocation) {
    setStatus("Geolocation is not available in this browser.", true);
    return;
  }
  setStatus("Finding the nearest NOAA station…");
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const found = nearestStation(state.stations, pos.coords.latitude, pos.coords.longitude);
      if (!found) return;
      await selectStation(found.station.id);
      setStatus(`${formatDistanceKm(found.km)} from your location`);
    },
    () => setStatus("Location permission was denied.", true),
    { enableHighAccuracy: true, timeout: 12000 },
  );
}

function onChartPointer(event: PointerEvent): void {
  const station = state.station;
  if (!station) return;
  const bounds = els.chart.getBoundingClientRect();
  const { start, end } = currentWindow(station);
  state.scrub = timeFromX(event.clientX - bounds.left, bounds.width, start, end);
  renderChart();
  const height = interpolateHeight(state.curve, state.scrub);
  if (height != null) {
    setStatus(`${formatClock(state.scrub, station)} · ${heightLabel(height, state.units)}`);
  }
}

els.chart.addEventListener("pointerdown", (event) => {
  els.chart.setPointerCapture(event.pointerId);
  onChartPointer(event);
});
els.chart.addEventListener("pointermove", (event) => {
  if (event.buttons === 0 && !els.chart.hasPointerCapture(event.pointerId)) {
    onChartPointer(event);
    return;
  }
  onChartPointer(event);
});
els.chart.addEventListener("pointerleave", () => {
  state.scrub = null;
  renderChart();
  setStatus("NOAA CO-OPS predictions · MLLW");
});
els.chart.addEventListener("pointerup", () => {
  state.scrub = null;
  renderChart();
});

els.openSearch.addEventListener("click", openSearch);
els.overlay.addEventListener("click", (event) => {
  if (event.target === els.overlay) closeSearch();
});
els.searchInput.addEventListener("input", () => {
  state.searchIndex = 0;
  renderResults();
});
els.results.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-id]");
  if (!button?.dataset.id) return;
  closeSearch();
  await selectStation(button.dataset.id);
});
els.searchInput.addEventListener("keydown", async (event) => {
  const rows = visibleResults();
  if (event.key === "ArrowDown") {
    event.preventDefault();
    state.searchIndex = Math.min(rows.length - 1, state.searchIndex + 1);
    renderResults();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    state.searchIndex = Math.max(0, state.searchIndex - 1);
    renderResults();
  } else if (event.key === "Enter") {
    const chosen = rows[state.searchIndex];
    if (chosen) {
      closeSearch();
      await selectStation(chosen.id);
    }
  } else if (event.key === "Escape") {
    closeSearch();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeSearch();
  if (event.key === "/" && !els.overlay.classList.contains("open")) {
    event.preventDefault();
    openSearch();
  }
  if (!els.overlay.classList.contains("open") && state.station) {
    if (event.key === "ArrowLeft") {
      state.dayOffset -= 1;
      void loadPredictions();
    }
    if (event.key === "ArrowRight") {
      state.dayOffset += 1;
      void loadPredictions();
    }
  }
});

els.locate.addEventListener("click", () => void useLocation());
els.units.addEventListener("click", () => {
  state.units = state.units === "english" ? "metric" : "english";
  saveState({ units: state.units });
  void loadPredictions();
});
els.favorite.addEventListener("click", () => {
  if (!state.station) return;
  state.favorites = toggleFavorite(state.station.id);
  renderChrome();
});
els.prevDay.addEventListener("click", () => {
  state.dayOffset -= 1;
  void loadPredictions();
});
els.nextDay.addEventListener("click", () => {
  state.dayOffset += 1;
  void loadPredictions();
});
els.today.addEventListener("click", () => {
  state.dayOffset = 0;
  void loadPredictions();
});
for (const chip of document.querySelectorAll<HTMLButtonElement>("[data-range]")) {
  chip.addEventListener("click", () => {
    state.range = (chip.dataset.range as RangeKind) ?? "24h";
    void loadPredictions();
  });
}

window.addEventListener("resize", () => renderChart());

async function boot(): Promise<void> {
  const persisted = loadState();
  state.units = persisted.units ?? "english";
  state.favorites = persisted.favorites ?? [];
  renderChrome();
  try {
    state.stations = await fetchStations();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Could not load stations", true);
    return;
  }
  const startId = persisted.stationId ?? DEFAULT_STATION_ID;
  await selectStation(startId, Boolean(persisted.stationId));
}

void boot();
