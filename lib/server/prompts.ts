import { getWeatherLabel } from "@/lib/weather-codes";
import { languageName } from "./validation";
import type { Lang, WeatherResponse } from "@/lib/types";

export function buildInsightPrompt(weather: WeatherResponse, lang: Lang, crop?: string): string {
  const current = weather.current;
  const forecastLines = weather.daily
    .slice(0, 7)
    .map(
      (day) =>
        `${day.date}: ${getWeatherLabel(day.weatherCode, lang)}, ${Math.round(day.tempMin)}-${Math.round(
          day.tempMax,
        )}${weather.units.temperature}, precipitation ${day.precipitationSum}${weather.units.precipitation}`,
    )
    .join("\n");

  return `You are an agronomy advisor for smallholder farmers in Kenya.
Give a concise, practical agronomic weather summary for a farmer${crop ? ` growing ${crop}` : ""}.
Respond only in ${languageName(lang)}. Keep the summary to 2-4 sentences and give 2-4 short, actionable recommendations.

Current conditions: ${getWeatherLabel(current.weatherCode, lang)}, ${Math.round(current.temperature)}${
    weather.units.temperature
  }, humidity ${current.humidity}%, wind ${Math.round(current.windSpeed)}${weather.units.windSpeed}.

7-day forecast:
${forecastLines}`;
}

export function buildFarmPrompt(lang: Lang, county?: string, crop?: string): string {
  return `You are an agronomist analysing an aerial or ground photo of a farm or orchard in Kenya${
    county ? ` (${county} county)` : ""
  }${crop ? `, focused on ${crop}` : ""}.
Respond only in ${languageName(lang)}.
Examine the image and return a structured assessment:
- estimated_tree_count: your best estimate of visible trees or plants.
- canopy_health: percentages from 0 to 100 for healthy, stressed, and bare cover that total 100.
- observations: 2-4 concrete things visible in the image.
- recommendations: 2-4 practical, farmer-friendly actions.
- suitable_crops: crops suited to what is visible.
Base everything on the image and do not invent details you cannot see.`;
}
