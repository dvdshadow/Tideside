# Tideside

A visually appealing tide tracking app. The main view is an interactive **tide chart** drawn from official NOAA CO-OPS predictions.

## Features

- Smooth 24-hour, 48-hour, and 7-day tide curve with high/low labels
- Current height, rising/falling state, and countdown to the next tide
- Drag (or move) across the chart to read the predicted height at any moment
- Night shading from sunrise/sunset at the station
- Search ~3,500 NOAA tide-prediction stations, or snap to the nearest one from your location
- Station-local times (including US daylight saving where NOAA reports it)
- Feet or metres, saved favorites, and last-station memory

Heights are shown on the **MLLW** datum, the same reference NOAA tide tables use.

Coverage is NOAA’s network: US coasts, the Great Lakes, and island territories. No API key is required.

## Run locally

```bash
npm install
npm test
npm run dev
```

Then open the printed local URL (default `http://localhost:5173`).

```bash
npm run build
npm run preview
```

## Data

Predictions come from the [NOAA CO-OPS Data API](https://api.tidesandcurrents.noaa.gov/api/prod/). Station metadata comes from the [CO-OPS Metadata API](https://api.tidesandcurrents.noaa.gov/mdapi/prod/).
