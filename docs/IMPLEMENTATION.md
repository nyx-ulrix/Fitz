# Implementation

How Fitz works inside, module by module. For the overview read [Architecture](ARCHITECTURE.md); for request shapes read the [API reference](API.md).

- [The problem](#the-problem)
- [Approach](#approach)
- [Modules](#modules)
- [Colour analysis](#colour-analysis)
- [Garment classification](#garment-classification)
- [Outfit generation](#outfit-generation)
- [Virtual try-on](#virtual-try-on)
- [Weather advice](#weather-advice)
- [Mix & Match](#mix--match)
- [AI keys and the popup](#ai-keys-and-the-popup)
- [Agnes health check](#agnes-health-check)
- [Demo overlay](#demo-overlay)
- [Style Jams](#style-jams)
- [Data formats](#data-formats)
- [Testing](#testing)
- [Known limitations](#known-limitations)

## The problem

Deciding what to wear is a daily choice under three constraints that most fashion apps don't consider together:

1. the clothes the person really owns
2. the colours that suit them
3. the weather outside

Fitz treats this as a constrained decision, not as content discovery. It never suggests an item outside the wardrobe.

## Approach

- **Perception and generation are separate.** Gemini reads photos and garments. Agnes writes outfits and draws try-on images. Either can fail without breaking the other.
- **Model output is a proposal.** Each response is parsed, normalised and checked by code before the app uses it.
- **The app is useful without AI.** The wardrobe, Mix & Match, weather and Style Jams need no key.
- **It is built for phones.** The layout is capped at about 480 px and choices are made by swiping.

## Modules

| Module | Responsibility |
| --- | --- |
| [`server/app.ts`](../server/app.ts) | Route table and CORS |
| [`server/routes/`](../server/routes) | One file for each endpoint |
| [`server/lib/gemini.ts`](../server/lib/gemini.ts) | Model allowlist, JSON-schema calls, image fetch guard |
| [`server/lib/garmentType.ts`](../server/lib/garmentType.ts) | Maps an item to a garment type, sorts and counts items |
| [`server/lib/agnesHealth.ts`](../server/lib/agnesHealth.ts) | Provider probe with a cache per key |
| [`server/lib/kvStore.ts`](../server/lib/kvStore.ts) | Token check and service-role reads |
| [`supabase/functions/make-server-09284421/`](../supabase/functions/make-server-09284421) | Accounts, profile, wardrobe, outfits, jams and uploads |
| [`src/app/lib/fitzApi.ts`](../src/app/lib/fitzApi.ts) | Client for the Hono API |
| [`src/app/lib/api.ts`](../src/app/lib/api.ts) | Client for the Edge Function |
| [`src/app/lib/aiKeys.ts`](../src/app/lib/aiKeys.ts) | Key storage, headers and popup trigger |
| [`src/app/lib/demo.ts`](../src/app/lib/demo.ts) | Demo detection and the in-memory overlay |
| [`src/app/lib/mixMatchCache.ts`](../src/app/lib/mixMatchCache.ts) | Saves the current selection, locks and looks |
| [`src/app/hooks/useOutfitGeneration.ts`](../src/app/hooks/useOutfitGeneration.ts) | Runs Dress me from the Home screen |

## Colour analysis

Source: [`server/routes/analyze-image.ts`](../server/routes/analyze-image.ts), [`src/app/lib/analysisAdapter.ts`](../src/app/lib/analysisAdapter.ts).

1. The browser sends the photo as a base64 data URL. The route accepts JPEG, PNG and WebP up to 5 MB and answers `413` above that.
2. Gemini 2.5 Flash is called with a response schema, temperature 0.2 and a 45-second timeout. The prompt forbids guessing identity, ethnicity or other sensitive traits.
3. The server normalises the reply. A value outside the allowed list becomes `uncertain`, and colour lists are cut to eight entries.
4. The browser turns the result into a profile. Known colour names map to hex values through a table. An unknown name is hashed to a stable HSL colour, so a swatch always appears. The undertone picks a colour season.

The schema limits the shape of the answer. The second check exists because a schema can't guarantee sensible content.

## Garment classification

Source: [`server/routes/classify-garment.ts`](../server/routes/classify-garment.ts), [`src/app/components/WardrobeScreen.tsx`](../src/app/components/WardrobeScreen.tsx).

It runs when you drag an item to another wardrobe section. A drag starts after 10 px of movement, so taps and scrolls still work.

```mermaid
flowchart TD
  D["Item dropped on a new section"] --> K{"Gemini key available?"}
  K -- "no, popup cancelled" --> U["Save the section you chose"]
  K -- yes --> F{"Image URL allowed?"}
  F -- no --> U
  F -- yes --> G["Gemini names the garment type"]
  G -- "call failed" --> U
  G -- "clear answer" --> M["Save the model's section"]
```

Only the category is saved. The endpoint also returns colours, pattern and material, but the app doesn't store them.

**Fetch guard.** The server downloads the garment image, so an open URL parameter would let a caller reach internal addresses. `isAllowedImageUrl` requires `https` and either the project's own Supabase host or `images.unsplash.com`. Redirects are refused, the fetch stops after 20 seconds, and the content type must be an allowed image type.

## Outfit generation

Source: [`server/routes/outfit.ts`](../server/routes/outfit.ts). This is the core of the project.

### Inputs

Occasion, weather text, style preference, locked item ids and the colour profile come from the browser. The wardrobe comes from the database, using the id in the verified token. The browser can't supply its own item list.

Each item is reduced to `id`, `name`, `category`, `garmentType` and `color` before it goes into the prompt. Images and other fields stay on the server.

### Finding the garment type

`getGarmentType` returns `top`, `bottom`, `dress`, `outerwear`, `shoes` or `other`. It uses the saved category first. If the category is unknown it matches words in the name, testing `dress` and `outerwear` before `top` so that "overshirt" isn't read as a shirt. Bags and accessories are `other`.

### Prompt

The prompt holds 14 rules, the counts for each garment type, the colour profile and the reduced item list. It asks for two or three outfits as JSON, by item id. Agnes (`agnes-2.0-flash`) runs at temperature 0.7 with a 50-second timeout.

### Repairing the reply

The rules in the prompt are requests. These steps make them true:

```text
for each outfit from the model:
    ids = keep only ids that exist in this wardrobe
    if no top (a dress counts as both):    add the first unused top
    if no bottom:                          add the first unused bottom
    keep the first top, first bottom and first pair of shoes; drop extras
    for each locked item:
        remove other items of the same type (unless its type is "other")
        add the locked item
    sort: top, dress, outerwear, bottom, shoes, other

keep outfits that have a top and a bottom
if none are left:  build up to two without AI, then repair them the same way
if still none:     answer 422
```

The fallback, `synthesizeOutfits`, prefers dresses, then pairs tops and bottoms in wardrobe order and adds shoes when there are any. It makes a complete outfit but doesn't consider colour or weather.

**Cost.** With `n` items, `k` ids in an outfit and `m` locked items, one outfit takes O(n + k·m + k log k). An outfit has only a few items, so the model call dominates the response time.

### What happens on failure

| Situation | Response |
| --- | --- |
| No Agnes key | `401` with `AGNES_KEY_MISSING` |
| No valid session | `401` |
| Missing occasion, weather or style | `400` |
| Empty wardrobe | `422` |
| Agnes returned an error, or text that isn't JSON | `502` |
| Agnes took over 50 seconds | `504` |
| JSON without an `outfits` list | `500` |
| No complete outfit possible | `422` |

## Virtual try-on

Source: [`server/routes/try-on.ts`](../server/routes/try-on.ts).

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Hono API
  participant V as Agnes chat model
  participant I as Agnes image model
  B->>A: person photo and up to 4 garments
  A->>A: check format and 5 MB limit
  A->>V: photo, garment images, instructions
  V-->>A: a detailed text prompt
  A->>I: fixed garment rules and that prompt
  I-->>A: image as a URL or base64
  A-->>B: imageUrl and note
```

The image model receives **text only**. It never sees the photo or the garments, so the result is a new picture of someone similar and not an edit of the photo. That explains why faces and fabric details can drift.

The image API's response shape varies, so `findImageInValue` walks the JSON until it finds something that looks like an image.

The route can also compare up to three outfits in one picture. The app doesn't use that mode.

## Weather advice

Source: [`server/routes/weather.ts`](../server/routes/weather.ts).

The route calls Open-Meteo with a 12-second timeout and keeps the last answer for 10 minutes. It turns the numbers into levels using fixed thresholds: 33, 29 and 24 °C for heat, 85 and 65% for humidity, plus rules for rain. Each level adds advice about layers and fabrics. If Open-Meteo is down, the route returns a 30 °C estimate marked `fallback: true`.

The endpoint accepts coordinates, but the app never sends any. The advice is always for Singapore.

## Mix & Match

Source: [`src/app/components/HomeScreen.tsx`](../src/app/components/HomeScreen.tsx), [`src/app/components/WardrobePairingCarousel.tsx`](../src/app/components/WardrobePairingCarousel.tsx).

```text
[ Tops and dresses ]  [ Outerwear   ]
[ Bottoms          ]  [ Accessories ]
[ Shoes            ]  [ Bags        ]
```

- Each tile is an Embla carousel. Tops and dresses share one lane because you wear one or the other.
- Empty categories are hidden.
- A press shorter than 220 ms that moves less than 8 px counts as a tap and opens the picker. Anything else is a swipe.
- A lock marks the item as must-wear for **Dress me**.
- The selection, locks and generated looks are saved in `localStorage`, so a reload keeps them.

The fit score shown on an outfit is the average of two ratings from the model, where Low is 70, Medium is 85 and High is 97. It is a display value and not a measurement.

## AI keys and the popup

Source: [`src/app/lib/aiKeys.ts`](../src/app/lib/aiKeys.ts), [`src/app/components/AiKeyPrompt.tsx`](../src/app/components/AiKeyPrompt.tsx).

`ensureAiKey` returns a promise. If a key is saved it resolves at once. If not, it opens the popup and resolves when you save or cancel. The calling code simply waits, so the action you pressed continues after you paste a key.

```mermaid
stateDiagram-v2
  [*] --> Check
  Check --> Send: key saved
  Check --> Popup: no key
  Popup --> Send: key pasted and saved
  Popup --> Stopped: Esc or close
  Send --> [*]
  Stopped --> [*]
```

## Agnes health check

Source: [`server/lib/agnesHealth.ts`](../server/lib/agnesHealth.ts).

The probe sends a five-token chat request with a 10-second timeout. A result is cached for 60 seconds for each key, or 30 seconds when Agnes can't be reached. The cache is emptied when it passes 200 entries. Home checks again every two minutes and shows a banner while Agnes is down or the key is rejected.

## Demo overlay

Source: [`src/app/lib/demo.ts`](../src/app/lib/demo.ts).

The app recognises the demo account by `app_metadata.demo` in the token. From then on:

- a write is stored in memory and answered as if the server had accepted it
- a read goes to the server, and the stored changes are laid over the response
- joining another person's jam is refused, because it needs shared data

Closing the tab or pressing **Exit** clears the memory. The Edge Function and the database refuse demo writes as well. [Architecture](ARCHITECTURE.md#read-only-demo-account) shows all three layers.

## Style Jams

Creating a jam makes a code of the form `STYLE-1234` and stores the event and its owner. Joining looks through the stored jams for the code and adds a member record. Members see the event details and who is coming.

Jams don't share wardrobes and don't generate group outfits.

## Data formats

Most user data lives in one table, `kv_store_09284421`, with a text key and a JSON value.

| Key | Value |
| --- | --- |
| `profile:<user>` | Name, photo and colour profile |
| `wardrobe:<user>:<item>` | One clothing item |
| `outfit:<user>:<outfit>` | A saved outfit |
| `jam:<jam>` | Event details and code |
| `jam-member:<user>:<jam>` | Membership |

Garment photos are files in the `Clothes` storage bucket, limited to 5 MB each.

In the browser, `fitz.aiKeys` holds the AI keys and `fitz:mix-match-cache` holds the current outfit.

## Testing

`npm run check` runs two scripts with plain assertions. Both passed on 24 December 2026.

| Script | What it proves |
| --- | --- |
| [`server/byo-keys.check.ts`](../server/byo-keys.check.ts) | Routes refuse a missing key, the fetch guard blocks foreign hosts, metadata addresses and `file:` URLs, and CORS allows the key headers |
| [`src/app/lib/demo.check.ts`](../src/app/lib/demo.check.ts) | Demo tokens are recognised, and overlay writes merge into later reads |

The outfit repair steps, the Edge Function and the user interface have no automated tests.

## Known limitations

- **Try-on can fail after a photo change.** Profile stores a new photo as a web address, but the try-on route needs a data URL. It then answers `400`.
- **Two locks of the same type.** The later one replaces the earlier one on the server.
- **A locked dress keeps the top and bottom.** Only items of the same type are removed.
- **Add Item overstates the AI.** The screen mentions background removal and automatic tagging. No code does either.
- **Photos are public to anyone with the link**, because the `Clothes` bucket is public.
- **Three AI routes don't need a session.** Photo analysis, classification and try-on ask only for the visitor's AI key.
- **Joining a jam reads every jam**, and there are only 9,000 possible codes.
- **Unused code remains.** The old outfit screen can't be reached, the save and like calls aren't used, and several template packages are never imported.
- **The bundle is one file** of about 716 kB before compression.
- **The source zip has no `docs/` folder**, so documentation links in its README don't work there.

Ideas not built yet: wardrobe-aware group outfits in Style Jams, better garment detail in try-on, and learning from past outfits.
