import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { AppError } from "./errors";
import { getServerEnv, type ServerEnv } from "./env";
import type { AiSource } from "@/lib/types";

export interface AiAccess {
  source: AiSource;
  rateKey?: string;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function getClientIp(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function resolveAiAccess(request: NextRequest, env: ServerEnv = getServerEnv()): AiAccess {
  if (env.AI_MODE === "fixture") return { source: "fixture" };

  if (env.AI_LIVE_DISABLED === "true") {
    throw new AppError(503, "ai_disabled", "Live AI is temporarily disabled");
  }
  if (!env.GEMINI_API_KEY) {
    throw new AppError(503, "ai_not_configured", "Live AI is not configured");
  }

  // Live mode: every visitor gets live Gemini, rate-limited per client IP.
  return { source: "live", rateKey: digest(getClientIp(request)).toString("hex") };
}
