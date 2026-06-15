import { NextRequest, NextResponse } from "next/server";
import { openMeteoFetch } from "@/lib/server/open-meteo";
import { getServerEnv } from "@/lib/server/env";
import { errorResponse } from "@/lib/server/errors";
import { geocodeQuerySchema, rawGeocodeSchema } from "@/lib/server/validation";
import type { GeoResult } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const parsed = geocodeQuerySchema.safeParse({
      name: req.nextUrl.searchParams.get("name") ?? undefined,
      lang: req.nextUrl.searchParams.get("lang") ?? undefined,
    });
    if (!parsed.success) return errorResponse(parsed.error);
    const { name, lang } = parsed.data;
    const raw = await openMeteoFetch(
      getServerEnv().GEOCODING_BASE_URL,
      "search",
      { name, count: 5, language: lang },
      rawGeocodeSchema,
      req.signal,
    );
    const results: GeoResult[] = (raw.results ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      latitude: r.latitude,
      longitude: r.longitude,
      country: r.country,
      countryCode: r.country_code,
      admin1: r.admin1,
    }));
    return NextResponse.json(results);
  } catch (error) {
    return errorResponse(error);
  }
}
