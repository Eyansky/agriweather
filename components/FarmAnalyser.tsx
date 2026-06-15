"use client";

import { useCallback, useEffect, useState } from "react";
import { useDropzone } from "react-dropzone";
import Image from "next/image";
import { UploadCloud, Loader2, Trees, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import { t } from "@/lib/i18n";
import { localizedError } from "@/lib/i18n";
import type { FarmAnalysis, Lang } from "@/lib/types";

export function FarmAnalyser({ lang }: { lang: Lang }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<FarmAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [county, setCounty] = useState("");
  const [crop, setCrop] = useState("");

  const onDrop = useCallback((accepted: File[]) => {
    const f = accepted[0];
    if (!f) return;
    setFile(f);
    setAnalysis(null);
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(f);
    });
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/jpeg": [], "image/png": [], "image/webp": [] },
    maxFiles: 1,
    maxSize: 8 * 1024 * 1024,
    onDropRejected: () => toast.error(t("fileRejected", lang)),
  });

  // Clean up object URL on unmount.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function analyse(selectedFile: File) {
    setLoading(true);
    setAnalysis(null);
    try {
      const form = new FormData();
      form.append("image", selectedFile);
      if (county.trim()) form.append("county", county.trim());
      if (crop.trim()) form.append("crop", crop.trim());
      form.append("lang", lang);
      const result = await apiFetch<FarmAnalysis>("/api/farm-analysis", {
        method: "POST",
        body: form,
      });
      setAnalysis(result);
    } catch (e) {
      toast.error(
        e instanceof ApiClientError
          ? localizedError(e.code, e.message, lang)
          : t("fileRejected", lang),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Trees className="size-5 text-primary" />
          {t("farmAnalyser", lang)}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{t("farmIntro", lang)}</p>
      </CardHeader>
      <CardContent>
        <div className="grid gap-6 md:grid-cols-2">
          {/* Upload / preview */}
          <div className="space-y-3">
            <div
              {...getRootProps()}
              className={`flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-4 text-center transition-colors ${
                isDragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
              }`}
            >
              <input {...getInputProps({ "aria-label": t("chooseFarmImage", lang) })} />
              {preview ? (
                <div className="relative h-44 w-full">
                  <Image src={preview} alt={t("farmPreview", lang)} fill className="rounded-md object-cover" unoptimized />
                </div>
              ) : (
                <>
                  <UploadCloud className="size-8 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">{t("dropHere", lang)}</span>
                </>
              )}
            </div>
            {file && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-xs text-muted-foreground">{t("countyOptional", lang)}</span>
                    <Input
                      value={county}
                      onChange={(e) => setCounty(e.target.value)}
                      placeholder={t("countyPlaceholder", lang)}
                      className="h-8"
                      disabled={loading}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-muted-foreground">{t("cropOptional", lang)}</span>
                    <Input
                      value={crop}
                      onChange={(e) => setCrop(e.target.value)}
                      placeholder={t("cropPlaceholder", lang)}
                      className="h-8"
                      disabled={loading}
                    />
                  </label>
                </div>
                <Button
                  onClick={() => void analyse(file)}
                  disabled={loading}
                  className="w-full"
                >
                  {loading ? (
                    <>
                      <Loader2 className="animate-spin" /> {t("analysing", lang)}
                    </>
                  ) : (
                    t("analyse", lang)
                  )}
                </Button>
              </>
            )}
          </div>

          {/* Results */}
          <div>
            {!analysis && !loading && (
              <div className="flex h-full min-h-48 items-center justify-center rounded-lg bg-muted/40 p-4 text-center text-sm text-muted-foreground">
                {t("farmIntro", lang)}
              </div>
            )}
            {loading && (
              <div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="size-6 animate-spin" />
                <span className="text-sm">{t("analysing", lang)}</span>
              </div>
            )}
            {analysis && <AnalysisView analysis={analysis} lang={lang} />}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function AnalysisView({ analysis, lang }: { analysis: FarmAnalysis; lang: Lang }) {
  const { canopy_health } = analysis;
  return (
    <div className="space-y-4">
      <Badge variant={analysis.source === "live" ? "default" : "outline"}>
        {analysis.source === "live" ? t("liveSource", lang) : t("fixtureSource", lang)}
      </Badge>
      <div className="flex items-center gap-3 rounded-lg border border-border p-3">
        <Trees className="size-8 text-primary" />
        <div>
          <div className="text-2xl font-semibold">{analysis.estimated_tree_count}</div>
          <div className="text-xs text-muted-foreground">{t("treeCount", lang)}</div>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-medium">{t("canopyHealth", lang)}</h4>
        <HealthBar label={t("healthy", lang)} pct={canopy_health.healthy_pct} tone="bg-green-500" />
        <HealthBar label={t("stressed", lang)} pct={canopy_health.stressed_pct} tone="bg-amber-500" />
        <HealthBar label={t("bare", lang)} pct={canopy_health.bare_pct} tone="bg-red-500" />
      </div>

      <Section title={t("observations", lang)} items={analysis.observations} icon={<AlertTriangle className="size-4" />} />
      <Section title={t("recommendations", lang)} items={analysis.recommendations} />

      {analysis.suitable_crops.length > 0 && (
        <div>
          <h4 className="mb-1 text-sm font-medium">{t("suitableCrops", lang)}</h4>
          <div className="flex flex-wrap gap-1.5">
            {analysis.suitable_crops.map((c) => (
              <Badge key={c} variant="secondary">
                {c}
              </Badge>
            ))}
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground">{t("aiDisclaimer", lang)}</p>
    </div>
  );
}

function HealthBar({ label, pct, tone }: { label: string; pct: number; tone: string }) {
  const clamped = Math.min(100, Math.max(0, pct));
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span>{label}</span>
        <span className="text-muted-foreground">{Math.round(pct)}%</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={`h-full ${tone}`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

function Section({ title, items, icon }: { title: string; items: string[]; icon?: React.ReactNode }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="mb-1 flex items-center gap-1 text-sm font-medium">
        {icon}
        {title}
      </h4>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
