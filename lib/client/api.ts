import type { ApiErrorResponse } from "@/lib/types";

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorResponse | null;
    throw new ApiClientError(
      body?.error.message || `Request failed (${res.status})`,
      body?.error.code || "request_failed",
      res.status,
      body?.requestId,
    );
  }
  return res.json() as Promise<T>;
}
