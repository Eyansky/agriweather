import { ZodError, z } from "zod";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  AppError,
  errorResponse,
  normalizeError,
  validationError,
} from "@/lib/server/errors";
import { getServerEnv, parseServerEnv } from "@/lib/server/env";
import { getClientIp, resolveAiAccess } from "@/lib/server/auth";
import { consumeRateLimit, resetRateLimits } from "@/lib/server/rate-limit";
import { getFixture } from "@/lib/server/fixtures";
import { buildFarmPrompt, buildInsightPrompt } from "@/lib/server/prompts";
import { getWeatherInfo, getWeatherLabel } from "@/lib/weather-codes";
import { localizedError, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { validWeather } from "./fixtures";

const baseEnv = {
  GEMINI_MODEL: "gemini-test",
  OPEN_METEO_BASE_URL: "https://weather.test/v1",
  GEOCODING_BASE_URL: "https://geo.test/v1",
  AI_MODE: "fixture" as const,
  AI_LIVE_DISABLED: "false" as const,
};

describe("environment validation", () => {
  it("applies safe defaults", () => {
    expect(parseServerEnv({})).toMatchObject({
      GEMINI_MODEL: "gemini-3.5-flash",
      AI_MODE: "fixture",
      AI_LIVE_DISABLED: "false",
    });
  });

  it("normalizes blank secrets", () => {
    expect(parseServerEnv({ GEMINI_API_KEY: " " })).toMatchObject({
      GEMINI_API_KEY: undefined,
    });
  });

  it("requires a Gemini key in live mode", () => {
    expect(() => parseServerEnv({ AI_MODE: "live" })).toThrow(ZodError);
    expect(
      parseServerEnv({
        AI_MODE: "live",
        GEMINI_API_KEY: "key",
      }).AI_MODE,
    ).toBe("live");
  });

  it("reads process environment and normalizes invalid configuration", () => {
    vi.stubEnv("AI_MODE", "fixture");
    vi.stubEnv("OPEN_METEO_BASE_URL", "https://weather.test/v1");
    vi.stubEnv("GEOCODING_BASE_URL", "https://geo.test/v1");
    expect(getServerEnv().AI_MODE).toBe("fixture");

    vi.stubEnv("AI_MODE", "invalid");
    expect(() => getServerEnv()).toThrowError(/not configured correctly/i);
    vi.unstubAllEnvs();
  });

  it("surfaces ai_not_configured when live mode lacks a key", () => {
    vi.stubEnv("AI_MODE", "live");
    let thrown: unknown;
    try { getServerEnv(); } catch (e) { thrown = e; }
    expect(thrown).toMatchObject({ code: "ai_not_configured", status: 503 });
    vi.unstubAllEnvs();
  });
});

describe("AI access control", () => {
  const request = (headers?: HeadersInit) =>
    new NextRequest("http://test/api/insights", { headers });

  it("extracts forwarded IP addresses and defaults safely", () => {
    expect(getClientIp(request({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe(
      "1.2.3.4",
    );
    expect(getClientIp(request())).toBe("unknown");
  });

  it("keeps fixture mode free", () => {
    expect(resolveAiAccess(request(), baseEnv)).toEqual({ source: "fixture" });
  });

  it("enforces the kill switch and live configuration", () => {
    expect(() =>
      resolveAiAccess(request(), {
        ...baseEnv,
        AI_MODE: "live",
        AI_LIVE_DISABLED: "true",
      }),
    ).toThrowError(/disabled/i);
    expect(() =>
      resolveAiAccess(request(), { ...baseEnv, AI_MODE: "live" }),
    ).toThrowError(/not configured/i);
  });

  it("returns live access with an IP-scoped rate key", () => {
    const access = resolveAiAccess(request({ "x-forwarded-for": "9.9.9.9" }), {
      ...baseEnv,
      AI_MODE: "live",
      GEMINI_API_KEY: "key",
    });
    expect(access.source).toBe("live");
    expect(access.rateKey).toHaveLength(64);
  });
});

describe("rate limiting", () => {
  beforeEach(resetRateLimits);

  it("counts requests, rejects exhausted windows, and resets", () => {
    expect(consumeRateLimit("key", 2, 1000, 100)).toEqual({
      remaining: 1,
      retryAfter: 1,
    });
    expect(consumeRateLimit("key", 2, 1000, 200).remaining).toBe(0);
    expect(() => consumeRateLimit("key", 2, 1000, 300)).toThrowError(/quota/i);
    expect(consumeRateLimit("key", 2, 1000, 1100).remaining).toBe(1);
  });
});

describe("error contract", () => {
  it("normalizes known, schema, abort, and unknown errors", () => {
    const known = validationError("Bad");
    expect(normalizeError(known)).toBe(known);
    expect(normalizeError(z.string().parse.bind(null, 1))).toMatchObject({
      code: "internal_error",
    });
    try {
      z.string().parse(1);
    } catch (error) {
      expect(normalizeError(error)).toMatchObject({
        status: 400,
        code: "validation_error",
      });
    }
    const abort = new Error("stop");
    abort.name = "AbortError";
    expect(normalizeError(abort)).toMatchObject({ status: 499, code: "request_aborted" });
    expect(normalizeError("nope")).toMatchObject({ status: 500, code: "internal_error" });
  });

  it("returns request IDs, optional details, and retry headers", async () => {
    const response = errorResponse(
      new AppError(429, "rate_limited", "Wait", { retryAfter: 12 }),
      "request-1",
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("x-request-id")).toBe("request-1");
    expect(response.headers.get("retry-after")).toBe("12");
    expect(await response.json()).toEqual({
      error: {
        code: "rate_limited",
        message: "Wait",
        details: { retryAfter: 12 },
      },
      requestId: "request-1",
    });

    const plain = errorResponse(new AppError(400, "bad", "Bad"), "request-2");
    expect(plain.headers.get("retry-after")).toBeNull();
    expect(await plain.json()).toEqual({
      error: { code: "bad", message: "Bad" },
      requestId: "request-2",
    });
  });
});

describe("fixtures, prompts, and presentation helpers", () => {
  it("provides localized fixtures", () => {
    expect(getFixture("insight", "en")).toMatchObject({ source: "fixture" });
    expect(getFixture("farm", "sw")).toMatchObject({ source: "fixture" });
    expect(() => getFixture("missing" as never, "en")).toThrowError(/fixture/i);
  });

  it("builds localized prompts with optional context", () => {
    expect(buildInsightPrompt(validWeather, "en", "Maize")).toContain("growing Maize");
    expect(buildInsightPrompt(validWeather, "sw")).toContain("Swahili");
    expect(buildFarmPrompt("en", "Nakuru", "Coffee")).toContain("Nakuru county");
    expect(buildFarmPrompt("sw")).toContain("Swahili");
  });

  it("localizes weather, UI strings, and errors", () => {
    expect(getWeatherInfo(0).label).toBe("Clear sky");
    expect(getWeatherInfo(1234).label).toBe("Unknown");
    expect(getWeatherLabel(2, "en")).toBe("Partly cloudy");
    expect(getWeatherLabel(2, "sw")).toBe("Mawingu kiasi");
    expect(t("wind", "en")).toBe("Wind");
    expect(t("wind", "sw")).toBe("Upepo");
    expect(t("missing" as never, "en")).toBe("missing");
    expect(localizedError("rate_limited", "fallback", "sw")).toContain("Kikomo");
    expect(localizedError("unknown", "fallback", "en")).toBe("fallback");
  });

  it("merges utility classes", () => {
    expect(cn("px-2", false && "hidden", "px-4")).toBe("px-4");
  });
});
