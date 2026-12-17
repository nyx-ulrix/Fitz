import { AiKeyPrompt } from "./components/AiKeyPrompt";
import { isDemoToken } from "./lib/demo";
import { useState, useEffect } from "react";
import { Shirt, Users, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { AuthProvider, useAuth } from "./lib/AuthContext";
import { AppProvider, useApp } from "./context/AppContext";
import { appearanceFromProfile } from "./lib/analysisAdapter";
import { getSupabaseConfigError, isSupabaseConfigured } from "./lib/supabaseConfig";
import { OnboardingScreen } from "./components/OnboardingScreen";
import { HomeScreen } from "./components/HomeScreen";
import { WardrobeScreen } from "./components/WardrobeScreen";
import { OutfitGeneratorScreen } from "./components/OutfitGeneratorScreen";
import { StyleJamsScreen } from "./components/StyleJamsScreen";
import { ProfileScreen } from "./components/ProfileScreen";

type Screen = "home" | "wardrobe" | "outfits" | "jams" | "profile";

const LEFT_NAV: { id: Screen; icon: typeof Shirt; label: string }[] = [
  { id: "wardrobe", icon: Shirt, label: "Wardrobe" },
];
const RIGHT_NAV: { id: Screen; icon: typeof Users; label: string }[] = [
  { id: "jams", icon: Users, label: "Jams" },
];

function AppInner() {
  const { token, profile, loading, signOut } = useAuth();
  const { setPhotoDataUrl, setAppearanceAnalysis } = useApp();
  const [activeScreen, setActiveScreen] = useState<Screen>("home");
  const navigate = (screen: string) => setActiveScreen(screen as Screen);

  useEffect(() => {
    if (!profile) return;
    if (profile.photoUrl) setPhotoDataUrl(profile.photoUrl);
    const analysis = appearanceFromProfile(profile);
    if (analysis) setAppearanceAnalysis(analysis);
  }, [profile, setPhotoDataUrl, setAppearanceAnalysis]);

  if (loading) {
    return (
      <div className="flex items-center justify-center" style={{ height: "100dvh", background: "var(--background)" }}>
        <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.6 }}>
          <Sparkles size={32} style={{ color: "var(--accent)" }} />
        </motion.div>
      </div>
    );
  }

  if (!token) {
    return <OnboardingScreen onComplete={() => {}} />;
  }

  const renderScreen = () => {
    switch (activeScreen) {
      case "home":     return <HomeScreen onNavigate={navigate} />;
      case "wardrobe": return <WardrobeScreen />;
      case "outfits":  return <OutfitGeneratorScreen />;
      case "jams":     return <StyleJamsScreen />;
      case "profile":  return <ProfileScreen onSignOut={signOut} />;
      default:         return <HomeScreen onNavigate={navigate} />;
    }
  };

  return (
    <div className="flex flex-col" style={{ height: "100dvh", background: "var(--background)" }}>
      <div className="relative flex flex-col flex-1 overflow-hidden" style={{ maxWidth: 480, width: "100%", margin: "0 auto" }}>
        {isDemoToken(token) && (
          <div
            role="status"
            className="mx-4 mt-3 rounded-2xl px-3.5 py-2.5 flex items-center gap-2"
            style={{ background: "rgba(220,104,131,0.12)", border: "1.5px solid rgba(220,104,131,0.45)" }}
          >
            <Sparkles size={14} className="flex-shrink-0" style={{ color: "var(--accent)" }} />
            <p className="flex-1 text-xs" style={{ color: "var(--foreground)", fontFamily: "var(--font-body)" }}>
              <span style={{ fontWeight: 700 }}>Demo account:</span> your changes stay in this browser and are cleared when you leave.
            </p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="text-xs flex-shrink-0"
              style={{ color: "var(--accent)", fontFamily: "var(--font-body)", fontWeight: 700 }}
            >
              Exit
            </button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto relative" style={{ overscrollBehavior: "contain", scrollbarWidth: "none" }}>
          <AnimatePresence mode="wait">
            <motion.div key={activeScreen} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }} style={{ minHeight: "100%" }}>
              {renderScreen()}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex-shrink-0 pb-5 pt-2 px-4" style={{ background: "var(--background)", borderTop: "1px solid var(--border)" }}>
          <div className="flex items-center rounded-full px-2" style={{ background: "var(--text)", boxShadow: "0 8px 24px rgba(12,5,6,0.22)", height: 60 }}>
            {LEFT_NAV.map(({ id, icon: Icon, label }) => {
              const isActive = activeScreen === id;
              return (
                <button key={id} onClick={() => setActiveScreen(id)} className="flex flex-col items-center gap-0.5 flex-1 py-2 rounded-full transition-all" style={{ background: isActive ? "rgba(255,255,255,0.13)" : "transparent" }}>
                  <Icon size={isActive ? 19 : 17} style={{ color: isActive ? "white" : "rgba(255,255,255,0.45)", transition: "all 0.18s" }} strokeWidth={isActive ? 2.2 : 1.6} />
                  <span style={{ fontFamily: "var(--font-body)", fontSize: "0.58rem", fontWeight: isActive ? 700 : 400, color: isActive ? "white" : "rgba(255,255,255,0.45)" }}>{label}</span>
                </button>
              );
            })}

            <div className="relative flex items-center justify-center" style={{ width: 72, flexShrink: 0 }}>
              <motion.button
                type="button"
                onClick={() => setActiveScreen("home")}
                whileTap={{ scale: 0.93 }}
                className="flex flex-col items-center justify-center rounded-full"
                style={{
                  width: 58,
                  height: 58,
                  padding: 0,
                  margin: 0,
                  marginTop: -18,
                  border: "none",
                  outline: "none",
                  appearance: "none",
                  WebkitAppearance: "none",
                  overflow: "hidden",
                  background:
                    activeScreen === "home"
                      ? "linear-gradient(135deg, var(--primary) 0%, var(--accent) 100%)"
                      : "linear-gradient(135deg, var(--accent) 0%, var(--secondary) 100%)",
                  boxShadow: "0 4px 18px rgba(220,104,131,0.55)",
                }}
              >
                <Sparkles size={22} color="white" style={{ display: "block", flexShrink: 0 }} />
                <span
                  style={{
                    fontFamily: "var(--font-body)",
                    fontSize: "0.55rem",
                    fontWeight: 700,
                    color: "white",
                    marginTop: 1,
                    lineHeight: 1,
                  }}
                >
                  Generate
                </span>
              </motion.button>
            </div>

            {RIGHT_NAV.map(({ id, icon: Icon, label }) => {
              const isActive = activeScreen === id;
              return (
                <button key={id} onClick={() => setActiveScreen(id)} className="flex flex-col items-center gap-0.5 flex-1 py-2 rounded-full transition-all" style={{ background: isActive ? "rgba(255,255,255,0.13)" : "transparent" }}>
                  <Icon size={isActive ? 19 : 17} style={{ color: isActive ? "white" : "rgba(255,255,255,0.45)", transition: "all 0.18s" }} strokeWidth={isActive ? 2.2 : 1.6} />
                  <span style={{ fontFamily: "var(--font-body)", fontSize: "0.58rem", fontWeight: isActive ? 700 : 400, color: isActive ? "white" : "rgba(255,255,255,0.45)" }}>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  if (!isSupabaseConfigured()) {
    return (
      <div
        className="flex items-center justify-center p-6 text-center"
        style={{ minHeight: "100dvh", background: "var(--background)", color: "var(--foreground)" }}
      >
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", marginBottom: 12 }}>
            Fitz needs configuration
          </h1>
          <p style={{ fontFamily: "var(--font-body)", lineHeight: 1.5, color: "var(--muted-foreground)" }}>
            {getSupabaseConfigError()}
          </p>
        </div>
      </div>
    );
  }

  return (
    <AuthProvider>
      <AppProvider>
        <AppInner />
        <AiKeyPrompt />
      </AppProvider>
    </AuthProvider>
  );
}
