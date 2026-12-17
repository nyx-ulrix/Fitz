import { config } from "dotenv";
import path from "node:path";

config({ path: path.resolve(process.cwd(), ".env") });

export const AGNES_ENDPOINT =
  process.env.AGNES_ENDPOINT ||
  "https://apihub.agnes-ai.com/v1/chat/completions";
export const AGNES_IMAGE_ENDPOINT =
  process.env.AGNES_IMAGE_ENDPOINT ||
  "https://apihub.agnes-ai.com/v1/images/generations";

// Gemini and Agnes API keys are bring-your-own: see lib/aiKeys.ts.

export const GEMINI_MODEL_APPEARANCE =
  process.env.GEMINI_MODEL_APPEARANCE?.trim() || "gemini-2.5-flash";
export const GEMINI_MODEL_CLASSIFY =
  process.env.GEMINI_MODEL_CLASSIFY?.trim() || "gemini-2.5-flash";

function normalizeSupabaseUrl(url: string) {
  return url.replace(/\/rest\/v1\/?$/i, "").replace(/\/$/, "");
}

const rawSupabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "";

export const SUPABASE_URL = rawSupabaseUrl
  ? normalizeSupabaseUrl(rawSupabaseUrl)
  : "";

export const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "";

export const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || "";

export const API_PORT = Number(process.env.PORT || process.env.API_PORT || 3001);
