import { z } from "zod";
import { AppError } from "./errors";

const optionalSecret = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().min(1).optional(),
);

const serverEnvSchema = z
  .object({
    GEMINI_API_KEY: optionalSecret,
    GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash"),
    OPEN_METEO_BASE_URL: z.url().default("https://api.open-meteo.com/v1"),
    GEOCODING_BASE_URL: z.url().default("https://geocoding-api.open-meteo.com/v1"),
    AI_MODE: z.enum(["fixture", "live"]).default("fixture"),
    AI_LIVE_DISABLED: z.enum(["true", "false"]).default("false"),
  })
  .superRefine((env, ctx) => {
    if (env.AI_MODE === "live" && !env.GEMINI_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["GEMINI_API_KEY"],
        message: "GEMINI_API_KEY is required in live mode",
      });
    }
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(
  input: Record<string, string | undefined>,
): ServerEnv {
  return serverEnvSchema.parse(input);
}

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const { fieldErrors } = parsed.error.flatten();
    if (fieldErrors.GEMINI_API_KEY) {
      throw new AppError(503, "ai_not_configured", "GEMINI_API_KEY is required when AI_MODE is live");
    }
    throw new AppError(
      500,
      "configuration_error",
      "The server environment is not configured correctly",
      parsed.error.flatten(),
    );
  }
  return parsed.data;
}
