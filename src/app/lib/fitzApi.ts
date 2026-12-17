import { normalizeAppearanceAnalysis } from "./analysisAdapter";
import type {
  AppearanceAnalysis,
  GarmentClassification,
  OutfitResult,
  TryOnResult,
  WardrobeResult,
  WeatherData,
} from "./types";
import { httpErrorMessage, readResponsePayload } from "./http";
import { isDemoToken, mergeDemoWardrobe } from "./demo";
import { type AiProvider, aiKeyHeaders, ensureAiKey } from "./aiKeys";

/** Endpoints that need the visitor's own AI key (prompted for if missing). */
const KEY_FOR_PATH: Record<string, AiProvider> = {
  "/api/analyze-image": "gemini",
  "/api/classify-garment": "gemini",
  "/api/outfit": "agnes",
  "/api/try-on": "agnes",
};

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

export function errorMessage(value: unknown, fallback: string) {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as { error?: string }).error === "string"
  ) {
    const error = (value as { error: string }).error;
    const details = (value as { details?: unknown }).details;
    return typeof details === "string" && details.trim()
      ? `${error}: ${details}`
      : error;
  }
  return fallback;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const provider = KEY_FOR_PATH[path];
  if (provider && !(await ensureAiKey(provider))) {
    throw new Error(
      `${provider === "gemini" ? "Gemini" : "Agnes AI"} key needed: add it to continue (Profile → AI keys).`,
    );
  }
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...aiKeyHeaders(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers as Record<string, string>),
    },
  });
  const { data, rawText } = await readResponsePayload(response);
  if (data === null && rawText.trim()) {
    throw new Error(httpErrorMessage(response, rawText, "Request failed"));
  }
  const payload = (data ?? {}) as T & { error?: string };
  if (!response.ok) {
    throw new Error(
      errorMessage(
        payload,
        httpErrorMessage(response, rawText, "Request failed"),
      ),
    );
  }
  return payload;
}

/** Flatten new Open-Meteo payload so outfit prompts keep a simple text context. */
function normalizeWeather(data: WeatherData): WeatherData {
  const style = data.styleContext;
  const current = data.current;
  const temp =
    current?.temperatureC != null
      ? `${Math.round(current.temperatureC)}°C`
      : "n/a";
  const feels =
    current?.feelsLikeC != null
      ? `${Math.round(current.feelsLikeC)}°C`
      : null;
  const humidity =
    current?.humidity != null ? `${Math.round(current.humidity)}%` : "n/a";

  return {
    ...data,
    description: [
      data.location?.name ?? "Unknown",
      style?.heatLevel ? `heat ${style.heatLevel}` : null,
      style?.humidityLevel ? `humidity ${style.humidityLevel}` : null,
      style?.rainRisk ? `rain risk ${style.rainRisk}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    temperature: feels ? `${temp} (feels ${feels})` : temp,
    humidity,
    rainChance: style?.rainRisk ? `Rain risk: ${style.rainRisk}` : "n/a",
    outfitAdvice: [
      style?.outfitAdvice,
      style?.layerAdvice,
      style?.fabricAdvice,
    ]
      .filter(Boolean)
      .join(" "),
    sourceNote:
      data.source === "open-meteo"
        ? "Live conditions from Open-Meteo."
        : "Local Singapore-safe fallback estimate.",
  };
}

export async function fetchWeather(params?: {
  latitude?: number;
  longitude?: number;
}) {
  const query = new URLSearchParams();
  if (params?.latitude != null) query.set("latitude", String(params.latitude));
  if (params?.longitude != null)
    query.set("longitude", String(params.longitude));
  const suffix = query.toString() ? `?${query}` : "";
  const data = await request<WeatherData>(`/api/weather${suffix}`, {
    cache: "no-store",
  });
  return normalizeWeather(data);
}

export async function analyzeImage(imageDataUrl: string) {
  const result = await request<{ analysis: AppearanceAnalysis }>(
    "/api/analyze-image",
    {
      method: "POST",
      body: JSON.stringify({ imageDataUrl }),
    },
  );
  return {
    analysis: normalizeAppearanceAnalysis(result.analysis) ?? result.analysis,
  };
}

export function generateOutfit(
  token: string,
  body: {
    occasion: string;
    weather: string;
    stylePreference: string;
    mustWearItem?: string;
    mustWearItemIds?: string[];
    appearanceAnalysis?: AppearanceAnalysis | null;
  },
) {
  return request<OutfitResult>(
    "/api/outfit",
    {
      method: "POST",
      body: JSON.stringify(body),
    },
    token,
  );
}

export async function classifyGarment(imageUrl: string, name?: string) {
  const result = await request<GarmentClassification>("/api/classify-garment", {
    method: "POST",
    body: JSON.stringify({ imageUrl, name }),
  });
  // WardrobeScreen expects Fitz bucket ids on `category`.
  return {
    ...result,
    category: result.wardrobeCategory ?? result.category,
    label: result.label ?? result.subtype,
  };
}

export function generateTryOn(body: {
  personImage: string;
  garments?: { name: string; imageUrl: string }[];
  outfitName?: string;
}) {
  return request<TryOnResult>("/api/try-on", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function fetchWardrobe(token: string) {
  const result = await request<WardrobeResult>(
    "/api/wardrobe",
    { cache: "no-store" },
    token,
  );
  return isDemoToken(token) && Array.isArray(result.items)
    ? { ...result, items: mergeDemoWardrobe(result.items) }
    : result;
}

export type AgnesStatus = {
  available: boolean;
  configured: boolean;
  provider: "Agnes AI";
  code: "ok" | "not_configured" | "unreachable" | "unavailable" | "auth";
  message: string;
  checkedAt: string;
};

/** Probes Agnes AI. Returns status even when the API responds 503. */
export async function fetchAgnesStatus(force = false): Promise<AgnesStatus> {
  const suffix = force ? "?force=1" : "";
  const response = await fetch(`${API_BASE}/api/agnes-status${suffix}`, {
    cache: "no-store",
    headers: aiKeyHeaders(),
  });
  const { data, rawText } = await readResponsePayload(response);
  if (data && typeof data === "object") {
    return data as AgnesStatus;
  }
  throw new Error(
    httpErrorMessage(response, rawText, "Could not check Agnes AI status"),
  );
}

export function buildWeatherContext(weather: WeatherData) {
  return [
    weather.description,
    `Temperature: ${weather.temperature}`,
    `Humidity: ${weather.humidity}`,
    `Rain: ${weather.rainChance}`,
    weather.outfitAdvice
      ? `Weather clothing advice: ${weather.outfitAdvice}`
      : null,
    weather.styleContext?.layerAdvice
      ? `Layering: ${weather.styleContext.layerAdvice}`
      : null,
    weather.styleContext?.fabricAdvice
      ? `Fabrics: ${weather.styleContext.fabricAdvice}`
      : null,
  ]
    .filter(Boolean)
    .join(". ");
}
