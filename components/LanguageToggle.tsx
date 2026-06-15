"use client";

import { useSettings } from "@/context/SettingsContext";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export function LanguageToggle() {
  const { lang, setLang } = useSettings();
  return (
    <div
      className="inline-flex overflow-hidden rounded-md border border-border"
      role="group"
      aria-label={t("language", lang)}
    >
      {(["en", "sw"] as const).map((l) => (
        <Button
          key={l}
          type="button"
          size="sm"
          variant={lang === l ? "default" : "ghost"}
          className="rounded-none px-3"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
        >
          {l === "en" ? "EN" : "SW"}
        </Button>
      ))}
    </div>
  );
}
