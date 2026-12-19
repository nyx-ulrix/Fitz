# Fitz

**An AI wardrobe stylist that dresses you from the clothes you already own: personal colour analysis from a photo, a swipeable mix-and-match closet, weather-aware outfit generation and virtual try-on.**

**Live app:** [fitz.liewjiaen.com](https://fitz.liewjiaen.com) · **Demo video:** [YouTube short](https://youtube.com/shorts/G7IjoVkLWKU) · **Docs:** [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Guides](docs/GUIDES.md) · [Troubleshooting](docs/TROUBLESHOOTING.md)

> **Try it without signing up:** press **Try the demo** on the welcome screen. It opens a shared, read-only demo closet; anything you change stays in your browser tab and is gone when you leave.
>
> **Bring your own key.** Gemini and Agnes AI keys are entered by each visitor in a popup the first time a feature needs one. They live in that browser's localStorage and are sent per request; the server never stores them and has no owner key to fall back on.

<p align="center">
  <img src="docs/media/fitz-demo.gif" width="260" alt="Demo: mix-and-match home, Dress me, and the bring-your-own-key popup">
</p>

Screen recording (43 s, "Try the demo" walkthrough): [docs/media/fitz-demo.mp4](docs/media/fitz-demo.mp4) · Original demo with AI results: [YouTube short](https://youtube.com/shorts/G7IjoVkLWKU)

| Welcome | Mix & match | Dress me | Key popup |
| --- | --- | --- | --- |
| <img src="docs/media/01-welcome.png" width="180" alt="Welcome screen"> | <img src="docs/media/04-home-mix-and-match.png" width="180" alt="Home mix-and-match grid with demo banner"> | <img src="docs/media/08-dress-me.png" width="180" alt="Dress me dialog"> | <img src="docs/media/09-ai-key-popup.png" width="180" alt="Bring-your-own-key popup"> |
| **Wardrobe** | **Wardrobe (Tops)** | **Style Jams** | **Profile → AI keys** |
| <img src="docs/media/06-wardrobe.png" width="180" alt="Wardrobe sections"> | <img src="docs/media/06b-wardrobe-tops.png" width="180" alt="Tops section open"> | <img src="docs/media/07-style-jams.png" width="180" alt="Style Jams list"> | <img src="docs/media/11-profile-ai-keys.png" width="180" alt="Profile AI keys panel"> |

## Skills demonstrated

- **Languages:** TypeScript (React front end and Node back end), SQL (Supabase schema and storage policies).
- **Frameworks & services:** React 18, Vite 6, Tailwind CSS 4, Motion, Hono (Node + Vercel serverless), Supabase (Auth, Edge Functions, Storage, Postgres), Google Gemini 2.5 Flash, Agnes AI chat + image APIs, Open-Meteo.
- **Techniques:** multi-model AI orchestration with JSON-schema-constrained output and server-side validation, bring-your-own-key design with per-request headers, graceful degradation when an AI provider is down (health probe + banner), SSRF-safe image fetching, mobile-first gesture UI, one codebase deployable as a serverless function or a single Node process.

## Architecture

```mermaid
flowchart LR
  B["React SPA<br/>(keys in localStorage)"] -- "auth, wardrobe, jams" --> EF["Supabase Edge Function"]
  B -- "/api/* + X-Gemini-Key / X-Agnes-Key" --> H["Hono API<br/>(Vercel fn or Node)"]
  H --> GEM["Gemini 2.5 Flash<br/>colour + garment analysis"]
  H --> AG["Agnes AI<br/>outfits + try-on images"]
  H --> OM["Open-Meteo weather"]
  H -- "service role, server only" --> DB[("Supabase KV + Storage")]
  EF --> DB
```

More diagrams (Dress me sequence, key handling) in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Summary

Fitz is a mobile-first AI wardrobe and styling assistant that helps users decide what to wear using their real clothes. Users digitize their wardrobe, receive a personalized colour profile from a photo, and assemble outfits on a visual mix-and-match grid. Fitz then generates outfit suggestions based on the user’s wardrobe, colour profile, and live weather conditions, and enables virtual try-on using AI.

Unlike fashion discovery apps, Fitz focuses on practical daily decisions: what to wear today given what you already own. The system combines structured wardrobe data, on-device interaction design, and multiple AI services (Google Gemini for colour analysis and Agnes AI for outfit generation and try-on) to deliver grounded, personalized recommendations.

---

## Project writeup

Fitz is a mobile-first web application that transforms a user’s physical wardrobe into an interactive, intelligent styling system. The core problem it addresses is decision friction: most people own many clothes but struggle to consistently assemble outfits that match their personal colouring, context, and weather conditions. Existing solutions focus on inspiration (feeds, influencers) rather than decision support using what the user already owns.

Fitz reframes this as a systems problem: combine structured wardrobe data, user-specific attributes, and contextual inputs to generate actionable outfit recommendations.

### Problem and motivation

- Users experience daily friction deciding what to wear despite having sufficient clothing.
- Existing fashion apps emphasize content discovery rather than utility.
- Outfit recommendations rarely consider three critical constraints together:
  - The user’s actual wardrobe.
  - Personal colour compatibility.
  - Real-world weather conditions.

Fitz is designed to solve a constrained decision problem rather than a discovery problem.

### Solution overview

Fitz provides four tightly integrated capabilities:

- **Digital wardrobe management:** Users upload and categorize clothing items into a structured closet.
- **Colour profiling:** A user photo is analyzed to generate a personalized colour and styling profile.
- **Visual outfit construction:** A grid-based interface allows users to mix and match outfits interactively.
- **AI-assisted styling:** The system generates complete outfits and supports virtual try-on.

The application is optimized for mobile usage (approximately 480px width) to reflect real-world usage patterns when choosing outfits.

### Core user flow

- **Onboarding:**
  - Users create an account and upload a full-body photo.
  - Google Gemini analyzes the image to generate a colour profile (undertone, recommended colours, styling notes).
- **Wardrobe setup:**
  - Users upload clothing items via photos or manual input.
  - Items are categorized and stored in Supabase.
- **Daily usage (Home):**
  - Users interact with a mix-and-match grid of clothing categories.
  - They can swipe through items, lock specific pieces, and assemble outfits.
- **AI interaction:**
  - “Dress me” generates complete outfits using Agnes AI, based on wardrobe, locks, colour profile, and weather.
  - “Try it on” generates a visual composite of the user wearing the selected outfit.
- **Social coordination:**
  - Style Jams allow users to plan outfits collaboratively for events.

### Technical architecture

Fitz uses a modular AI architecture where each model is responsible for a specific task:

- **Google Gemini:**
  - Colour profile generation from user images.
  - Clothing classification validation when items are recategorized.
  - Constrained to avoid inferring sensitive attributes (e.g., race or identity).
  - Allowlisted Flash models only, called with the visitor's own AI Studio key.
- **Agnes AI:**
  - Outfit generation using structured wardrobe inputs.
  - Image-based virtual try-on generation.
- **Open-Meteo API:**
  - Provides real-time weather context (temperature, humidity, precipitation).
  - Integrated into outfit recommendation prompts.
- **Supabase:**
  - Authentication (email/password).
  - Storage of wardrobe items, user profiles, and Style Jams.
- **Client-side (browser):**
  - Local storage caches outfit selections, locks, and generated looks.
  - Ensures continuity of the styling interface across sessions.

This separation ensures reliability: non-generative features (wardrobe, browsing, colour profile) remain functional even if generative AI services are unavailable. When Agnes is down, the app surfaces a clear status banner and disables Dress me / Try it on.

### Key design decisions

- **Constraint-based AI:** Outfit generation is grounded strictly in the user’s wardrobe rather than external catalogs.
- **Mobile-first interaction model:** Swipe-based outfit construction reduces friction and mirrors real decision behavior.
- **AI modularization:** Different models are used for perception (Gemini) and generation (Agnes) to improve control and cost efficiency.
- **Graceful degradation:** Core functionality remains available when AI services fail (e.g., Agnes downtime handling).
- **Privacy-aware prompting:** Image analysis avoids sensitive inference beyond visible styling attributes.

### What makes it novel

- Combines three rarely integrated dimensions: personal colour analysis, owned wardrobe constraints, and live weather context.
- Treats outfit selection as an interactive system rather than a recommendation feed.
- Introduces a hybrid UX: deterministic control (mix-and-match grid) plus optional AI generation.
- Maintains a clear separation between analysis (Gemini) and generation (Agnes), improving transparency and robustness.

### Current status

- Fully functional mobile web application:
  - **Live:** [https://fitz.liewjiaen.com](https://fitz.liewjiaen.com) (self-hosted on Deployer; the Vercel deployment at fitz-bay.vercel.app still runs)
  - **Demo:** [https://youtube.com/shorts/G7IjoVkLWKU](https://youtube.com/shorts/G7IjoVkLWKU)
- Core features implemented:
  - Authentication and onboarding.
  - Wardrobe management with image uploads.
  - Mix-and-match outfit grid.
  - AI outfit generation and try-on.
  - Weather-aware recommendations.
  - Style Jams (event coordination).
  - Downloadable React source package from Profile settings.

### Future work

- Improved multi-user outfit coordination in Style Jams (shared wardrobe-aware suggestions).
- Enhanced garment segmentation and layering realism in try-on.
- Recommendation learning from past outfits and usage patterns.
- Integration with purchase suggestions only when gaps are identified in the wardrobe.

---

## Features

| Feature | Description | Provider |
| --- | --- | --- |
| **Onboarding / colour analysis** | Analyse a user photo for skin-tone depth, undertone, contrast, and colour recommendations | Google Gemini (AI Studio) |
| **Garment classification** | Tag wardrobe items (category, colours, pattern, etc.) from an image | Google Gemini (AI Studio) |
| **Weather styling context** | Singapore-default (or lat/lon) conditions + clothing advice | Open-Meteo (free, no key) |
| **Mix & Match** | Swipe square category grids; lock must-wear pieces; cache selection locally | App UI |
| **Dress me** | Generate outfit suggestions from your wardrobe + weather + appearance | Agnes AI |
| **Try it on** | Virtual try-on image of selected garments on your profile photo | Agnes AI |
| **Wardrobe** | Add / edit / drag-retag items; sections closed by default | Supabase |
| **Style Jams** | Plan looks with friends | Supabase Edge Functions |
| **Agnes health check** | Banner when outfit / try-on AI is down | `GET /api/agnes-status` |
| **Bring-your-own AI keys** | Key popup on first use of an AI feature; edit in Profile → AI keys | Browser localStorage |

Gemini handles perception (photo and garment analysis) and Agnes handles generation (outfits and try-on). Both run on the visitor's own keys.

---

## Tech stack

- **Frontend:** React 18, Vite 6, Tailwind CSS 4, Motion, Embla Carousel
- **API:** Hono on Node (`server/`), also deployed as Vercel serverless (`api/[[...route]].ts`)
- **Auth & data:** Supabase (Auth, storage, KV / wardrobe)
- **AI:** `@google/generative-ai` (Gemini), Agnes HTTP APIs, Open-Meteo

Mobile-first UI (max width ~480px).

---

## Project structure

```text
Fitz/
├── api/[[...route]].ts      # Vercel serverless entry → Hono app
├── server/
│   ├── app.ts               # Route registration
│   ├── index.ts             # Node server (dev API on 3001; prod also serves dist/)
│   ├── lib/                 # env, BYO keys, Gemini, Agnes health, Supabase helpers
│   └── routes/              # weather, analyze-image, classify, outfit, try-on, …
├── src/app/
│   ├── App.tsx              # Auth gate + bottom nav
│   ├── components/          # Screens (Home, Wardrobe, Jams, Profile, …)
│   ├── context/             # AppContext (photo, appearance, weather)
│   ├── hooks/               # useOutfitGeneration
│   └── lib/                 # fitzApi, AuthContext, adapters, types
├── supabase/                # Migrations, edge functions, seed
├── deploy/deployer.json     # Self-hosted Deployer manifest
├── docs/                    # Architecture, API, guides, troubleshooting, media
├── .env.example
├── vercel.json
└── package.json
```

---

## Public demo account

**Try the demo** (welcome and log-in screens) signs in to one shared account, `demo@fitz.example`. Its credentials are public on purpose (`src/app/lib/demo.ts`, overridable with `VITE_DEMO_EMAIL` / `VITE_DEMO_PASSWORD`) because the account cannot change anything:

- **Database:** `supabase/migrations/20261218000000_read_only_demo_account.sql` marks the demo by `app_metadata.demo = true` (only the service role can set that) and adds a trigger on the KV table that refuses any insert, update or delete touching the demo user's rows, even from the service role; restrictive RLS policies block its storage writes; a trigger on `auth.users` blocks changing its email, password or metadata, or deleting it.
- **Edge Function:** every non-GET request from the demo user gets `403 DEMO_READ_ONLY`.
- **App:** in demo mode writes never leave the browser. `src/app/lib/demo.ts` keeps them in memory and layers them over the server data, so adding, editing and deleting still work; reloading, closing the tab or pressing **Exit** clears them. A banner says so.
- AI features in the demo use the same bring-your-own-key popup.

**Setting it up on a Supabase project** (one time): apply `supabase/migrations/20261218000000_read_only_demo_account.sql` (paste it into the SQL editor, or `npx supabase db push`), deploy the Edge Function (`npm run deploy:functions`), create the user through the app's sign-up endpoint, then run `supabase/demo/seed_demo_account.sql` in the SQL editor. The file has the exact commands; it seeds a sample closet, colour profile and a Style Jam, then sets the demo flag last.

To edit the demo data yourself, run `alter table auth.users disable trigger protect_demo_account;` and temporarily drop the `demo` flag in SQL, change what you need, then restore both.

## Download as a React application

You can download the full Fitz source as a React + Vite zip:

1. In the app: **Profile → Settings → Download React app**
2. Or from the repo: `npm run package:react` (writes `public/fitz-react-app.zip`)

The zip includes the React UI, Hono API, configs, and `.env.example` (no secrets). After unzipping:

```bash
npm install
cp .env.example .env
npm run dev
```

`npm run build` / Vercel deploys run `prebuild`, which regenerates the zip so production downloads stay current.

---

## Prerequisites

- Node.js 20+ recommended
- npm
- A Supabase project
- Your own Google AI Studio key (analysis / classify) and Agnes AI key (Dress me / Try it on), pasted into the app when asked

---

## Quick start

```bash
npm install
cp .env.example .env
# Fill in the Supabase values in .env (see Environment variables below)

npm run dev
```

| Service | URL |
| --- | --- |
| Web UI | http://localhost:5173 |
| Local API | http://localhost:3001 |
| Vite proxy | `/api` → `http://localhost:3001` |

`npm run dev` runs the Vite app and the Hono API together (`concurrently`).

Useful scripts:

| Script | Purpose |
| --- | --- |
| `npm run dev` | Web + API |
| `npm run dev:web` | Vite only |
| `npm run dev:api` | API only (kills port 3001 first) |
| `npm run build` | Production frontend build → `dist/` |
| `npm run deploy:web` | Build + `vercel --prod` |
| `npm run deploy:functions` | Deploy Supabase edge function |

---

## Environment variables

Copy `.env.example` to `.env`. Never commit `.env`.

### AI keys (bring your own)

There are no `GEMINI_API_KEY` / `AGNES_API_KEY` server variables. Each visitor is asked for a key in a popup the first time they use a feature that needs it (and can change it under **Profile → AI keys**). Optional server settings:

| Variable | Notes |
| --- | --- |
| `GEMINI_MODEL_APPEARANCE` / `GEMINI_MODEL_CLASSIFY` | Default `gemini-2.5-flash`. Allowlist: `gemini-2.5-flash`, `gemini-2.5-flash-lite` |
| `AGNES_ENDPOINT` / `AGNES_IMAGE_ENDPOINT` | Default Agnes chat / image URLs |

### Supabase

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Project URL (no `/rest/v1`) — baked into the client at build time |
| `VITE_SUPABASE_ANON_KEY` | Yes | Public anon JWT |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | No | Alternative public key if used |
| `SUPABASE_URL` | Yes (API) | Same URL for the server |
| `SUPABASE_ANON_KEY` | Yes (API) | Same anon key for the server |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (wardrobe / outfit API) | **Secret** — server only; never use `VITE_` |

Dashboard path: **Project Settings → API → `service_role` (secret)**.

### Local / production API

| Variable | Notes |
| --- | --- |
| `API_PORT` / `PORT` | Node server port (default `3001`; Deployer sets `PORT`). Skip on Vercel. |
| `VITE_API_BASE_URL` | Leave empty in production when API is same-origin (`/api`). |

### Vercel

Add the same keys in **Project → Settings → Environment Variables** (Production + Preview).  
`VITE_*` must be present at **build** time. Redeploy after changing them.

Do **not** upload `API_PORT` or comment lines as env vars.

---

## API reference

Full request/response shapes, headers and error codes: [docs/API.md](docs/API.md).

| Method | Path | Needs | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | | Liveness |
| `GET` | `/api/agnes-status` | Agnes key | Agnes reachability (`?force=1` bypasses cache) |
| `GET` | `/api/weather` | | Open-Meteo styling context (`?latitude=&longitude=`, default Singapore) |
| `POST` | `/api/analyze-image` | Gemini key | Appearance / colour analysis |
| `POST` | `/api/classify-garment` | Gemini key | Garment tagging (own-storage images only) |
| `GET` | `/api/wardrobe` | Bearer | User wardrobe items |
| `POST` | `/api/outfit` | Bearer + Agnes key | Outfit generation |
| `POST` | `/api/try-on` | Agnes key | Virtual try-on |

### When a key is missing or Agnes is down

- No key saved: the action opens the key popup, then continues. The API itself answers `401` with `GEMINI_KEY_MISSING` / `AGNES_KEY_MISSING`.
- Key rejected or Agnes unreachable: Home shows a banner with **Check again** and Dress me / Try it on are disabled; failed calls return `503 AGNES_UNAVAILABLE`.
- Wardrobe, Mix & Match, weather and Style Jams never need a key.

---

## App screens

1. **Onboarding** — sign up / photo → Gemini colour analysis → profile  
2. **Home (Generate)** — Mix & Match grids, Dress me, Try it on, weather context, Agnes status  
3. **Wardrobe** — categories (collapsed by default), add/edit, drag to retag (Gemini classify)  
4. **Style Jams** — social outfit planning  
5. **Profile** — photo, colour results, AI keys, sign out  

Bottom nav: Wardrobe · **Generate (home)** · Jams. Profile opens from the avatar.

### Mix & Match layout

```text
[ Tops (+ dresses, merged swipe) ]  [ Outerwear ]
[ Bottoms                        ]  [ Accessories ]
[ Shoes                          ]  [ Bags ]
```

- Empty categories are hidden; remaining columns stay centred  
- All tiles are equal **squares** with **white** backgrounds; images use `object-contain`  
- Tops and dresses share one lane (one upper-body selection)  
- Wardrobe mode auto-suggests one item per category when available  

---

## Supabase setup

1. Create a project and copy URL + anon + service role keys into `.env`.  
2. Apply migrations under `supabase/migrations/` (and optional `supabase/seed.sql`) in the SQL editor or via CLI.  
3. Deploy edge functions when needed:

```bash
npm run deploy:functions
```

Auth and profile flows use Supabase; wardrobe / outfit server routes use the service role to read user data safely on the backend.

---

## Deployment (Vercel)

1. Link the repo / run `npx vercel`.  
2. Set the Supabase env vars (`VITE_*` + server keys). No AI keys needed.  
3. Deploy:

```bash
npm run deploy:web
# or: npm run build && npx vercel --prod
```

`vercel.json` builds to `dist/` and SPA-rewrites non-`/api` routes to `index.html`. The Hono app is served from `api/[[...route]].ts`.

## Deployment (Deployer / any Node host)

`deploy/deployer.json` runs the app as one Node process: `npm ci && npm run build`, then `npx tsx server/index.ts`, which serves `/api/*` and the built SPA on `$PORT` (health: `/api/health`). Needs only the Supabase variables; `VITE_*` at build time, `SUPABASE_SERVICE_ROLE_KEY` at runtime and never in the client.

---

## AI provider policy

| Capability | Provider | Key |
| --- | --- | --- |
| Appearance analysis, garment classify | Gemini (allowlisted Flash models only) | Visitor's own |
| Outfit generation, virtual try-on | Agnes AI | Visitor's own |
| Weather | Open-Meteo | None |

---

## Troubleshooting

See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) for the full table and FAQ. The common ones:

| Symptom | What to check |
| --- | --- |
| "Gemini key needed" / "Agnes AI key needed" | The key popup was closed; retry the action, or add keys in Profile → AI keys |
| Agnes banner | Key rejected (check it) or Agnes down (Check again later) |
| `/api/wardrobe` 500 "Server configuration error" | `SUPABASE_SERVICE_ROLE_KEY` on the server |
| Blank app / config screen | `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` at build time |
