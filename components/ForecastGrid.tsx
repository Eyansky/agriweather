"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getWeatherInfo, getWeatherLabel } from "@/lib/weather-codes";
import { t } from "@/lib/i18n";
import type { Lang, WeatherResponse } from "@/lib/types";

interface Props {
  weather?: WeatherResponse;
  lang: Lang;
  isLoading: boolean;
}

function dayName(date: string, lang: Lang): string {
  const d = new Date(`${date}T00:00:00`);
  return d.toLocaleDateString(lang === "sw" ? "sw-KE" : "en-KE", { weekday: "short" });
}

export function ForecastGrid({ weather, lang, isLoading }: Props) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("forecast7", lang)}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {isLoading || !weather
            ? Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-lg" />)
            : weather.daily.map((d) => {
                const info = getWeatherInfo(d.weatherCode);
                return (
                  <div
                    key={d.date}
                    className="flex flex-col items-center gap-1 rounded-lg border border-border p-3 text-center"
                  >
                    <span className="text-sm font-medium">{dayName(d.date, lang)}</span>
                    <span className="text-3xl" aria-label={getWeatherLabel(d.weatherCode, lang)}>
                      {info.icon}
                    </span>
                    <span className="text-sm">
                      <span className="font-semibold">{Math.round(d.tempMax)}°</span>{" "}
                      <span className="text-muted-foreground">{Math.round(d.tempMin)}°</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {d.precipitationSum}
                      {weather.units.precipitation}
                    </span>
                  </div>
                );
              })}
        </div>
      </CardContent>
    </Card>
  );
}
