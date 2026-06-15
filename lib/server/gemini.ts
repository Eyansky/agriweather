import { GoogleGenAI } from "@google/genai";
import type { ZodType } from "zod";
import { AppError } from "./errors";
import { getServerEnv } from "./env";

export type Part =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export interface GeminiOptions {
  parts: Part[];
  responseSchema: object;
  validator: ZodType;
  signal?: AbortSignal;
}

const RETRY_STATUS = new Set([429, 500, 503]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function statusOf(e: unknown): number | undefined {
  if (typeof e === "object" && e !== null) {
    const obj = e as { status?: unknown };
    if (typeof obj.status === "number") return obj.status;
    // The SDK sometimes stuffs the upstream JSON into the message string.
    const msg = (e as { message?: string }).message ?? "";
    const m = msg.match(/"code"\s*:\s*(\d{3})/);
    if (m) return Number(m[1]);
  }
  return undefined;
}

export async function geminiGenerate<T>(opts: GeminiOptions): Promise<T> {
  const env = getServerEnv();
  if (!env.GEMINI_API_KEY) {
    throw new AppError(503, "ai_not_configured", "Live AI is not configured");
  }
  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

  for (let attempt = 0; ; attempt++) {
    try {
      const res = await ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: [{ role: "user", parts: opts.parts }],
        config: {
          abortSignal: opts.signal,
          responseMimeType: "application/json",
          responseSchema: opts.responseSchema,
        },
      });

      const text = res.text ?? "";
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new AppError(502, "gemini_parse_error", "Gemini returned malformed JSON");
      }
      const validated = opts.validator.safeParse(parsed);
      if (!validated.success) {
        throw new AppError(
          502,
          "gemini_invalid_response",
          "Gemini returned an invalid structured response",
          validated.error.flatten(),
        );
      }
      return validated.data as T;
    } catch (e) {
      if (opts.signal?.aborted) throw e;
      const status = statusOf(e);
      if (status && RETRY_STATUS.has(status) && attempt < 2) {
        await sleep(400 * 2 ** attempt + Math.random() * 150);
        continue;
      }
      if (e instanceof AppError) throw e;
      throw new AppError(
        status && RETRY_STATUS.has(status) ? 503 : 502,
        "gemini_unavailable",
        "Gemini is temporarily unavailable",
      );
    }
  }
}
