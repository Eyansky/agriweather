"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { useSettings } from "@/context/SettingsContext";
import { useWeather } from "@/lib/client/hooks";
import { localizedError, t } from "@/lib/i18n";
import { ApiClientError } from "@/lib/client/api";
import { LocationBar } from "@/components/LocationBar";
import { LanguageToggle } from "@/components/LanguageToggle";
import { UnitsToggle } from "@/components/UnitsToggle";
import { WeatherHero } from "@/components/WeatherHero";
import { AiSummaryCard } from "@/components/AiSummaryCard";
import { ForecastGrid } from "@/components/ForecastGrid";
import { HourlyChart } from "@/components/HourlyChart";
import { FarmAnalyser } from "@/components/FarmAnalyser";
import { SourcesFooter } from "@/components/SourcesFooter";

export default function Home() {
  const { lang, units, location } = useSettings();
  const { data: weather, error, isLoading } = useWeather({
    lat: location?.lat,
    lon: location?.lon,
    units,
  });

  useEffect(() => {
    if (!error) return;
    toast.error(
      error instanceof ApiClientError
        ? localizedError(error.code, error.message, lang)
        : t("weatherLoadFailed", lang),
    );
  }, [error, lang]);

  // Until a location resolves, weather is still loading.
  const loading = isLoading || !location;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">🌾 {t("appTitle", lang)}</h1>
          <p className="text-sm text-muted-foreground">{t("tagline", lang)}</p>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <UnitsToggle />
        </div>
      </header>

      <div className="mb-6">
        <LocationBar />
      </div>

      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <WeatherHero weather={weather} locationLabel={location?.label} lang={lang} isLoading={loading} />
          <AiSummaryCard weather={weather} lang={lang} />
        </div>

        <ForecastGrid weather={weather} lang={lang} isLoading={loading} />
        <HourlyChart weather={weather} lang={lang} isLoading={loading} />
        <FarmAnalyser lang={lang} />
      </div>

      <SourcesFooter lang={lang} />
    </main>
  );
}
