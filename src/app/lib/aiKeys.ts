/**
 * Bring-your-own AI keys. Stored only in this browser (localStorage) and sent
 * with each AI request as X-Gemini-Key / X-Agnes-Key. The API never stores them.
 */
export type AiKeys = { gemini: string; agnes: string };

const STORAGE_KEY = "fitz.aiKeys";
export const AI_KEYS_CHANGED = "fitz:ai-keys-changed";

export function getAiKeys(): AiKeys {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return {
      gemini: typeof raw.gemini === "string" ? raw.gemini : "",
      agnes: typeof raw.agnes === "string" ? raw.agnes : "",
    };
  } catch {
    return { gemini: "", agnes: "" };
  }
}

export function setAiKeys(keys: AiKeys) {
  const clean = { gemini: keys.gemini.trim(), agnes: keys.agnes.trim() };
  if (clean.gemini || clean.agnes) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
  window.dispatchEvent(new Event(AI_KEYS_CHANGED));
}

export function aiKeyHeaders(): Record<string, string> {
  const { gemini, agnes } = getAiKeys();
  return {
    ...(gemini ? { "X-Gemini-Key": gemini } : {}),
    ...(agnes ? { "X-Agnes-Key": agnes } : {}),
  };
}

export type AiProvider = keyof AiKeys;

type KeyRequest = { provider: AiProvider; resolve: (key: string | null) => void };
let promptHandler: ((req: KeyRequest) => void) | null = null;

/** Mounted once by <AiKeyPrompt />. */
export function registerKeyPrompt(handler: typeof promptHandler) {
  promptHandler = handler;
}

/**
 * Returns the saved key, or opens the key popup and waits for the visitor to
 * paste one. Resolves null if they cancel.
 */
export function ensureAiKey(provider: AiProvider): Promise<string | null> {
  const saved = getAiKeys()[provider];
  if (saved) return Promise.resolve(saved);
  if (!promptHandler) return Promise.resolve(null);
  return new Promise((resolve) => promptHandler!({ provider, resolve }));
}
