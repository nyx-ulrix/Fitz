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
Returns `{ outfits: [{ name, ownedItemIds[], reason, occasionFit, weatherFit, styleNotes }] }`. Item ids are checked against the user's wardrobe. Every outfit has a top and a bottom, or a dress. `reason` and the fit ratings come from the model.

| Status | Meaning |
| --- | --- |
| `400` | `occasion`, `weather` or `stylePreference` missing |
| `401` | No Agnes key, or no valid session |
| `422` | Empty wardrobe, or no complete outfit possible |
| `500` | The reply had no `outfits` list, or a server error |
| `502` | Agnes returned an error or unreadable text |
| `504` | Agnes took longer than 50 seconds |

### `POST /api/try-on`
`X-Agnes-Key`. Body `{ personImage: dataUrl, garments: [{name, imageUrl}], outfitName? }` (max 4 garments) or `{ personImage, outfits: [{outfitName, garments}] }` for a side-by-side comparison (max 3 outfits x 3 garments). Returns `{ imageUrl, note, outfitNames? }`. `503 AGNES_UNAVAILABLE` if Agnes can't be reached. No session is needed.

### `GET /api/agnes-status?force=1`
Probes Agnes with the visitor's key; cached 60 s per key. `200` when available, `503` otherwise, body `{ available, configured, code: "ok"|"not_configured"|"unreachable"|"unavailable"|"auth", message, checkedAt }`.

## Supabase Edge Function (`/functions/v1/make-server-09284421`)

Called directly from the browser (`src/app/lib/api.ts`) with the user's JWT:
`GET /health`, `POST /auth/signup`, `/auth/signin`, `/auth/bootstrap`, `GET|PUT /profile`, `GET|POST /wardrobe`, `PUT|DELETE /wardrobe/:id`, `GET|POST /outfits`, `PUT /outfits/:id/like`, `GET|POST /jams`, `POST /jams/join`, `PUT|DELETE /jams/:id`, `POST /storage/upload`.

Any request other than `GET` from the demo account gets `403` with `DEMO_READ_ONLY`. The current app doesn't call the `/outfits` routes.
