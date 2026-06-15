"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n";
import type { Lang, WeatherResponse } from "@/lib/types";

interface Props {
  weather?: WeatherResponse;
  lang: Lang;
  isLoading: boolean;
}

export function HourlyChart({ weather, lang, isLoading }: Props) {
  if (isLoading || !weather) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("hourly", lang)}</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-64 w-full" />
        </CardContent>
      </Card>
    );
  }

  const data = weather.hourly.map((h) => ({
    hour: new Date(h.time).toLocaleTimeString(lang === "sw" ? "sw-KE" : "en-KE", {
      hour: "2-digit",
    }),
    temp: Math.round(h.temperature),
    precip: h.precipitation,
  }));

  const tempUnit = weather.units.temperature;
  const precipUnit = weather.units.precipitation;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("hourly", lang)}</CardTitle>
      </CardHeader>
      <CardContent>
        <div aria-hidden="true">
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart
              accessibilityLayer={false}
              data={data}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
            <defs>
              <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.6} />
                <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.05} />
              </linearGradient>
              <linearGradient id="precipFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.5} />
                <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="hour" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={24} />
            <YAxis yAxisId="temp" tick={{ fontSize: 11 }} width={36} />
            <YAxis yAxisId="precip" orientation="right" tick={{ fontSize: 11 }} width={36} hide />
            <Tooltip
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                fontSize: 12,
              }}
              formatter={(value, name) =>
                name === "temp"
                  ? [`${value}${tempUnit}`, t("temperature", lang)]
                  : [`${value}${precipUnit}`, t("precip", lang)]
              }
            />
            <Area
              yAxisId="temp"
              type="monotone"
              dataKey="temp"
              stroke="var(--chart-1)"
              fill="url(#tempFill)"
              strokeWidth={2}
            />
            <Area
              yAxisId="precip"
              type="monotone"
              dataKey="precip"
              stroke="var(--chart-2)"
              fill="url(#precipFill)"
              strokeWidth={2}
            />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <table className="sr-only">
          <caption>{t("chartTableCaption", lang)}</caption>
          <thead>
            <tr>
              <th>{t("hour", lang)}</th>
              <th>{t("temperature", lang)}</th>
              <th>{t("precip", lang)}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((point, index) => (
              <tr key={`${point.hour}-${index}`}>
                <td>{point.hour}</td>
                <td>
                  {point.temp}
                  {tempUnit}
                </td>
                <td>
                  {point.precip}
                  {precipUnit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
