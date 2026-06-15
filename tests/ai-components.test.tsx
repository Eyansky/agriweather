import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/client/api";
import { validWeather } from "./fixtures";

const mocks = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  toastError: vi.fn(),
  dropzoneConfig: null as null | {
    onDrop: (files: File[]) => void;
    onDropRejected: () => void;
  },
  dragActive: false,
}));

vi.mock("@/lib/client/api", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/client/api")>();
  return {
    ...original,
    apiFetch: mocks.apiFetch,
  };
});

vi.mock("sonner", () => ({
  toast: {
    error: mocks.toastError,
  },
}));

vi.mock("react-dropzone", () => ({
  useDropzone: (config: typeof mocks.dropzoneConfig) => {
    mocks.dropzoneConfig = config;
    return {
      getRootProps: () => ({ "data-testid": "dropzone" }),
      getInputProps: (props: Record<string, unknown>) => props,
      isDragActive: mocks.dragActive,
    };
  },
}));

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    <div role="img" aria-label={alt} data-src={src} />
  ),
}));

import { AiSummaryCard } from "@/components/AiSummaryCard";
import { FarmAnalyser } from "@/components/FarmAnalyser";

describe("AiSummaryCard", () => {
  beforeEach(() => {
    mocks.apiFetch.mockResolvedValue({
      summary: "Fixture summary",
      recommendations: ["Plant before rain"],
      risk_level: "moderate",
      source: "fixture",
    });
  });

  it("shows a disabled loading state until weather exists", () => {
    render(<AiSummaryCard lang="en" />);
    expect(screen.getByPlaceholderText("e.g. Maize, Coffee, Tea")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Update advisory" })).toBeDisabled();
    expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("renders fixture advice with the JSON content type", async () => {
    render(<AiSummaryCard weather={validWeather} lang="en" />);
    expect(await screen.findByText("Fixture summary")).toBeInTheDocument();
    expect(screen.getByText("Sample AI data")).toBeInTheDocument();
    expect(screen.getByText("Risk level: moderate")).toBeInTheDocument();
    expect(screen.getByText("Plant before rain")).toBeInTheDocument();
    expect(mocks.apiFetch).toHaveBeenCalledWith(
      "/api/insights",
      expect.objectContaining({
        headers: { "Content-Type": "application/json" },
      }),
    );
  });

  it("updates crop by button and Enter, and renders live advice", async () => {
    const user = userEvent.setup();
    mocks.apiFetch.mockResolvedValue({
      summary: "Live summary",
      recommendations: [],
      risk_level: "high",
      source: "live",
    });
    render(<AiSummaryCard weather={validWeather} lang="sw" />);
    expect(await screen.findByText("Live summary")).toBeInTheDocument();
    expect(screen.getByText("Gemini ya moja kwa moja")).toBeInTheDocument();
    expect(screen.queryByText("Mapendekezo")).not.toBeInTheDocument();

    const input = screen.getByPlaceholderText("k.m. Mahindi, Kahawa, Chai");
    await user.type(input, "  Mahindi  ");
    await user.click(screen.getByRole("button", { name: "Sasisha ushauri" }));
    await waitFor(() => expect(mocks.apiFetch).toHaveBeenCalledTimes(2));
    expect(JSON.parse(mocks.apiFetch.mock.calls[1][1].body)).toMatchObject({
      crop: "Mahindi",
      lang: "sw",
    });

    await user.clear(input);
    await user.type(input, "Coffee{Enter}");
    await waitFor(() => expect(mocks.apiFetch).toHaveBeenCalledTimes(3));
    expect(JSON.parse(mocks.apiFetch.mock.calls[2][1].body).crop).toBe("Coffee");
  });

  it("localizes API failures and retries", async () => {
    const user = userEvent.setup();
    mocks.apiFetch
      .mockRejectedValueOnce(
        new ApiClientError("Limited", "rate_limited", 429),
      )
      .mockResolvedValueOnce({
        summary: "Recovered",
        recommendations: ["Continue"],
        risk_level: "low",
        source: "fixture",
      });
    render(<AiSummaryCard weather={validWeather} lang="sw" />);
    expect(
      await screen.findByText("Kikomo cha AI kimefikiwa. Jaribu tena baadaye."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Jaribu tena" }));
    expect(await screen.findByText("Recovered")).toBeInTheDocument();
    expect(screen.getByText("Kiwango cha hatari: chini")).toBeInTheDocument();
  });

  it("handles unknown failures and ignores abort rejection after unmount", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new Error("network"));
    const { unmount } = render(
      <AiSummaryCard weather={validWeather} lang="en" />,
    );
    expect((await screen.findAllByText("Retry")).length).toBeGreaterThan(0);

    let rejectRequest: (error: unknown) => void = () => undefined;
    mocks.apiFetch.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectRequest = reject;
        }),
    );
    unmount();
    const view = render(<AiSummaryCard weather={validWeather} lang="en" />);
    view.unmount();
    await act(async () => rejectRequest(new DOMException("Aborted", "AbortError")));
  });
});

