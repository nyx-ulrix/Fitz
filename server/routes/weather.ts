import type { Context } from "hono";
import type { WeatherStylingResult } from "../lib/aiTypes.js";
import { isRecord } from "../lib/utils.js";

/**
 * Weather-aware styling via Open-Meteo only (free, no API key).
 * No Agnes / Gemini / paid weather providers.
 */

const WEATHER_CACHE_MS = 10 * 60 * 1000;
const DEFAULT_LAT = 1.3521;
const DEFAULT_LON = 103.8198;
const DEFAULT_NAME = "Singapore";

const CURRENT_FIELDS = [
  "temperature_2m",
  "apparent_temperature",
  "relative_humidity_2m",
  "precipitation",
  "rain",
  "showers",
  "weather_code",
  "wind_speed_10m",
].join(",");

type CacheEntry = {
  key: string;
  expiresAt: number;
  payload: WeatherStylingResult;
};

let weatherCache: CacheEntry | null = null;

function parseCoord(value: string | undefined, fallback: number) {
  if (value == null || value.trim() === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function openMeteoUrl(latitude: number, longitude: number) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: CURRENT_FIELDS,
    timezone: "auto",
    wind_speed_unit: "kmh",
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

function asFiniteNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function heatLevel(tempC: number | null): WeatherStylingResult["styleContext"]["heatLevel"] {
  const t = tempC ?? 30;
  if (t >= 33) return "very-hot";
  if (t >= 29) return "hot";
  if (t >= 24) return "warm";
  return "mild";
}

function humidityLevel(
  humidity: number | null,
): WeatherStylingResult["styleContext"]["humidityLevel"] {
  const h = humidity ?? 75;
  if (h >= 85) return "oppressive";
  if (h >= 65) return "humid";
  return "comfortable";
}

function rainRisk(opts: {
  precipitationMm: number | null;
  rainMm: number | null;
  showersMm: number | null;
  weatherCode: number | null;
}): WeatherStylingResult["styleContext"]["rainRisk"] {
  const precip =
    (opts.precipitationMm ?? 0) + (opts.rainMm ?? 0) + (opts.showersMm ?? 0);
  const code = opts.weatherCode ?? 0;
  if (precip >= 2 || code >= 80 || (code >= 61 && code <= 67) || code >= 95) {
    return "high";
  }
  if (precip > 0 || (code >= 51 && code <= 57) || code === 3) {
    return "medium";
  }
  return "low";
}

function buildStyleContext(opts: {
  feelsLikeC: number | null;
  temperatureC: number | null;
  humidity: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  showersMm: number | null;
  weatherCode: number | null;
}): WeatherStylingResult["styleContext"] {
  const heat = heatLevel(opts.feelsLikeC ?? opts.temperatureC);
  const humidity = humidityLevel(opts.humidity);
  const rain = rainRisk(opts);

  const layerAdvice =
    heat === "very-hot" || heat === "hot"
      ? "Avoid heavy layering; a light overshirt is optional indoors."
      : heat === "warm"
        ? "Keep layers light — a thin cardigan or overshirt is enough for AC."
        : "A light mid-layer is comfortable; skip heavy coats.";

  const fabricAdvice =
    humidity === "oppressive" || humidity === "humid"
      ? "Choose breathable, lightweight fabrics such as cotton blends, linen, or moisture-wicking materials."
      : "Breathable everyday fabrics work well; avoid thick non-breathable synthetics.";

  const outfitParts: string[] = [];
  if (heat === "very-hot" || heat === "hot") {
    outfitParts.push("Favour loose, light pieces and open footwear when practical.");
  } else {
    outfitParts.push("Lightweight separates with optional light layering work well.");
  }
  if (rain === "high") {
    outfitParts.push("Pack a compact umbrella and prefer water-resistant shoes.");
  } else if (rain === "medium") {
    outfitParts.push("Keep a compact umbrella handy for passing showers.");
  }

  return {
    heatLevel: heat,
    humidityLevel: humidity,
    rainRisk: rain,
    layerAdvice,
    fabricAdvice,
    outfitAdvice: outfitParts.join(" "),
  };
}

function singaporeFallback(
  latitude: number,
  longitude: number,
): WeatherStylingResult {
  return {
    source: "local-fallback",
    location: {
      latitude,
      longitude,
      name:
        Math.abs(latitude - DEFAULT_LAT) < 0.5 &&
        Math.abs(longitude - DEFAULT_LON) < 0.5
          ? DEFAULT_NAME
          : "Approximate location",
    },
    current: {
      temperatureC: 30,
      feelsLikeC: 34,
      humidity: 80,
      windKph: 12,
      precipitationMm: 0,
      weatherCode: 2,
    },
    styleContext: {
      heatLevel: "hot",
      humidityLevel: "humid",
      rainRisk: "medium",
      layerAdvice:
        "Avoid heavy layering; a light overshirt is optional indoors.",
      fabricAdvice:
        "Choose breathable, lightweight fabrics such as cotton blends, linen, or moisture-wicking materials.",
      outfitAdvice:
        "Favour loose, light pieces and keep a compact umbrella handy for passing showers.",
    },
    fallback: true,
  };
}

function locationName(latitude: number, longitude: number) {
  if (
    Math.abs(latitude - DEFAULT_LAT) < 0.35 &&
    Math.abs(longitude - DEFAULT_LON) < 0.35
  ) {
    return DEFAULT_NAME;
  }
  return `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`;
}

function buildFromOpenMeteo(
  data: unknown,
  latitude: number,
  longitude: number,
): WeatherStylingResult {
  if (!isRecord(data) || !isRecord(data.current)) {
    throw new Error("Unexpected Open-Meteo response shape");
  }

  const current = data.current;
  const temperatureC = asFiniteNumber(current.temperature_2m);
  const feelsLikeC = asFiniteNumber(current.apparent_temperature);
  const humidity = asFiniteNumber(current.relative_humidity_2m);
  const windKph = asFiniteNumber(current.wind_speed_10m);
  const precipitationMm = asFiniteNumber(current.precipitation);
  const rainMm = asFiniteNumber(current.rain);
  const showersMm = asFiniteNumber(current.showers);
  const weatherCode = asFiniteNumber(current.weather_code);

  return {
    source: "open-meteo",
    location: {
      latitude,
      longitude,
      name: locationName(latitude, longitude),
    },
    current: {
      temperatureC,
      feelsLikeC,
      humidity,
      windKph,
      precipitationMm,
      weatherCode,
    },
    styleContext: buildStyleContext({
      feelsLikeC,
      temperatureC,
      humidity,
      precipitationMm,
      rainMm,
      showersMm,
      weatherCode,
    }),
    fallback: false,
  };
}

export async function weatherRoute(c: Context) {
  const latitude = parseCoord(c.req.query("latitude"), DEFAULT_LAT);
  const longitude = parseCoord(c.req.query("longitude"), DEFAULT_LON);
  const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;

  try {
    if (
      weatherCache &&
      weatherCache.key === cacheKey &&
      weatherCache.expiresAt > Date.now()
    ) {
      return c.json(weatherCache.payload);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);

    let payload: WeatherStylingResult;
    try {
      const response = await fetch(openMeteoUrl(latitude, longitude), {
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Open-Meteo HTTP ${response.status}`);
      }
      const data: unknown = await response.json();
      payload = buildFromOpenMeteo(data, latitude, longitude);
    } catch (error: unknown) {
      console.log("Open-Meteo weather fallback:", error);
      payload = singaporeFallback(latitude, longitude);
    } finally {
      clearTimeout(timer);
    }

    weatherCache = {
      key: cacheKey,
      expiresAt: Date.now() + WEATHER_CACHE_MS,
      payload,
    };

    return c.json(payload);
  } catch {
    return c.json(singaporeFallback(latitude, longitude));
  }
}
