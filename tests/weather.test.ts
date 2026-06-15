import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRawForecast } from "./fixtures";

const { openMeteoFetchMock, getServerEnvMock } = vi.hoisted(() => ({
  openMeteoFetchMock: vi.fn(),
  getServerEnvMock: vi.fn(),
}));

vi.mock("@/lib/server/open-meteo", () => ({
  openMeteoFetch: openMeteoFetchMock,
}));

vi.mock("@/lib/server/env", () => ({
  getServerEnv: getServerEnvMock,
}));

import { fetchWeather, mapForecast } from "@/lib/server/weather";

describe("weather mapping", () => {
  beforeEach(() => {
    getServerEnvMock.mockReturnValue({
      OPEN_METEO_BASE_URL: "https://weather.test/v1",
    });
    openMeteoFetchMock.mockResolvedValue(makeRawForecast());
  });

  it("maps metric forecasts and the next 24 hourly points", () => {
    const mapped = mapForecast(makeRawForecast(), "metric");
    expect(mapped.units).toEqual({
      temperature: "°C",
      windSpeed: "km/h",
      precipitation: "mm",
    });
    expect(mapped.current).toMatchObject({ temperature: 24.4, humidity: 61 });
    expect(mapped.daily).toHaveLength(2);
    expect(mapped.hourly).toHaveLength(20);
    expect(mapped.hourly[0].time).toBe("2026-06-15T10:00");
  });

  it("maps imperial unit labels", () => {
    expect(mapForecast(makeRawForecast(), "imperial").units).toEqual({
      temperature: "°F",
      windSpeed: "mph",
      precipitation: "inch",
    });
  });

  it("returns no hourly data when every point precedes current time", () => {
    const raw = makeRawForecast();
    raw.current.time = "2026-07-01T10:00";
    expect(mapForecast(raw, "metric").hourly).toEqual([]);
  });

  it("requests metric Open-Meteo parameters and forwards defaults", async () => {
    const signal = new AbortController().signal;
    await fetchWeather({ lat: 1, lon: 2, units: "metric", signal });
    expect(openMeteoFetchMock).toHaveBeenCalledWith(
      "https://weather.test/v1",
      "forecast",
      expect.objectContaining({
        latitude: 1,
        longitude: 2,
        forecast_days: 7,
        temperature_unit: "celsius",
        wind_speed_unit: "kmh",
        precipitation_unit: "mm",
      }),
      expect.anything(),
      signal,
    );
  });

  it("requests explicit imperial forecast days", async () => {
    await fetchWeather({ lat: 1, lon: 2, units: "imperial", days: 16 });
    expect(openMeteoFetchMock).toHaveBeenCalledWith(
      expect.any(String),
      "forecast",
      expect.objectContaining({
        forecast_days: 16,
        temperature_unit: "fahrenheit",
        wind_speed_unit: "mph",
        precipitation_unit: "inch",
      }),
      expect.anything(),
      undefined,
    );
  });
});

