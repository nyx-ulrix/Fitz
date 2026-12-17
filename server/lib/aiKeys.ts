import type { Context } from "hono";

/**
 * Bring-your-own-key: Gemini and Agnes keys come from the visitor's browser
 * (localStorage) on every request. The server never stores them and never
 * falls back to an owner key.
 */
export function geminiKey(c: Context) {
  return c.req.header("X-Gemini-Key")?.trim() || "";
}

export function agnesKey(c: Context) {
  return c.req.header("X-Agnes-Key")?.trim() || "";
}
