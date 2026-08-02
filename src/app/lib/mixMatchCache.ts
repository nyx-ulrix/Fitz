import type { Outfit, OutfitItem } from "./types";

export type MixMatchCategoryId =
  | "tops"
  | "bottoms"
  | "dresses"
  | "shoes"
  | "accessories"
  | "outerwear"
  | "bags";

export type MixMatchSelection = Partial<
  Record<MixMatchCategoryId, OutfitItem | null>
>;

export type MixMatchLocks = Partial<Record<MixMatchCategoryId, boolean>>;

export type MixMatchCache = {
  selected: MixMatchSelection;
  locked: MixMatchLocks;
  outfits: Outfit[];
  outfitIndex: number;
  updatedAt: number;
};

const CACHE_KEY = "fitz:mix-match-cache";

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function readMixMatchCache(): MixMatchCache | null {
  if (!canUseStorage()) return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MixMatchCache;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      selected: parsed.selected ?? {},
      locked: parsed.locked ?? {},
      outfits: Array.isArray(parsed.outfits) ? parsed.outfits : [],
      outfitIndex:
        typeof parsed.outfitIndex === "number" && parsed.outfitIndex >= 0
          ? parsed.outfitIndex
          : 0,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeMixMatchCache(patch: Partial<MixMatchCache>) {
  if (!canUseStorage()) return;
  try {
    const current = readMixMatchCache() ?? {
      selected: {},
      locked: {},
      outfits: [],
      outfitIndex: 0,
      updatedAt: Date.now(),
    };
    const next: MixMatchCache = {
      ...current,
      ...patch,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota / private mode failures.
  }
}

export function clearMixMatchOutfitsCache() {
  writeMixMatchCache({ outfits: [], outfitIndex: 0 });
}

export function clearMixMatchCache() {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}
