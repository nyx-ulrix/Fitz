import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ImageIcon, Lock, LockOpen, RefreshCw, Sparkles, Wand2, X, Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Outfit, OutfitItem } from "../lib/types";
import { useApp } from "../context/AppContext";
import { generateTryOn } from "../lib/fitzApi";
import { OutfitTryOnSheet } from "./OutfitTryOnSheet";
import {
  readMixMatchCache,
  writeMixMatchCache,
} from "../lib/mixMatchCache";

type CategoryId =
  | "tops"
  | "bottoms"
  | "dresses"
  | "shoes"
  | "accessories"
  | "outerwear"
  | "bags";

type CategoryDef = {
  id: CategoryId;
  label: string;
};

const CATEGORY_DEFS: CategoryDef[] = [
  { id: "tops", label: "Tops" },
  { id: "bottoms", label: "Bottoms" },
  { id: "dresses", label: "Dresses" },
  { id: "shoes", label: "Shoes" },
  { id: "accessories", label: "Accessories" },
  { id: "outerwear", label: "Outerwear" },
  { id: "bags", label: "Bags" },
];

function normalizeCategory(category?: string, name?: string): CategoryId {
  const value = (category ?? "").toLowerCase().trim();
  if (value === "top" || value === "tops") return "tops";
  if (value === "bottom" || value === "bottoms") return "bottoms";
  if (value === "dress" || value === "dresses") return "dresses";
  if (value === "shoe" || value === "shoes") return "shoes";
  if (value === "accessory" || value === "accessories") return "accessories";
  if (value === "outerwear") return "outerwear";
  if (value === "bag" || value === "bags") return "bags";

  const haystack = `${category ?? ""} ${name ?? ""}`.toLowerCase();
  if (/(dress)/.test(haystack)) return "dresses";
  if (/(jacket|coat|blazer|cardigan|overshirt|outerwear)/.test(haystack)) return "outerwear";
  if (/(bag|purse|tote)/.test(haystack)) return "bags";
  if (/(shoe|sneaker|loafer|boot|sandal|heel)/.test(haystack)) return "shoes";
  if (/(jean|trouser|pant|chino|skirt|shorts)/.test(haystack)) return "bottoms";
  if (/(t-shirt|tee|shirt|blouse|polo|sweater|hoodie|tank|\btop\b)/.test(haystack)) return "tops";
  return "accessories";
}

function groupByCategory(items: OutfitItem[]) {
  const groups: Record<CategoryId, OutfitItem[]> = {
    tops: [],
    bottoms: [],
    dresses: [],
    shoes: [],
    accessories: [],
    outerwear: [],
    bags: [],
  };
  for (const item of items) {
    groups[normalizeCategory(item.category, item.name)].push(item);
  }
  return groups;
}

function outfitToCategoryMap(outfit: Outfit): Partial<Record<CategoryId, OutfitItem>> {
  const map: Partial<Record<CategoryId, OutfitItem>> = {};
  for (const item of outfit.ownedItems ?? []) {
    const key = normalizeCategory(item.category, item.name);
    if (!map[key]) map[key] = item;
  }
  return map;
}

function GarmentFrame({
  item,
  label,
  empty = false,
  bordered = true,
}: {
  item?: OutfitItem | null;
  label: string;
  empty?: boolean;
  bordered?: boolean;
}) {
  return (
    <div
      className="relative overflow-hidden w-full aspect-square"
      style={{
        background: "#ffffff",
        borderRadius: bordered ? 16 : 0,
        border: bordered
          ? empty
            ? "1.5px dashed var(--border)"
            : "1.5px solid var(--border)"
          : "none",
        boxShadow: bordered && !empty ? "0 8px 24px rgba(12,5,6,0.08)" : "none",
      }}
    >
      {item?.image_url ? (
        <img
          src={item.image_url}
          alt={item.name}
          className="absolute inset-0 h-full w-full object-contain"
          draggable={false}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-3 text-center">
          <p
            className="text-[0.65rem] uppercase tracking-[0.08em]"
            style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)", fontWeight: 600 }}
          >
            {label}
          </p>
          <p className="text-xs" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
            {empty ? "No items yet" : item?.name ?? "—"}
          </p>
        </div>
      )}
      {item?.image_url && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 px-3 py-2"
          style={{ background: "linear-gradient(to top, rgba(12,5,6,0.72), transparent)" }}
        >
          <p
            className="text-[0.65rem] uppercase tracking-[0.08em]"
            style={{ color: "rgba(251,245,246,0.8)", fontFamily: "var(--font-body)", fontWeight: 600 }}
          >
            {label}
          </p>
          <p className="truncate text-sm" style={{ color: "white", fontFamily: "var(--font-body)", fontWeight: 600 }}>
            {item.name}
          </p>
        </div>
      )}
    </div>
  );
}

