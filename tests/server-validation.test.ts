import { describe, expect, it } from "vitest";
import {
  farmAnalysisDataSchema,
  farmFieldsSchema,
  geocodeQuerySchema,
  insightBodySchema,
  languageName,
  rawForecastSchema,
  rawGeocodeSchema,
  readJsonBody,
  validateImageSignature,
  weatherInsightDataSchema,
  weatherQuerySchema,
  weatherResponseSchema,
} from "@/lib/server/validation";
import { AppError } from "@/lib/server/errors";
import { makeRawForecast, pngBytes, validWeather } from "./fixtures";

describe("request validation", () => {
  it("parses weather defaults and valid boundaries", () => {
    expect(weatherQuerySchema.parse({ lat: "-90", lon: "180" })).toEqual({
      lat: -90,
      lon: 180,
      units: "metric",
      days: 7,
    });
    expect(
      weatherQuerySchema.parse({
        lat: "90",
        lon: "-180",
        units: "imperial",
        days: "16",
      }),
    ).toMatchObject({ units: "imperial", days: 16 });
  });

  it.each([
    {},
    { lat: "nope", lon: "1" },
    { lat: "91", lon: "1" },
    { lat: "1", lon: "181" },
    { lat: "1", lon: "1", units: "kelvin" },
    { lat: "1", lon: "1", days: "0" },
    { lat: "1", lon: "1", days: "17" },
    { lat: "1", lon: "1", days: "1.5" },
  ])("rejects invalid weather query %#", (input) => {
    expect(weatherQuerySchema.safeParse(input).success).toBe(false);
  });

  it("validates geocode and form fields", () => {
    expect(geocodeQuerySchema.parse({ name: " Nairobi " })).toEqual({
      name: "Nairobi",
      lang: "en",
    });
    expect(geocodeQuerySchema.parse({ name: "Ny", lang: "sw" }).lang).toBe("sw");
    expect(geocodeQuerySchema.safeParse({ name: "x" }).success).toBe(false);
    expect(farmFieldsSchema.parse({ county: " Nakuru ", crop: " Maize " })).toEqual({
      county: "Nakuru",
      crop: "Maize",
      lang: "en",
    });
    expect(farmFieldsSchema.safeParse({ crop: "x".repeat(81) }).success).toBe(false);
  });

  it("accepts complete normalized weather and rejects malformed values", () => {
    expect(weatherResponseSchema.parse(validWeather)).toEqual(validWeather);
    expect(insightBodySchema.parse({ weather: validWeather })).toMatchObject({
      lang: "en",
    });
    expect(insightBodySchema.safeParse({ weather: { ...validWeather, daily: [] } }).success).toBe(
      false,
    );
    expect(
      weatherResponseSchema.safeParse({
        ...validWeather,
        current: { ...validWeather.current, humidity: 101 },
      }).success,
    ).toBe(false);
  });

  it("validates AI structured output bounds", () => {
    expect(
      weatherInsightDataSchema.parse({
        summary: "Useful advice",
        recommendations: ["Act now"],
        risk_level: "low",
      }),
    ).toMatchObject({ risk_level: "low" });
    expect(
      weatherInsightDataSchema.safeParse({
        summary: "",
        recommendations: [],
        risk_level: "extreme",
      }).success,
    ).toBe(false);

    const valid = {
      estimated_tree_count: 10,
      canopy_health: { healthy_pct: 60, stressed_pct: 30, bare_pct: 10 },
      observations: ["Visible rows"],
      recommendations: ["Inspect weekly"],
      suitable_crops: ["Coffee"],
    };
    expect(farmAnalysisDataSchema.parse(valid)).toEqual(valid);
    expect(
      farmAnalysisDataSchema.safeParse({
        ...valid,
        canopy_health: { healthy_pct: 90, stressed_pct: 20, bare_pct: 0 },
      }).success,
    ).toBe(false);
    expect(
      farmAnalysisDataSchema.safeParse({ ...valid, estimated_tree_count: -1 }).success,
    ).toBe(false);
  });

  it("validates raw Open-Meteo array alignment and geocoding", () => {
    const raw = makeRawForecast();
    expect(rawForecastSchema.parse(raw)).toEqual(raw);
    expect(
      rawForecastSchema.safeParse({
        ...raw,
        hourly: { ...raw.hourly, weather_code: [2] },
      }).success,
    ).toBe(false);
    expect(
      rawForecastSchema.safeParse({
        ...raw,
        daily: { ...raw.daily, precipitation_sum: [1] },
      }).success,
    ).toBe(false);
    expect(rawGeocodeSchema.parse({})).toEqual({});
    expect(
      rawGeocodeSchema.parse({
        results: [
          {
            id: 1,
            name: "Nairobi",
            latitude: -1.2,
            longitude: 36.8,
            country: "Kenya",
          },
        ],
      }).results,
    ).toHaveLength(1);
  });
});

describe("body and image validation", () => {
  it("reads JSON bodies and enforces declared and actual sizes", async () => {
    await expect(
      readJsonBody(
        new Request("http://test", {
          method: "POST",
          body: JSON.stringify({ ok: true }),
        }),
        100,
      ),
    ).resolves.toEqual({ ok: true });

    await expect(
      readJsonBody(
        new Request("http://test", {
          method: "POST",
          headers: { "content-length": "101" },
          body: "{}",
        }),
        100,
      ),
    ).rejects.toMatchObject({ status: 413, code: "payload_too_large" });

    await expect(
      readJsonBody(
        new Request("http://test", {
          method: "POST",
          body: JSON.stringify({ text: "ééé" }),
        }),
        10,
      ),
    ).rejects.toBeInstanceOf(AppError);

    await expect(
      readJsonBody(new Request("http://test", { method: "POST", body: "{" }), 100),
    ).rejects.toMatchObject({ status: 400, code: "validation_error" });
  });

  it("checks JPEG, PNG, and WebP signatures", () => {
    expect(() => validateImageSignature("image/png", pngBytes)).not.toThrow();
    expect(() =>
      validateImageSignature("image/jpeg", new Uint8Array([0xff, 0xd8, 0xff])),
    ).not.toThrow();
    expect(() =>
      validateImageSignature(
        "image/webp",
        new TextEncoder().encode("RIFF0000WEBP"),
      ),
    ).not.toThrow();
    expect(() => validateImageSignature("image/gif", pngBytes)).toThrow(AppError);
    expect(() => validateImageSignature("image/png", new Uint8Array([1, 2]))).toThrow(
      "Image content",
    );
  });

  it("names both supported languages", () => {
    expect(languageName("en")).toBe("English");
    expect(languageName("sw")).toBe("Swahili");
  });
});

