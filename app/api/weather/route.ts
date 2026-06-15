import { NextRequest, NextResponse } from "next/server";
import { fetchWeather } from "@/lib/server/weather";
import { errorResponse } from "@/lib/server/errors";
import { weatherQuerySchema } from "@/lib/server/validation";

export async function GET(req: NextRequest) {
  try {
    const parsed = weatherQuerySchema.safeParse({
      lat: req.nextUrl.searchParams.get("lat") ?? undefined,
      lon: req.nextUrl.searchParams.get("lon") ?? undefined,
      units: req.nextUrl.searchParams.get("units") ?? undefined,
      days: req.nextUrl.searchParams.get("days") ?? undefined,
    });
    if (!parsed.success) return errorResponse(parsed.error);
    const { lat, lon, units, days } = parsed.data;
    const data = await fetchWeather({ lat, lon, units, days, signal: req.signal });
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}
