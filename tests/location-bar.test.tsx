import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useSettings: vi.fn(),
  useGeocode: vi.fn(),
  apiFetch: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock("@/context/SettingsContext", () => ({
  useSettings: mocks.useSettings,
}));
vi.mock("@/lib/client/hooks", () => ({
  useGeocode: mocks.useGeocode,
}));
vi.mock("@/lib/client/api", () => ({
  apiFetch: mocks.apiFetch,
}));
vi.mock("sonner", () => ({
  toast: { info: mocks.toastInfo },
}));

import { LocationBar } from "@/components/LocationBar";

const setLocation = vi.fn();
const nairobi = {
  id: 1,
  name: "Nairobi",
  latitude: -1.286,
  longitude: 36.817,
  country: "Kenya",
  countryCode: "KE",
  admin1: "Nairobi County",
};
const nakuru = {
  id: 2,
  name: "Nakuru",
  latitude: -0.3,
  longitude: 36.1,
  country: "Kenya",
};

function geolocation(
  implementation: (
    success: PositionCallback,
    error: PositionErrorCallback | null,
  ) => void,
) {
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: vi.fn(implementation),
    },
  });
}

describe("LocationBar", () => {
  beforeEach(() => {
    mocks.useSettings.mockReturnValue({
      lang: "en",
      location: null,
      setLocation,
      ready: true,
    });
    mocks.useGeocode.mockReturnValue({
      data: [],
      isLoading: false,
    });
    mocks.apiFetch.mockResolvedValue({
      latitude: -1,
      longitude: 36,
      city: "Nairobi",
      country_name: "Kenya",
    });
  });

  it("uses precise browser geolocation first", async () => {
    geolocation((success) =>
      success({
        coords: { latitude: 1.25, longitude: 2.5 },
      } as GeolocationPosition),
    );
    render(<LocationBar />);
    await waitFor(() =>
      expect(setLocation).toHaveBeenCalledWith({
        lat: 1.25,
        lon: 2.5,
        label: "My location",
      }),
    );
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("waits for hydration and does not relocate an existing selection", async () => {
    const getCurrentPosition = vi.fn();
    geolocation(getCurrentPosition);
    const { rerender } = render(<LocationBar />);
    await waitFor(() => expect(getCurrentPosition).toHaveBeenCalledTimes(1));

    getCurrentPosition.mockClear();
    mocks.useSettings.mockReturnValue({
      lang: "en",
      location: { lat: 1, lon: 2, label: "Saved" },
      setLocation,
      ready: true,
    });
    rerender(<LocationBar />);
    expect(screen.getByText("Saved")).toBeInTheDocument();
    expect(getCurrentPosition).not.toHaveBeenCalled();

    mocks.useSettings.mockReturnValue({
      lang: "en",
      location: null,
      setLocation,
      ready: false,
    });
    rerender(<LocationBar />);
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it("requests consent after denial or unavailable geolocation", async () => {
    geolocation((_success, error) => error?.({} as GeolocationPositionError));
    const { rerender } = render(<LocationBar />);
    expect(await screen.findByText("Use approximate location?")).toBeInTheDocument();
    expect(mocks.apiFetch).not.toHaveBeenCalled();

    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: undefined,
    });
    rerender(<LocationBar />);
    await userEvent.click(screen.getByRole("button", { name: "Use my location" }));
    expect(screen.getByText("Use approximate location?")).toBeInTheDocument();
  });

  it("uses IP location only after consent", async () => {
    geolocation((_success, error) => error?.({} as GeolocationPositionError));
    render(<LocationBar />);
    await screen.findByText("Use approximate location?");
    await userEvent.click(screen.getByRole("button", { name: "Allow IP lookup" }));
    await waitFor(() =>
      expect(setLocation).toHaveBeenCalledWith({
        lat: -1,
        lon: 36,
        label: "Nairobi, Kenya",
      }),
    );
  });

  it("uses a generic IP label and falls back to Nairobi on invalid or failed lookup", async () => {
    geolocation((_success, error) => error?.({} as GeolocationPositionError));
    mocks.apiFetch.mockResolvedValueOnce({
      latitude: 1,
      longitude: 2,
    });
    const { unmount } = render(<LocationBar />);
    await screen.findByText("Use approximate location?");
    await userEvent.click(screen.getByRole("button", { name: "Allow IP lookup" }));
    await waitFor(() =>
      expect(setLocation).toHaveBeenCalledWith({
        lat: 1,
        lon: 2,
        label: "Approximate location",
      }),
    );
    unmount();

    setLocation.mockClear();
    mocks.apiFetch.mockResolvedValueOnce({
      latitude: Number.NaN,
      longitude: 2,
    });
    render(<LocationBar />);
    await screen.findByText("Use approximate location?");
    await userEvent.click(screen.getByRole("button", { name: "Allow IP lookup" }));
    await waitFor(() =>
      expect(setLocation).toHaveBeenCalledWith(
        expect.objectContaining({ label: "Nairobi, Kenya" }),
      ),
    );
    expect(mocks.toastInfo).toHaveBeenCalledWith("Using default location: Nairobi");
  });

  it("allows declining IP lookup without a notification", async () => {
    geolocation((_success, error) => error?.({} as GeolocationPositionError));
    render(<LocationBar />);
    await screen.findByText("Use approximate location?");
    await userEvent.click(screen.getByRole("button", { name: "Use Nairobi" }));
    expect(setLocation).toHaveBeenCalledWith(
      expect.objectContaining({ label: "Nairobi, Kenya" }),
    );
    expect(mocks.toastInfo).toHaveBeenCalledTimes(1);
  });

  it("supports search loading, no-result, keyboard selection, escape, hover, and click", async () => {
    geolocation(() => {});
    let state = { data: [nairobi, nakuru], isLoading: false };
    mocks.useGeocode.mockImplementation(() => state);
    const { rerender } = render(<LocationBar />);
    const input = screen.getByRole("combobox");

    fireEvent.change(input, { target: { value: "na" } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 370));
    });
    rerender(<LocationBar />);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.focus(input);

    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(screen.getByRole("option", { name: /Nairobi/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: /Nairobi/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: /Nakuru/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: /Nakuru/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(setLocation).toHaveBeenCalledWith({
      lat: nairobi.latitude,
      lon: nairobi.longitude,
      label: "Nairobi, Nairobi County, Kenya",
    });

    fireEvent.change(input, { target: { value: "na" } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 370));
    });
    rerender(<LocationBar />);
    fireEvent.mouseEnter(screen.getByRole("option", { name: /Nakuru/ }));
    await userEvent.click(screen.getByRole("option", { name: /Nakuru/ }));
    expect(setLocation).toHaveBeenCalledWith(
      expect.objectContaining({ label: "Nakuru, Kenya" }),
    );

    fireEvent.change(input, { target: { value: "na" } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 370));
    });
    rerender(<LocationBar />);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    state = { data: [], isLoading: true };
    fireEvent.change(input, { target: { value: "ki" } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 370));
    });
    rerender(<LocationBar />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();

    state = { data: [], isLoading: false };
    rerender(<LocationBar />);
    expect(screen.getByText("No matching locations.")).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
