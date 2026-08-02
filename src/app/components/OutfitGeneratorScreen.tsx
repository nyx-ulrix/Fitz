import { useMemo, useState } from "react";
import { Sparkles, Wand2, RefreshCw, Heart, Share2, X, ImageIcon, Check } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useOutfitGeneration } from "../hooks/useOutfitGeneration";
import { outfitToDisplay, type DisplayOutfit } from "../lib/outfitDisplay";
import { OutfitTryOnSheet } from "./OutfitTryOnSheet";
import { OutfitGarmentPreview } from "./OutfitGarmentPreview";

const PROMPT_SUGGESTIONS = [
  "Y2K aesthetic with blue jeans",
  "Smart casual for Friday meeting",
  "Cosy autumn layers",
  "Minimalist neutral tones",
];

export function OutfitGeneratorScreen() {
  const {
    outfits: apiOutfits,
    generating,
    error,
    generate,
    selectedOutfitIndex,
    selectOutfit,
    visualizeSelectedOutfit,
    tryOnImage,
    tryOnOutfitName,
    tryOnPieces,
    tryOnNote,
    tryOnLoading,
    clearTryOn,
    hasPhoto,
  } = useOutfitGeneration();

  const [prompt, setPrompt] = useState("");
  const [selectedOutfit, setSelectedOutfit] = useState<DisplayOutfit | null>(null);
  const [liked, setLiked] = useState<number[]>([]);

  const outfits = useMemo(
    () => apiOutfits.map((o, i) => outfitToDisplay(o, i)),
    [apiOutfits],
  );

  const handleGenerate = async () => {
    await generate({
      occasion: prompt.trim() || "Everyday",
      stylePreference: prompt.trim() || "Clean casual",
    });
  };

  const toggleLike = (id: number) => {
    setLiked((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  return (
    <div className="flex flex-col pb-8">
      <div className="px-5 pt-6 pb-4">
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.75rem", fontWeight: 700, color: "var(--foreground)" }}>
          AI Stylist
        </h1>
        <p className="text-sm mt-0.5" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
          Describe your vibe or occasion
        </p>
      </div>

      <div className="px-5 mb-4">
        <div
          className="rounded-2xl p-4"
          style={{ background: "var(--card)", boxShadow: "0 4px 16px rgba(220,104,131,0.12)", border: "1px solid var(--border)" }}
        >
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder='e.g. "Give me a Y2K aesthetic using my blue jeans"'
            rows={3}
            className="w-full bg-transparent outline-none text-sm resize-none"
            style={{ color: "var(--foreground)", fontFamily: "var(--font-body)" }}
          />
          <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
            <div className="flex gap-2 flex-wrap">
              {PROMPT_SUGGESTIONS.slice(0, 2).map((s) => (
                <button
                  key={s}
                  onClick={() => setPrompt(s)}
                  className="text-xs px-3 py-1 rounded-full"
                  style={{ background: "var(--secondary)", color: "var(--foreground)", fontFamily: "var(--font-body)" }}
                >
                  {s}
                </button>
              ))}
            </div>
            <button
              onClick={() => void handleGenerate()}
              disabled={generating}
              className="flex items-center gap-2 px-5 py-2 rounded-full text-sm transition-all"
              style={{
                background: generating ? "var(--muted)" : "var(--primary)",
                color: generating ? "var(--muted-foreground)" : "var(--primary-foreground)",
                fontFamily: "var(--font-body)",
                fontWeight: 600,
              }}
            >
              {generating ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  Styling…
                </>
              ) : (
                <>
                  <Wand2 size={14} />
                  Generate
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="px-5 mb-4">
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
          {PROMPT_SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => setPrompt(s)}
              className="flex-shrink-0 text-xs px-3 py-1.5 rounded-full"
              style={{ background: "var(--card)", color: "var(--muted-foreground)", fontFamily: "var(--font-body)", border: "1px solid var(--border)" }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="px-5 mb-3">
          <p className="text-xs" style={{ color: "var(--accent)", fontFamily: "var(--font-body)" }}>{error}</p>
        </div>
      )}

      <AnimatePresence>
        {generating && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="px-5 mb-4">
            <div className="flex flex-col gap-3">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-2xl"
                  style={{
                    background: "linear-gradient(90deg, var(--muted) 25%, var(--card) 50%, var(--muted) 75%)",
                    backgroundSize: "200% 100%",
                    animation: "shimmer 1.5s infinite",
                  }}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!generating && outfits.length > 0 && (
        <div className="px-5">
          <div className="flex items-center justify-between mb-3">
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.1rem", color: "var(--foreground)" }}>
              Your Outfits
            </h2>
            <button
              className="text-xs px-3 py-1 rounded-full flex items-center gap-1"
              style={{ background: "var(--card)", color: "var(--muted-foreground)", fontFamily: "var(--font-body)", border: "1px solid var(--border)" }}
              onClick={() => void handleGenerate()}
            >
              <RefreshCw size={10} /> More
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {outfits.map((outfit, i) => {
              const isLiked = liked.includes(outfit.id);
              const isSelected = selectedOutfitIndex === i;
              return (
                <motion.div
                  key={outfit.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  className="rounded-3xl overflow-hidden cursor-pointer"
                  style={{
                    background: "var(--card)",
                    boxShadow: isSelected
                      ? "0 4px 20px rgba(220,104,131,0.28)"
                      : "0 4px 20px rgba(220,104,131,0.12)",
                    border: isSelected ? "2px solid var(--accent)" : "1.5px solid var(--border)",
                  }}
                  onClick={() => selectOutfit(i)}
                >
                  <div
                    className="px-4 py-2.5 flex items-center justify-between"
                    style={{ background: "var(--secondary)", borderBottom: "1px solid var(--border)" }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                        style={{
                          background: isSelected ? "var(--accent)" : "var(--card)",
                          border: isSelected ? "none" : "1.5px solid var(--border)",
                        }}
                      >
                        {isSelected && <Check size={10} color="white" />}
                      </div>
                      <h3 className="truncate" style={{ fontFamily: "var(--font-display)", fontSize: "1rem", fontWeight: 700, color: "var(--foreground)" }}>
                        {outfit.name}
                      </h3>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: "var(--card)", color: "var(--foreground)", fontFamily: "var(--font-body)" }}>
                      {outfit.vibe}
                    </span>
                  </div>
                  <div className="flex">
                    <div className="relative flex-shrink-0" style={{ width: 120, height: 160 }}>
                      <OutfitGarmentPreview
                        garments={outfit.garmentItems}
                        width={120}
                        height={160}
                        alt={outfit.name}
                      />
                      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(to right, transparent 60%, var(--card))" }} />
                    </div>
                    <div className="flex-1 p-3 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-end">
                          <button onClick={(e) => { e.stopPropagation(); toggleLike(outfit.id); }}>
                            <Heart size={16} style={{ color: isLiked ? "var(--accent)" : "var(--muted-foreground)" }} fill={isLiked ? "var(--accent)" : "none"} />
                          </button>
                        </div>
                        <p className="text-xs mt-1" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                          Pieces
                        </p>
                        <div className="flex flex-col gap-1.5 mt-1.5">
                          {outfit.garmentItems.map((item) => (
                            <div key={`${item.name}-${item.category ?? "item"}`} className="flex items-center gap-2">
                              <div
                                className="w-9 h-9 rounded-lg overflow-hidden flex-shrink-0"
                                style={{ border: "1.5px solid var(--accent)" }}
                              >
                                {item.img ? (
                                  <img src={item.img} alt={item.name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[0.55rem] px-1 text-center" style={{ background: "var(--muted)", color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
                                    {item.name.slice(0, 6)}
                                  </div>
                                )}
                              </div>
                              <span className="text-sm flex-1 truncate" style={{ color: "var(--foreground)", fontFamily: "var(--font-body)" }}>
                                {item.name}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-3">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setSelectedOutfit(outfit); }}
                          className="text-xs"
                          style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}
                        >
                          View details
                        </button>
                        <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "var(--accent)", color: "white", fontFamily: "var(--font-body)", fontWeight: 700 }}>
                          {outfit.score}%
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={() => void visualizeSelectedOutfit()}
              disabled={tryOnLoading || selectedOutfitIndex === null || !hasPhoto}
              className="w-full py-3.5 rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              style={{
                background: tryOnLoading || selectedOutfitIndex === null || !hasPhoto
                  ? "var(--muted)"
                  : "linear-gradient(135deg, var(--accent) 0%, var(--secondary) 100%)",
                color: tryOnLoading || selectedOutfitIndex === null || !hasPhoto
                  ? "var(--muted-foreground)"
                  : "white",
                fontFamily: "var(--font-body)",
                fontWeight: 700,
                boxShadow: selectedOutfitIndex !== null && hasPhoto && !tryOnLoading
                  ? "0 6px 20px rgba(220,104,131,0.35)"
                  : "none",
              }}
            >
              <ImageIcon size={16} />
              {tryOnLoading
                ? "Creating try-on…"
                : selectedOutfitIndex === null
                  ? "Select an outfit to visualize"
                  : !hasPhoto
                    ? "Add a profile photo to visualize"
                    : "Visualize outfit"}
            </button>
          </div>
        </div>
      )}

      <OutfitTryOnSheet
        open={Boolean(tryOnImage)}
        imageUrl={tryOnImage}
        outfitName={tryOnOutfitName}
        pieces={tryOnPieces}
        note={tryOnNote}
        onClose={clearTryOn}
      />

      <AnimatePresence>
        {selectedOutfit && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-30"
              style={{ background: "rgba(12,5,6,0.4)", backdropFilter: "blur(4px)" }}
              onClick={() => setSelectedOutfit(null)}
            />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 z-40 rounded-t-3xl overflow-hidden"
              style={{ background: "var(--card)", maxHeight: "80vh", overflowY: "auto" }}
            >
              <div className="relative">
                {selectedOutfit.img ? (
                  <img src={selectedOutfit.img} alt={selectedOutfit.name} className="w-full object-cover" style={{ height: 280 }} />
                ) : (
                  <div className="w-full flex items-center justify-center" style={{ height: 200, background: "var(--muted)" }}>
                    <Sparkles size={28} style={{ color: "var(--accent)" }} />
                  </div>
                )}
                <div className="absolute inset-0" style={{ background: "linear-gradient(to top, var(--card) 5%, transparent 60%)" }} />
                <button
                  className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ background: "rgba(255,255,255,0.85)" }}
                  onClick={() => setSelectedOutfit(null)}
                >
                  <X size={14} style={{ color: "var(--foreground)" }} />
                </button>
                <div className="absolute bottom-4 left-5">
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "var(--accent)", color: "white", fontFamily: "var(--font-body)" }}>
                    {selectedOutfit.vibe}
                  </span>
                  <h2 className="mt-1" style={{ fontFamily: "var(--font-display)", fontSize: "1.4rem", color: "var(--foreground)", fontWeight: 700 }}>
                    {selectedOutfit.name}
                  </h2>
                </div>
              </div>
              <div className="px-5 pb-8 pt-3">
                {selectedOutfit.reason && (
                  <p className="text-sm mb-4" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)", lineHeight: 1.5 }}>
                    {selectedOutfit.reason}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 mb-5">
                  {selectedOutfit.items.map((item) => (
                    <span key={item} className="text-sm px-3 py-1.5 rounded-full" style={{ background: "var(--secondary)", color: "var(--foreground)", fontFamily: "var(--font-body)" }}>
                      {item}
                    </span>
                  ))}
                </div>
                <div className="flex gap-3">
                  <button
                    className="flex-1 py-3.5 rounded-full flex items-center justify-center gap-2 text-sm"
                    style={{ background: "var(--primary)", color: "var(--primary-foreground)", fontFamily: "var(--font-body)", fontWeight: 600 }}
                    onClick={() => { setSelectedOutfit(null); void visualizeSelectedOutfit(); }}
                  >
                    <Sparkles size={15} /> Virtual Try-On
                  </button>
                  <button className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: "var(--secondary)" }}>
                    <Share2 size={16} style={{ color: "var(--foreground)" }} />
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
