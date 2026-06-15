// Normalized shapes the app uses internally.
// NOTE: these are NOT the raw Open-Meteo response shapes — the mapping in
// lib/server/weather.ts is the only place that knows Open-Meteo's field names.

export type Lang = "en" | "sw";
export type Units = "metric" | "imperial";

export interface CurrentWeather {
  time: string;
  temperature: number;
  humidity: number;
  precipitation: number;
  weatherCode: number;
  windSpeed: number;
}

export interface DailyForecast {
  date: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  precipitationSum: number;
}

export interface HourlyPoint {
  time: string;
  temperature: number;
  precipitation: number;
  weatherCode: number;
}

export interface WeatherUnitsLabels {
  temperature: string; // "°C" | "°F"
  windSpeed: string; // "km/h" | "mph"
  precipitation: string; // "mm" | "inch"
}

export interface WeatherResponse {
  latitude: number;
  longitude: number;
  timezone: string;
  units: WeatherUnitsLabels;
  current: CurrentWeather;
  daily: DailyForecast[];
  hourly: HourlyPoint[];
}

export interface GeoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country: string;
  countryCode?: string;
  admin1?: string;
}

// Whether an AI payload came from the live model or a demo fixture. Echoed by
// the AI routes so the UI can label demo data honestly.
export type AiSource = "live" | "fixture";

export interface WeatherInsight {
  summary: string;
  recommendations: string[];
  risk_level: "low" | "moderate" | "high";
  source: AiSource;
}

export interface CanopyHealth {
  healthy_pct: number;
  stressed_pct: number;
  bare_pct: number;
}

export interface FarmAnalysis {
  estimated_tree_count: number;
  canopy_health: CanopyHealth;
  observations: string[];
  recommendations: string[];
  suitable_crops: string[];
  source: AiSource;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId: string;
}
