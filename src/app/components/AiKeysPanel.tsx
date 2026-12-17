import { useState } from "react";
import { KeyRound } from "lucide-react";
import { getAiKeys, setAiKeys } from "../lib/aiKeys";

const fieldStyle = {
  background: "var(--background)",
  border: "1px solid var(--border)",
  color: "var(--foreground)",
  fontFamily: "var(--font-body)",
} as const;

const FIELDS = [
  {
    id: "gemini" as const,
    label: "Gemini API key",
    hint: "Photo analysis and garment tagging",
    href: "https://aistudio.google.com/apikey",
  },
  {
    id: "agnes" as const,
    label: "Agnes AI key",
    hint: "Outfit generation and Try it on",
    href: "https://apihub.agnes-ai.com",
  },
];

/** Bring-your-own-key form: keys stay in this browser's localStorage. */
export function AiKeysPanel() {
  const [keys, setKeys] = useState(getAiKeys);
  const [saved, setSaved] = useState(false);

  const save = () => {
    setAiKeys(keys);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1500);
  };

  return (
    <form
      className="rounded-2xl p-4 flex flex-col gap-3"
      style={{ background: "var(--card)", border: "1px solid var(--border)" }}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="flex items-center gap-2">
        <KeyRound size={16} style={{ color: "var(--muted-foreground)" }} />
        <p className="text-sm" style={{ fontFamily: "var(--font-body)", fontWeight: 700, color: "var(--foreground)" }}>
          AI keys
        </p>
      </div>
      <p className="text-xs" style={{ color: "var(--muted-foreground)", fontFamily: "var(--font-body)" }}>
        Fitz uses your own keys. They are saved only in this browser and sent with each AI request; the server never stores them. Clear a field and save to remove it.
      </p>
      {FIELDS.map((field) => (
        <label key={field.id} className="flex flex-col gap-1">
          <span className="text-xs" style={{ color: "var(--foreground)", fontFamily: "var(--font-body)", fontWeight: 600 }}>
            {field.label}{" "}
            <span style={{ color: "var(--muted-foreground)", fontWeight: 400 }}>
              · {field.hint} ·{" "}
              <a href={field.href} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
                get one
              </a>
            </span>
          </span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={keys[field.id]}
            onChange={(e) => setKeys((k) => ({ ...k, [field.id]: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl text-sm outline-none focus-visible:ring-2"
            style={fieldStyle}
            placeholder="Paste key"
          />
        </label>
      ))}
      <button
        type="submit"
        className="w-full py-2.5 rounded-xl text-sm focus-visible:ring-2"
        style={{
          background: "linear-gradient(135deg, var(--accent), var(--secondary))",
          color: "white",
          fontFamily: "var(--font-body)",
          fontWeight: 700,
        }}
      >
        {saved ? "Saved" : "Save keys"}
      </button>
    </form>
  );
}
