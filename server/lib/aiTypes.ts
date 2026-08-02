/** Shared response types for free-tier Gemini + Open-Meteo endpoints. */

export type AppearanceAnalysisResult = {
  skinToneDepth:
    | "very-light"
    | "light"
    | "medium"
    | "tan"
    | "deep"
    | "uncertain";
  undertone: "warm" | "cool" | "neutral" | "uncertain";
  contrastLevel: "low" | "medium" | "high" | "uncertain";
  recommendedColors: string[];
  avoidColors: string[];
  stylingDirection: string;
  confidenceNotes: string[];
};

export type GarmentCategory =
  | "top"
  | "bottom"
  | "dress"
  | "outerwear"
  | "shoes"
  | "bag"
  | "accessory"
  | "set"
  | "unknown";

export type GarmentPattern =
  | "solid"
  | "striped"
  | "plaid"
  | "floral"
  | "graphic"
  | "textured"
  | "unknown";

export type GarmentClassificationResult = {
  category: GarmentCategory;
  subtype: string;
  primaryColor: string;
  secondaryColors: string[];
  pattern: GarmentPattern;
  materialGuess: string;
  confidence: number;
  reason: string;
};

export type WeatherStyleContext = {
  heatLevel: "mild" | "warm" | "hot" | "very-hot";
  humidityLevel: "comfortable" | "humid" | "oppressive";
  rainRisk: "low" | "medium" | "high";
  layerAdvice: string;
  fabricAdvice: string;
  outfitAdvice: string;
};

export type WeatherStylingResult = {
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
  styleContext: WeatherStyleContext;
  fallback: boolean;
};
