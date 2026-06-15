"use client";

import useSWR from "swr";
import { apiFetch } from "./api";
import type { GeoResult, Lang, Units, WeatherResponse } from "@/lib/types";

interface UseWeatherArgs {
  lat?: number;
  lon?: number;
  units: Units;
}

export function useWeather({ lat, lon, units }: UseWeatherArgs) {
  const key =
    lat !== undefined && lon !== undefined
      ? `/api/weather?lat=${lat}&lon=${lon}&units=${units}&days=7`
      : null;

  return useSWR<WeatherResponse>(key, apiFetch, {
    revalidateOnFocus: false,
    dedupingInterval: 5 * 60 * 1000,
  });
}

export function useGeocode(name: string, lang: Lang) {
  const trimmed = name.trim();
  const key =
    trimmed.length >= 2
      ? `/api/geocode?name=${encodeURIComponent(trimmed)}&lang=${lang}`
      : null;

  return useSWR<GeoResult[]>(key, apiFetch, {
    revalidateOnFocus: false,
    keepPreviousData: true,
  });
}
