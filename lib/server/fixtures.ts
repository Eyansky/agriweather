import { AppError } from "./errors";
import type { FarmAnalysis, Lang, WeatherInsight } from "@/lib/types";

// Localized sample responses for fixture mode and tokenless review requests.

type FixtureKey = "insight" | "farm";

const FIXTURES: Record<Lang, Record<FixtureKey, WeatherInsight | FarmAnalysis>> = {
  en: {
    insight: {
      summary:
        "Warm, partly cloudy conditions with light afternoon showers are expected midweek. Soil moisture should remain favourable, but the wetter spell calls for clear drainage channels.",
      recommendations: [
        "Complete planting or top-dressing before the wetter period.",
        "Clear drainage furrows ahead of the midweek showers.",
        "Monitor leaves for fungal pressure after rain.",
      ],
      risk_level: "moderate",
      source: "fixture",
    },
    farm: {
      estimated_tree_count: 142,
      canopy_health: { healthy_pct: 68, stressed_pct: 24, bare_pct: 8 },
      observations: [
        "Canopy cover is dense across the central rows with healthy green foliage.",
        "Some yellowing is visible along one edge, suggesting localised water stress.",
        "A few bare patches may indicate young replants or recent losses.",
      ],
      recommendations: [
        "Prioritise irrigation in the visibly stressed section.",
        "Test soil in bare patches before replanting.",
        "Continue monitoring canopy density and airflow.",
      ],
      suitable_crops: ["Coffee", "Avocado", "Macadamia", "Banana"],
      source: "fixture",
    },
  },
  sw: {
    insight: {
      summary:
        "Hali ya joto yenye mawingu kiasi na manyunyu ya mchana inatarajiwa katikati ya wiki. Unyevu wa udongo unapaswa kubaki mzuri, lakini kipindi chenye mvua zaidi kinahitaji mifereji iliyo wazi.",
      recommendations: [
        "Kamilisha upandaji au uwekaji wa mbolea kabla ya mvua nyingi.",
        "Safisha mifereji kabla ya manyunyu ya katikati ya wiki.",
        "Chunguza dalili za magonjwa ya ukungu baada ya mvua.",
      ],
      risk_level: "moderate",
      source: "fixture",
    },
    farm: {
      estimated_tree_count: 142,
      canopy_health: { healthy_pct: 68, stressed_pct: 24, bare_pct: 8 },
      observations: [
        "Mimea ya katikati ina majani mengi ya kijani yenye afya.",
        "Majani ya manjano yanaonekana upande mmoja na yanaweza kuonyesha ukosefu wa maji.",
        "Sehemu chache zilizo wazi zinaweza kuwa miche mipya au mimea iliyopotea.",
      ],
      recommendations: [
        "Anza kumwagilia sehemu inayoonekana kudhoofika.",
        "Pima udongo katika sehemu zilizo wazi kabla ya kupanda tena.",
        "Endelea kufuatilia msongamano wa majani na mzunguko wa hewa.",
      ],
      suitable_crops: ["Kahawa", "Parachichi", "Makadamia", "Ndizi"],
      source: "fixture",
    },
  },
};

export function getFixture<T extends WeatherInsight | FarmAnalysis>(key: FixtureKey, lang: Lang): T {
  const fixture = FIXTURES[lang][key];
  if (!fixture) {
    throw new AppError(500, "fixture_missing", `No fixture exists for "${key}"`);
  }
  return fixture as T;
}
