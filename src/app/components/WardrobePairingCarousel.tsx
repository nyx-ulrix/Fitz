import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ImageIcon, Lock, LockOpen, RefreshCw, Sparkles, Wand2, X, Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Outfit, OutfitItem } from "../lib/types";
import { useApp } from "../context/AppContext";
import { generateTryOn } from "../lib/fitzApi";
import { OutfitTryOnSheet } from "./OutfitTryOnSheet";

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
  compact = false,
  empty = false,
}: {
  item?: OutfitItem | null;
  label: string;
  compact?: boolean;
  empty?: boolean;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl w-full"
      style={{
        aspectRatio: compact ? undefined : "1 / 1",
        minHeight: compact ? 77 : undefined,
        background: "var(--muted)",
        border: empty ? "1.5px dashed var(--border)" : "1.5px solid var(--border)",
        boxShadow: empty ? "none" : "0 8px 24px rgba(12,5,6,0.08)",
      }}
    >
      {item?.image_url ? (
        <img
          src={item.image_url}
          alt={item.name}
          className="h-full w-full object-cover"
          draggable={false}
          style={{ minHeight: compact ? 77 : "100%" }}
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1 px-3 text-center"
          style={{ minHeight: compact ? 77 : "100%" }}
        >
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
  compact = false,
}: {
  label: string;
  items: OutfitItem[];
  selectedId: string | null;
  onSelect: (item: OutfitItem | null) => void;
  locked?: boolean;
  onToggleLock?: () => void;
  className?: string;
  compact?: boolean;
}) {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "center",
    loop: items.length > 1 && !locked,
    skipSnaps: false,
    containScroll: "trimSnaps",
    watchDrag: !locked,
  });
  const [index, setIndex] = useState(0);
  const [showPicker, setShowPicker] = useState(false);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);

  const onCarouselSelect = useCallback(() => {
    if (!emblaApi) return;
    const next = emblaApi.selectedScrollSnap();
    setIndex(next);
    onSelect(items[next] ?? null);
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
      loop: items.length > 1 && !locked,
      skipSnaps: false,
      containScroll: "trimSnaps",
      watchDrag: !locked,
    });
  }, [emblaApi, locked, items.length]);

  useEffect(() => {
    if (!emblaApi || items.length === 0) return;
    const currentId = items[emblaApi.selectedScrollSnap()]?.id;
    if (selectedId && selectedId !== currentId) {
      const idx = items.findIndex((item) => item.id === selectedId);
      if (idx >= 0) emblaApi.scrollTo(idx, true);
    }
  }, [emblaApi, items, selectedId]);

  const openPickerIfTap = (clientX: number, clientY: number) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (locked || !start || items.length === 0) return;
    const moved = Math.hypot(clientX - start.x, clientY - start.y);
    if (moved < 8) setShowPicker(true);
  };

  const pickItem = (item: OutfitItem) => {
    onSelect(item);
    const idx = items.findIndex((entry) => entry.id === item.id);
    if (idx >= 0) emblaApi?.scrollTo(idx);
    setShowPicker(false);
  };

  if (items.length === 0) {
    return (
      <div className={className}>
        <GarmentFrame label={label} compact={compact} empty />
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      <div
        className="overflow-hidden rounded-2xl"
        ref={emblaRef}
        onPointerDown={(e) => {
          pointerStart.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => openPickerIfTap(e.clientX, e.clientY)}
        onPointerCancel={() => {
          pointerStart.current = null;
        }}
      >
        <div className="flex touch-pan-y">
          {items.map((item) => (
            <div key={item.id} className="min-w-0 flex-[0_0_100%]">
              <GarmentFrame item={item} label={label} compact={compact} />
            </div>
          ))}
        </div>
      </div>

      {onToggleLock && (
        <button
          type="button"
          aria-label={locked ? `Unlock ${label}` : `Lock ${label} as must-wear`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleLock();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-10 flex items-center justify-center rounded-full"
          style={{
            right: 8,
            bottom: items.length > 1 ? 28 : 8,
            width: 32,
            height: 32,
            background: locked ? "var(--accent)" : "rgba(12,5,6,0.72)",
            border: "1.5px solid rgba(255,255,255,0.35)",
            boxShadow: "0 4px 12px rgba(12,5,6,0.25)",
          }}
        >
          {locked ? (
            <Lock size={14} color="white" />
          ) : (
            <LockOpen size={14} color="white" />
          )}
        </button>
      )}

      {items.length > 1 && (
        <div className="mt-2 flex items-center justify-center gap-1">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              aria-label={`${label} item ${i + 1}`}
              disabled={locked}
              onClick={() => {
                if (!locked) emblaApi?.scrollTo(i);
              }}
              className="rounded-full transition-all"
              style={{
                width: i === index ? 14 : 5,
                height: 5,
                background: i === index ? "var(--accent)" : "var(--secondary)",
                opacity: locked ? 0.5 : 1,
              }}
            />
          ))}
        </div>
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
                      {label}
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
                            <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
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

function OutfitGridLayout({
  slots,
  rightCategories,
}: {
  slots: Partial<Record<CategoryId, OutfitItem | null>>;
  rightCategories: CategoryDef[];
}) {
  const rights = rightCategories.length > 0 ? rightCategories : [{ id: "accessories" as const, label: "Accessories" }];
  return (
    <div className="mx-auto w-[80%]">
      <div className="grid grid-cols-[1fr_0.72fr] gap-2.5 items-stretch">
        <div className="flex flex-col gap-2.5 min-w-0">
          <GarmentFrame item={slots.tops} label="Tops" empty={!slots.tops} />
          <GarmentFrame item={slots.bottoms} label="Bottoms" empty={!slots.bottoms} />
        </div>
        <div className="flex flex-col gap-2.5 min-w-0">
          {rights.map((def) => (
            <GarmentFrame
              key={def.id}
              item={slots[def.id]}
              label={def.label}
              compact={rights.length > 1}
              empty={!slots[def.id]}
            />
          ))}
        </div>
      </div>
      <div className="mt-2.5">
        <GarmentFrame item={slots.shoes} label="Shoes" compact empty={!slots.shoes} />
      </div>
    </div>
  );
}

interface WardrobePairingCarouselProps {
  items: OutfitItem[];
  loading?: boolean;
  generating?: boolean;
  generateError?: string | null;
  outfits?: Outfit[];
  onDressMe: (details: { occasion: string; stylePreference: string; mustWearItem?: string }) => Promise<void> | void;
  onMaybeNot: () => void;
  onSelectionChange?: (items: OutfitItem[]) => void;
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
}: WardrobePairingCarouselProps) {
  const { photoDataUrl } = useApp();
  const groups = useMemo(() => groupByCategory(items), [items]);
  const outfitMode = outfits.length > 0;

  const [selected, setSelected] = useState<Partial<Record<CategoryId, OutfitItem | null>>>({});
  const [locked, setLocked] = useState<Partial<Record<CategoryId, boolean>>>({});
  const [showDressSheet, setShowDressSheet] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [tryOnLoading, setTryOnLoading] = useState(false);
  const [tryOnError, setTryOnError] = useState<string | null>(null);
  const [tryOnImage, setTryOnImage] = useState<string | null>(null);
  const [tryOnPieces, setTryOnPieces] = useState<string[]>([]);
  const [tryOnNote, setTryOnNote] = useState<string | null>(null);
  const [outfitIndex, setOutfitIndex] = useState(0);

  const [outfitEmblaRef, outfitEmblaApi] = useEmblaCarousel({
    align: "center",
    loop: outfits.length > 1,
    containScroll: "trimSnaps",
  });

  const rightCategories = useMemo(
    () =>
      CATEGORY_DEFS.filter(
        (def) =>
          ["accessories", "outerwear", "bags", "dresses"].includes(def.id) &&
          (groups[def.id].length > 0 || outfits.some((o) => Boolean(outfitToCategoryMap(o)[def.id]))),
      ),
    [groups, outfits],
  );

  const outfitSets = useMemo(
    () => outfits.map((outfit) => outfitToCategoryMap(outfit)),
    [outfits],
  );

  const selectedItems = useMemo(() => {
    if (outfitMode) {
      const slots = outfitSets[outfitIndex] ?? {};
      return CATEGORY_DEFS.map((def) => slots[def.id]).filter(Boolean) as OutfitItem[];
    }
    const picks: OutfitItem[] = [];
    for (const def of CATEGORY_DEFS) {
      const item = selected[def.id];
      if (item) picks.push(item);
    }
    return picks;
  }, [outfitMode, outfitSets, outfitIndex, selected]);

  useEffect(() => {
    onSelectionChange?.(selectedItems);
  }, [selectedItems, onSelectionChange]);

  useEffect(() => {
    if (!outfitEmblaApi) return;
    const onSelect = () => setOutfitIndex(outfitEmblaApi.selectedScrollSnap());
    onSelect();
    outfitEmblaApi.on("select", onSelect);
    outfitEmblaApi.on("reInit", onSelect);
    return () => {
      outfitEmblaApi.off("select", onSelect);
      outfitEmblaApi.off("reInit", onSelect);
    };
  }, [outfitEmblaApi]);

  useEffect(() => {
    if (outfitMode) {
      setShowDressSheet(false);
      setOutfitIndex(0);
      outfitEmblaApi?.scrollTo(0, true);
    }
  }, [outfitMode, outfits.length]);

  const handleSelect = useCallback((categoryId: CategoryId, item: OutfitItem | null) => {
    setSelected((prev) => {
      if (prev[categoryId]?.id === item?.id) return prev;
      return { ...prev, [categoryId]: item };
    });
  }, []);

  const handleToggleLock = useCallback((categoryId: CategoryId) => {
    setLocked((prev) => ({ ...prev, [categoryId]: !prev[categoryId] }));
  }, []);

  const mustWearItems = useMemo(() => {
    const picks: OutfitItem[] = [];
    for (const def of CATEGORY_DEFS) {
      if (!locked[def.id]) continue;
      const item = selected[def.id];
      if (item) picks.push(item);
    }
    return picks;
  }, [locked, selected]);

  const handleTryOn = async () => {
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
    const value = prompt.trim();
    await onDressMe({
      occasion: value || "Everyday",
      stylePreference: value || "Clean casual",
      mustWearItem:
        mustWearItems.map((item) => item.name).join(", ") || undefined,
    });
    setShowDressSheet(false);
  };

  if (loading) {
    return (
      <div className="px-5 mb-5">
        <div className="mb-3">
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.15rem", color: "var(--foreground)", fontWeight: 700 }}>
            Mix & match
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
            Loading your wardrobe…
          </p>
        </div>
        <div className="mx-auto w-[80%] grid grid-cols-[1fr_0.72fr] gap-2.5">
          <div className="flex flex-col gap-2.5">
            <div className="aspect-square animate-pulse rounded-2xl" style={{ background: "var(--muted)" }} />
            <div className="aspect-square animate-pulse rounded-2xl" style={{ background: "var(--muted)" }} />
          </div>
          <div className="animate-pulse rounded-2xl" style={{ background: "var(--muted)" }} />
        </div>
      </div>
    );
  }

  return (
    <div className="px-5 mb-5">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.15rem", color: "var(--foreground)", fontWeight: 700 }}>
            Mix & match
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
            {outfitMode
              ? "Swipe the whole look to browse outfit sets"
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
            {outfitIndex + 1} / {outfits.length}
          </span>
        )}
      </div>

      {outfitMode ? (
        <div>
          <div className="overflow-hidden" ref={outfitEmblaRef}>
            <div className="flex">
              {outfitSets.map((slots, i) => (
                <div key={outfits[i]?.name ?? i} className="min-w-0 flex-[0_0_100%]">
                  <OutfitGridLayout slots={slots} rightCategories={rightCategories} />
                  {(outfits[i]?.name || outfits[i]?.styleNotes) && (
                    <div className="mx-auto w-[80%] mt-3 text-center">
                      <p style={{ fontFamily: "var(--font-display)", fontWeight: 700, color: "var(--foreground)" }}>
                        {outfits[i]?.name}
                      </p>
                      {outfits[i]?.styleNotes && (
                        <p className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
                          {outfits[i]?.styleNotes}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          {outfits.length > 1 && (
            <div className="mt-3 flex items-center justify-center gap-1.5">
              {outfits.map((outfit, i) => (
                <button
                  key={`${outfit.name}-${i}`}
                  type="button"
                  aria-label={`Outfit ${i + 1}`}
                  onClick={() => outfitEmblaApi?.scrollTo(i)}
                  className="rounded-full transition-all"
                  style={{
                    width: i === outfitIndex ? 18 : 6,
                    height: 6,
                    background: i === outfitIndex ? "var(--accent)" : "var(--secondary)",
                  }}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto w-[80%]">
          <div className="grid grid-cols-[1fr_0.72fr] gap-2.5 items-stretch">
            <div className="flex flex-col gap-2.5 min-w-0">
              <CategorySwipeBox
                label="Tops"
                items={groups.tops}
                selectedId={selected.tops?.id ?? null}
                onSelect={(item) => handleSelect("tops", item)}
                locked={Boolean(locked.tops)}
                onToggleLock={() => handleToggleLock("tops")}
              />
              <CategorySwipeBox
                label="Bottoms"
                items={groups.bottoms}
                selectedId={selected.bottoms?.id ?? null}
                onSelect={(item) => handleSelect("bottoms", item)}
                locked={Boolean(locked.bottoms)}
                onToggleLock={() => handleToggleLock("bottoms")}
              />
            </div>
            <div className="flex flex-col gap-2.5 min-w-0">
              {(rightCategories.length > 0
                ? rightCategories
                : [{ id: "accessories" as const, label: "Accessories" }]
              ).map((def) => (
                <CategorySwipeBox
                  key={def.id}
                  label={def.label}
                  items={groups[def.id]}
                  selectedId={selected[def.id]?.id ?? null}
                  onSelect={(item) => handleSelect(def.id, item)}
                  locked={Boolean(locked[def.id])}
                  onToggleLock={() => handleToggleLock(def.id)}
                  className="flex-1"
                  compact={rightCategories.length > 1}
                />
              ))}
            </div>
          </div>
          <div className="mt-2.5">
            <CategorySwipeBox
              label="Shoes"
              items={groups.shoes}
              selectedId={selected.shoes?.id ?? null}
              onSelect={(item) => handleSelect("shoes", item)}
              locked={Boolean(locked.shoes)}
              onToggleLock={() => handleToggleLock("shoes")}
              compact
            />
          </div>
        </div>
      )}

      {(tryOnError || generateError) && (
        <p className="mt-3 text-xs" style={{ color: "var(--accent)", fontFamily: "var(--font-body)" }}>
          {tryOnError || generateError}
        </p>
      )}

      <div className="mt-4 flex gap-2.5">
        <button
          type="button"
          onClick={() => void handleTryOn()}
          disabled={tryOnLoading || generating}
          className="flex-1 py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          style={{
            background: tryOnLoading ? "var(--muted)" : "var(--primary)",
            color: tryOnLoading ? "var(--muted-foreground)" : "var(--primary-foreground)",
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
            if (outfitMode) onMaybeNot();
            else setShowDressSheet(true);
          }}
          disabled={generating}
          className="flex-1 py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          style={{
            background: generating
              ? "var(--muted)"
              : outfitMode
                ? "var(--card)"
                : "linear-gradient(135deg, var(--accent) 0%, var(--secondary) 100%)",
            color: generating
              ? "var(--muted-foreground)"
              : outfitMode
                ? "var(--foreground)"
                : "white",
            fontFamily: "var(--font-body)",
            fontWeight: 700,
            boxShadow: generating || outfitMode ? "none" : "0 6px 20px rgba(220,104,131,0.35)",
            border: outfitMode ? "1.5px solid var(--border)" : "none",
          }}
        >
          {generating ? (
            <>
              <RefreshCw size={16} className="animate-spin" />
              Dressing…
            </>
          ) : outfitMode ? (
            "Maybe not"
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
