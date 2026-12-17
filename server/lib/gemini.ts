/**
 * Shared Google AI Studio Gemini helper for appearance analysis + garment classification.
 *
 * The API key is the visitor's own (sent per request, see aiKeys.ts).
 * Models are allowlisted to free-tier-friendly Flash variants only.
 */

import {
  GoogleGenerativeAI,
  SchemaType,
  type ResponseSchema,
} from "@google/generative-ai";
import { isRecord, parseJsonResponse } from "./utils.js";
import { SUPABASE_URL } from "./env.js";

/** Only fetch garment images from our own Supabase storage (or Unsplash demo images): no open proxy. */
export function isAllowedImageUrl(imageUrl: string) {
  let url: URL;
  try {
    url = new URL(imageUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const ownHost = SUPABASE_URL ? new URL(SUPABASE_URL).host : "";
  return url.host === ownHost || url.host === "images.unsplash.com";
}

export const GEMINI_FREE_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
] as const;

export type GeminiFreeModel = (typeof GEMINI_FREE_MODELS)[number];

export { SchemaType };
export type { ResponseSchema };

const DEFAULT_TIMEOUT_MS = 45_000;

export class GeminiRequestError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "GeminiRequestError";
    this.status = status;
  }
}

export function geminiConfigError() {
  return {
    error: "Gemini API key missing",
    code: "GEMINI_KEY_MISSING" as const,
    details:
      "Add your own Google AI Studio key under Profile → AI keys (it stays in this browser).",
  };
}

export function resolveGeminiModel(
  configured: string | undefined,
  fallback: GeminiFreeModel = "gemini-2.5-flash",
): GeminiFreeModel {
  const model = (configured?.trim() || fallback) as string;
  if (!(GEMINI_FREE_MODELS as readonly string[]).includes(model)) {
    throw new GeminiRequestError(
      `Model "${model}" is not allowed. Use one of: ${GEMINI_FREE_MODELS.join(", ")}`,
      400,
    );
  }
  return model as GeminiFreeModel;
}

export function parseDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), data: match[2] };
}

export async function fetchImageAsInlineData(imageUrl: string) {
  if (imageUrl.startsWith("data:")) {
    return parseDataUrl(imageUrl);
  }

  if (!isAllowedImageUrl(imageUrl)) {
    throw new GeminiRequestError(
      "Garment image must be a data URL or come from this app's storage",
      400,
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(imageUrl, {
      signal: controller.signal,
      redirect: "error",
    });
    if (!response.ok) {
      throw new GeminiRequestError(
        `Could not fetch garment image (${response.status})`,
        400,
      );
    }

    const contentType = response.headers.get("content-type") ?? "image/jpeg";
    const mimeType = contentType.split(";")[0].trim().toLowerCase();
    if (!/^image\/(jpeg|png|webp)$/.test(mimeType)) {
      throw new GeminiRequestError(
        "Garment image must be JPEG, PNG, or WebP",
        400,
      );
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    return {
      mimeType,
      data: buffer.toString("base64"),
    };
  } finally {
    clearTimeout(timer);
  }
}

type GenerateJsonOptions = {
  apiKey: string;
  model: GeminiFreeModel;
  systemInstruction: string;
  userPrompt: string;
  inlineImage: { mimeType: string; data: string };
  responseSchema: ResponseSchema;
  temperature?: number;
  timeoutMs?: number;
};

export async function generateGeminiJson(
  options: GenerateJsonOptions,
): Promise<unknown> {
  const genAI = new GoogleGenerativeAI(options.apiKey);
  const model = genAI.getGenerativeModel({
    model: options.model,
    systemInstruction: options.systemInstruction,
    generationConfig: {
      temperature: options.temperature ?? 0.2,
      responseMimeType: "application/json",
      responseSchema: options.responseSchema,
    },
  });

  try {
    const result = await model.generateContent(
      {
        contents: [
          {
            role: "user",
            parts: [
              { text: options.userPrompt },
              {
                inlineData: {
                  mimeType: options.inlineImage.mimeType,
                  data: options.inlineImage.data,
                },
              },
            ],
          },
        ],
      },
      { timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS },
    );

    const text = result.response.text();
    if (!text?.trim()) {
      throw new GeminiRequestError("Gemini returned no text content", 502);
    }

    try {
      return parseJsonResponse(text);
    } catch {
      throw new GeminiRequestError(
        `Gemini returned invalid JSON: ${text.slice(0, 300)}`,
        502,
      );
    }
  } catch (error: unknown) {
    if (error instanceof GeminiRequestError) throw error;
    const message =
      error instanceof Error ? error.message : "Unknown Gemini error";
    const timedOut = /timeout|timed out|AbortError/i.test(message);
    throw new GeminiRequestError(
      timedOut ? "Gemini request timed out" : `Gemini request failed: ${message}`,
      502,
    );
  }
}

export function asErrorResponse(error: unknown) {
  if (error instanceof GeminiRequestError) {
    return {
      status: error.status as 400 | 500 | 502,
      body: {
        error: error.status === 400 ? error.message : "AI request failed",
        details: error.message,
      },
    };
  }

  return {
    status: 500 as const,
    body: {
      error: "Unexpected server error",
      details: error instanceof Error ? error.message : "Unknown error",
    },
  };
}

export function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return isRecord(value);
}
