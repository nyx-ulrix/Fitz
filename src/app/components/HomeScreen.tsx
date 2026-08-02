import { useCallback, useEffect, useState } from "react";
import { Sun, Wind, Cloud, Sparkles, Users } from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { useApp } from "../context/AppContext";
import { useOutfitGeneration } from "../hooks/useOutfitGeneration";
import { fetchWardrobe } from "../lib/fitzApi";
import type { OutfitItem } from "../lib/types";
import { WardrobePairingCarousel } from "./WardrobePairingCarousel";

interface HomeScreenProps {
  onNavigate: (screen: string) => void;
}

export function HomeScreen({ onNavigate }: HomeScreenProps) {
  const { token, profile } = useAuth();
  const { weather, weatherLoading, weatherError, refreshWeather } = useApp();
  const {
    outfits: apiOutfits,
    generating,
    error,
    generate,
    clearOutfits,
  } = useOutfitGeneration();

  const [wardrobeItems, setWardrobeItems] = useState<OutfitItem[]>([]);
  const [wardrobeLoading, setWardrobeLoading] = useState(false);

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const loadWardrobe = useCallback(async () => {
    if (!token) return;
    setWardrobeLoading(true);
    try {
      const { items } = await fetchWardrobe(token);
      setWardrobeItems(items ?? []);
    } catch {
      setWardrobeItems([]);
    } finally {
      setWardrobeLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadWardrobe();
  }, [loadWardrobe]);

  const handleDressMe = useCallback(
    async (details: {
      occasion: string;
      stylePreference: string;
      mustWearItem?: string;
    }) => {
      await generate(details);
    },
    [generate],
  );

  return (
    <div className="flex flex-col pb-8">
      <div className="px-5 pt-6 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              {todayLabel}
            </p>
            <h1 style={{ fontFamily: "var(--font-display)", color: "var(--foreground)", fontSize: "1.6rem", fontWeight: 700, lineHeight: 1.2, marginTop: 2 }}>
              What are you<br />
              <span style={{ color: "var(--accent)" }}>wearing today?</span>
            </h1>
          </div>
          <button
            className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center"
            style={{ border: "2px solid var(--accent)", marginTop: 4, background: "var(--accent)" }}
            onClick={() => onNavigate("profile")}
          >
            {profile?.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={profile.name ?? "Profile"}
                className="w-full h-full object-cover"
              />
            ) : (
              <span style={{ fontSize: "0.95rem", color: "white", fontWeight: 700, fontFamily: "var(--font-body)" }}>
                {profile?.name?.[0]?.toUpperCase() ?? "?"}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="px-5 mb-4">
        <div
          className="rounded-2xl overflow-hidden"
          style={{
            background: "linear-gradient(135deg, var(--secondary) 0%, var(--accent) 100%)",
            boxShadow: "0 4px 16px rgba(220,104,131,0.2)",
          }}
        >
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center"
                style={{ background: "rgba(255,255,255,0.3)" }}
              >
                <Sun size={20} color="white" />
              </div>
              <div>
                <p className="text-white" style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", fontWeight: 700, lineHeight: 1 }}>
                  {weather?.temperature ?? (weatherLoading ? "…" : "—")}
                </p>
                <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.85)", fontFamily: "var(--font-body)" }}>
                  {weatherError
                    ? "Could not refresh weather"
                    : weather?.description ?? (weatherLoading ? "Loading weather…" : "Singapore weather")}
                  {" · "}{weather?.location ?? "Singapore"}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-1 text-right">
              <div className="flex items-center gap-1.5 justify-end">
                <Wind size={11} color="rgba(255,255,255,0.8)" />
                <span className="text-xs" style={{ color: "rgba(255,255,255,0.8)", fontFamily: "var(--font-body)" }}>{weather?.rainChance ?? "—"}</span>
              </div>
              <div className="flex items-center gap-1.5 justify-end">
                <Cloud size={11} color="rgba(255,255,255,0.8)" />
                <span className="text-xs" style={{ color: "rgba(255,255,255,0.8)", fontFamily: "var(--font-body)" }}>{weather?.humidity ?? "—"}</span>
              </div>
              <button type="button" onClick={() => void refreshWeather()} className="text-xs" style={{ color: "rgba(255,255,255,0.7)", fontFamily: "var(--font-body)" }}>
                Refresh
              </button>
            </div>
          </div>
          <div
            className="mx-3 mb-3 px-3 py-2 rounded-xl flex items-center gap-2"
            style={{ background: "rgba(255,255,255,0.2)", backdropFilter: "blur(6px)" }}
          >
            <Sparkles size={12} color="white" style={{ flexShrink: 0 }} />
            <p className="text-xs text-white" style={{ fontFamily: "var(--font-body)", lineHeight: 1.4 }}>
              {weatherError
                ? `${weatherError} Tap refresh to try again.`
                : weather?.outfitAdvice ?? (weatherLoading ? "Loading clothing advice for today…" : "Light layers work well in Singapore's humidity.")}
            </p>
          </div>
        </div>
      </div>

      <WardrobePairingCarousel
        items={wardrobeItems}
        loading={wardrobeLoading}
        generating={generating}
        generateError={error}
        outfits={apiOutfits}
        onDressMe={handleDressMe}
        onMaybeNot={clearOutfits}
      />

      <div className="px-5 mt-2">
        <button
          className="w-full text-left rounded-3xl overflow-hidden relative"
          style={{
            background: "linear-gradient(135deg, var(--accent) 0%, var(--secondary) 100%)",
            boxShadow: "0 6px 20px rgba(220,104,131,0.35)",
          }}
          onClick={() => onNavigate("jams")}
        >
          <div className="p-4 flex items-center gap-4">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{ background: "rgba(255,255,255,0.18)" }}
            >
              <Users size={22} color="white" />
            </div>
            <div className="flex-1">
              <p className="text-white" style={{ fontFamily: "var(--font-display)", fontSize: "1rem", fontWeight: 700 }}>
                Style Jams
              </p>
              <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.78)", fontFamily: "var(--font-body)" }}>
                Coordinate outfits with friends for any event
              </p>
            </div>
            <div
              className="flex-shrink-0 px-3 py-1.5 rounded-full text-xs"
              style={{ background: "rgba(255,255,255,0.2)", color: "white", fontFamily: "var(--font-body)", fontWeight: 600 }}
            >
              Join →
            </div>
          </div>
          <div className="absolute -right-4 -top-4 w-20 h-20 rounded-full" style={{ background: "rgba(255,255,255,0.07)" }} />
          <div className="absolute -right-2 bottom-2 w-12 h-12 rounded-full" style={{ background: "rgba(255,255,255,0.05)" }} />
        </button>
      </div>
    </div>
  );
}
