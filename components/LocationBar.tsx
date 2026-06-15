"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { LocateFixed, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/context/SettingsContext";
import { useGeocode } from "@/lib/client/hooks";
import { apiFetch } from "@/lib/client/api";
import { t } from "@/lib/i18n";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { GeoResult } from "@/lib/types";

const DEFAULT_LAT = Number(process.env.NEXT_PUBLIC_DEFAULT_LAT ?? -1.286389);
const DEFAULT_LON = Number(process.env.NEXT_PUBLIC_DEFAULT_LON ?? 36.817223);

function formatResult(result: GeoResult): string {
  return [result.name, result.admin1, result.country].filter(Boolean).join(", ");
}

export function LocationBar() {
  const { lang, location, setLocation, ready } = useSettings();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [showIpConsent, setShowIpConsent] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const { data: results = [], isLoading } = useGeocode(debounced, lang);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query), 350);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const applyNairobiFallback = useCallback(
    () => {
      setLocation({ lat: DEFAULT_LAT, lon: DEFAULT_LON, label: "Nairobi, Kenya" });
      setLocating(false);
      setShowIpConsent(false);
      toast.info(t("defaultLocation", lang));
    },
    [lang, setLocation],
  );

  const detectLocation = useCallback(() => {
    setLocating(true);
    setShowIpConsent(false);
    if (!navigator.geolocation) {
      setLocating(false);
      setShowIpConsent(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          label: t("myLocation", lang),
        });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setShowIpConsent(true);
      },
      { timeout: 8000 },
    );
  }, [lang, setLocation]);

  useEffect(() => {
    if (!ready || location) return;

    const timer = window.setTimeout(detectLocation, 0);
    return () => window.clearTimeout(timer);
  }, [detectLocation, location, ready]);

  async function applyApproximateLocation() {
    setLocating(true);
    setShowIpConsent(false);
    try {
      const data = await apiFetch<{
        latitude: number;
        longitude: number;
        city?: string;
        country_name?: string;
      }>("https://ipapi.co/json/");
      if (!Number.isFinite(data.latitude) || !Number.isFinite(data.longitude)) {
        throw new Error("Invalid IP location response");
      }
      setLocation({
        lat: data.latitude,
        lon: data.longitude,
        label:
          [data.city, data.country_name].filter(Boolean).join(", ") ||
          t("approximateLocation", lang),
      });
      setLocating(false);
    } catch {
      applyNairobiFallback();
    }
  }

  function choose(result: GeoResult) {
    setLocation({
      lat: result.latitude,
      lon: result.longitude,
      label: formatResult(result),
    });
    setQuery("");
    setDebounced("");
    setOpen(false);
    setActiveIndex(-1);
  }

  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (!results.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) =>
        Math.min(index < 0 ? 0 : index + 1, results.length - 1),
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => (index < 0 ? 0 : Math.max(index - 1, 0)));
    } else if (event.key === "Enter" && open && activeIndex >= 0) {
      event.preventDefault();
      choose(results[activeIndex]);
    }
  }

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            role="combobox"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onKeyDown={onSearchKeyDown}
            onFocus={() => query && setOpen(true)}
            placeholder={t("searchPlaceholder", lang)}
            className="pl-9"
            aria-label={t("searchPlaceholder", lang)}
            aria-expanded={open && debounced.length >= 2}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              open && activeIndex >= 0 ? `${listboxId}-option-${results[activeIndex]?.id}` : undefined
            }
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={detectLocation}
          disabled={locating}
          title={t("useMyLocation", lang)}
          aria-label={t("useMyLocation", lang)}
        >
          <LocateFixed className={locating ? "animate-pulse" : ""} />
        </Button>
      </div>

      {location && (
        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          <MapPin className="size-3" /> {location.label}
        </p>
      )}

      {showIpConsent && (
        <div className="mt-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
          <p className="font-medium">{t("ipConsentTitle", lang)}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("ipConsentBody", lang)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => void applyApproximateLocation()}>
              {t("allowIpLookup", lang)}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => applyNairobiFallback()}
            >
              {t("useNairobi", lang)}
            </Button>
          </div>
        </div>
      )}

      {open && debounced.length >= 2 && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-border bg-popover shadow-md"
        >
          {isLoading && (
            <div className="px-3 py-2 text-sm text-muted-foreground">{t("loading", lang)}</div>
          )}
          {!isLoading && results.length === 0 && (
            <div className="px-3 py-2 text-sm text-muted-foreground">{t("noMatches", lang)}</div>
          )}
          {results.map((result, index) => (
            <button
              id={`${listboxId}-option-${result.id}`}
              role="option"
              aria-selected={activeIndex === index}
              key={result.id}
              type="button"
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(result)}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${
                activeIndex === index ? "bg-accent text-accent-foreground" : "hover:bg-accent"
              }`}
            >
              <MapPin className="size-3.5 text-muted-foreground" />
              {formatResult(result)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
