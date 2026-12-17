# API reference

Base: same origin as the app (`/api/...`). In dev, Vite proxies `/api` to `http://localhost:3001`.

## Headers

| Header | Used by | Notes |
| --- | --- | --- |
| `X-Gemini-Key` | `analyze-image`, `classify-garment` | Visitor's Google AI Studio key. Missing: `401 {code:"GEMINI_KEY_MISSING"}` |
| `X-Agnes-Key` | `outfit`, `try-on`, `agnes-status` | Visitor's Agnes key. Missing: `401 {code:"AGNES_KEY_MISSING"}` (status endpoint returns `503` with `code:"not_configured"`) |
| `Authorization: Bearer <Supabase JWT>` | `wardrobe`, `outfit` | The signed-in user's access token |

Errors are JSON: `{ "error": string, "details"?: string, "code"?: string }`.

## Endpoints

### `GET /api/health`
`200 {"status":"ok"}`. Used as the Deployer health check.

### `GET /api/weather?latitude=&longitude=`
Open-Meteo current conditions plus styling advice (`styleContext.heatLevel`, `humidityLevel`, `rainRisk`, `outfitAdvice`, `layerAdvice`, `fabricAdvice`). Defaults to Singapore; cached 10 minutes; falls back to a local estimate if Open-Meteo is down (`fallback: true`).

### `POST /api/analyze-image`
Body `{ "imageDataUrl": "data:image/jpeg;base64,..." }` (JPEG/PNG/WebP, at most 5 MB).
Returns `{ analysis: { skinToneDepth, undertone, contrastLevel, recommendedColors[], avoidColors[], stylingDirection, confidenceNotes[] } }`. The prompt forbids inferring identity, ethnicity or other sensitive traits.

### `POST /api/classify-garment`
Body `{ "imageUrl": string, "name"?: string }`. `imageUrl` must be a `data:` URL or an `https` URL on the app's own Supabase host (or `images.unsplash.com`); anything else is a `400`, so the endpoint cannot be used as an open proxy.
Returns `{ category, subtype, primaryColor, secondaryColors[], pattern, materialGuess, confidence, reason, wardrobeCategory, label }`.

### `GET /api/wardrobe`
Bearer required. Returns `{ items: WardrobeItem[], sourceNote }` from the user's KV records.

### `POST /api/outfit`
Bearer + `X-Agnes-Key`. Body:
```json
{
  "occasion": "Dinner date",
  "weather": "Singapore · heat high ...",
  "stylePreference": "Smart casual",
  "mustWearItemIds": ["item-id"],
  "appearanceAnalysis": { "undertone": "warm" }
}
```
Returns `{ outfits: [{ name, ownedItemIds[], reason, occasionFit, weatherFit, styleNotes }] }`. Item ids are checked against the user's wardrobe and every outfit must contain a top and a bottom; `422` if the wardrobe cannot make one.

### `POST /api/try-on`
`X-Agnes-Key`. Body `{ personImage: dataUrl, garments: [{name, imageUrl}], outfitName? }` (max 4 garments) or `{ personImage, outfits: [{outfitName, garments}] }` for a side-by-side comparison (max 3 outfits x 3 garments). Returns `{ imageUrl, note, outfitNames? }`.

### `GET /api/agnes-status?force=1`
Probes Agnes with the visitor's key; cached 60 s per key. `200` when available, `503` otherwise, body `{ available, configured, code: "ok"|"not_configured"|"unreachable"|"unavailable"|"auth", message, checkedAt }`.

## Supabase Edge Function (`/functions/v1/make-server-09284421`)

Called directly from the browser (`src/app/lib/api.ts`) with the user's JWT:
`POST /auth/signup`, `/auth/signin`, `/auth/bootstrap`, `GET|PUT /profile`, `GET|POST /wardrobe`, `PUT|DELETE /wardrobe/:id`, `GET|POST /outfits`, `PUT /outfits/:id/like`, `GET|POST /jams`, `POST /jams/join`, `PUT|DELETE /jams/:id`, `POST /storage/upload`.
