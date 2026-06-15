import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { ApiErrorResponse } from "@/lib/types";

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    return new AppError(400, "validation_error", "The request contains invalid data", error.flatten());
  }
  if (error instanceof Error && error.name === "AbortError") {
    return new AppError(499, "request_aborted", "The request was cancelled");
  }
  return new AppError(500, "internal_error", "An unexpected error occurred");
}

export function errorResponse(
  error: unknown,
  requestId: string = randomUUID(),
): NextResponse<ApiErrorResponse> {
  const normalized = normalizeError(error);
  const retryAfter =
    normalized.status === 429 &&
    typeof normalized.details === "object" &&
    normalized.details !== null &&
    "retryAfter" in normalized.details &&
    typeof normalized.details.retryAfter === "number"
      ? String(normalized.details.retryAfter)
      : undefined;
  return NextResponse.json(
    {
      error: {
        code: normalized.code,
        message: normalized.message,
        ...(normalized.details === undefined ? {} : { details: normalized.details }),
      },
      requestId,
    },
    {
      status: normalized.status,
      headers: {
        "X-Request-Id": requestId,
        ...(retryAfter ? { "Retry-After": retryAfter } : {}),
      },
    },
  );
}

export function validationError(message: string, details?: unknown): AppError {
  return new AppError(400, "validation_error", message, details);
}
