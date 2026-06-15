import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/server/env";
import { errorResponse } from "@/lib/server/errors";

export function GET() {
  try {
    const env = getServerEnv();
    return NextResponse.json({
      status: "ok",
      aiMode: env.AI_MODE,
      liveAiConfigured: Boolean(env.GEMINI_API_KEY),
      liveAiDisabled: env.AI_LIVE_DISABLED === "true",
      weatherConfigured: Boolean(env.OPEN_METEO_BASE_URL && env.GEOCODING_BASE_URL),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
