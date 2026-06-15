"use client";

import { useSettings } from "@/context/SettingsContext";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export function UnitsToggle() {
  const { units, setUnits, lang } = useSettings();
  return (
    <div
      className="inline-flex overflow-hidden rounded-md border border-border"
      role="group"
      aria-label={t("units", lang)}
    >
      {(["metric", "imperial"] as const).map((u) => (
        <Button
          key={u}
          type="button"
          size="sm"
          variant={units === u ? "default" : "ghost"}
          className="rounded-none px-3"
          aria-pressed={units === u}
          onClick={() => setUnits(u)}
        >
          {u === "metric" ? "°C" : "°F"}
        </Button>
      ))}
    </div>
  );
}
