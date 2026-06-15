import type { Lang } from "./types";

// WMO weather-code interpretation — the single source of truth for turning
// Open-Meteo's integer weather codes into human-readable, localized labels.
// `icon` is an emoji so it renders without an icon dependency.
export interface WeatherCodeInfo {
  label: string;
  labelSw: string;
  icon: string;
}

const FALLBACK: WeatherCodeInfo = {
  label: "Unknown",
  labelSw: "Haijulikani",
  icon: "❓",
};

// Each entry covers a single WMO code; ranges from the spec are expanded so a
// lookup is a plain map access.
export const WEATHER_CODES: Record<number, WeatherCodeInfo> = {
  0: { label: "Clear sky", labelSw: "Anga safi", icon: "☀️" },
  1: { label: "Mainly clear", labelSw: "Karibu safi", icon: "🌤️" },
  2: { label: "Partly cloudy", labelSw: "Mawingu kiasi", icon: "⛅" },
  3: { label: "Overcast", labelSw: "Mawingu mengi", icon: "☁️" },
  45: { label: "Fog", labelSw: "Ukungu", icon: "🌫️" },
  48: { label: "Rime fog", labelSw: "Ukungu wa barafu", icon: "🌫️" },
  51: { label: "Light drizzle", labelSw: "Manyunyu mepesi", icon: "🌦️" },
  53: { label: "Moderate drizzle", labelSw: "Manyunyu ya wastani", icon: "🌦️" },
  55: { label: "Dense drizzle", labelSw: "Manyunyu mazito", icon: "🌧️" },
  56: { label: "Light freezing drizzle", labelSw: "Manyunyu ya barafu mepesi", icon: "🌧️" },
  57: { label: "Dense freezing drizzle", labelSw: "Manyunyu ya barafu mazito", icon: "🌧️" },
  61: { label: "Slight rain", labelSw: "Mvua nyepesi", icon: "🌧️" },
  63: { label: "Moderate rain", labelSw: "Mvua ya wastani", icon: "🌧️" },
  65: { label: "Heavy rain", labelSw: "Mvua kubwa", icon: "🌧️" },
  66: { label: "Light freezing rain", labelSw: "Mvua ya barafu nyepesi", icon: "🌧️" },
  67: { label: "Heavy freezing rain", labelSw: "Mvua ya barafu kubwa", icon: "🌧️" },
  71: { label: "Slight snowfall", labelSw: "Theluji nyepesi", icon: "🌨️" },
  73: { label: "Moderate snowfall", labelSw: "Theluji ya wastani", icon: "🌨️" },
  75: { label: "Heavy snowfall", labelSw: "Theluji kubwa", icon: "❄️" },
  77: { label: "Snow grains", labelSw: "Chembe za theluji", icon: "🌨️" },
  80: { label: "Slight rain showers", labelSw: "Manyunyu mepesi", icon: "🌦️" },
  81: { label: "Moderate rain showers", labelSw: "Manyunyu ya wastani", icon: "🌧️" },
  82: { label: "Violent rain showers", labelSw: "Manyunyu makali", icon: "⛈️" },
  85: { label: "Slight snow showers", labelSw: "Manyunyu ya theluji mepesi", icon: "🌨️" },
  86: { label: "Heavy snow showers", labelSw: "Manyunyu ya theluji makubwa", icon: "❄️" },
  95: { label: "Thunderstorm", labelSw: "Dhoruba ya radi", icon: "⛈️" },
  96: { label: "Thunderstorm with slight hail", labelSw: "Dhoruba na mvua ya mawe nyepesi", icon: "⛈️" },
  99: { label: "Thunderstorm with heavy hail", labelSw: "Dhoruba na mvua ya mawe kubwa", icon: "⛈️" },
};

export function getWeatherInfo(code: number): WeatherCodeInfo {
  return WEATHER_CODES[code] ?? FALLBACK;
}

export function getWeatherLabel(code: number, lang: Lang): string {
  const info = getWeatherInfo(code);
  return lang === "sw" ? info.labelSw : info.label;
}
