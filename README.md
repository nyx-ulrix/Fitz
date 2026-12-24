# Fitz

**An AI stylist that dresses you from the clothes you already own.**

[Live app](https://fitz.liewjiaen.com) · [Demo video](https://youtube.com/shorts/G7IjoVkLWKU) · [User guide](docs/GUIDES.md) · [Architecture](docs/ARCHITECTURE.md) · [Implementation](docs/IMPLEMENTATION.md) · [API](docs/API.md) · [Decisions](docs/DECISIONS.md)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React 18](https://img.shields.io/badge/React_18-087EA4?logo=react&logoColor=white)
![Vite 6](https://img.shields.io/badge/Vite_6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS_4-06748D?logo=tailwindcss&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-C2410C?logo=hono&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-2B825B?logo=supabase&logoColor=white)
![Gemini 2.5 Flash](https://img.shields.io/badge/Gemini_2.5_Flash-4A5FC1?logo=googlegemini&logoColor=white)

Most people own plenty of clothes and still struggle to decide what to wear. Fashion apps answer with inspiration and shopping. Fitz works from your real wardrobe instead: it reads your colouring from a photo, checks the weather, and builds complete outfits from items you own. You can lock pieces you want to wear, swipe through the rest, and see a generated try-on image. Built for the **SMU Agnes AI Hackathon 2026**.

<p align="center">
  <img src="docs/media/fitz-demo.gif" width="260" alt="Demo: mix-and-match home, Dress me, and the bring-your-own-key popup">
</p>

[Full recording](docs/media/fitz-demo.mp4) (43 seconds, demo account) · [Original demo with AI results](https://youtube.com/shorts/G7IjoVkLWKU)

**Try it without signing up:** press **Try the demo** on the welcome screen. It opens a shared, read-only closet. Your changes stay in the browser tab and disappear when you leave.

## Features

| Feature | What it does | Runs on |
| --- | --- | --- |
| Colour profile | Reads skin-tone depth, undertone and contrast from a photo, then recommends colours | Gemini |
| Wardrobe | Add, edit and delete items; drag an item to another section to re-tag it | Supabase, Gemini for the check |
| Mix & Match | Swipe tops, bottoms, shoes and more in one grid; lock the pieces you must wear | Browser |
| Dress me | Builds complete outfits from your items, the weather and your colour profile | Agnes AI |
| Try it on | Generates an image of the selected outfit | Agnes AI |
| Weather advice | Heat, humidity and rain advice for Singapore | Open-Meteo |
| Style Jams | Create or join an event with a code | Supabase |
| Demo account | A full closet that nobody can change | Supabase, browser memory |

AI features use **your own** Gemini and Agnes keys. A popup asks for a key the first time a feature needs one, then carries on with what you pressed. Everything else works without a key.

### Screens

| Welcome | Mix & Match | Dress me | Key popup |
| --- | --- | --- | --- |
| <img src="docs/media/01-welcome.png" width="180" alt="Welcome screen"> | <img src="docs/media/04-home-mix-and-match.png" width="180" alt="Home mix-and-match grid with demo banner"> | <img src="docs/media/08-dress-me.png" width="180" alt="Dress me dialog"> | <img src="docs/media/09-ai-key-popup.png" width="180" alt="Bring-your-own-key popup"> |
| **Wardrobe** | **Tops section** | **Style Jams** | **AI keys** |
| <img src="docs/media/06-wardrobe.png" width="180" alt="Wardrobe sections"> | <img src="docs/media/06b-wardrobe-tops.png" width="180" alt="Tops section open"> | <img src="docs/media/07-style-jams.png" width="180" alt="Style Jams list"> | <img src="docs/media/11-profile-ai-keys.png" width="180" alt="Profile AI keys panel"> |

### Skills demonstrated

| Skill | Where to look |
| --- | --- |
| Checking and repairing LLM output | [`server/routes/outfit.ts`](server/routes/outfit.ts) drops unknown item ids, completes outfits, applies locks and has a non-AI fallback |
| Structured output from a vision model | [`server/routes/analyze-image.ts`](server/routes/analyze-image.ts) and [`server/lib/gemini.ts`](server/lib/gemini.ts) use a JSON schema, then normalise every value |
| API design with per-request credentials | [`server/lib/aiKeys.ts`](server/lib/aiKeys.ts), checked by [`server/byo-keys.check.ts`](server/byo-keys.check.ts) |
| Server-side request forgery protection | The image fetch guard in [`server/lib/gemini.ts`](server/lib/gemini.ts) |
| Database-enforced access rules | The [read-only demo migration](supabase/migrations/20261218000000_read_only_demo_account.sql): triggers and restrictive storage policies |
| Handling provider outages | [`server/lib/agnesHealth.ts`](server/lib/agnesHealth.ts) and the banner on the Home screen |
| Touch interaction | [`src/app/components/WardrobePairingCarousel.tsx`](src/app/components/WardrobePairingCarousel.tsx): swipe, tap and lock on one tile |
| One codebase, two hosts | [`server/app.ts`](server/app.ts) runs as a Vercel function or a Node process |

## How it works

```mermaid
flowchart LR
  B["React app<br/>AI keys in localStorage"] -- "sign-in, wardrobe, jams" --> EF["Supabase<br/>Edge Function"]
  B -- "/api/* with the visitor's AI key" --> H["Hono API<br/>Node or Vercel"]
  H --> GEM["Gemini 2.5 Flash<br/>reads photos"]
  H --> AG["Agnes AI<br/>outfits and try-on"]
  H --> OM["Open-Meteo<br/>weather"]
  H -- "service role, server only" --> DB[("Supabase<br/>key-value table")]
  EF --> DB
```

1. A photo goes to Gemini, which fills a fixed schema. The result is saved as your colour profile.
2. **Dress me** sends the occasion, weather, colour profile and locked items to the API.
3. The API loads your wardrobe and asks Agnes for two or three outfits made of item ids.
4. Code, not the model, checks the ids, fills a missing top or bottom, and puts locked items back.
5. Only complete outfits reach the browser. If the model gives none, the API builds simple ones itself.

The full design is in [Architecture](docs/ARCHITECTURE.md). The algorithms are in [Implementation](docs/IMPLEMENTATION.md).

## Engineering trade-offs

| Choice | Benefit | Cost |
| --- | --- | --- |
| [Visitors bring their own AI keys](docs/DECISIONS.md#adr-1-visitors-bring-their-own-ai-keys) | No shared key to leak or drain | A visitor needs two keys to see every feature |
| [Two back ends](docs/DECISIONS.md#adr-2-keep-ai-calls-and-user-data-in-separate-back-ends) | AI calls and user data stay separate | Two deployments, and two places read the same table |
| [One key-value table](docs/DECISIONS.md#adr-3-store-user-data-in-one-key-value-table) | New fields need no migration | The database can't check fields or relations |
| [Code repairs the model's outfits](docs/DECISIONS.md#adr-4-let-code-have-the-last-word-on-outfits) | Every outfit is wearable and real | A repaired outfit may not match the model's explanation |
| [Demo writes stay in the browser](docs/DECISIONS.md#adr-6-protect-the-shared-demo-account-in-three-places) | Visitors can try every edit safely | The same rule lives in three places |

## Getting started

### Tech stack

- **Front end:** React 18, Vite 6, Tailwind CSS 4, Motion, Embla Carousel
- **API:** Hono on Node, or as a Vercel function
- **Data:** Supabase Auth, Edge Functions, Postgres and Storage
- **AI:** Gemini 2.5 Flash (`@google/generative-ai`), Agnes chat and image APIs
- **Weather:** Open-Meteo, no key needed

### Prerequisites

- Node.js 20 or later, with npm
- A Supabase project
- Optional: a Google AI Studio key and an Agnes AI key, pasted into the app when asked

### Quick start

```bash
git clone https://github.com/nyx-ulrix/Fitz.git
cd Fitz
npm install
cp .env.example .env    # fill in the Supabase values
npm run dev
```

Open <http://localhost:5173>. The API runs on port 3001 and Vite proxies `/api` to it. A new Supabase project also needs its schema and Edge Function: see [Development](docs/DEVELOPMENT.md#set-up-supabase).

### Configuration

| Variable | Needed | Used by |
| --- | --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Yes, at build time | Browser |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Yes | API |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes, server only | Wardrobe and outfit routes |

There are no server variables for AI keys. The optional settings are in [Development](docs/DEVELOPMENT.md#environment-variables).

### Testing

```bash
npm run check    # key handling and demo overlay self-checks
npm run build    # production bundle in dist/
```

There is no end-to-end suite and no type check for the React code. [Development](docs/DEVELOPMENT.md#checks) lists what the checks cover.

### Deployment

The live app is one Node process that serves the API and the built site, described by [`deploy/deployer.json`](deploy/deployer.json). `vercel.json` supports Vercel as an alternative. See [Deployment](docs/DEVELOPMENT.md#deployment).

## Project structure

```text
api/[[...route]].ts    Vercel entry for the API
server/                Hono API: routes/, lib/, app.ts, index.ts
src/app/               React app: components/, context/, hooks/, lib/
supabase/              Schema, migrations, Edge Function, demo seed
deploy/                Deployer manifest
scripts/               Builds the downloadable source zip
docs/                  Documentation and media
```

## Documentation

| Document | Contents |
| --- | --- |
| [User guide](docs/GUIDES.md) | First outfit, AI keys, demo, Style Jams, source download |
| [Architecture](docs/ARCHITECTURE.md) | Components, data flow, keys, demo guards |
| [Implementation](docs/IMPLEMENTATION.md) | Problem, modules, algorithms, data formats, limits |
| [API reference](docs/API.md) | Every endpoint, header and error |
| [Decisions](docs/DECISIONS.md) | Seven decision records |
| [Development](docs/DEVELOPMENT.md) | Setup, scripts, checks, deployment |
| [Troubleshooting](docs/TROUBLESHOOTING.md) | Symptoms, causes and fixes |
| [Product brief](src/imports) | The original product and UI briefs |

## Credits

UI components come from [shadcn/ui](https://ui.shadcn.com/) (MIT) and sample photos from [Unsplash](https://unsplash.com). See [ATTRIBUTIONS.md](ATTRIBUTIONS.md). Weather data is from [Open-Meteo](https://open-meteo.com/).
