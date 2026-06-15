import { AppError } from "./errors";

interface WindowState {
  count: number;
  resetAt: number;
}

const windows = new Map<string, WindowState>();

export interface RateLimitResult {
  remaining: number;
  retryAfter: number;
}

export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs = 60 * 60 * 1000,
  now = Date.now(),
): RateLimitResult {
  const existing = windows.get(key);
  const state = !existing || existing.resetAt <= now ? { count: 0, resetAt: now + windowMs } : existing;
  if (state.count >= limit) {
    throw new AppError(
      429,
      "rate_limited",
      "The live AI quota has been reached",
      { retryAfter: Math.max(1, Math.ceil((state.resetAt - now) / 1000)) },
    );
  }
  state.count += 1;
  windows.set(key, state);
  return {
    remaining: limit - state.count,
    retryAfter: Math.max(1, Math.ceil((state.resetAt - now) / 1000)),
  };
}

export function resetRateLimits(): void {
  windows.clear();
}
