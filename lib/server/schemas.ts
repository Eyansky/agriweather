import { Type } from "@google/genai";

// responseSchema definitions for Gemini structured JSON output.

export const INSIGHT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
    risk_level: { type: Type.STRING, enum: ["low", "moderate", "high"] },
  },
  required: ["summary", "recommendations", "risk_level"],
} as const;

export const FARM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    estimated_tree_count: { type: Type.INTEGER },
    canopy_health: {
      type: Type.OBJECT,
      properties: {
        healthy_pct: { type: Type.NUMBER },
        stressed_pct: { type: Type.NUMBER },
        bare_pct: { type: Type.NUMBER },
      },
      required: ["healthy_pct", "stressed_pct", "bare_pct"],
    },
    observations: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
    suitable_crops: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    "estimated_tree_count",
    "canopy_health",
    "observations",
    "recommendations",
    "suitable_crops",
  ],
} as const;
