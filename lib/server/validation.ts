import { z } from "zod";
import { AppError, validationError } from "./errors";
import type { Lang } from "@/lib/types";

const finiteNumber = z.number().finite();
const boundedText = z.string().trim().min(1).max(80);
const dateTimeText = z.string().trim().min(1);

export const langSchema = z.enum(["en", "sw"]);
export const unitsSchema = z.enum(["metric", "imperial"]);

export const weatherQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lon: z.coerce.number().finite().min(-180).max(180),
  units: unitsSchema.default("metric"),
  days: z.coerce.number().int().min(1).max(16).default(7),
});

export const geocodeQuerySchema = z.object({
  name: z.string().trim().min(2).max(80),
  lang: langSchema.default("en"),
});

const currentWeatherSchema = z.object({
  time: dateTimeText,
  temperature: finiteNumber,
  humidity: finiteNumber.min(0).max(100),
  precipitation: finiteNumber.nonnegative(),
  weatherCode: finiteNumber.int(),
  windSpeed: finiteNumber.nonnegative(),
});

const dailyForecastSchema = z.object({
  date: dateTimeText,
  weatherCode: finiteNumber.int(),
  tempMax: finiteNumber,
  tempMin: finiteNumber,
  precipitationSum: finiteNumber.nonnegative(),
});

const hourlyPointSchema = z.object({
  time: dateTimeText,
  temperature: finiteNumber,
  precipitation: finiteNumber.nonnegative(),
  weatherCode: finiteNumber.int(),
});

export const weatherResponseSchema = z.object({
  latitude: finiteNumber.min(-90).max(90),
  longitude: finiteNumber.min(-180).max(180),
  timezone: z.string().trim().min(1),
  units: z.object({
    temperature: z.enum(["°C", "°F"]),
    windSpeed: z.enum(["km/h", "mph"]),
    precipitation: z.enum(["mm", "inch"]),
  }),
  current: currentWeatherSchema,
  daily: z.array(dailyForecastSchema).min(1).max(16),
  hourly: z.array(hourlyPointSchema).max(24),
});

export const insightBodySchema = z.object({
  weather: weatherResponseSchema,
  lang: langSchema.default("en"),
  crop: boundedText.optional(),
});

const shortTextList = z.array(z.string().trim().min(1).max(500)).min(1).max(4);

export const weatherInsightDataSchema = z.object({
  summary: z.string().trim().min(1).max(2000),
  recommendations: shortTextList,
  risk_level: z.enum(["low", "moderate", "high"]),
});

export const farmAnalysisDataSchema = z
  .object({
    estimated_tree_count: z.number().int().nonnegative().max(1_000_000),
    canopy_health: z.object({
      healthy_pct: finiteNumber.min(0).max(100),
      stressed_pct: finiteNumber.min(0).max(100),
      bare_pct: finiteNumber.min(0).max(100),
    }),
    observations: shortTextList,
    recommendations: shortTextList,
    suitable_crops: z.array(z.string().trim().min(1).max(100)).max(8),
  })
  .superRefine((analysis, ctx) => {
    const total =
      analysis.canopy_health.healthy_pct +
      analysis.canopy_health.stressed_pct +
      analysis.canopy_health.bare_pct;
    if (Math.abs(total - 100) > 1.5) {
      ctx.addIssue({
        code: "custom",
        path: ["canopy_health"],
        message: "Canopy percentages must total approximately 100",
      });
    }
  });

const numberArray = z.array(finiteNumber).min(1);
const integerArray = z.array(finiteNumber.int()).min(1);
const stringArray = z.array(dateTimeText).min(1);

export const rawForecastSchema = z
  .object({
    latitude: finiteNumber.min(-90).max(90),
    longitude: finiteNumber.min(-180).max(180),
    timezone: z.string().trim().min(1),
    current: z.object({
      time: dateTimeText,
      temperature_2m: finiteNumber,
      relative_humidity_2m: finiteNumber.min(0).max(100),
      precipitation: finiteNumber.nonnegative(),
      weather_code: finiteNumber.int(),
      wind_speed_10m: finiteNumber.nonnegative(),
    }),
    hourly: z.object({
      time: stringArray,
      temperature_2m: numberArray,
      precipitation: numberArray,
      weather_code: integerArray,
    }),
    daily: z.object({
      time: stringArray,
      weather_code: integerArray,
      temperature_2m_max: numberArray,
      temperature_2m_min: numberArray,
      precipitation_sum: numberArray,
    }),
  })
  .superRefine((forecast, ctx) => {
    const hourlyLength = forecast.hourly.time.length;
    const dailyLength = forecast.daily.time.length;
    const hourlyAligned = [
      forecast.hourly.temperature_2m,
      forecast.hourly.precipitation,
      forecast.hourly.weather_code,
    ].every((values) => values.length === hourlyLength);
    const dailyAligned = [
      forecast.daily.weather_code,
      forecast.daily.temperature_2m_max,
      forecast.daily.temperature_2m_min,
      forecast.daily.precipitation_sum,
    ].every((values) => values.length === dailyLength);
    if (!hourlyAligned) {
      ctx.addIssue({ code: "custom", path: ["hourly"], message: "Hourly arrays are misaligned" });
    }
    if (!dailyAligned) {
      ctx.addIssue({ code: "custom", path: ["daily"], message: "Daily arrays are misaligned" });
    }
  });

export const rawGeocodeSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.number().int(),
        name: z.string().trim().min(1),
        latitude: finiteNumber.min(-90).max(90),
        longitude: finiteNumber.min(-180).max(180),
        country: z.string().trim().min(1),
        country_code: z.string().trim().min(1).optional(),
        admin1: z.string().trim().min(1).optional(),
      }),
    )
    .optional(),
});

export const farmFieldsSchema = z.object({
  county: boundedText.optional(),
  crop: boundedText.optional(),
  lang: langSchema.default("en"),
});

export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new AppError(413, "payload_too_large", "Request body is too large");
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new AppError(413, "payload_too_large", "Request body is too large");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw validationError("Invalid JSON body");
  }
}

const FILE_SIGNATURES: Record<string, (bytes: Uint8Array) => boolean> = {
  "image/jpeg": (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  "image/png": (bytes) =>
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value),
  "image/webp": (bytes) =>
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP",
};

export function validateImageSignature(mimeType: string, bytes: Uint8Array): void {
  const validator = FILE_SIGNATURES[mimeType];
  if (!validator || !validator(bytes)) {
    throw validationError("Image content does not match its declared file type");
  }
}

export function languageName(lang: Lang): string {
  return lang === "sw" ? "Swahili" : "English";
}
