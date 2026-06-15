"use client";

import { Droplets, Wind, CloudRain } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getWeatherInfo, getWeatherLabel } from "@/lib/weather-codes";
import { t } from "@/lib/i18n";
import type { Lang, WeatherResponse } from "@/lib/types";

interface Props {
  weather?: WeatherResponse;
  locationLabel?: string;
  lang: Lang;
  isLoading: boolean;
}

export function WeatherHero({ weather, locationLabel, lang, isLoading }: Props) {
  if (isLoading || !weather) {
    return (
      <Card>
        <CardContent className="flex items-center gap-6 py-8">
          <Skeleton className="size-20 rounded-full" />
          <div className="space-y-3">
            <Skeleton className="h-10 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
        </CardContent>
      </Card>
    );
  }

  const { current, units } = weather;
  const info = getWeatherInfo(current.weatherCode);

  return (
    <Card className="overflow-hidden">
      <CardContent className="py-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <span className="text-6xl leading-none" aria-hidden>
              {info.icon}
            </span>
            <div>
              <div className="text-5xl font-semibold tracking-tight">
                {Math.round(current.temperature)}
                {units.temperature}
              </div>
              <div className="text-muted-foreground">
                {getWeatherLabel(current.weatherCode, lang)}
                {locationLabel ? ` · ${locationLabel}` : ""}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-3 gap-4 text-sm">
            <Metric icon={<Droplets className="size-4" />} label={t("feelsHumidity", lang)} value={`${current.humidity}%`} />
            <Metric icon={<Wind className="size-4" />} label={t("wind", lang)} value={`${Math.round(current.windSpeed)} ${units.windSpeed}`} />
            <Metric icon={<CloudRain className="size-4" />} label={t("precip", lang)} value={`${current.precipitation} ${units.precipitation}`} />
          </dl>
        </div>
      </CardContent>
    </Card>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-md bg-muted/50 px-3 py-2">
      <dt className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
        <span aria-hidden="true">{icon}</span>
        {label}
      </dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
