import type { Context } from "hono";
import { geminiKey } from "../lib/aiKeys.js";
import { GEMINI_MODEL_APPEARANCE } from "../lib/env.js";
import type { AppearanceAnalysisResult } from "../lib/aiTypes.js";
import {
  SchemaType,
  asErrorResponse,
  generateGeminiJson,
  geminiConfigError,
  parseDataUrl,
  resolveGeminiModel,
  type ResponseSchema,
} from "../lib/gemini.js";
import {
  estimateDataUrlBytes,
  getStringArray,
  isRecord,
} from "../lib/utils.js";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_COLOURS = 8;

const SKIN_TONE_DEPTH = [
  "very-light",
  "light",
  "medium",
  "tan",
  "deep",
  "uncertain",
] as const;
const UNDERTONE = ["warm", "cool", "neutral", "uncertain"] as const;
const CONTRAST = ["low", "medium", "high", "uncertain"] as const;

const APPEARANCE_SCHEMA: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    skinToneDepth: {
      type: SchemaType.STRING,
      format: "enum",
      enum: [...SKIN_TONE_DEPTH],
    },
    undertone: {
      type: SchemaType.STRING,
      format: "enum",
      enum: [...UNDERTONE],
    },
    contrastLevel: {
      type: SchemaType.STRING,
      format: "enum",
      enum: [...CONTRAST],
    },
    recommendedColors: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    avoidColors: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    stylingDirection: { type: SchemaType.STRING },
    confidenceNotes: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
  },
  required: [
    "skinToneDepth",
    "undertone",
    "contrastLevel",
    "recommendedColors",
    "avoidColors",
    "stylingDirection",
    "confidenceNotes",
  ],
};

const SYSTEM_PROMPT =
  "You analyze only visible styling-related color characteristics from a single user photo. You must not infer identity, ethnicity, race, nationality, health status, age, attractiveness, or any sensitive trait. Focus only on visible palette relationships, apparent skin-tone depth, likely undertone, visible contrast, flattering color suggestions, and short styling direction. If image quality, lighting, makeup, filters, shadows, or occlusion reduce reliability, mark fields as uncertain and explain via confidenceNotes. Return JSON only.";

const USER_PROMPT = `Analyze this photo for clothing colour matching.

Return only:
{
  "skinToneDepth": "very-light | light | medium | tan | deep | uncertain",
  "undertone": "warm | cool | neutral | uncertain",
  "contrastLevel": "low | medium | high | uncertain",
  "recommendedColors": ["concise human-readable colour names"],
  "avoidColors": ["concise human-readable colour names"],
  "stylingDirection": "short practical styling direction",
  "confidenceNotes": ["notes about reliability"]
}

Keep recommendedColors and avoidColors to at most 8 each. No markdown.`;

function normalizeEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().toLowerCase().replace(/\s+/g, "-");
  return (allowed as readonly string[]).includes(normalized)
    ? (normalized as T)
    : fallback;
}

function limitColourNames(value: unknown) {
  return getStringArray(value)
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, MAX_COLOURS);
}

function validateAppearance(raw: unknown): AppearanceAnalysisResult | null {
  if (!isRecord(raw)) return null;

  return {
    skinToneDepth: normalizeEnum(raw.skinToneDepth, SKIN_TONE_DEPTH, "uncertain"),
    undertone: normalizeEnum(raw.undertone, UNDERTONE, "uncertain"),
    contrastLevel: normalizeEnum(raw.contrastLevel, CONTRAST, "uncertain"),
    recommendedColors: limitColourNames(raw.recommendedColors),
    avoidColors: limitColourNames(raw.avoidColors),
    stylingDirection:
      typeof raw.stylingDirection === "string"
        ? raw.stylingDirection.trim()
        : "",
    confidenceNotes: getStringArray(raw.confidenceNotes)
      .map((n) => n.trim())
      .filter(Boolean),
  };
}

export async function analyzeImageRoute(c: Context) {
  try {
    const apiKey = geminiKey(c);
    if (!apiKey) return c.json(geminiConfigError(), 401);

    const model = resolveGeminiModel(
      GEMINI_MODEL_APPEARANCE,
      "gemini-2.5-flash",
    );

    const body: unknown = await c.req.json();
    const imageDataUrl =
      isRecord(body) && typeof body.imageDataUrl === "string"
        ? body.imageDataUrl
        : null;

    if (
      !imageDataUrl ||
      !/^data:image\/(jpeg|png|webp);base64,/i.test(imageDataUrl)
    ) {
      return c.json(
        { error: "Please upload a JPEG, PNG, or WebP image" },
        400,
      );
    }

    if (estimateDataUrlBytes(imageDataUrl) > MAX_IMAGE_BYTES) {
      return c.json({ error: "Image must be 5 MB or smaller" }, 413);
    }

    const inlineImage = parseDataUrl(imageDataUrl);
    if (!inlineImage) {
      return c.json(
        { error: "Please upload a JPEG, PNG, or WebP image" },
        400,
      );
    }

    const parsed = await generateGeminiJson({
      apiKey,
      model,
      systemInstruction: SYSTEM_PROMPT,
      userPrompt: USER_PROMPT,
      inlineImage,
      responseSchema: APPEARANCE_SCHEMA,
      temperature: 0.2,
    });

    const analysis = validateAppearance(parsed);
    if (!analysis) {
      return c.json(
        {
          error: "The AI returned an invalid image analysis",
          details: "Response failed schema validation",
        },
        502,
      );
    }

    return c.json({ analysis });
  } catch (error: unknown) {
    const mapped = asErrorResponse(error);
    return c.json(mapped.body, mapped.status);
  }
}
