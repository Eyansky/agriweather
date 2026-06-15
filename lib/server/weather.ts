import { openMeteoFetch } from "./open-meteo";
import { getServerEnv } from "./env";
import { rawForecastSchema } from "./validation";
import type {
  Units,
  WeatherResponse,
  CurrentWeather,
  DailyForecast,
  HourlyPoint,
} from "@/lib/types";

type RawForecast = ReturnType<typeof rawForecastSchema.parse>;

export interface FetchWeatherParams {
  lat: number;
  lon: number;
  units: Units;
  days?: number;
  signal?: AbortSignal;
}

export async function fetchWeather({
  lat,
  lon,
  units,
  days = 7,
  signal,
}: FetchWeatherParams): Promise<WeatherResponse> {
  const metric = units === "metric";
  const { OPEN_METEO_BASE_URL } = getServerEnv();
  const raw = await openMeteoFetch<RawForecast>(
    OPEN_METEO_BASE_URL,
    "forecast",
    {
      latitude: lat,
      longitude: lon,
      current:
        "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
      hourly: "temperature_2m,precipitation,weather_code",
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
      timezone: "auto",
      forecast_days: days,
      temperature_unit: metric ? "celsius" : "fahrenheit",
      wind_speed_unit: metric ? "kmh" : "mph",
      precipitation_unit: metric ? "mm" : "inch",
    },
    rawForecastSchema,
    signal,
  );

  return mapForecast(raw, units);
}

export function mapForecast(raw: RawForecast, units: Units): WeatherResponse {
  const metric = units === "metric";

  const current: CurrentWeather = {
    time: raw.current.time,
    temperature: raw.current.temperature_2m,
    humidity: raw.current.relative_humidity_2m,
    precipitation: raw.current.precipitation,
    weatherCode: raw.current.weather_code,
    windSpeed: raw.current.wind_speed_10m,
  };

  const daily: DailyForecast[] = raw.daily.time.map((date, i) => ({
    date,
    weatherCode: raw.daily.weather_code[i],
    tempMax: raw.daily.temperature_2m_max[i],
    tempMin: raw.daily.temperature_2m_min[i],
    precipitationSum: raw.daily.precipitation_sum[i],
  }));

  // Open-Meteo returns hourly data from 00:00 local today, so we start at the
  // current hour and take the next 24 points — the chart's "Next 24 Hours" label
  // must actually mean the next 24 hours, not midnight→midnight.
  const now = new Date(raw.current.time).getTime();
  const foundIndex = raw.hourly.time.findIndex((time) => new Date(time).getTime() >= now);
  const startIdx = foundIndex === -1 ? raw.hourly.time.length : foundIndex;
  const endIdx = Math.min(startIdx + 24, raw.hourly.time.length);
  const hourly: HourlyPoint[] = [];
  for (let i = startIdx; i < endIdx; i++) {
    hourly.push({
      time: raw.hourly.time[i],
      temperature: raw.hourly.temperature_2m[i],
      precipitation: raw.hourly.precipitation[i],
      weatherCode: raw.hourly.weather_code[i],
    });
  }

  return {
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone: raw.timezone,
    units: {
      temperature: metric ? "°C" : "°F",
      windSpeed: metric ? "km/h" : "mph",
      precipitation: metric ? "mm" : "inch",
    },
    current,
    daily,
    hourly,
  };
}
