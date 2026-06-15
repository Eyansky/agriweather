import type { WeatherResponse } from "@/lib/types";

export const validWeather: WeatherResponse = {
  latitude: -1.286389,
  longitude: 36.817223,
  timezone: "Africa/Nairobi",
  units: {
    temperature: "°C",
    windSpeed: "km/h",
    precipitation: "mm",
  },
  current: {
    time: "2026-06-15T10:00",
    temperature: 24.4,
    humidity: 61,
    precipitation: 0,
    weatherCode: 2,
    windSpeed: 12.3,
  },
  daily: [
    {
      date: "2026-06-15",
      weatherCode: 2,
      tempMax: 26,
      tempMin: 15,
      precipitationSum: 1.2,
    },
    {
      date: "2026-06-16",
      weatherCode: 61,
      tempMax: 23,
      tempMin: 14,
      precipitationSum: 4.8,
    },
  ],
  hourly: [
    {
      time: "2026-06-15T10:00",
      temperature: 24.4,
      precipitation: 0,
      weatherCode: 2,
    },
    {
      time: "2026-06-15T11:00",
      temperature: 25.1,
      precipitation: 0.2,
      weatherCode: 1,
    },
  ],
};

export function makeRawForecast() {
  const hourlyTimes = Array.from({ length: 30 }, (_, index) => {
    return `2026-06-${index < 24 ? "15" : "16"}T${String(index % 24).padStart(2, "0")}:00`;
  });

  return {
    latitude: -1.286389,
    longitude: 36.817223,
    timezone: "Africa/Nairobi",
    current: {
      time: "2026-06-15T10:00",
      temperature_2m: 24.4,
      relative_humidity_2m: 61,
      precipitation: 0,
      weather_code: 2,
      wind_speed_10m: 12.3,
    },
    hourly: {
      time: hourlyTimes,
      temperature_2m: hourlyTimes.map((_, index) => 20 + index / 10),
      precipitation: hourlyTimes.map((_, index) => index / 10),
      weather_code: hourlyTimes.map(() => 2),
    },
    daily: {
      time: ["2026-06-15", "2026-06-16"],
      weather_code: [2, 61],
      temperature_2m_max: [26, 23],
      temperature_2m_min: [15, 14],
      precipitation_sum: [1.2, 4.8],
    },
  };
}

export const pngBytes = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
]);

