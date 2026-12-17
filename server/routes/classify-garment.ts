import type { Context } from "hono";
import { geminiKey } from "../lib/aiKeys.js";
import { GEMINI_MODEL_CLASSIFY } from "../lib/env.js";
import type {
  GarmentCategory,
  GarmentClassificationResult,
  GarmentPattern,
} from "../lib/aiTypes.js";
import {
  SchemaType,
  asErrorResponse,
  fetchImageAsInlineData,
  generateGeminiJson,
  geminiConfigError,
  resolveGeminiModel,
  type ResponseSchema,
} from "../lib/gemini.js";
import { getStringArray, isRecord } from "../lib/utils.js";

const CATEGORIES = [
  "top",
  "bottom",
  "dress",
  "outerwear",
  "shoes",
  "bag",
  "accessory",
  "set",
  "unknown",
] as const;

const PATTERNS = [
  "solid",
  "striped",
  "plaid",
  "floral",
  "graphic",
  "textured",
  "unknown",
] as const;

const MAX_SECONDARY_COLORS = 6;

const CLASSIFY_SCHEMA: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    category: {
      type: SchemaType.STRING,
      format: "enum",
      enum: [...CATEGORIES],
    },
    subtype: { type: SchemaType.STRING },
    primaryColor: { type: SchemaType.STRING },
    secondaryColors: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    pattern: {
      type: SchemaType.STRING,
      format: "enum",
      enum: [...PATTERNS],
    },
    materialGuess: { type: SchemaType.STRING },
    confidence: { type: SchemaType.NUMBER },
    reason: { type: SchemaType.STRING },
  },
  required: [
    "category",
    "subtype",
    "primaryColor",
    "secondaryColors",
    "pattern",
    "materialGuess",
    "confidence",
    "reason",
  ],
};

const SYSTEM_PROMPT =
  "You classify a garment image into a strict wardrobe taxonomy using only visible garment attributes. Do not infer price, brand authenticity, social class, wearer identity, gender, ethnicity, or any non-visible sensitive trait. If the image is unclear or category is ambiguous, return category='unknown'. Return JSON only.";

/** Map Gemini taxonomy → Fitz wardrobe category ids used by the UI. */
export function toWardrobeCategoryId(category: GarmentCategory): string {
  switch (category) {
    case "top":
      return "tops";
    case "bottom":
      return "bottoms";
    case "dress":
      return "dresses";
    case "outerwear":
      return "outerwear";
    case "shoes":
      return "shoes";
    case "bag":
      return "bags";
    case "accessory":
      return "accessories";
    case "set":
      return "dresses";
    case "unknown":
    default:
      return "tops";
  }
}

function normalizeCategory(value: unknown): GarmentCategory {
  if (typeof value !== "string") return "unknown";
  const lower = value.trim().toLowerCase();
  if ((CATEGORIES as readonly string[]).includes(lower)) {
    return lower as GarmentCategory;
  }
  // Tolerate plural / legacy labels from older prompts
  if (/tops?|shirt|tee|blouse|polo/.test(lower)) return "top";
  if (/bottoms?|jean|pant|trouser|short|skirt/.test(lower)) return "bottom";
  if (/dresses?/.test(lower)) return "dress";
  if (/outerwear|jacket|coat|blazer|cardigan/.test(lower)) return "outerwear";
  if (/shoes?|sneaker|boot|sandal|loafer/.test(lower)) return "shoes";
  if (/bags?|tote|clutch/.test(lower)) return "bag";
  if (/accessor|belt|hat|scarf|jewel/.test(lower)) return "accessory";
  if (/set|suit|coord/.test(lower)) return "set";
  return "unknown";
}

function normalizePattern(value: unknown): GarmentPattern {
  if (typeof value !== "string") return "unknown";
  const lower = value.trim().toLowerCase();
  return (PATTERNS as readonly string[]).includes(lower)
    ? (lower as GarmentPattern)
    : "unknown";
}

function normalizeConfidence(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n > 1 && n <= 100) return Math.min(1, Math.max(0, n / 100));
  return Math.min(1, Math.max(0, n));
}

function validateClassification(
  raw: unknown,
): GarmentClassificationResult | null {
  if (!isRecord(raw)) return null;

  const category = normalizeCategory(raw.category);
  return {
    category,
    subtype:
      typeof raw.subtype === "string" && raw.subtype.trim()
        ? raw.subtype.trim()
        : "Unknown",
    primaryColor:
      typeof raw.primaryColor === "string" && raw.primaryColor.trim()
        ? raw.primaryColor.trim()
        : "unknown",
    secondaryColors: getStringArray(raw.secondaryColors)
      .map((c) => c.trim())
      .filter(Boolean)
      .slice(0, MAX_SECONDARY_COLORS),
    pattern: normalizePattern(raw.pattern),
    materialGuess:
      typeof raw.materialGuess === "string" ? raw.materialGuess.trim() : "",
    confidence: normalizeConfidence(raw.confidence),
    reason: typeof raw.reason === "string" ? raw.reason.trim() : "",
  };
}

export async function classifyGarmentRoute(c: Context) {
  try {
    const apiKey = geminiKey(c);
    if (!apiKey) return c.json(geminiConfigError(), 401);

    const model = resolveGeminiModel(GEMINI_MODEL_CLASSIFY, "gemini-2.5-flash");

    const body: unknown = await c.req.json();
    if (!isRecord(body)) {
      return c.json({ error: "Request body must be a JSON object" }, 400);
    }

    const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl : "";
    const itemName =
      typeof body.name === "string" ? body.name : "Clothing item";

    if (!imageUrl.trim()) {
      return c.json({ error: "imageUrl is required" }, 400);
    }

    const inlineImage = await fetchImageAsInlineData(imageUrl);
    if (!inlineImage) {
      return c.json(
        { error: "Garment image must be JPEG, PNG, or WebP" },
        400,
      );
    }

    const parsed = await generateGeminiJson({
      apiKey,
      model,
      systemInstruction: SYSTEM_PROMPT,
      userPrompt: `Classify this garment image${itemName ? ` (hint name: "${itemName}")` : ""}.

Return JSON only with:
{
  "category": "top | bottom | dress | outerwear | shoes | bag | accessory | set | unknown",
  "subtype": "short human label such as T-shirt or Jeans",
  "primaryColor": "main visible colour name",
  "secondaryColors": ["optional secondary colour names"],
  "pattern": "solid | striped | plaid | floral | graphic | textured | unknown",
  "materialGuess": "brief material guess from visible cues",
  "confidence": 0.0,
  "reason": "brief reason"
}

confidence must be between 0 and 1. No markdown.`,
      inlineImage,
      responseSchema: CLASSIFY_SCHEMA,
      temperature: 0.1,
    });

    const classification = validateClassification(parsed);
    if (!classification) {
      return c.json(
        {
          error: "Invalid classification response",
          details: "Response failed schema validation",
        },
        502,
      );
    }

    // Include wardrobeCategory + label for existing WardrobeScreen drag-retag flow.
    return c.json({
      ...classification,
      wardrobeCategory: toWardrobeCategoryId(classification.category),
      label: classification.subtype,
    });
  } catch (error: unknown) {
    const mapped = asErrorResponse(error);
    return c.json(mapped.body, mapped.status);
  }
}
