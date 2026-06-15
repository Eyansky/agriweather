import type { ZodType } from "zod";
import { AppError } from "./errors";

const RETRY = new Set([429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function openMeteoFetch<T>(
  baseUrl: string,
  path: string,
  params: Record<string, string | number | undefined>,
  schema: ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  const url = new URL(path, baseUrl.endsWith("/") ? baseUrl : baseUrl + "/");
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  }

  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal, cache: "no-store" });
      if (res.ok) {
        let raw: unknown;
        try {
          raw = await res.json();
        } catch {
          throw new AppError(502, "upstream_invalid_json", "The weather service returned invalid JSON");
        }
        const parsed = schema.safeParse(raw);
        if (!parsed.success) {
          throw new AppError(
            502,
            "upstream_invalid_response",
            "The weather service returned invalid data",
            parsed.error.flatten(),
          );
        }
        return parsed.data;
      }
      if (!RETRY.has(res.status)) {
        throw new AppError(502, "upstream_error", "The weather service rejected the request");
      }
      if (attempt === 3) {
        throw new AppError(503, "upstream_unavailable", "The weather service is temporarily unavailable");
      }
    } catch (e) {
      if (signal?.aborted || (e instanceof Error && e.name === "AbortError")) throw e;
      if (e instanceof AppError && e.status !== 503) throw e;
      if (attempt === 3) {
        if (e instanceof AppError) throw e;
        throw new AppError(503, "network_error", "The weather service could not be reached");
      }
    }
    await sleep(300 * 2 ** attempt + Math.random() * 100);
  }
}
