import type { AppearanceAnalysis, StyleAnalysis } from "./types";

const NAMED_COLOURS: Record<string, string> = {
  camel: "#c19a6b",
  terracotta: "#c0694a",
  sage: "#8aab8a",
  ivory: "#f5f0e8",
  olive: "#8a8a4a",
  blush: "#e8a898",
  chocolate: "#5c3d2e",
  navy: "#1e3a5f",
  cream: "#f5f0e8",
  white: "#f8f8f8",
  black: "#1a1a1a",
  grey: "#9a9aaa",
  gray: "#9a9aaa",
  rust: "#b5451b",
  coral: "#e07a5f",
  teal: "#2a9d8f",
  burgundy: "#6b2737",
  beige: "#d4b896",
  tan: "#d2b48c",
  gold: "#c9a227",
  mustard: "#c9a227",
  lavender: "#b8a9c9",
  mint: "#98d4bb",
  charcoal: "#36454f",
  denim: "#4a6fa5",
  blue: "#4a6fa5",
  green: "#6b8e6b",
  pink: "#e8a898",
  red: "#c0392b",
  yellow: "#f4d03f",
  orange: "#e67e22",
  purple: "#8e6bb0",
  brown: "#5c3d2e",
};

function colourToHex(name: string) {
  const key = name.toLowerCase().replace(/[^a-z]/g, "");
  for (const [token, hex] of Object.entries(NAMED_COLOURS)) {
    if (key.includes(token)) return hex;
  }
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 45%, 55%)`;
}

function undertoneToSeason(undertone?: string) {
  switch ((undertone ?? "").toLowerCase()) {
    case "warm":
      return "Spring / Autumn";
    case "cool":
      return "Summer / Winter";
    case "neutral":
      return "Universal";
    default:
      return "Pending analysis";
  }
}

function skinToneLabel(depth?: string) {
  if (!depth || depth === "uncertain") return "Uncertain (lighting-sensitive)";
  return depth
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Normalize Gemini + legacy analysis shapes into one object for UI and outfit prompts. */
export function normalizeAppearanceAnalysis(
  raw: AppearanceAnalysis | null | undefined,
): AppearanceAnalysis | null {
  if (!raw) return null;

  const undertone = raw.undertone ?? raw.likelyUndertone ?? "uncertain";
  const recommended =
    raw.recommendedColors ?? raw.recommendedColours ?? [];
  const avoid = raw.avoidColors ?? raw.coloursToUseCarefully ?? [];
  const notes = raw.confidenceNotes ?? [];
  const notesText = notes.filter(Boolean).join(" ");

  return {
    skinToneDepth: raw.skinToneDepth ?? "uncertain",
    undertone,
    contrastLevel: raw.contrastLevel ?? "uncertain",
    recommendedColors: recommended,
    avoidColors: avoid,
    stylingDirection: raw.stylingDirection ?? "",
    confidenceNotes: notes,
    visibleSkinTone: raw.visibleSkinTone ?? skinToneLabel(raw.skinToneDepth),
    likelyUndertone: undertone,
    recommendedColours: recommended,
    coloursToUseCarefully: avoid,
    reasoning: raw.reasoning ?? notesText,
    lightingCaveat: raw.lightingCaveat ?? notesText,
    visiblePalette: raw.visiblePalette ?? recommended.slice(0, 5),
    dominantColour: raw.dominantColour ?? recommended[0],
  };
}

export function toStyleAnalysis(analysis: AppearanceAnalysis): StyleAnalysis {
  const normalized = normalizeAppearanceAnalysis(analysis) ?? analysis;
  const undertone = normalized.undertone ?? normalized.likelyUndertone ?? "uncertain";
  const recommended =
    normalized.recommendedColors ?? normalized.recommendedColours ?? [];
  const avoid =
    normalized.avoidColors ?? normalized.coloursToUseCarefully ?? [];
  const notes = (normalized.confidenceNotes ?? []).filter(Boolean).join(" ");

  return {
    undertone: undertone.charAt(0).toUpperCase() + undertone.slice(1),
    season: undertoneToSeason(undertone),
    skinTone:
      normalized.visibleSkinTone ?? skinToneLabel(normalized.skinToneDepth),
    palette: recommended.map((name) => ({
      name,
      hex: colourToHex(name),
    })),
    avoidColours: avoid.map((name) => ({
      name,
      hex: colourToHex(name),
    })),
    measurements: {},
    sizes: {},
    bodyShape: "",
    styleAdvice: [normalized.stylingDirection, notes]
      .filter(Boolean)
      .join(" "),
  };
}

export function appearanceFromProfile(profile: {
  undertone?: string;
  season?: string;
  skinTone?: string;
  palette?: { name: string; hex: string }[];
  avoidColours?: { name: string; hex: string }[];
  styleAdvice?: string;
}): AppearanceAnalysis | null {
  if (!profile.undertone && !profile.skinTone && !profile.styleAdvice) {
    return null;
  }
  return normalizeAppearanceAnalysis({
    undertone: profile.undertone?.toLowerCase(),
    likelyUndertone: profile.undertone?.toLowerCase(),
    visibleSkinTone: profile.skinTone,
    skinToneDepth: undefined,
    recommendedColors: profile.palette?.map((c) => c.name),
    recommendedColours: profile.palette?.map((c) => c.name),
    avoidColors: profile.avoidColours?.map((c) => c.name),
    coloursToUseCarefully: profile.avoidColours?.map((c) => c.name),
    stylingDirection: profile.styleAdvice,
    confidenceNotes: [],
  });
}
