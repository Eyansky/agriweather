import { NextRequest, NextResponse } from "next/server";
import { geminiGenerate } from "@/lib/server/gemini";
import { getFixture } from "@/lib/server/fixtures";
import { INSIGHT_SCHEMA } from "@/lib/server/schemas";
import { resolveAiAccess } from "@/lib/server/auth";
import { errorResponse } from "@/lib/server/errors";
import { buildInsightPrompt } from "@/lib/server/prompts";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import {
  insightBodySchema,
  readJsonBody,
  weatherInsightDataSchema,
} from "@/lib/server/validation";
import type { WeatherInsight } from "@/lib/types";

const MAX_BODY_BYTES = 100 * 1024;

export async function POST(req: NextRequest) {
  try {
    const parsed = insightBodySchema.safeParse(await readJsonBody(req, MAX_BODY_BYTES));
    if (!parsed.success) return errorResponse(parsed.error);
    const { weather, lang, crop } = parsed.data;
    const access = resolveAiAccess(req);
    if (access.source === "fixture") {
      return NextResponse.json(getFixture<WeatherInsight>("insight", lang));
    }
    consumeRateLimit(`insights:${access.rateKey}`, 20);
    const insight = await geminiGenerate<Omit<WeatherInsight, "source">>({
      parts: [{ text: buildInsightPrompt(weather, lang, crop) }],
      responseSchema: INSIGHT_SCHEMA,
      validator: weatherInsightDataSchema,
      signal: req.signal,
    });
    return NextResponse.json({ ...insight, source: "live" as const });
  } catch (error) {
    return errorResponse(error);
  }
}
