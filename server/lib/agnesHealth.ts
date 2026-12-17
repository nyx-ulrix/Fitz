/**
 * Agnes AI availability checks for outfit generation + virtual try-on.
 * Cached briefly so the home screen can probe without hammering the provider.
 */

import { AGNES_ENDPOINT } from "./env.js";

const PROBE_TIMEOUT_MS = 10_000;
const CACHE_MS = 60_000;

export type AgnesStatus = {
  available: boolean;
  configured: boolean;
  provider: "Agnes AI";
  code: "ok" | "not_configured" | "unreachable" | "unavailable" | "auth";
  message: string;
  checkedAt: string;
};

const USER_MESSAGE =
  "Outfit generation and Try it on are unavailable because Agnes AI is down. Please try again later.";

// Keyed by the visitor's own key; cleared when it grows (ponytail: no LRU needed at this scale).
const cache = new Map<string, { expiresAt: number; status: AgnesStatus }>();

function remember(apiKey: string, status: AgnesStatus, ms: number) {
  if (cache.size > 200) cache.clear();
  cache.set(apiKey, { expiresAt: Date.now() + ms, status });
}

export function agnesUnavailableResponse(details?: string) {
  return {
    error: "Agnes AI is temporarily unavailable",
    code: "AGNES_UNAVAILABLE" as const,
    details: details?.trim() || USER_MESSAGE,
  };
}

export function isAgnesTransportFailure(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /abort|timed?\s*out|AI API request failed|No response from AI|fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|network|503|502|504|429|Agnes (image generation failed|returned|did not)/i.test(
    message,
  );
}

function statusNow(
  partial: Omit<AgnesStatus, "provider" | "checkedAt">,
): AgnesStatus {
  return {
    ...partial,
    provider: "Agnes AI",
    checkedAt: new Date().toISOString(),
  };
}

export const AGNES_KEY_MISSING_MESSAGE =
  "Add your own Agnes AI key under Profile → AI keys to use outfit generation and Try it on.";

export function agnesKeyMissingResponse() {
  return {
    error: "Agnes AI key missing",
    code: "AGNES_KEY_MISSING" as const,
    details: AGNES_KEY_MISSING_MESSAGE,
  };
}

export async function getAgnesStatus(
  apiKey: string,
  options?: { force?: boolean },
): Promise<AgnesStatus> {
  if (!apiKey) {
    return statusNow({
      available: false,
      configured: false,
      code: "not_configured",
      message: AGNES_KEY_MISSING_MESSAGE,
    });
  }

  const cached = cache.get(apiKey);
  if (!options?.force && cached && cached.expiresAt > Date.now()) {
    return cached.status;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const response = await fetch(AGNES_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "agnes-2.0-flash",
        messages: [{ role: "user", content: "Reply with OK" }],
        max_tokens: 5,
        temperature: 0,
      }),
      signal: controller.signal,
    });

    let status: AgnesStatus;
    if (response.status === 401 || response.status === 403) {
      status = statusNow({
        available: false,
        configured: true,
        code: "auth",
        message:
          "Agnes AI rejected your API key. Check it under Profile → AI keys.",
      });
    } else if (response.status >= 500 || response.status === 429) {
      status = statusNow({
        available: false,
        configured: true,
        code: "unavailable",
        message: USER_MESSAGE,
      });
    } else if (!response.ok) {
      // Other 4xx usually means the service is reachable but the probe payload was rejected.
      status = statusNow({
        available: true,
        configured: true,
        code: "ok",
        message: "Agnes AI is reachable.",
      });
    } else {
      status = statusNow({
        available: true,
        configured: true,
        code: "ok",
        message: "Agnes AI is reachable.",
      });
    }

    remember(apiKey, status, CACHE_MS);
    return status;
  } catch {
    const status = statusNow({
      available: false,
      configured: true,
      code: "unreachable",
      message: USER_MESSAGE,
    });
    remember(apiKey, status, 30_000);
    return status;
  } finally {
    clearTimeout(timer);
  }
}
