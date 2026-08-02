export type WeatherData = {
  source: "open-meteo" | "local-fallback";
  location: {
    latitude: number;
    longitude: number;
    name: string;
  };
  current: {
    temperatureC: number | null;
    feelsLikeC: number | null;
    humidity: number | null;
    windKph: number | null;
    precipitationMm: number | null;
    weatherCode: number | null;
  };
  styleContext: {
    heatLevel: "mild" | "warm" | "hot" | "very-hot";
    humidityLevel: "comfortable" | "humid" | "oppressive";
    rainRisk: "low" | "medium" | "high";
    layerAdvice: string;
    fabricAdvice: string;
    outfitAdvice: string;
  };
  fallback: boolean;
  /** Legacy flat fields — filled by fitzApi for older UI/outfit prompts. */
  description?: string;
  temperature?: string;
  humidity?: string;
  rainChance?: string;
  outfitAdvice?: string;
  sourceNote?: string;
  checkedAt?: string;
  error?: string;
  details?: string;
};

/** Colour analysis from Gemini (/api/analyze-image). */
export type AppearanceAnalysis = {
  skinToneDepth?: string;
  undertone?: string;
  contrastLevel?: string;
  recommendedColors?: string[];
  avoidColors?: string[];
  stylingDirection?: string;
  confidenceNotes?: string[];
  /** Legacy aliases kept for outfit prompts / older profile data. */
  visiblePalette?: string[];
  dominantColour?: string;
  visibleSkinTone?: string;
  likelyUndertone?: string;
  recommendedColours?: string[];
  coloursToUseCarefully?: string[];
  reasoning?: string;
  lightingCaveat?: string;
};

export type GarmentClassification = {
  category: string;
  subtype: string;
  primaryColor: string;
  secondaryColors: string[];
  pattern: string;
  materialGuess: string;
  confidence: number;
  reason: string;
  /** Mapped Fitz wardrobe bucket (tops, bottoms, …) for existing UI. */
  wardrobeCategory?: string;
  label?: string;
};

export type OutfitItem = {
  id: string;
  name: string;
  image_url: string;
  category?: string;
  color?: string;
  style?: string[];
  storage_path?: string;
  price?: number | string;
  buy_url?: string;
};

export type Outfit = {
  name?: string;
  reason?: string;
  occasionFit?: string;
  weatherFit?: string;
  styleNotes?: string;
  ownedItems?: OutfitItem[];
  shopItems?: OutfitItem[];
  totalShopPrice?: number;
};

export type OutfitResult = {
  outfits?: Outfit[];
  error?: string;
  details?: unknown;
};

export type WardrobeResult = {
  items?: OutfitItem[];
  sourceNote?: string;
  error?: string;
  details?: unknown;
};

export type ApiError = {
  error?: string;
  details?: unknown;
};

export type TryOnResult = {
  imageUrl?: string;
  note?: string;
  outfitNames?: string[];
  error?: string;
  details?: unknown;
};

export type StyleAnalysis = {
  undertone: string;
  season: string;
  skinTone: string;
  palette: { name: string; hex: string }[];
  avoidColours: { name: string; hex: string }[];
  measurements: Record<string, string>;
  sizes: Record<string, string>;
  bodyShape: string;
  styleAdvice: string;
};

export function fitScoreFromLabels(occasionFit?: string, weatherFit?: string) {
  const map: Record<string, number> = { low: 70, medium: 85, high: 97 };
  const o = map[(occasionFit ?? "").toLowerCase()] ?? 80;
  const w = map[(weatherFit ?? "").toLowerCase()] ?? 80;
  return Math.round((o + w) / 2);
}
