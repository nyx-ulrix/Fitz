/**
 * Self-check for bring-your-own keys and the image-fetch guard.
 * Run: npx tsx server/byo-keys.check.ts   (no network or real keys needed)
 */
import assert from "node:assert/strict";
import { createApp } from "./app.js";

const app = createApp();
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

// No visitor key: 401 with a clear code, never an owner-key fallback.
let res = await post("/api/analyze-image", { imageDataUrl: "data:image/png;base64,AA==" });
assert.equal(res.status, 401);
assert.equal((await res.json()).code, "GEMINI_KEY_MISSING");

res = await post("/api/classify-garment", { imageUrl: "https://example.com/a.png" });
assert.equal(res.status, 401);

res = await post("/api/try-on", { personImage: "data:image/png;base64,AA==" });
assert.equal(res.status, 401);
assert.equal((await res.json()).code, "AGNES_KEY_MISSING");

res = await post("/api/outfit", {});
assert.equal(res.status, 401);

res = await app.request("/api/agnes-status");
assert.equal(res.status, 503);
assert.equal((await res.json()).code, "not_configured");

// With a key, classify still refuses to fetch arbitrary hosts (no open proxy / SSRF).
for (const imageUrl of [
  "https://example.com/a.png",
  "http://169.254.169.254/latest/meta-data",
  "file:///etc/passwd",
]) {
  res = await post("/api/classify-garment", { imageUrl }, { "X-Gemini-Key": "test" });
  assert.equal(res.status, 400, imageUrl);
}

// CORS preflight allows the key headers.
res = await app.request("/api/outfit", {
  method: "OPTIONS",
  headers: {
    Origin: "https://example.com",
    "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers": "x-gemini-key,x-agnes-key",
  },
});
assert.match(res.headers.get("access-control-allow-headers") ?? "", /X-Agnes-Key/i);

console.log("byo-keys check: ok");
