import { NextRequest, NextResponse } from "next/server";
import { geminiGenerate } from "@/lib/server/gemini";
import { getFixture } from "@/lib/server/fixtures";
import { FARM_SCHEMA } from "@/lib/server/schemas";
import { resolveAiAccess } from "@/lib/server/auth";
import { AppError, errorResponse } from "@/lib/server/errors";
import { buildFarmPrompt } from "@/lib/server/prompts";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import {
  farmAnalysisDataSchema,
  farmFieldsSchema,
  validateImageSignature,
} from "@/lib/server/validation";
import type { FarmAnalysis } from "@/lib/types";

export const runtime = "nodejs";

const MAX_BYTES = 8 * 1024 * 1024; // 8MB upload cap
const MAX_REQUEST_BYTES = MAX_BYTES + 128 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"] as const);

export async function POST(req: NextRequest) {
  try {
    const declaredLength = Number(req.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
      throw new AppError(413, "payload_too_large", "Upload request is too large");
    }
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new AppError(400, "validation_error", "Expected multipart form data");
    }
    const image = form.get("image");
    if (!(image instanceof File)) {
      throw new AppError(400, "validation_error", "An image file is required");
    }
    if (!ALLOWED.has(image.type as "image/jpeg" | "image/png" | "image/webp")) {
      throw new AppError(400, "validation_error", "Use a JPEG, PNG, or WebP image");
    }
    if (image.size > MAX_BYTES) {
      throw new AppError(413, "payload_too_large", "Image is larger than 8 MB");
    }
    const fields = farmFieldsSchema.parse({
      county: form.get("county") || undefined,
      crop: form.get("crop") || undefined,
      lang: form.get("lang") || undefined,
    });
    const bytes = new Uint8Array(await image.arrayBuffer());
    validateImageSignature(image.type, bytes);
    const access = resolveAiAccess(req);
    if (access.source === "fixture") {
      return NextResponse.json(getFixture<FarmAnalysis>("farm", fields.lang));
    }
    consumeRateLimit(`farm:${access.rateKey}`, 5);
    const analysis = await geminiGenerate<Omit<FarmAnalysis, "source">>({
      parts: [
        { inlineData: { mimeType: image.type, data: Buffer.from(bytes).toString("base64") } },
        { text: buildFarmPrompt(fields.lang, fields.county, fields.crop) },
      ],
      responseSchema: FARM_SCHEMA,
      validator: farmAnalysisDataSchema,
      signal: req.signal,
    });
    return NextResponse.json({ ...analysis, source: "live" as const });
  } catch (error) {
    return errorResponse(error);
  }
}
