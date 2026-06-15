import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/client/api";
import { validWeather } from "./fixtures";

const mocks = vi.hoisted(() => ({
  useSettings: vi.fn(),
  useWeather: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/context/SettingsContext", () => ({
  useSettings: mocks.useSettings,
  SettingsProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="settings-provider">{children}</div>
  ),
}));
vi.mock("@/lib/client/hooks", () => ({
  useWeather: mocks.useWeather,
}));
vi.mock("sonner", () => ({
  toast: { error: mocks.toastError },
}));
vi.mock("@/components/ui/sonner", () => ({
  Toaster: () => <div data-testid="toaster" />,
}));

vi.mock("@/components/LocationBar", () => ({
  LocationBar: () => <div data-testid="LocationBar">LocationBar</div>,
}));
vi.mock("@/components/LanguageToggle", () => ({
  LanguageToggle: () => <div data-testid="LanguageToggle">LanguageToggle</div>,
}));
vi.mock("@/components/UnitsToggle", () => ({
  UnitsToggle: () => <div data-testid="UnitsToggle">UnitsToggle</div>,
}));

vi.mock("@/components/WeatherHero", () => ({
  WeatherHero: (props: { isLoading: boolean; locationLabel?: string }) => (
    <div data-testid="WeatherHero">
      {String(props.isLoading)}:{props.locationLabel ?? "none"}
    </div>
  ),
}));
vi.mock("@/components/AiSummaryCard", () => ({
  AiSummaryCard: (props: { weather?: unknown; lang: string }) => (
    <div data-testid="AiSummaryCard">
      {props.weather ? "weather" : "none"}:{props.lang}
    </div>
  ),
}));
vi.mock("@/components/ForecastGrid", () => ({
  ForecastGrid: (props: { isLoading: boolean }) => (
    <div data-testid="ForecastGrid">{String(props.isLoading)}</div>
  ),
}));
vi.mock("@/components/HourlyChart", () => ({
  HourlyChart: (props: { isLoading: boolean }) => (
    <div data-testid="HourlyChart">{String(props.isLoading)}</div>
  ),
}));
vi.mock("@/components/FarmAnalyser", () => ({
  FarmAnalyser: ({ lang }: { lang: string }) => (
    <div data-testid="FarmAnalyser">{lang}</div>
  ),
}));
vi.mock("@/components/SourcesFooter", () => ({
  SourcesFooter: ({ lang }: { lang: string }) => (
    <div data-testid="SourcesFooter">{lang}</div>
  ),
}));

import Home from "@/app/page";
import RootLayout, { metadata } from "@/app/layout";

describe("application shell", () => {
  beforeEach(() => {
    mocks.useSettings.mockReturnValue({
      lang: "en",
      units: "metric",
      location: null,
    });
    mocks.useWeather.mockReturnValue({
      data: undefined,
      error: undefined,
      isLoading: false,
    });
  });

  it("exports descriptive metadata and composes the root layout", () => {
    expect(metadata.title).toContain("AgriWeather");
    expect(metadata.description).toContain("Agricultural weather dashboard");
    const element = RootLayout({ children: <div>Child</div> });
    expect(element.type).toBe("html");
    expect(element.props.lang).toBe("en");
    expect(element.props.className).toContain("antialiased");
    expect(element.props.children.type).toBe("body");
  });

  it("renders a loading dashboard until a location resolves", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: /AgriWeather/ })).toBeInTheDocument();
    expect(screen.getByTestId("WeatherHero")).toHaveTextContent("true:none");
    expect(screen.getByTestId("ForecastGrid")).toHaveTextContent("true");
    expect(screen.getByTestId("HourlyChart")).toHaveTextContent("true");
    expect(screen.getByTestId("AiSummaryCard")).toHaveTextContent("none:en");
  });

  it("passes resolved weather and localization through the dashboard", () => {
    mocks.useSettings.mockReturnValue({
      lang: "sw",
      units: "imperial",
      location: { lat: 1, lon: 2, label: "Nairobi" },
    });
    mocks.useWeather.mockReturnValue({
      data: validWeather,
      error: undefined,
      isLoading: false,
    });
    render(<Home />);
    expect(screen.getByText("Taarifa za hali ya hewa kwa wakulima wa Kenya")).toBeInTheDocument();
    expect(screen.getByTestId("WeatherHero")).toHaveTextContent("false:Nairobi");
    expect(screen.getByTestId("AiSummaryCard")).toHaveTextContent("weather:sw");
    expect(screen.getByTestId("FarmAnalyser")).toHaveTextContent("sw");
    expect(mocks.useWeather).toHaveBeenCalledWith({
      lat: 1,
      lon: 2,
      units: "imperial",
    });
  });

  it("localizes structured weather errors and handles unknown failures", async () => {
    mocks.useSettings.mockReturnValue({
      lang: "sw",
      units: "metric",
      location: { lat: 1, lon: 2, label: "Nairobi" },
    });
    mocks.useWeather.mockReturnValue({
      error: new ApiClientError("Unavailable", "upstream_unavailable", 503),
      isLoading: false,
    });
    const { unmount } = render(<Home />);
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "Huduma ya hali ya hewa haipatikani kwa muda.",
      ),
    );
    unmount();

    mocks.useSettings.mockReturnValue({
      lang: "en",
      units: "metric",
      location: { lat: 1, lon: 2, label: "Nairobi" },
    });
    mocks.useWeather.mockReturnValue({
      error: "bad",
      isLoading: true,
    });
    render(<Home />);
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "Could not load weather data.",
      ),
    );
  });
});
