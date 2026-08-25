export type Units = "english" | "metric";

export type ExtremeType = "H" | "L";

export type TideStation = {
  id: string;
  name: string;
  state: string;
  lat: number;
  lng: number;
  timezonecorr: number;
  observedst?: boolean;
  timezone?: string;
  tideType?: string;
};

export type Prediction = {
  t: number;
  v: number;
};

export type Extreme = Prediction & {
  type: ExtremeType;
};

export type RangeKind = "24h" | "48h" | "7d";
