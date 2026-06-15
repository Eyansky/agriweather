import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { validWeather } from "./fixtures";

const { useSettingsMock, toastSuccess, toastInfo } = vi.hoisted(() => ({
  useSettingsMock: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock("@/context/SettingsContext", () => ({
  useSettings: useSettingsMock,
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    info: toastInfo,
  },
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="responsive">{children}</div>
  ),
  AreaChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="area-chart">{children}</div>
  ),
  Area: () => <div data-testid="area" />,
  CartesianGrid: () => <div data-testid="grid" />,
  XAxis: () => <div data-testid="x-axis" />,
  YAxis: () => <div data-testid="y-axis" />,
  Tooltip: ({
    formatter,
  }: {
    formatter: (value: number, name: string) => [string, string];
  }) => (
    <div data-testid="tooltip">
      {formatter(20, "temp").join(":")}
      {formatter(2, "precip").join(":")}
    </div>
  ),
}));

import { LanguageToggle } from "@/components/LanguageToggle";
import { UnitsToggle } from "@/components/UnitsToggle";
import { WeatherHero } from "@/components/WeatherHero";
import { ForecastGrid } from "@/components/ForecastGrid";
import { HourlyChart } from "@/components/HourlyChart";
import { SourcesFooter } from "@/components/SourcesFooter";

describe("settings controls", () => {
  const setLang = vi.fn();
  const setUnits = vi.fn();

  beforeEach(() => {
    useSettingsMock.mockReturnValue({
      lang: "en",
      units: "metric",
      setLang,
      setUnits,
    });
  });

  it("changes language and units", async () => {
    const user = userEvent.setup();
    render(
      <>
        <LanguageToggle />
        <UnitsToggle />
      </>,
    );
    expect(screen.getByRole("group", { name: "Language" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Units" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "SW" }));
    await user.click(screen.getByRole("button", { name: "°F" }));
    expect(setLang).toHaveBeenCalledWith("sw");
    expect(setUnits).toHaveBeenCalledWith("imperial");
  });
});

describe("weather presentation", () => {
  it("renders loading states when data is absent", () => {
    const { rerender } = render(
      <WeatherHero lang="en" isLoading locationLabel="Nairobi" />,
    );
    expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3);

    rerender(<ForecastGrid lang="en" isLoading />);
    expect(screen.getByRole("heading", { name: "7-Day Forecast" })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(7);

    rerender(<HourlyChart lang="en" isLoading />);
    expect(screen.getByRole("heading", { name: "Next 24 Hours" })).toBeInTheDocument();
    expect(document.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
  });

  it("renders current weather with optional location and unknown conditions", () => {
    const unknown = {
      ...validWeather,
      current: { ...validWeather.current, weatherCode: 999 },
    };
    const { rerender } = render(
      <WeatherHero
        weather={unknown}
        locationLabel="Nairobi"
        lang="en"
        isLoading={false}
      />,
    );
    expect(screen.getByText(/Unknown · Nairobi/)).toBeInTheDocument();
    expect(screen.getByText("24°C")).toBeInTheDocument();
    expect(screen.getByText("61%")).toBeInTheDocument();

    rerender(
      <WeatherHero weather={validWeather} lang="sw" isLoading={false} />,
    );
    expect(screen.getByText("Mawingu kiasi")).toBeInTheDocument();
    expect(screen.getByText("Unyevu")).toBeInTheDocument();
  });

  it("renders localized daily forecasts", () => {
    const { rerender } = render(
      <ForecastGrid weather={validWeather} lang="en" isLoading={false} />,
    );
    expect(screen.getByLabelText("Partly cloudy")).toBeInTheDocument();
    expect(screen.getByText("1.2mm")).toBeInTheDocument();

    rerender(
      <ForecastGrid weather={validWeather} lang="sw" isLoading={false} />,
    );
    expect(screen.getByRole("heading", { name: "Utabiri wa Siku 7" })).toBeInTheDocument();
    expect(screen.getByLabelText("Mawingu kiasi")).toBeInTheDocument();
  });

  it("renders a visual chart and an accessible localized data table", () => {
    const { rerender } = render(
      <HourlyChart weather={validWeather} lang="en" isLoading={false} />,
    );
    expect(screen.getByTestId("area-chart")).toBeInTheDocument();
    expect(screen.getByTestId("tooltip")).toHaveTextContent("20°C:Temperature");
    expect(screen.getByTestId("tooltip")).toHaveTextContent("2mm:Precipitation");
    expect(screen.getByText("Hourly weather data")).toBeInTheDocument();

    rerender(
      <HourlyChart weather={validWeather} lang="sw" isLoading={false} />,
    );
    expect(screen.getByText("Data ya hali ya hewa kwa saa")).toBeInTheDocument();
  });

  it("localizes source attribution", () => {
    const { rerender } = render(<SourcesFooter lang="en" />);
    expect(screen.getByText(/Weather data by/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open-Meteo.com" })).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
    rerender(<SourcesFooter lang="sw" />);
    expect(screen.getByText(/Data ya hali ya hewa kutoka/)).toBeInTheDocument();
  });
});
