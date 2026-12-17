import { useEffect, useRef, useState } from "react";
import { KeyRound, X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  type AiProvider,
  getAiKeys,
  registerKeyPrompt,
  setAiKeys,
} from "../lib/aiKeys";

const COPY: Record<AiProvider, { title: string; feature: string; href: string; where: string }> = {
  gemini: {
    title: "Add your Gemini key",
    feature: "Photo colour analysis and garment tagging use Google Gemini.",
    href: "https://aistudio.google.com/apikey",
    where: "Get a free key in Google AI Studio",
  },
  agnes: {
    title: "Add your Agnes AI key",
    feature: "Dress me and Try it on use Agnes AI.",
    href: "https://apihub.agnes-ai.com",
    where: "Get a key from Agnes AI",
  },
};

/** Popup that asks for a missing AI key, then lets the triggering action continue. */
export function AiKeyPrompt() {
  const [request, setRequest] = useState<{
    provider: AiProvider;
    resolve: (key: string | null) => void;
  } | null>(null);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    registerKeyPrompt((req) => {
      setValue("");
      setRequest((current) => {
        current?.resolve(null);
        return req;
      });
    });
    return () => registerKeyPrompt(null);
  }, []);

  const close = (key: string | null) => {
    request?.resolve(key);
    setRequest(null);
  };

  const submit = () => {
    const key = value.trim();
    if (!key || !request) return;
    setAiKeys({ ...getAiKeys(), [request.provider]: key });
    close(key);
  };

  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const copy = request ? COPY[request.provider] : null;

  return (
    <AnimatePresence>
      {request && copy && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60]"
            style={{ background: "rgba(75,59,97,0.5)", backdropFilter: "blur(4px)" }}
            onClick={() => close(null)}
          />
          <motion.form
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-key-title"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 26, stiffness: 300 }}
            onAnimationComplete={() => inputRef.current?.focus()}
            className="fixed bottom-0 left-0 right-0 z-[70] rounded-t-3xl px-5 pt-5 pb-8 mx-auto flex flex-col gap-3"
            style={{ background: "var(--card)", maxWidth: 480 }}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <KeyRound size={18} style={{ color: "var(--accent)" }} />
                <h2
                  id="ai-key-title"
                  style={{ fontFamily: "var(--font-display)", fontSize: "1.2rem", color: "var(--foreground)", fontWeight: 700 }}
                >
                  {copy.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close"
                className="w-8 h-8 rounded-full flex items-center justify-center focus-visible:ring-2"
                style={{ background: "var(--muted)" }}
                onClick={() => close(null)}
              >
                <X size={14} style={{ color: "var(--foreground)" }} />
              </button>
            </div>
            <p className="text-sm" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
              {copy.feature} Fitz uses your own key: it stays in this browser and is only sent with your requests.{" "}
              <a href={copy.href} target="_blank" rel="noreferrer" style={{ color: "var(--accent)", textDecoration: "underline" }}>
                {copy.where}
              </a>
              .
            </p>
            <input
              ref={inputRef}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Paste your key"
              aria-label={copy.title}
              className="w-full px-3 py-2.5 rounded-xl text-sm outline-none focus-visible:ring-2"
              style={{ background: "var(--background)", border: "1px solid var(--border)", color: "var(--foreground)", fontFamily: "var(--font-body)" }}
            />
            <button
              type="submit"
              disabled={!value.trim()}
              className="w-full py-3.5 rounded-2xl text-sm focus-visible:ring-2"
              style={{
                background: value.trim() ? "linear-gradient(135deg, var(--accent), var(--secondary))" : "var(--muted)",
                color: value.trim() ? "white" : "var(--muted-foreground)",
                fontFamily: "var(--font-body)",
                fontWeight: 700,
              }}
            >
              Save and continue
            </button>
            <p className="text-xs text-center" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
              Change or clear it any time in Profile → AI keys.
            </p>
          </motion.form>
        </>
      )}
    </AnimatePresence>
  );
}
