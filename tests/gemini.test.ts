import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const { generateContentMock, getServerEnvMock, GoogleGenAIMock } = vi.hoisted(() => ({
  generateContentMock: vi.fn(),
  getServerEnvMock: vi.fn(),
  GoogleGenAIMock: vi.fn(),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: generateContentMock };

    constructor(options: unknown) {
      GoogleGenAIMock(options);
    }
  },
}));

vi.mock("@/lib/server/env", () => ({
  getServerEnv: getServerEnvMock,
}));

import { geminiGenerate } from "@/lib/server/gemini";
import { AppError } from "@/lib/server/errors";

const validator = z.object({ answer: z.string() });
const options = {
  parts: [{ text: "Question" }],
  responseSchema: { type: "object" },
  validator,
};

async function settle<T>(promise: Promise<T>): Promise<T> {
  const guarded = promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await vi.runAllTimersAsync();
  const result = await guarded;
  if (!result.ok) throw result.error;
  return result.value;
}

describe("geminiGenerate", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
    getServerEnvMock.mockReturnValue({
      GEMINI_API_KEY: "key",
      GEMINI_MODEL: "gemini-test",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("requires an API key", async () => {
    getServerEnvMock.mockReturnValue({ GEMINI_MODEL: "gemini-test" });
    await expect(geminiGenerate(options)).rejects.toMatchObject({
      status: 503,
      code: "ai_not_configured",
    });
  });

  it("parses and validates structured output", async () => {
    generateContentMock.mockResolvedValue({ text: '{"answer":"yes"}' });
    await expect(geminiGenerate<{ answer: string }>(options)).resolves.toEqual({
      answer: "yes",
    });
    expect(GoogleGenAIMock).toHaveBeenCalledWith({ apiKey: "key" });
    expect(generateContentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-test",
        contents: [{ role: "user", parts: options.parts }],
      }),
    );
  });

  it("rejects missing, malformed, and schema-invalid text", async () => {
    generateContentMock.mockResolvedValueOnce({ text: undefined });
    await expect(geminiGenerate(options)).rejects.toMatchObject({
      code: "gemini_parse_error",
    });

    generateContentMock.mockResolvedValueOnce({ text: "{" });
    await expect(geminiGenerate(options)).rejects.toMatchObject({
      code: "gemini_parse_error",
    });

    generateContentMock.mockResolvedValueOnce({ text: '{"answer":1}' });
    await expect(geminiGenerate(options)).rejects.toMatchObject({
      code: "gemini_invalid_response",
    });
  });

  it("retries transient numeric statuses", async () => {
    generateContentMock
      .mockRejectedValueOnce({ status: 429 })
      .mockRejectedValueOnce({ status: 503 })
      .mockResolvedValueOnce({ text: '{"answer":"done"}' });
    await expect(settle(geminiGenerate(options))).resolves.toEqual({ answer: "done" });
    expect(generateContentMock).toHaveBeenCalledTimes(3);
  });

  it("extracts transient status from SDK message strings", async () => {
    generateContentMock
      .mockRejectedValueOnce(new Error('upstream {"code": 500}'))
      .mockResolvedValueOnce({ text: '{"answer":"done"}' });
    await expect(settle(geminiGenerate(options))).resolves.toEqual({ answer: "done" });
  });

  it("normalizes transient and permanent failures", async () => {
    generateContentMock.mockRejectedValue({ status: 503 });
    await expect(settle(geminiGenerate(options))).rejects.toMatchObject({
      status: 503,
      code: "gemini_unavailable",
    });

    generateContentMock.mockRejectedValueOnce({ status: 400 });
    await expect(geminiGenerate(options)).rejects.toMatchObject({
      status: 502,
      code: "gemini_unavailable",
    });

    generateContentMock.mockRejectedValueOnce({ message: "plain failure" });
    await expect(geminiGenerate(options)).rejects.toMatchObject({
      status: 502,
      code: "gemini_unavailable",
    });

    generateContentMock.mockRejectedValueOnce({});
    await expect(geminiGenerate(options)).rejects.toMatchObject({
      status: 502,
      code: "gemini_unavailable",
    });

    generateContentMock.mockRejectedValueOnce("plain failure");
    await expect(geminiGenerate(options)).rejects.toMatchObject({
      status: 502,
      code: "gemini_unavailable",
    });
  });

  it("preserves AppError and abort failures", async () => {
    const appError = new AppError(502, "custom", "Custom");
    generateContentMock.mockRejectedValueOnce(appError);
    await expect(geminiGenerate(options)).rejects.toBe(appError);

    const controller = new AbortController();
    const abort = new DOMException("Aborted", "AbortError");
    controller.abort();
    generateContentMock.mockRejectedValueOnce(abort);
    await expect(
      geminiGenerate({ ...options, signal: controller.signal }),
    ).rejects.toBe(abort);
  });
});
