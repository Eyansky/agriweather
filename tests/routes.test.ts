import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AppError } from "@/lib/server/errors";
import { pngBytes, validWeather } from "./fixtures";

const mocks = vi.hoisted(() => ({
  fetchWeather: vi.fn(),
  openMeteoFetch: vi.fn(),
  getServerEnv: vi.fn(),
  resolveAiAccess: vi.fn(),
  consumeRateLimit: vi.fn(),
  geminiGenerate: vi.fn(),
  getFixture: vi.fn(),
}));

vi.mock("@/lib/server/weather", () => ({ fetchWeather: mocks.fetchWeather }));
vi.mock("@/lib/server/open-meteo", () => ({
  openMeteoFetch: mocks.openMeteoFetch,
}));
vi.mock("@/lib/server/env", () => ({ getServerEnv: mocks.getServerEnv }));
vi.mock("@/lib/server/auth", () => ({
  resolveAiAccess: mocks.resolveAiAccess,
}));
vi.mock("@/lib/server/rate-limit", () => ({
  consumeRateLimit: mocks.consumeRateLimit,
}));
vi.mock("@/lib/server/gemini", () => ({
  geminiGenerate: mocks.geminiGenerate,
}));
vi.mock("@/lib/server/fixtures", () => ({ getFixture: mocks.getFixture }));

import { GET as getWeather } from "@/app/api/weather/route";
import { GET as getGeocode } from "@/app/api/geocode/route";
import { GET as getHealth } from "@/app/api/health/route";
import { POST as postInsights } from "@/app/api/insights/route";
import { POST as postFarmAnalysis } from "@/app/api/farm-analysis/route";

function nextRequest(
  url: string,
  init?: ConstructorParameters<typeof NextRequest>[1],
): NextRequest {
  return new NextRequest(url, init);
}

