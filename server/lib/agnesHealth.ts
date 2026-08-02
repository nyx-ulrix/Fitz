/**
 * Agnes AI availability checks for outfit generation + virtual try-on.
 * Cached briefly so the home screen can probe without hammering the provider.
 */

import {
  AGNES_API_KEY,
  AGNES_ENDPOINT,
  HAS_AGNES_API_KEY,
} from "./env.js";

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

let cache: { expiresAt: number; status: AgnesStatus } | null = null;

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

export async function getAgnesStatus(options?: {
  force?: boolean;
}): Promise<AgnesStatus> {
  if (!options?.force && cache && cache.expiresAt > Date.now()) {
    return cache.status;
  }

  if (!HAS_AGNES_API_KEY || !AGNES_API_KEY) {
    const status = statusNow({
      available: false,
      configured: false,
      code: "not_configured",
      message:
        "Agnes AI is not configured. Outfit generation and Try it on cannot run until AGNES_API_KEY is set.",
    });
    cache = { expiresAt: Date.now() + CACHE_MS, status };
    return status;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const response = await fetch(AGNES_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${AGNES_API_KEY}`,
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
          "Agnes AI rejected the API key. Outfit generation and Try it on cannot run until the key is fixed.",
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

    cache = { expiresAt: Date.now() + CACHE_MS, status };
    return status;
  } catch {
    const status = statusNow({
      available: false,
      configured: true,
      code: "unreachable",
      message: USER_MESSAGE,
    });
    cache = { expiresAt: Date.now() + Math.min(CACHE_MS, 30_000), status };
    return status;
  } finally {
    clearTimeout(timer);
  }
}

/** Mark Agnes as down after a live feature call fails (keeps the banner in sync). */
export function markAgnesUnavailable(details?: string) {
  cache = {
    expiresAt: Date.now() + Math.min(CACHE_MS, 30_000),
    status: statusNow({
      available: false,
      configured: HAS_AGNES_API_KEY,
      code: "unavailable",
      message: details?.trim() || USER_MESSAGE,
    }),
  };
}
