# Fitz

**Fitz** is a personal wardrobe and styling app. Upload your clothes, get colour analysis from a photo, mix and match outfits, ask AI to dress you for the weather, and virtually try looks on.

**Live:** [https://fitz-bay.vercel.app](https://fitz-bay.vercel.app)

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

Gemini flows are intentionally **free-tier only** (AI Studio key, no Vertex / billing fallback). Outfit generation and try-on remain on **Agnes**.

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
│   ├── index.ts             # Local API server (port 3001)
│   ├── lib/                 # env, Gemini, Agnes health, Supabase helpers
│   └── routes/              # weather, analyze-image, classify, outfit, try-on, …
├── src/app/
│   ├── App.tsx              # Auth gate + bottom nav
│   ├── components/          # Screens (Home, Wardrobe, Jams, Profile, …)
│   ├── context/             # AppContext (photo, appearance, weather)
│   ├── hooks/               # useOutfitGeneration
│   └── lib/                 # fitzApi, AuthContext, adapters, types
├── supabase/                # Migrations, edge functions, seed
├── .env.example
├── vercel.json
└── package.json
```

---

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
- Google AI Studio API key (**non-billed** project) for analysis / classify
- Agnes AI API key for Dress me / Try it on

---

## Quick start

```bash
npm install
cp .env.example .env
# Fill in keys in .env (see Environment variables below)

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

### Gemini (appearance + classify only)

| Variable | Required | Notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for those features) | Google AI Studio key from a **non-billed** project |
| `GEMINI_MODEL_APPEARANCE` | No | Default `gemini-2.5-flash`. Allowlist: `gemini-2.5-flash`, `gemini-2.5-flash-lite` |
| `GEMINI_MODEL_CLASSIFY` | No | Same allowlist |

Missing key → clear **500** config error (no paid fallback). Invalid model → **400**.

### Agnes (outfit + try-on only)

| Variable | Required | Notes |
| --- | --- | --- |
| `AGNES_API_KEY` | Yes (for Dress me / Try it on) | |
| `AGNES_ENDPOINT` | No | Default chat completions URL |
| `AGNES_IMAGE_ENDPOINT` | No | Default image generations URL |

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
| `API_PORT` | Local only (default `3001`). Skip on Vercel. |
| `VITE_API_BASE_URL` | Leave empty in production when API is same-origin (`/api`). |

### Vercel

Add the same keys in **Project → Settings → Environment Variables** (Production + Preview).  
`VITE_*` must be present at **build** time. Redeploy after changing them.

Do **not** upload `API_PORT` or comment lines as env vars.

---

## API reference

All routes are under `/api` (local proxy or Vercel).

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Liveness |
| `GET` | `/api/agnes-status` | No | Agnes reachability (`?force=1` bypasses cache) |
| `GET` | `/api/weather` | No | Open-Meteo styling context (`?latitude=&longitude=`, default Singapore) |
| `POST` | `/api/analyze-image` | No* | Gemini appearance JSON (`{ imageDataUrl }`) |
| `POST` | `/api/classify-garment` | No* | Gemini garment JSON (`{ imageUrl, name? }`) |
| `GET` | `/api/wardrobe` | Bearer | User wardrobe items |
| `POST` | `/api/outfit` | Bearer | Agnes outfit generation |
| `POST` | `/api/try-on` | No* | Agnes virtual try-on |

\*Prefer calling these from the app; protect secrets on the server.

### Weather response (shape)

Returns Open-Meteo-backed JSON with `source`, `location`, `current`, `styleContext`, and `fallback`. The client also flattens fields for outfit prompt text.

### Appearance analysis (Gemini)

Returns validated fields only, e.g. `skinToneDepth`, `undertone`, `contrastLevel`, `recommendedColors`, `avoidColors`, `stylingDirection`, `confidenceNotes`. The client maps these to legacy aliases for outfit prompts / profile UI.

### Agnes down behaviour

- Home shows an **“Agnes AI is down”** banner with **Check again**
- Dress me / Try it on are disabled while unavailable
- Failed outfit / try-on calls return `code: "AGNES_UNAVAILABLE"` (HTTP 503) when the model is unreachable

Gemini and weather keep working independently.

---

## App screens

1. **Onboarding** — sign up / photo → Gemini colour analysis → profile  
2. **Home (Generate)** — Mix & Match grids, Dress me, Try it on, weather context, Agnes status  
3. **Wardrobe** — categories (collapsed by default), add/edit, drag to retag (Gemini classify)  
4. **Style Jams** — social outfit planning  
5. **Profile** — photo, colour results, sign out  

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
2. Set env vars (Gemini, Agnes, Supabase `VITE_*` + server keys).  
3. Deploy:

```bash
npm run deploy:web
# or: npm run build && npx vercel --prod
```

`vercel.json` builds to `dist/` and SPA-rewrites non-`/api` routes to `index.html`. The Hono app is served from `api/[[...route]].ts`.

---

## AI provider policy (important)

| Capability | Provider | Billing note |
| --- | --- | --- |
| Appearance analysis | Gemini AI Studio | Keep project **unbilled**; allowlisted Flash models only |
| Garment classify | Gemini AI Studio | Same |
| Weather | Open-Meteo | Free, no API key |
| Outfit generation | Agnes | Paid / key-based as per Agnes |
| Virtual try-on | Agnes | Same |

There is **no** Vertex AI path and **no** silent paid fallback for Gemini features.

---

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Analysis / classify 500 “Gemini API key is not configured” | `GEMINI_API_KEY` in `.env`, restart API |
| Model not allowed (400) | Use only `gemini-2.5-flash` or `gemini-2.5-flash-lite` |
| Dress me / Try it on fail; Agnes banner | `AGNES_API_KEY`, Agnes status at `/api/agnes-status`, network |
| Empty wardrobe / outfit 422 | `SUPABASE_SERVICE_ROLE_KEY`, user has items, migrations applied |
| Auth / blank app | `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`, rebuild after changing `VITE_*` |
| `/api` 404 in prod | Vercel function `api/[[...route]].ts` deployed; env set for Production |
| Local API port busy | `predev:api` kills 3001; or set `API_PORT` |

---

## Development notes

- Prefer existing patterns in `server/lib` and `src/app/lib/fitzApi.ts`.  
- Do not put service role or Agnes/Gemini secrets in `VITE_*` variables.  
- Graphify / `graphify-out` artifacts are gitignored local tooling output.  

---

## License / origin

Originally scaffolded from a Figma Make export. The product name is **Fitz**.