describe("FarmAnalyser", () => {
  beforeEach(() => {
    mocks.apiFetch.mockResolvedValue({
      estimated_tree_count: 12,
      canopy_health: { healthy_pct: 110, stressed_pct: -5, bare_pct: 0 },
      observations: ["Rows visible"],
      recommendations: ["Inspect irrigation"],
      suitable_crops: ["Coffee", "Banana"],
      source: "fixture",
    });
    mocks.dragActive = false;
  });

  it("starts empty, localizes rejection, and ignores an empty accepted list", () => {
    render(<FarmAnalyser lang="en" />);
    expect(screen.getAllByText(/Upload an aerial/)).toHaveLength(2);
    expect(screen.getByLabelText("Choose a farm image")).toBeInTheDocument();
    act(() => mocks.dropzoneConfig?.onDropRejected());
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Choose a JPEG, PNG, or WebP image up to 8 MB.",
    );
    act(() => mocks.dropzoneConfig?.onDrop([]));
    expect(screen.queryByRole("button", { name: "Analyse image" })).not.toBeInTheDocument();
  });

  it("accepts a file, replaces previews, sends optional fields and renders fixture results", async () => {
    const user = userEvent.setup();
    const first = new File(["one"], "one.png", { type: "image/png" });
    const second = new File(["two"], "two.png", { type: "image/png" });
    const { unmount } = render(<FarmAnalyser lang="en" />);

    act(() => mocks.dropzoneConfig?.onDrop([first]));
    expect(
      screen.getByRole("img", { name: "Selected farm image preview" }),
    ).toBeInTheDocument();
    act(() => mocks.dropzoneConfig?.onDrop([second]));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");

    await user.type(screen.getByPlaceholderText("e.g. Nakuru"), " Nakuru ");
    await user.type(
      screen.getByPlaceholderText("e.g. Maize, Coffee, Tea"),
      " Coffee ",
    );
    await user.click(screen.getByRole("button", { name: "Analyse image" }));

    expect(await screen.findByText("12")).toBeInTheDocument();
    expect(screen.getByText("Sample AI data")).toBeInTheDocument();
    expect(screen.getByText("Rows visible")).toBeInTheDocument();
    expect(screen.getByText("Inspect irrigation")).toBeInTheDocument();
    expect(screen.getByText("Coffee")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Healthy" })).toHaveAttribute(
      "aria-valuenow",
      "100",
    );
    expect(screen.getByRole("progressbar", { name: "Stressed" })).toHaveAttribute(
      "aria-valuenow",
      "0",
    );

    const init = mocks.apiFetch.mock.calls[0][1];
    const body = init.body as FormData;
    expect(body.get("image")).toBe(second);
    expect(body.get("county")).toBe("Nakuru");
    expect(body.get("crop")).toBe("Coffee");
    expect(body.get("lang")).toBe("en");
    expect(init.headers).toBeUndefined();

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });

  it("omits blank optional fields and renders sparse live results", async () => {
    const user = userEvent.setup();
    mocks.apiFetch.mockResolvedValue({
      estimated_tree_count: 0,
      canopy_health: { healthy_pct: 0, stressed_pct: 0, bare_pct: 100 },
      observations: [],
      recommendations: [],
      suitable_crops: [],
      source: "live",
    });
    render(<FarmAnalyser lang="sw" />);
    act(() =>
      mocks.dropzoneConfig?.onDrop([
        new File(["image"], "farm.webp", { type: "image/webp" }),
      ]),
    );
    await user.type(screen.getByPlaceholderText("k.m. Nakuru"), "   ");
    await user.click(screen.getByRole("button", { name: "Changanua picha" }));
    expect(await screen.findByText("Gemini ya moja kwa moja")).toBeInTheDocument();
    const init = mocks.apiFetch.mock.calls[0][1];
    const body = init.body as FormData;
    expect(body.has("county")).toBe(false);
    expect(body.has("crop")).toBe(false);
    expect(body.get("lang")).toBe("sw");
    expect(screen.queryByText("Maoni")).not.toBeInTheDocument();
    expect(screen.queryByText("Mazao yanayofaa")).not.toBeInTheDocument();
  });

  it("shows loading, handles structured and unknown errors, and reflects drag state", async () => {
    const user = userEvent.setup();
    let resolveRequest: (value: unknown) => void = () => undefined;
    mocks.apiFetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );
    mocks.dragActive = true;
    const { rerender } = render(<FarmAnalyser lang="en" />);
    act(() =>
      mocks.dropzoneConfig?.onDrop([
        new File(["image"], "farm.png", { type: "image/png" }),
      ]),
    );
    await user.click(screen.getByRole("button", { name: "Analyse image" }));
    expect(screen.getAllByText("Analysing image…").length).toBeGreaterThan(0);
    expect(screen.getByTestId("dropzone")).toHaveClass("border-primary");
    await act(async () =>
      resolveRequest({
        estimated_tree_count: 1,
        canopy_health: { healthy_pct: 100, stressed_pct: 0, bare_pct: 0 },
        observations: ["Done"],
        recommendations: ["Done"],
        suitable_crops: [],
        source: "fixture",
      }),
    );

    mocks.apiFetch.mockRejectedValueOnce(
      new ApiClientError("Limited", "rate_limited", 429),
    );
    await user.click(screen.getByRole("button", { name: "Analyse image" }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "The live AI quota has been reached. Try again later.",
      ),
    );

    mocks.apiFetch.mockRejectedValueOnce(new Error("unknown"));
    rerender(<FarmAnalyser lang="sw" />);
    await user.click(screen.getByRole("button", { name: "Changanua picha" }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "Chagua picha ya JPEG, PNG au WebP hadi MB 8.",
      ),
    );
  });
});
