import { t } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

export function SourcesFooter({ lang }: { lang: Lang }) {
  return (
    <footer className="mt-12 border-t border-border py-6 text-center text-xs text-muted-foreground">
      <p>
        {t("footerWeather", lang)}{" "}
        <a
          href="https://open-meteo.com"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Open-Meteo.com
        </a>
        , {t("footerLicensed", lang)}{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-foreground"
        >
          CC-BY 4.0
        </a>
        . {t("footerAi", lang)}{" "}
        <a
          href="https://ai.google.dev"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Google Gemini
        </a>
        .
      </p>
    </footer>
  );
}
