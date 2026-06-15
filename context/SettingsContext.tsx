"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { z } from "zod";
import type { Lang, Units } from "@/lib/types";

export interface LocationState {
  lat: number;
  lon: number;
  label: string;
}

interface SettingsValue {
  lang: Lang;
  units: Units;
  location: LocationState | null;
  ready: boolean; // localStorage hydrated
  setLang: (lang: Lang) => void;
  setUnits: (units: Units) => void;
  setLocation: (loc: LocationState) => void;
}

const STORAGE_KEY = "agriweather:settings";
const storedSettingsSchema = z.object({
  lang: z.enum(["en", "sw"]).optional(),
  units: z.enum(["metric", "imperial"]).optional(),
  location: z
    .object({
      lat: z.number().finite().min(-90).max(90),
      lon: z.number().finite().min(-180).max(180),
      label: z.string().min(1),
    })
    .nullable()
    .optional(),
});

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const [units, setUnitsState] = useState<Units>("metric");
  const [location, setLocationState] = useState<LocationState | null>(null);
  const [ready, setReady] = useState(false);

  // Hydrate from localStorage once on mount. localStorage isn't available
  // during SSR, so this must happen in an effect rather than a lazy initializer.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = storedSettingsSchema.safeParse(JSON.parse(raw));
        if (saved.success) {
          if (saved.data.lang) setLangState(saved.data.lang);
          if (saved.data.units) setUnitsState(saved.data.units);
          if (saved.data.location) setLocationState(saved.data.location);
        }
      }
    } catch {
      // ignore corrupt storage
    }
    setReady(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Persist on change (after hydration).
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, units, location }));
    } catch {
      // storage unavailable — non-fatal
    }
  }, [lang, units, location, ready]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === "sw"
        ? "AgriWeather - Taarifa za hali ya hewa kwa wakulima"
        : "AgriWeather - Weather intelligence for Kenyan farmers";
    const description = document.querySelector('meta[name="description"]');
    description?.setAttribute(
      "content",
      lang === "sw"
        ? "Dashibodi ya hali ya hewa, ushauri wa shamba na uchambuzi wa picha kwa wakulima wa Kenya."
        : "Weather forecasts, farm advisories, and image analysis for Kenyan farmers.",
    );
  }, [lang]);

  const setLang = useCallback((l: Lang) => setLangState(l), []);
  const setUnits = useCallback((u: Units) => setUnitsState(u), []);
  const setLocation = useCallback((loc: LocationState) => setLocationState(loc), []);

  return (
    <SettingsContext.Provider
      value={{
        lang,
        units,
        location,
        ready,
        setLang,
        setUnits,
        setLocation,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
  return ctx;
}