async function responseJson(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

function farmRequest(options?: {
  type?: string;
  bytes?: Uint8Array;
  county?: string;
  crop?: string;
  lang?: string;
  declaredLength?: number;
}) {
  const form = new FormData();
  const bytes = options?.bytes ?? pngBytes;
  const buffer = bytes.slice().buffer as ArrayBuffer;
  form.append("image", new File([buffer], "farm.png", {
    type: options?.type ?? "image/png",
  }));
  if (options?.county !== undefined) form.append("county", options.county);
  if (options?.crop !== undefined) form.append("crop", options.crop);
  if (options?.lang !== undefined) form.append("lang", options.lang);
  return {
    formData: vi.fn().mockResolvedValue(form),
    headers: new Headers(
      options?.declaredLength === undefined
        ? undefined
        : { "content-length": String(options.declaredLength) },
    ),
    signal: new AbortController().signal,
  } as unknown as NextRequest;
}

describe("weather route", () => {
  beforeEach(() => {
    mocks.fetchWeather.mockResolvedValue(validWeather);
  });

  it("rejects missing and invalid coordinates", async () => {
    const missing = await getWeather(nextRequest("http://test/api/weather"));
    expect(missing.status).toBe(400);
    expect((await responseJson(missing)).error).toMatchObject({
      code: "validation_error",
    });

    const invalid = await getWeather(
      nextRequest("http://test/api/weather?lat=91&lon=181"),
    );
    expect(invalid.status).toBe(400);
  });

  it("returns normalized weather for valid defaults and boundaries", async () => {
    const response = await getWeather(
      nextRequest("http://test/api/weather?lat=-90&lon=180"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(validWeather);
    expect(mocks.fetchWeather).toHaveBeenCalledWith(
      expect.objectContaining({
        lat: -90,
        lon: 180,
        units: "metric",
        days: 7,
      }),
    );
  });

  it("normalizes upstream failures", async () => {
    mocks.fetchWeather.mockRejectedValue(
      new AppError(503, "upstream_unavailable", "Unavailable"),
    );
    const response = await getWeather(
      nextRequest("http://test/api/weather?lat=1&lon=2"),
    );
    expect(response.status).toBe(503);
    expect((await responseJson(response)).error).toMatchObject({
      code: "upstream_unavailable",
    });
  });
});

describe("geocode route", () => {
  beforeEach(() => {
    mocks.getServerEnv.mockReturnValue({
      GEOCODING_BASE_URL: "https://geo.test/v1",
    });
    mocks.openMeteoFetch.mockResolvedValue({ results: [] });
  });

  it("rejects short queries", async () => {
    const missing = await getGeocode(nextRequest("http://test/api/geocode"));
    expect(missing.status).toBe(400);

    const response = await getGeocode(
      nextRequest("http://test/api/geocode?name=x"),
    );
    expect(response.status).toBe(400);
  });

  it("maps results and sends active language", async () => {
    mocks.openMeteoFetch.mockResolvedValue({
      results: [
        {
          id: 1,
          name: "Nairobi",
          latitude: -1.2,
          longitude: 36.8,
          country: "Kenya",
          country_code: "KE",
          admin1: "Nairobi County",
        },
      ],
    });
    const response = await getGeocode(
      nextRequest("http://test/api/geocode?name=Nairobi&lang=sw"),
    );
    expect(await response.json()).toEqual([
      {
        id: 1,
        name: "Nairobi",
        latitude: -1.2,
        longitude: 36.8,
        country: "Kenya",
        countryCode: "KE",
        admin1: "Nairobi County",
      },
    ]);
    expect(mocks.openMeteoFetch).toHaveBeenCalledWith(
      "https://geo.test/v1",
      "search",
      { name: "Nairobi", count: 5, language: "sw" },
      expect.anything(),
      expect.any(AbortSignal),
    );
  });

  it("handles absent results and failures", async () => {
    mocks.openMeteoFetch.mockResolvedValue({});
    expect(
      await (
        await getGeocode(nextRequest("http://test/api/geocode?name=Nairobi"))
      ).json()
    ).toEqual([]);

    mocks.openMeteoFetch.mockRejectedValue(
      new AppError(503, "upstream_unavailable", "Unavailable"),
    );
    expect(
      (
        await getGeocode(nextRequest("http://test/api/geocode?name=Nairobi"))
      ).status,
    ).toBe(503);
  });
});

describe("health route", () => {
  it("reports safe configuration state", async () => {
    mocks.getServerEnv.mockReturnValue({
      AI_MODE: "live",
      GEMINI_API_KEY: "secret",
      AI_LIVE_DISABLED: "false",
      OPEN_METEO_BASE_URL: "https://weather.test",
      GEOCODING_BASE_URL: "https://geo.test",
    });
    const response = getHealth();
    expect(await response.json()).toEqual({
      status: "ok",
      aiMode: "live",
      liveAiConfigured: true,
      liveAiDisabled: false,
      weatherConfigured: true,
    });
  });

  it("normalizes configuration failures and false states", async () => {
    mocks.getServerEnv.mockReturnValueOnce({
      AI_MODE: "fixture",
      GEMINI_API_KEY: undefined,
      AI_LIVE_DISABLED: "true",
      OPEN_METEO_BASE_URL: "",
      GEOCODING_BASE_URL: "",
    });
    expect(await getHealth().json()).toMatchObject({
      liveAiConfigured: false,
      liveAiDisabled: true,
      weatherConfigured: false,
    });

    mocks.getServerEnv.mockImplementationOnce(() => {
      throw new AppError(500, "configuration_error", "Bad config");
    });
    expect(getHealth().status).toBe(500);
  });
});

describe("insights route", () => {
  beforeEach(() => {
    mocks.resolveAiAccess.mockReturnValue({ source: "fixture" });
    mocks.getFixture.mockReturnValue({
      summary: "Fixture",
      recommendations: ["Act"],
      risk_level: "low",
      source: "fixture",
    });
    mocks.geminiGenerate.mockResolvedValue({
      summary: "Live",
      recommendations: ["Act"],
      risk_level: "moderate",
    });
  });

  it("rejects invalid JSON, oversized bodies, and incomplete weather", async () => {
    const badJson = await postInsights(
      nextRequest("http://test/api/insights", { method: "POST", body: "{" }),
    );
    expect(badJson.status).toBe(400);

    const large = await postInsights(
      nextRequest("http://test/api/insights", {
        method: "POST",
        headers: { "content-length": String(101 * 1024) },
        body: "{}",
      }),
    );
    expect(large.status).toBe(413);

    const incomplete = await postInsights(
      nextRequest("http://test/api/insights", {
        method: "POST",
        body: JSON.stringify({ weather: { latitude: 1 } }),
      }),
    );
    expect(incomplete.status).toBe(400);
  });

  it("returns localized fixtures without consuming quota", async () => {
    const response = await postInsights(
      nextRequest("http://test/api/insights", {
        method: "POST",
        body: JSON.stringify({ weather: validWeather, lang: "sw", crop: "Mahindi" }),
      }),
    );
    expect(await response.json()).toMatchObject({ source: "fixture" });
    expect(mocks.getFixture).toHaveBeenCalledWith("insight", "sw");
    expect(mocks.consumeRateLimit).not.toHaveBeenCalled();
    expect(mocks.geminiGenerate).not.toHaveBeenCalled();
  });

  it("rate-limits and returns live Gemini results", async () => {
    mocks.resolveAiAccess.mockReturnValue({ source: "live", rateKey: "client" });
    const response = await postInsights(
      nextRequest("http://test/api/insights", {
        method: "POST",
        body: JSON.stringify({ weather: validWeather, crop: "Maize" }),
      }),
    );
    expect(await response.json()).toMatchObject({ summary: "Live", source: "live" });
    expect(mocks.consumeRateLimit).toHaveBeenCalledWith("insights:client", 20);
    expect(mocks.geminiGenerate).toHaveBeenCalledWith(
      expect.objectContaining({
        parts: [{ text: expect.stringContaining("Maize") }],
      }),
    );
  });

  it("returns structured availability and quota errors", async () => {
    mocks.resolveAiAccess.mockImplementationOnce(() => {
      throw new AppError(503, "ai_disabled", "Live AI is temporarily disabled");
    });
    const disabled = await postInsights(
      nextRequest("http://test/api/insights", {
        method: "POST",
        body: JSON.stringify({ weather: validWeather }),
      }),
    );
    expect(disabled.status).toBe(503);

    mocks.resolveAiAccess.mockReturnValue({ source: "live", rateKey: "client" });
    mocks.consumeRateLimit.mockImplementationOnce(() => {
      throw new AppError(429, "rate_limited", "Limited", { retryAfter: 60 });
    });
    const limited = await postInsights(
      nextRequest("http://test/api/insights", {
        method: "POST",
        body: JSON.stringify({ weather: validWeather }),
      }),
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
  });
});

describe("farm analysis route", () => {
  beforeEach(() => {
    mocks.resolveAiAccess.mockReturnValue({ source: "fixture" });
    mocks.getFixture.mockReturnValue({
      estimated_tree_count: 1,
      canopy_health: { healthy_pct: 100, stressed_pct: 0, bare_pct: 0 },
      observations: ["Visible"],
      recommendations: ["Monitor"],
      suitable_crops: ["Coffee"],
      source: "fixture",
    });
    mocks.geminiGenerate.mockResolvedValue({
      estimated_tree_count: 2,
      canopy_health: { healthy_pct: 80, stressed_pct: 10, bare_pct: 10 },
      observations: ["Rows"],
      recommendations: ["Water"],
      suitable_crops: ["Coffee"],
    });
  });

  it("rejects non-multipart, missing, wrong-type, oversized, and forged files", async () => {
    expect(
      (
        await postFarmAnalysis(
          farmRequest({ declaredLength: 8 * 1024 * 1024 + 128 * 1024 + 1 }),
        )
      ).status,
    ).toBe(413);

    const malformed = await postFarmAnalysis({
      formData: vi.fn().mockRejectedValue(new TypeError("bad multipart")),
      headers: new Headers(),
      signal: new AbortController().signal,
    } as unknown as NextRequest);
    expect(malformed.status).toBe(400);

    const empty = new FormData();
    const missing = await postFarmAnalysis({
      formData: vi.fn().mockResolvedValue(empty),
      headers: new Headers(),
      signal: new AbortController().signal,
    } as unknown as NextRequest);
    expect(missing.status).toBe(400);

    expect((await postFarmAnalysis(farmRequest({ type: "image/gif" }))).status).toBe(
      400,
    );

    const tooLarge = new Uint8Array(8 * 1024 * 1024 + 1);
    tooLarge.set(pngBytes);
    expect((await postFarmAnalysis(farmRequest({ bytes: tooLarge }))).status).toBe(
      413,
    );

    expect(
      (
        await postFarmAnalysis(
          farmRequest({ bytes: new Uint8Array([1, 2, 3]), type: "image/png" }),
        )
      ).status,
    ).toBe(400);
  });

  it("rejects invalid optional fields", async () => {
    expect(
      (await postFarmAnalysis(farmRequest({ crop: "x".repeat(81) }))).status,
    ).toBe(400);
    expect((await postFarmAnalysis(farmRequest({ lang: "fr" }))).status).toBe(400);
  });

  it("returns fixture analysis without Gemini quota", async () => {
    const response = await postFarmAnalysis(
      farmRequest({ county: "Nakuru", crop: "Coffee", lang: "sw" }),
    );
    expect(await response.json()).toMatchObject({ source: "fixture" });
    expect(mocks.getFixture).toHaveBeenCalledWith("farm", "sw");
    expect(mocks.geminiGenerate).not.toHaveBeenCalled();
  });

  it("returns live analysis with image and localized prompt", async () => {
    mocks.resolveAiAccess.mockReturnValue({ source: "live", rateKey: "client" });
    const response = await postFarmAnalysis(
      farmRequest({ county: "Nakuru", crop: "Coffee", lang: "sw" }),
    );
    expect(await response.json()).toMatchObject({
      estimated_tree_count: 2,
      source: "live",
    });
    expect(mocks.consumeRateLimit).toHaveBeenCalledWith("farm:client", 5);
    expect(mocks.geminiGenerate).toHaveBeenCalledWith(
      expect.objectContaining({
        parts: [
          expect.objectContaining({
            inlineData: expect.objectContaining({ mimeType: "image/png" }),
          }),
          { text: expect.stringContaining("Swahili") },
        ],
      }),
    );
  });

  it("normalizes live AI errors", async () => {
    mocks.resolveAiAccess.mockReturnValue({ source: "live", rateKey: "client" });
    mocks.geminiGenerate.mockRejectedValue(
      new AppError(503, "gemini_unavailable", "Unavailable"),
    );
    const response = await postFarmAnalysis(farmRequest());
    expect(response.status).toBe(503);
    expect((await response.json()).error).toMatchObject({
      code: "gemini_unavailable",
    });
  });
});
