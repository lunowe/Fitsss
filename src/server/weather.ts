"use server";

import type { WeatherSnapshot } from "@/domain";
import { conditionFromWeatherCode } from "@/lib/weather/codes";
import { requireUser } from "@/lib/session";

/**
 * Today's forecast from Open-Meteo (no key, no account) plus a best-effort
 * place name from Nominatim. Both calls are wrapped: a weather failure is a
 * readable error, a geocoding failure is silently ignored.
 */

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const REVERSE_GEOCODE_URL = "https://nominatim.openstreetmap.org/reverse";
const USER_AGENT = "Fitsss/0.1 (personal wardrobe app)";

const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const GEOCODE_TIMEOUT_MS = 2000;
const FORECAST_TIMEOUT_MS = 6000;

type CacheEntry = { at: number; weather: WeatherSnapshot };
const cache = new Map<string, CacheEntry>();

function cacheKey(lat: number, lon: number, now: Date): string {
  const day = now.toISOString().slice(0, 10);
  return `${lat},${lon}:${day}`;
}

/** About a kilometre: enough for weather, and no more than we tell anyone else. */
function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

/** A Map iterates in insertion order, so the first key is the oldest entry. */
function remember(key: string, entry: CacheEntry): void {
  cache.delete(key);
  cache.set(key, entry);
  while (cache.size > CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

function firstNumber(value: unknown): number | undefined {
  if (!Array.isArray(value)) return undefined;
  const n = value[0];
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

async function reverseGeocode(lat: number, lon: number): Promise<string | undefined> {
  try {
    const url = `${REVERSE_GEOCODE_URL}?format=jsonv2&lat=${lat}&lon=${lon}&zoom=10`;
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) return undefined;
    const body: unknown = await response.json();
    const address = (body as { address?: Record<string, unknown> } | null)?.address;
    if (!address) return undefined;
    for (const key of ["city", "town", "village", "municipality", "county"]) {
      const value = address[key];
      if (typeof value === "string" && value.trim()) return value.trim().slice(0, 80);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function getWeather(input: {
  lat: number;
  lon: number;
}): Promise<{ ok: true; weather: WeatherSnapshot } | { ok: false; error: string }> {
  await requireUser();

  const { lat: exactLat, lon: exactLon } = input ?? {};
  if (
    typeof exactLat !== "number" ||
    typeof exactLon !== "number" ||
    !Number.isFinite(exactLat) ||
    !Number.isFinite(exactLon) ||
    Math.abs(exactLat) > 90 ||
    Math.abs(exactLon) > 180
  ) {
    return { ok: false, error: "Those coordinates do not look right." };
  }
  const lat = roundCoord(exactLat);
  const lon = roundCoord(exactLon);

  const now = new Date();
  const key = cacheKey(lat, lon, now);
  const hit = cache.get(key);
  if (hit && now.getTime() - hit.at < CACHE_TTL_MS) {
    return { ok: true, weather: hit.weather };
  }

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily:
      "temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_probability_max,weather_code,wind_speed_10m_max",
    timezone: "auto",
    forecast_days: "1",
  });

  let payload: unknown;
  try {
    const response = await fetch(`${FORECAST_URL}?${params.toString()}`, {
      signal: AbortSignal.timeout(FORECAST_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) {
      return { ok: false, error: `The weather service answered with ${response.status}.` };
    }
    payload = await response.json();
  } catch {
    return { ok: false, error: "Could not reach the weather service. Set the weather by hand." };
  }

  const daily = (payload as { daily?: Record<string, unknown> } | null)?.daily;
  if (!daily) return { ok: false, error: "The weather service sent something unexpected." };

  const tempC = firstNumber(daily.temperature_2m_max);
  if (tempC === undefined) {
    return { ok: false, error: "The weather service sent no temperature for today." };
  }

  const feelsLikeC = firstNumber(daily.apparent_temperature_max);
  const lowC = firstNumber(daily.temperature_2m_min);
  const precipitationChance = firstNumber(daily.precipitation_probability_max);
  const code = firstNumber(daily.weather_code) ?? NaN;
  const windKmh = firstNumber(daily.wind_speed_10m_max) ?? 0;

  const place = await reverseGeocode(lat, lon);

  const weather: WeatherSnapshot = {
    tempC,
    feelsLikeC,
    lowC,
    precipitationChance:
      precipitationChance === undefined ? undefined : Math.max(0, Math.min(100, precipitationChance)),
    condition: conditionFromWeatherCode(code, windKmh),
    source: "forecast",
    place,
  };

  remember(key, { at: now.getTime(), weather });
  return { ok: true, weather };
}
