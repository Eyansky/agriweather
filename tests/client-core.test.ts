import { describe, expect, it, vi } from "vitest";
import { ApiClientError, apiFetch } from "@/lib/client/api";

const useSWRMock = vi.hoisted(() => vi.fn());
vi.mock("swr", () => ({ default: useSWRMock }));

import { useGeocode, useWeather } from "@/lib/client/hooks";

describe("apiFetch", () => {
  it("returns successful JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    await expect(apiFetch<{ ok: boolean }>("/api/test")).resolves.toEqual({
      ok: true,
    });
  });

  it("uses the structured API error contract", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: "validation_error", message: "Bad input" },
            requestId: "request-id",
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const error = await apiFetch("/api/test").catch((caught) => caught);
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      message: "Bad input",
      code: "validation_error",
      status: 400,
      requestId: "request-id",
      name: "ApiClientError",
    });
  });

  it("falls back safely for non-JSON error responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("gateway down", { status: 502 })),
    );
    await expect(apiFetch("/api/test")).rejects.toMatchObject({
      message: "Request failed (502)",
      code: "request_failed",
      status: 502,
      requestId: undefined,
    });
  });
});

describe("SWR hooks", () => {
  it("builds a weather key only with both coordinates", () => {
    useSWRMock.mockReturnValue({ data: undefined });
    useWeather({ units: "metric" });
    expect(useSWRMock).toHaveBeenLastCalledWith(
      null,
      apiFetch,
      expect.objectContaining({ revalidateOnFocus: false }),
    );

    useWeather({ lat: 0, lon: 0, units: "imperial" });
    expect(useSWRMock).toHaveBeenLastCalledWith(
      "/api/weather?lat=0&lon=0&units=imperial&days=7",
      apiFetch,
      expect.objectContaining({ dedupingInterval: 300000 }),
    );
  });

  it("trims and encodes geocode queries", () => {
    useGeocode(" x ", "en");
    expect(useSWRMock).toHaveBeenLastCalledWith(
      null,
      apiFetch,
      expect.objectContaining({ keepPreviousData: true }),
    );

    useGeocode(" New Town ", "sw");
    expect(useSWRMock).toHaveBeenLastCalledWith(
      "/api/geocode?name=New%20Town&lang=sw",
      apiFetch,
      expect.any(Object),
    );
  });
});

