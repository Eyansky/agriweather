"use client";

import { useEffect, useState } from "react";
import { Sparkles, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import { localizedError, t } from "@/lib/i18n";
import type { Lang, WeatherInsight, WeatherResponse } from "@/lib/types";

interface Props {
  weather?: WeatherResponse;
  lang: Lang;
}

const riskColor: Record<WeatherInsight["risk_level"], string> = {
  low: "bg-green-500/15 text-green-700 dark:text-green-400",
  moderate: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  high: "bg-red-500/15 text-red-700 dark:text-red-400",
};

export function AiSummaryCard({ weather, lang }: Props) {
  const [insight, setInsight] = useState<WeatherInsight | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Draft is what the user is typing; `crop` is what we last generated against,
  // so a stray keystroke doesn't refetch on every character.
  const [cropDraft, setCropDraft] = useState("");
  const [crop, setCrop] = useState("");

  useEffect(() => {
    if (!weather) return;
    const controller = new AbortController();
    // Kick off the advisory request; loading/error reset is intentional here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError(null);

    apiFetch<WeatherInsight>("/api/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weather, lang, crop: crop || undefined }),
      signal: controller.signal,
    })
      .then((data) => setInsight(data))
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          e instanceof ApiClientError
            ? localizedError(e.code, e.message, lang)
            : t("retry", lang),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [weather, lang, crop, reloadKey]);

  function applyCrop() {
    setCrop(cropDraft.trim());
  }

  return (
    <Card className="border-primary/30 bg-primary/[0.03]">
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-5 text-primary" />
          {t("aiSummary", lang)}
        </CardTitle>
        <div className="flex flex-wrap justify-end gap-2">
          {insight && (
            <>
              <Badge variant={insight.source === "live" ? "default" : "outline"}>
                {insight.source === "live" ? t("liveSource", lang) : t("fixtureSource", lang)}
              </Badge>
              <Badge variant="secondary" className={riskColor[insight.risk_level]}>
                {t("riskLevel", lang)}: {t(insight.risk_level, lang)}
              </Badge>
            </>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-end gap-2">
          <label className="flex-1 space-y-1">
            <span className="text-xs text-muted-foreground">{t("cropOptional", lang)}</span>
            <Input
              value={cropDraft}
              onChange={(e) => setCropDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyCrop();
              }}
              placeholder={t("cropPlaceholder", lang)}
              className="h-8"
              disabled={!weather}
            />
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={applyCrop}
            disabled={!weather || loading || cropDraft.trim() === crop}
          >
            {t("updateAdvisory", lang)}
          </Button>
        </div>

        {(loading || !weather) && (
          <div className="space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        )}

        {!loading && error && (
          <div className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="size-4" /> {error}
            </span>
            <Button size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
              {t("retry", lang)}
            </Button>
          </div>
        )}

        {!loading && !error && insight && (
          <>
            <p className="leading-relaxed">{insight.summary}</p>
            {insight.recommendations.length > 0 && (
              <div>
                <h4 className="mb-1 text-sm font-medium">{t("recommendations", lang)}</h4>
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {insight.recommendations.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs text-muted-foreground">{t("aiDisclaimer", lang)}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