function CategorySwipeBox({
  label,
  items,
  selectedId,
  onSelect,
  locked = false,
  onToggleLock,
  className = "",
}: {
  label: string | ((item: OutfitItem | null) => string);
  items: OutfitItem[];
  selectedId: string | null;
  onSelect: (item: OutfitItem | null) => void;
  locked?: boolean;
  onToggleLock?: () => void;
  className?: string;
}) {
  const SHORT_TAP_MS = 220;
  const itemsKey = items.map((item) => item.id).join(",");
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "center",
    axis: "x",
    loop: items.length > 1 && !locked,
    skipSnaps: false,
    containScroll: "trimSnaps",
    watchDrag: !locked,
    dragFree: false,
  });
  const [showPicker, setShowPicker] = useState(false);
  const pointerStart = useRef<{ x: number; y: number; t: number } | null>(null);

  const onCarouselSelect = useCallback(() => {
    if (!emblaApi) return;
    onSelect(items[emblaApi.selectedScrollSnap()] ?? null);
  }, [emblaApi, items, onSelect]);

  useEffect(() => {
    if (!emblaApi) return;
    onCarouselSelect();
    emblaApi.on("select", onCarouselSelect);
    emblaApi.on("reInit", onCarouselSelect);
    return () => {
      emblaApi.off("select", onCarouselSelect);
      emblaApi.off("reInit", onCarouselSelect);
    };
  }, [emblaApi, onCarouselSelect]);

  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.reInit({
      align: "center",
      axis: "x",
      loop: items.length > 1 && !locked,
      skipSnaps: false,
      containScroll: "trimSnaps",
      watchDrag: !locked,
      dragFree: false,
    });
  }, [emblaApi, locked, itemsKey, items.length]);

  useEffect(() => {
    if (!emblaApi || items.length === 0) return;
    const currentId = items[emblaApi.selectedScrollSnap()]?.id;
    if (selectedId && selectedId !== currentId) {
      const idx = items.findIndex((item) => item.id === selectedId);
      if (idx >= 0) emblaApi.scrollTo(idx, true);
    }
  }, [emblaApi, items, selectedId, itemsKey]);

  const openPickerIfShortTap = (clientX: number, clientY: number) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (locked || !start || items.length === 0) return;
    const elapsed = performance.now() - start.t;
    const moved = Math.hypot(clientX - start.x, clientY - start.y);
    if (elapsed <= SHORT_TAP_MS && moved < 8) setShowPicker(true);
  };

  const resolveLabel = (item: OutfitItem | null) =>
    typeof label === "function" ? label(item) : label;

  const pickItem = (item: OutfitItem) => {
    onSelect(item);
    const idx = items.findIndex((entry) => entry.id === item.id);
    if (idx >= 0) emblaApi?.scrollTo(idx);
    setShowPicker(false);
  };

  // Hide empty category grids entirely.
  if (items.length === 0) return null;

  const activeItem =
    items.find((item) => item.id === selectedId) ?? items[0] ?? null;
  const frameLabel = resolveLabel(activeItem);

  return (
    <div className={`relative ${className}`}>
      <div
        className="overflow-hidden rounded-2xl"
        ref={emblaRef}
        style={{
          background: "#ffffff",
          border: locked ? "2px solid var(--accent)" : "1.5px solid var(--border)",
          boxShadow: locked
            ? "0 0 0 1px rgba(220,104,131,0.2), 0 8px 24px rgba(12,5,6,0.08)"
            : "0 8px 24px rgba(12,5,6,0.08)",
          touchAction: locked ? "none" : "pan-y",
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          pointerStart.current = { x: e.clientX, y: e.clientY, t: performance.now() };
        }}
        onPointerUp={(e) => openPickerIfShortTap(e.clientX, e.clientY)}
        onPointerCancel={() => {
          pointerStart.current = null;
        }}
      >
        <div className="flex">
          {items.map((item) => (
            <div key={item.id} className="min-w-0 flex-[0_0_100%]">
              <GarmentFrame
                item={item}
                label={resolveLabel(item)}
                bordered={false}
              />
            </div>
          ))}
        </div>
      </div>

      {onToggleLock && (
        <button
          type="button"
          aria-label={locked ? `Unlock ${frameLabel}` : `Lock ${frameLabel} as must-wear`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleLock();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-10 flex items-center justify-center"
          style={{
            right: 10,
            bottom: 10,
            width: 28,
            height: 28,
            background: "transparent",
            border: "none",
            padding: 0,
          }}
        >
          {locked ? (
            <Lock
              size={18}
              style={{ color: "var(--accent)", filter: "drop-shadow(0 1px 2px rgba(12,5,6,0.35))" }}
              strokeWidth={2.4}
            />
          ) : (
            <LockOpen
              size={18}
              style={{ color: "rgba(255,255,255,0.95)", filter: "drop-shadow(0 1px 2px rgba(12,5,6,0.55))" }}
              strokeWidth={2.2}
            />
          )}
        </button>
      )}

      <AnimatePresence>
        {showPicker && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40"
              style={{ background: "rgba(12,5,6,0.45)", backdropFilter: "blur(4px)" }}
              onClick={() => setShowPicker(false)}
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 z-50 rounded-t-3xl overflow-hidden"
              style={{ background: "var(--card)", maxHeight: "75vh", display: "flex", flexDirection: "column" }}
            >
              <div className="px-5 pt-4 pb-3 flex-shrink-0">
                <div className="w-10 h-1 rounded-full mx-auto mb-4" style={{ background: "var(--border)" }} />
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.2rem", color: "var(--foreground)", fontWeight: 700 }}>
                      {frameLabel}
                    </h2>
                    <p className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
                      Tap an item to select it · {items.length} available
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPicker(false)}
                    className="w-8 h-8 rounded-full flex items-center justify-center"
                    style={{ background: "var(--background)", border: "1px solid var(--border)" }}
                  >
                    <X size={14} style={{ color: "var(--foreground)" }} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-5 pb-6" style={{ scrollbarWidth: "none" }}>
                <div className="grid grid-cols-3 gap-2.5">
                  {items.map((item) => {
                    const isSelected = selectedId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => pickItem(item)}
                        className="rounded-2xl overflow-hidden text-left relative"
                        style={{
                          background: "var(--background)",
                          border: isSelected ? "2px solid var(--accent)" : "1.5px solid var(--border)",
                        }}
                      >
                        {isSelected && (
                          <div
                            className="absolute top-1.5 right-1.5 z-10 w-5 h-5 rounded-full flex items-center justify-center"
                            style={{ background: "var(--accent)" }}
                          >
                            <Check size={10} color="white" />
                          </div>
                        )}
                        <div style={{ aspectRatio: "1 / 1" }}>
                          {item.image_url ? (
                            <img src={item.image_url} alt={item.name} className="w-full h-full object-contain" />
                          ) : (
                            <div
                              className="w-full h-full flex items-center justify-center text-xs px-2 text-center"
                              style={{ background: "var(--muted)", color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}
                            >
                              {item.name}
                            </div>
                          )}
                        </div>
                        <div className="px-2 py-1.5">
                          <p className="text-xs truncate" style={{ fontFamily: "var(--font-body)", fontWeight: 600, color: "var(--foreground)" }}>
                            {item.name}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

interface WardrobePairingCarouselProps {
  items: OutfitItem[];
  loading?: boolean;
  generating?: boolean;
  generateError?: string | null;
  outfits?: Outfit[];
  onDressMe: (details: {
    occasion: string;
    stylePreference: string;
    mustWearItem?: string;
    mustWearItemIds?: string[];
  }) => Promise<void> | void;
  onMaybeNot: () => void;
  onSelectionChange?: (items: OutfitItem[]) => void;
  /** When true, Dress me / Try it on explain Agnes AI is down. */
  agnesUnavailable?: boolean;
}

export function WardrobePairingCarousel({
  items,
  loading = false,
  generating = false,
  generateError = null,
  outfits = [],
  onDressMe,
  onMaybeNot,
  onSelectionChange,
  agnesUnavailable = false,
}: WardrobePairingCarouselProps) {
  const { photoDataUrl } = useApp();
  const wardrobeGroups = useMemo(() => groupByCategory(items), [items]);
  const outfitMode = outfits.length > 0;
  const cached = useMemo(() => readMixMatchCache(), []);

  const [selected, setSelected] = useState<Partial<Record<CategoryId, OutfitItem | null>>>(
    () => cached?.selected ?? {},
  );
  const [locked, setLocked] = useState<Partial<Record<CategoryId, boolean>>>(
    () => cached?.locked ?? {},
  );
  const [showDressSheet, setShowDressSheet] = useState(false);

  // Esc closes the Dress me dialog (the AI key popup above it handles Esc first).
  useEffect(() => {
    if (!showDressSheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowDressSheet(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showDressSheet]);
  const [prompt, setPrompt] = useState("");
  const [tryOnLoading, setTryOnLoading] = useState(false);
  const [tryOnError, setTryOnError] = useState<string | null>(null);
  const [tryOnImage, setTryOnImage] = useState<string | null>(null);
  const [tryOnPieces, setTryOnPieces] = useState<string[]>([]);
  const [tryOnNote, setTryOnNote] = useState<string | null>(null);
  const [outfitIndex, setOutfitIndex] = useState(() => cached?.outfitIndex ?? 0);

  /** Unique pieces per category across generated outfits — swipe only inside that category box. */
  const outfitGroups = useMemo(() => {
    const grouped: Record<CategoryId, OutfitItem[]> = {
      tops: [],
      bottoms: [],
      dresses: [],
      shoes: [],
      accessories: [],
      outerwear: [],
      bags: [],
    };
    const seen: Record<CategoryId, Set<string>> = {
      tops: new Set(),
      bottoms: new Set(),
      dresses: new Set(),
      shoes: new Set(),
      accessories: new Set(),
      outerwear: new Set(),
      bags: new Set(),
    };

    for (const outfit of outfits) {
      const slots = outfitToCategoryMap(outfit);
      for (const def of CATEGORY_DEFS) {
        const item = slots[def.id];
        if (!item || seen[def.id].has(item.id)) continue;
        seen[def.id].add(item.id);
        grouped[def.id].push(item);
      }
    }

    for (const def of CATEGORY_DEFS) {
      const lockedItem = locked[def.id] ? selected[def.id] : null;
      if (lockedItem && !seen[def.id].has(lockedItem.id)) {
        grouped[def.id].unshift(lockedItem);
        seen[def.id].add(lockedItem.id);
      }
    }

    return grouped;
  }, [outfits, locked, selected]);

  const groups = outfitMode ? outfitGroups : wardrobeGroups;

  const upperBodyItems = useMemo(() => {
    // Merge tops + dresses into one swipe lane (dresses follow tops).
    return [...groups.tops, ...groups.dresses];
  }, [groups.tops, groups.dresses]);

  // Always suggest one piece per category that has items (wardrobe browse mode).
  useEffect(() => {
    if (outfitMode) return;

    setSelected((prev) => {
      const next: Partial<Record<CategoryId, OutfitItem | null>> = { ...prev };
      let changed = false;

      const ensurePick = (id: CategoryId) => {
        const list = wardrobeGroups[id];
        if (list.length === 0) {
          if (next[id]) {
            next[id] = null;
            changed = true;
          }
          return;
        }
        const current = next[id];
        if (current && list.some((item) => item.id === current.id)) return;
        if (locked[id] && current) return;
        next[id] = list[0];
        changed = true;
      };

      for (const def of CATEGORY_DEFS) {
        if (def.id === "tops" || def.id === "dresses") continue;
        ensurePick(def.id);
      }

      // One upper-body suggestion: prefer a top, otherwise a dress.
      const topList = wardrobeGroups.tops;
      const dressList = wardrobeGroups.dresses;
      const currentUpper = next.dresses ?? next.tops;
      const upperStillValid =
        (next.tops && topList.some((item) => item.id === next.tops!.id)) ||
        (next.dresses && dressList.some((item) => item.id === next.dresses!.id));

      if (!upperStillValid || !currentUpper) {
        const topLocked = Boolean(locked.tops && next.tops);
        const dressLocked = Boolean(locked.dresses && next.dresses);
        if (!topLocked && !dressLocked) {
          if (topList.length > 0) {
            next.tops = topList[0];
            next.dresses = null;
            changed = true;
          } else if (dressList.length > 0) {
            next.dresses = dressList[0];
            next.tops = null;
            changed = true;
          } else if (next.tops || next.dresses) {
            next.tops = null;
            next.dresses = null;
            changed = true;
          }
        }
      } else if (next.tops && next.dresses) {
        // Keep a single upper-body pick in the merged lane.
        next.dresses = null;
        changed = true;
      }

      return changed ? next : prev;
    });
  }, [outfitMode, wardrobeGroups, locked]);

  const selectedItems = useMemo(() => {
    const picks: OutfitItem[] = [];
    const upper = selected.dresses ?? selected.tops;
    if (upper) picks.push(upper);
    for (const id of [
      "bottoms",
      "shoes",
      "accessories",
      "outerwear",
      "bags",
    ] as const) {
      const item = selected[id];
      if (item && item.id !== upper?.id) picks.push(item);
    }
    return picks;
  }, [selected]);

  useEffect(() => {
    onSelectionChange?.(selectedItems);
  }, [selectedItems, onSelectionChange]);

  // Persist current clothes + locks (and look index) for reload / Maybe not.
  useEffect(() => {
    writeMixMatchCache({
      selected,
      locked,
      outfitIndex,
    });
  }, [selected, locked, outfitIndex]);

  const outfitSetKey = useMemo(
    () =>
      outfits
        .map((outfit) => `${outfit.name ?? ""}:${(outfit.ownedItems ?? []).map((item) => item.id).join(",")}`)
        .join("|"),
    [outfits],
  );

  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const isFirstMountRef = useRef(true);

  const applyLook = useCallback(
    (index: number) => {
      const outfit = outfits[index];
      if (!outfit) return;
      setOutfitIndex(index);
      const slots = outfitToCategoryMap(outfit);
      setSelected((prev) => {
        const next: Partial<Record<CategoryId, OutfitItem | null>> = { ...prev };
        for (const def of CATEGORY_DEFS) {
          if (lockedRef.current[def.id] && prev[def.id]) continue;
          next[def.id] = slots[def.id] ?? null;
        }
        // Tops + dresses share one lane — keep only one upper-body pick.
        if (next.dresses && next.tops) {
          if (lockedRef.current.tops && prev.tops) next.dresses = null;
          else next.tops = null;
        }
        return next;
      });
    },
    [outfits],
  );

  useEffect(() => {
    if (outfits.length === 0) return;
    setShowDressSheet(false);
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      // Keep cached clothes when hydrating a previous dress-me session.
      if (cached?.outfits?.length) {
        setOutfitIndex(Math.min(cached.outfitIndex ?? 0, outfits.length - 1));
        return;
      }
    }
    applyLook(0);
  }, [outfitSetKey, outfits.length, applyLook, cached]);

  const handleSelect = useCallback((categoryId: CategoryId, item: OutfitItem | null) => {
    setSelected((prev) => {
      if (prev[categoryId]?.id === item?.id) return prev;
      return { ...prev, [categoryId]: item };
    });
  }, []);

  /** Tops + dresses share one grid; selecting one clears the other. */
  const handleUpperBodySelect = useCallback((item: OutfitItem | null) => {
    if (!item) {
      setSelected((prev) => ({ ...prev, tops: null, dresses: null }));
      return;
    }
    const category = normalizeCategory(item.category, item.name);
    setSelected((prev) => {
      if (category === "dresses") {
        if (prev.dresses?.id === item.id && !prev.tops) return prev;
        return { ...prev, dresses: item, tops: null };
      }
      if (prev.tops?.id === item.id && !prev.dresses) return prev;
      return { ...prev, tops: item, dresses: null };
    });
  }, []);

  const handleToggleLock = useCallback((categoryId: CategoryId) => {
    setLocked((prev) => ({ ...prev, [categoryId]: !prev[categoryId] }));
  }, []);

  const handleUpperBodyToggleLock = useCallback(() => {
    const current = selected.dresses ?? selected.tops;
    const category = current
      ? normalizeCategory(current.category, current.name)
      : groups.tops.length > 0
        ? "tops"
        : "dresses";
    if (category !== "tops" && category !== "dresses") return;
    setLocked((prev) => ({ ...prev, [category]: !prev[category] }));
  }, [selected.dresses, selected.tops, groups.tops.length]);

  const upperBodySelectedId = selected.dresses?.id ?? selected.tops?.id ?? null;
  const upperBodyLocked = Boolean(
    (selected.dresses && locked.dresses) ||
      (selected.tops && locked.tops) ||
      (!selected.dresses && !selected.tops && (locked.tops || locked.dresses)),
  );

  const leftHasItems =
    upperBodyItems.length > 0 ||
    groups.bottoms.length > 0 ||
    groups.shoes.length > 0;
  const rightHasItems =
    groups.outerwear.length > 0 ||
    groups.accessories.length > 0 ||
    groups.bags.length > 0;
  const bothColumns = leftHasItems && rightHasItems;
  const columnClass = bothColumns
    ? "flex flex-col gap-2 min-w-0 flex-1 max-w-[50%]"
    : "flex flex-col gap-2 min-w-0 w-1/2 max-w-[50%]";

  const mustWearItems = useMemo(() => {
    const picks: OutfitItem[] = [];
    for (const def of CATEGORY_DEFS) {
      if (!locked[def.id]) continue;
      const item = selected[def.id];
      if (item) picks.push(item);
    }
    return picks;
  }, [locked, selected]);

  const handleMaybeNot = () => {
    // Freeze on-screen clothes as the new current selection, then clear dress-me outfits.
    writeMixMatchCache({
      selected,
      locked,
      outfits: [],
      outfitIndex: 0,
    });
    onMaybeNot();
  };

  const handleTryOn = async () => {
    if (agnesUnavailable) {
      setTryOnError(
        "Try it on is unavailable because Agnes AI is down. Please try again later.",
      );
      return;
    }
    if (!photoDataUrl) {
      setTryOnError("Add a profile photo first to try clothes on.");
      return;
    }
    if (selectedItems.length === 0) {
      setTryOnError("Pick garments first, or generate outfits with Dress me.");
      return;
    }

    setTryOnLoading(true);
    setTryOnError(null);
    setTryOnImage(null);
    setTryOnNote(null);

    try {
      const pieces = selectedItems.map((item) => item.name);
      const data = await generateTryOn({
        personImage: photoDataUrl,
        outfitName: outfitMode
          ? outfits[outfitIndex]?.name ?? "Styled look"
          : "Mix & match look",
        garments: selectedItems.map((item) => ({
          name: item.name,
          imageUrl: item.image_url,
        })),
      });
      if (!data.imageUrl) throw new Error("No image returned");
      setTryOnImage(data.imageUrl);
      setTryOnPieces(pieces);
      setTryOnNote(data.note ?? null);
    } catch (err: unknown) {
      setTryOnError(
        err instanceof Error ? err.message : "Could not generate the try-on image",
      );
    } finally {
      setTryOnLoading(false);
    }
  };

  const handleDressSubmit = async () => {
    if (agnesUnavailable) {
      setShowDressSheet(false);
      return;
    }
    const value = prompt.trim();
    await onDressMe({
      occasion: value || "Everyday",
      stylePreference: value || "Clean casual",
      mustWearItem:
        mustWearItems.map((item) => item.name).join(", ") || undefined,
      mustWearItemIds: mustWearItems.map((item) => item.id),
    });
    setShowDressSheet(false);
  };

  if (loading) {
    return (
      <div className="mb-5">
        <div className="mb-3 px-5">
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.15rem", color: "var(--foreground)", fontWeight: 700 }}>
            Mix & match
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
            Loading your wardrobe…
          </p>
        </div>
        <div className="w-full grid grid-cols-[1fr_0.72fr] gap-2 px-5">
          <div className="flex flex-col gap-2">
            <div className="aspect-square animate-pulse rounded-2xl" style={{ background: "var(--muted)" }} />
            <div className="aspect-square animate-pulse rounded-2xl" style={{ background: "var(--muted)" }} />
          </div>
          <div className="animate-pulse rounded-2xl" style={{ background: "var(--muted)" }} />
        </div>
      </div>
    );
  }

  return (
    <div className="mb-5">
      <div className="mb-3 flex items-end justify-between gap-3 px-5">
        <div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.15rem", color: "var(--foreground)", fontWeight: 700 }}>
            Mix & match
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
            {outfitMode
              ? "Swipe each box to mix · tops & dresses share one lane"
              : "Lock pieces you must wear, then dress me"}
          </p>
        </div>
        {outfitMode && (
          <span
            className="text-xs px-2.5 py-1 rounded-full flex-shrink-0"
            style={{
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              fontFamily: "var(--font-body)",
              fontWeight: 600,
            }}
          >
            {outfits.length} look{outfits.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {outfitMode && outfits.length > 1 && (
        <div className="px-5 mb-3 flex gap-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {outfits.map((outfit, i) => {
            const active = outfitIndex === i;
            return (
              <button
                key={`${outfit.name ?? "look"}-${i}`}
                type="button"
                onClick={() => applyLook(i)}
                className="flex-shrink-0 px-3 py-1.5 rounded-full text-xs transition-all"
                style={{
                  background: active ? "var(--accent)" : "var(--card)",
                  color: active ? "white" : "var(--foreground)",
                  border: `1.5px solid ${active ? "var(--accent)" : "var(--border)"}`,
                  fontFamily: "var(--font-body)",
                  fontWeight: 600,
                }}
              >
                Look {i + 1}
                {outfit.name ? ` · ${outfit.name}` : ""}
              </button>
            );
          })}
        </div>
      )}

      <div className="w-full px-5">
        <div className="flex w-full justify-center items-start gap-2">
          {leftHasItems && (
            <div className={columnClass}>
              <CategorySwipeBox
                key={`upper-${outfitMode ? outfitSetKey : "wardrobe"}`}
                label={(item) =>
                  item && normalizeCategory(item.category, item.name) === "dresses"
                    ? "Dresses"
                    : "Tops"
                }
                items={upperBodyItems}
                selectedId={upperBodySelectedId}
                onSelect={handleUpperBodySelect}
                locked={upperBodyLocked}
                onToggleLock={handleUpperBodyToggleLock}
              />
              <CategorySwipeBox
                key={`bottoms-${outfitMode ? outfitSetKey : "wardrobe"}`}
                label="Bottoms"
                items={groups.bottoms}
                selectedId={selected.bottoms?.id ?? null}
                onSelect={(item) => handleSelect("bottoms", item)}
                locked={Boolean(locked.bottoms)}
                onToggleLock={() => handleToggleLock("bottoms")}
              />
              <CategorySwipeBox
                key={`shoes-${outfitMode ? outfitSetKey : "wardrobe"}`}
                label="Shoes"
                items={groups.shoes}
                selectedId={selected.shoes?.id ?? null}
                onSelect={(item) => handleSelect("shoes", item)}
                locked={Boolean(locked.shoes)}
                onToggleLock={() => handleToggleLock("shoes")}
              />
            </div>
          )}

          {rightHasItems && (
            <div className={columnClass}>
              <CategorySwipeBox
                key={`outerwear-${outfitMode ? outfitSetKey : "wardrobe"}`}
                label="Outerwear"
                items={groups.outerwear}
                selectedId={selected.outerwear?.id ?? null}
                onSelect={(item) => handleSelect("outerwear", item)}
                locked={Boolean(locked.outerwear)}
                onToggleLock={() => handleToggleLock("outerwear")}
              />
              <CategorySwipeBox
                key={`accessories-${outfitMode ? outfitSetKey : "wardrobe"}`}
                label="Accessories"
                items={groups.accessories}
                selectedId={selected.accessories?.id ?? null}
                onSelect={(item) => handleSelect("accessories", item)}
                locked={Boolean(locked.accessories)}
                onToggleLock={() => handleToggleLock("accessories")}
              />
              <CategorySwipeBox
                key={`bags-${outfitMode ? outfitSetKey : "wardrobe"}`}
                label="Bags"
                items={groups.bags}
                selectedId={selected.bags?.id ?? null}
                onSelect={(item) => handleSelect("bags", item)}
                locked={Boolean(locked.bags)}
                onToggleLock={() => handleToggleLock("bags")}
              />
            </div>
          )}
        </div>
        {outfitMode && outfits[outfitIndex]?.styleNotes && (
          <p className="mt-3 text-center text-xs" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
            {outfits[outfitIndex]?.styleNotes}
          </p>
        )}
      </div>

      {(tryOnError || generateError || agnesUnavailable) && (
        <p className="mt-3 px-5 text-xs" style={{ color: "var(--accent)", fontFamily: "var(--font-body)" }}>
          {tryOnError ||
            generateError ||
            "Dress me and Try it on need Agnes AI, which is currently down."}
        </p>
      )}

      <div className="mt-4 flex gap-2.5 px-5">
        <button
          type="button"
          onClick={() => void handleTryOn()}
          disabled={tryOnLoading || generating || agnesUnavailable}
          className="flex-1 py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          style={{
            background: tryOnLoading || agnesUnavailable ? "var(--muted)" : "var(--primary)",
            color: tryOnLoading || agnesUnavailable ? "var(--muted-foreground)" : "var(--primary-foreground)",
            fontFamily: "var(--font-body)",
            fontWeight: 700,
            border: "1.5px solid var(--border)",
          }}
        >
          {tryOnLoading ? (
            <>
              <RefreshCw size={16} className="animate-spin" />
              Trying on…
            </>
          ) : (
            <>
              <ImageIcon size={16} />
              Try it on
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (outfitMode) handleMaybeNot();
            else if (agnesUnavailable) return;
            else setShowDressSheet(true);
          }}
          disabled={generating || (!outfitMode && agnesUnavailable)}
          className="flex-1 py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          style={{
            background: generating || (!outfitMode && agnesUnavailable)
              ? "var(--muted)"
              : outfitMode
                ? "var(--card)"
                : "linear-gradient(135deg, var(--accent) 0%, var(--secondary) 100%)",
            color: generating || (!outfitMode && agnesUnavailable)
              ? "var(--muted-foreground)"
              : outfitMode
                ? "var(--foreground)"
                : "white",
            fontFamily: "var(--font-body)",
            fontWeight: 700,
            boxShadow: generating || outfitMode || agnesUnavailable ? "none" : "0 6px 20px rgba(220,104,131,0.35)",
            border: outfitMode ? "1.5px solid var(--border)" : "none",
          }}
        >
          {generating ? (
            <>
              <RefreshCw size={16} className="animate-spin" />
              Dressing…
            </>
          ) : outfitMode ? (
            "Maybe not :("
          ) : (
            <>
              <Sparkles size={16} />
              Dress me
            </>
          )}
        </button>
      </div>

      <AnimatePresence>
        {showDressSheet && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40"
              style={{ background: "rgba(12,5,6,0.45)", backdropFilter: "blur(4px)" }}
              onClick={() => setShowDressSheet(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ type: "spring", damping: 24, stiffness: 320 }}
              className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,400px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl overflow-hidden"
              style={{ background: "var(--card)", maxHeight: "85vh", overflowY: "auto" }}
            >
              <div className="px-5 pt-5 pb-6">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.35rem", fontWeight: 700, color: "var(--foreground)" }}>
                      Dress me
                    </h2>
                    <p className="text-sm mt-1" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
                      Tell Fitz the vibe
                      {mustWearItems.length > 0
                        ? ` · ${mustWearItems.length} locked piece${mustWearItems.length === 1 ? "" : "s"} included`
                        : ""}
                      .
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDressSheet(false)}
                    className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                    style={{ background: "var(--background)", border: "1px solid var(--border)" }}
                  >
                    <X size={14} style={{ color: "var(--foreground)" }} />
                  </button>
                </div>

                <div className="rounded-2xl p-3" style={{ background: "var(--background)", border: "1.5px solid var(--border)" }}>
                  <p className="text-xs mb-2" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    Occasion / vibe
                  </p>
                  <div className="flex gap-2">
                    <Wand2 size={16} style={{ color: "var(--accent)", flexShrink: 0, marginTop: 2 }} />
                    <textarea
                      rows={3}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Describe your vibe or occasion…"
                      className="w-full bg-transparent outline-none text-sm resize-none"
                      style={{ color: "var(--foreground)", fontFamily: "var(--font-body)", lineHeight: 1.5 }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDressSubmit()}
                  disabled={generating}
                  className="mt-5 w-full py-3.5 rounded-2xl flex items-center justify-center gap-2"
                  style={{
                    background: generating
                      ? "var(--muted)"
                      : "linear-gradient(135deg, var(--accent) 0%, var(--secondary) 100%)",
                    color: generating ? "var(--muted-foreground)" : "white",
                    fontFamily: "var(--font-body)",
                    fontWeight: 700,
                    boxShadow: generating ? "none" : "0 6px 20px rgba(220,104,131,0.35)",
                  }}
                >
                  {generating ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      Generating outfits…
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      Generate outfits
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <OutfitTryOnSheet
        open={Boolean(tryOnImage)}
        imageUrl={tryOnImage}
        outfitName={outfitMode ? outfits[outfitIndex]?.name ?? "Styled look" : "Mix & match look"}
        pieces={tryOnPieces}
        note={tryOnNote}
        onClose={() => {
          setTryOnImage(null);
          setTryOnPieces([]);
          setTryOnNote(null);
        }}
      />
    </div>
  );
}
