import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { openMeteoFetch } from "@/lib/server/open-meteo";

const schema = z.object({ value: z.number() });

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

describe("openMeteoFetch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("builds URLs, drops empty parameters, and returns validated JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ value: 7 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      openMeteoFetch(
        "https://example.test/v1",
        "forecast",
        { lat: 1, name: "Nairobi", blank: "", missing: undefined },
        schema,
      ),
    ).resolves.toEqual({ value: 7 });

    const url = fetchMock.mock.calls[0][0] as URL;
    expect(url.toString()).toBe(
      "https://example.test/v1/forecast?lat=1&name=Nairobi",
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
  });

  it("accepts a base URL with a trailing slash", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response('{"value":1}', { status: 200 })),
    );
    await expect(
      openMeteoFetch("https://example.test/v1/", "search", {}, schema),
    ).resolves.toEqual({ value: 1 });
  });

  it("rejects invalid JSON and invalid shapes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{", { status: 200 })),
    );
    await expect(
      openMeteoFetch("https://example.test", "forecast", {}, schema),
    ).rejects.toMatchObject({ status: 502, code: "upstream_invalid_json" });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response('{"value":"bad"}', { status: 200 })),
    );
    await expect(
      openMeteoFetch("https://example.test", "forecast", {}, schema),
    ).rejects.toMatchObject({ status: 502, code: "upstream_invalid_response" });
  });

  it("does not retry permanent upstream errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("no", { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      openMeteoFetch("https://example.test", "forecast", {}, schema),
    ).rejects.toMatchObject({ status: 502, code: "upstream_error" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries transient statuses and eventually succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(new Response('{"value":9}', { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      settle(openMeteoFetch("https://example.test", "forecast", {}, schema)),
    ).resolves.toEqual({ value: 9 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("returns unavailable after transient status exhaustion", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      settle(openMeteoFetch("https://example.test", "forecast", {}, schema)),
    ).rejects.toMatchObject({ status: 503, code: "upstream_unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("retries network failures and reports exhaustion", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      settle(openMeteoFetch("https://example.test", "forecast", {}, schema)),
    ).rejects.toMatchObject({ status: 503, code: "network_error" });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("propagates aborts immediately", async () => {
    const abort = new DOMException("Aborted", "AbortError");
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abort));
    await expect(
      openMeteoFetch(
        "https://example.test",
        "forecast",
        {},
        schema,
        controller.signal,
      ),
    ).rejects.toBe(abort);
  });
});
