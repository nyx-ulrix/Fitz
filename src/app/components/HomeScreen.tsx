import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Users } from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { useOutfitGeneration } from "../hooks/useOutfitGeneration";
import {
  fetchAgnesStatus,
  fetchWardrobe,
  type AgnesStatus,
} from "../lib/fitzApi";
import type { OutfitItem } from "../lib/types";
import { WardrobePairingCarousel } from "./WardrobePairingCarousel";

interface HomeScreenProps {
  onNavigate: (screen: string) => void;
}

export function HomeScreen({ onNavigate }: HomeScreenProps) {
  const { token, profile } = useAuth();
  const {
    outfits: apiOutfits,
    generating,
    error,
    generate,
    clearOutfits,
  } = useOutfitGeneration();

  const [wardrobeItems, setWardrobeItems] = useState<OutfitItem[]>([]);
  const [wardrobeLoading, setWardrobeLoading] = useState(false);
  const [agnesStatus, setAgnesStatus] = useState<AgnesStatus | null>(null);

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

  const checkAgnes = useCallback(async (force = false) => {
    try {
      const status = await fetchAgnesStatus(force);
      setAgnesStatus(status);
    } catch {
      setAgnesStatus({
        available: false,
        configured: true,
        provider: "Agnes AI",
        code: "unreachable",
        message:
          "Outfit generation and Try it on are unavailable because Agnes AI is down. Please try again later.",
        checkedAt: new Date().toISOString(),
      });
    }
  }, []);

  useEffect(() => {
    void loadWardrobe();
  }, [loadWardrobe]);

  useEffect(() => {
    void checkAgnes(false);
    const timer = window.setInterval(() => void checkAgnes(false), 2 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [checkAgnes]);

  useEffect(() => {
    if (!error) return;
    if (/agnes|ai model|temporarily unavailable/i.test(error)) {
      void checkAgnes(true);
    }
  }, [error, checkAgnes]);

  const handleDressMe = useCallback(
    async (details: {
      occasion: string;
      stylePreference: string;
      mustWearItem?: string;
      mustWearItemIds?: string[];
    }) => {
      await generate(details);
      void checkAgnes(true);
    },
    [generate, checkAgnes],
  );

  // No key yet is not "down": Dress me / Try it on stay enabled and ask for the key.
  const agnesDown =
    agnesStatus != null &&
    !agnesStatus.available &&
    agnesStatus.code !== "not_configured";

  return (
    <div className="flex flex-col pb-8">
      <div className="px-5 pt-6 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <p
              className="text-xs"
              style={{
                color: "var(--muted-foreground)",
                fontFamily: "var(--font-body)",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
              }}
            >
              {todayLabel}
            </p>
            <h1
              style={{
                fontFamily: "var(--font-display)",
                color: "var(--foreground)",
                fontSize: "1.6rem",
                fontWeight: 700,
                lineHeight: 1.2,
                marginTop: 2,
              }}
            >
              What are you
              <br />
              <span style={{ color: "var(--accent)" }}>wearing today?</span>
            </h1>
          </div>
          <button
            className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center"
            style={{
              border: "2px solid var(--accent)",
              marginTop: 4,
              background: "var(--accent)",
            }}
            onClick={() => onNavigate("profile")}
          >
            {profile?.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={profile.name ?? "Profile"}
                className="w-full h-full object-cover"
              />
            ) : (
              <span
                style={{
                  fontSize: "0.95rem",
                  color: "white",
                  fontWeight: 700,
                  fontFamily: "var(--font-body)",
                }}
              >
                {profile?.name?.[0]?.toUpperCase() ?? "?"}
              </span>
            )}
          </button>
        </div>
      </div>

      {agnesDown && (
        <div className="px-5 mb-3">
          <div
            className="rounded-2xl px-3.5 py-3 flex gap-3 items-start"
            style={{
              background: "rgba(220,104,131,0.12)",
              border: "1.5px solid rgba(220,104,131,0.45)",
            }}
          >
            <AlertTriangle
              size={18}
              className="flex-shrink-0 mt-0.5"
              style={{ color: "var(--accent)" }}
            />
            <div className="min-w-0 flex-1">
              <p
                className="text-sm"
                style={{
                  color: "var(--foreground)",
                  fontFamily: "var(--font-body)",
                  fontWeight: 700,
                }}
              >
                {agnesStatus?.code === "auth"
                    ? "Agnes AI key rejected"
                    : "Agnes AI is down"}
              </p>
              <p
                className="text-xs mt-1"
                style={{
                  color: "var(--muted-foreground)",
                  fontFamily: "var(--font-body)",
                  lineHeight: 1.45,
                }}
              >
                {agnesStatus.message}
              </p>
              <button
                type="button"
                onClick={() => void checkAgnes(true)}
                className="text-xs mt-2 underline"
                style={{
                  color: "var(--accent)",
                  fontFamily: "var(--font-body)",
                  fontWeight: 600,
                }}
              >
                Check again
              </button>
            </div>
          </div>
        </div>
      )}

      <WardrobePairingCarousel
        items={wardrobeItems}
        loading={wardrobeLoading}
        generating={generating}
        generateError={error}
        outfits={apiOutfits}
        onDressMe={handleDressMe}
        onMaybeNot={clearOutfits}
        agnesUnavailable={agnesDown}
      />

      <div className="px-5 mt-2">
        <button
          className="w-full text-left rounded-3xl overflow-hidden relative"
          style={{
            background:
              "linear-gradient(135deg, var(--accent) 0%, var(--secondary) 100%)",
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
              <p
                style={{
                  fontFamily: "var(--font-display)",
                  color: "white",
                  fontWeight: 700,
                  fontSize: "1.05rem",
                }}
              >
                Style Jams
              </p>
              <p
                className="text-xs mt-0.5"
                style={{
                  color: "rgba(255,255,255,0.85)",
                  fontFamily: "var(--font-body)",
                }}
              >
                Plan looks with friends
              </p>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
}
