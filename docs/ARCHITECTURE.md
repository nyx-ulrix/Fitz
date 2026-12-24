# Architecture

Fitz is a React single-page app with two back ends:

- **Hono API** (`server/`) for everything that calls an AI model or the weather service. The live app runs it as a plain Node process (`server/index.ts`), which also serves the built site from `dist/`. It can also run as one Vercel function (`api/[[...route]].ts`).
- **Supabase** for auth, profile, wardrobe, outfits and Style Jams, through the Edge Function `make-server-09284421` and Supabase Storage (`Clothes` bucket).

For the algorithms read [Implementation](IMPLEMENTATION.md). For the reasons read [Decisions](DECISIONS.md).

```mermaid
flowchart LR
  subgraph Browser["Browser (React 18 + Vite SPA)"]
    UI[Screens: Onboarding, Home, Wardrobe, Jams, Profile]
    LS[(localStorage<br/>AI keys, mix-and-match cache)]
  end

  subgraph API["Hono API (Vercel function or Node on Deployer)"]
    AN["/api/analyze-image"]
    CL["/api/classify-garment"]
    OU["/api/outfit"]
    TR["/api/try-on"]
    AS["/api/agnes-status"]
    WE["/api/weather"]
    WA["/api/wardrobe"]
  end

  subgraph Supabase
    EF[Edge Function<br/>make-server-09284421]
    AUTH[Auth]
    KV[(kv_store_09284421)]
    ST[(Storage: Clothes)]
  end

  GEM[Google Gemini 2.5 Flash]
  AGN[Agnes AI<br/>chat + image]
  OM[Open-Meteo]

  UI -- "auth, profile, wardrobe CRUD, jams, uploads" --> EF
  EF --> AUTH & KV & ST
  LS -. "X-Gemini-Key / X-Agnes-Key headers" .-> API
  UI --> AN & CL & OU & TR & AS & WE & WA
  AN & CL -- "visitor's Gemini key" --> GEM
  OU & TR & AS -- "visitor's Agnes key" --> AGN
  WE --> OM
  OU & WA -- "service role (server only)" --> KV
  OU & WA -- "verify bearer token" --> AUTH
```

## Data flow: "Dress me"

```mermaid
sequenceDiagram
  participant U as Browser
  participant A as Hono /api/outfit
  participant S as Supabase
  participant G as Agnes AI
  U->>A: POST {occasion, weather, style, mustWearItemIds, appearance}<br/>Authorization: Bearer <user JWT><br/>X-Agnes-Key: <visitor key>
  A->>A: no X-Agnes-Key? 401 AGNES_KEY_MISSING
  A->>S: auth.getUser(JWT) (anon key)
  A->>S: read wardrobe:<userId>* from KV (service role)
  A->>G: chat completion with slimmed wardrobe + weather + colour profile
  G-->>A: JSON outfits (item ids)
  A->>A: drop unknown ids, complete top and bottom, apply locked items
  A-->>U: { outfits: [...] }
```

If the reply can't be repaired into a complete outfit, the API builds simple outfits without AI. See [Outfit generation](IMPLEMENTATION.md#outfit-generation).

## Keys and secrets

| Key | Where it lives | Who sees it |
| --- | --- | --- |
| Gemini API key | Visitor's browser (`localStorage["fitz.aiKeys"]`) | Sent per request to the Fitz API, which forwards it to Google. Never stored server side. |
| Agnes API key | Same | Same, forwarded to Agnes. |
| Supabase URL + anon key | `VITE_*` build vars and server env | Public by design (row-level security protects data). |
| Supabase service role key | Server env only (`SUPABASE_SERVICE_ROLE_KEY`) and the Edge Function's own secrets | Never bundled: Vite only exposes `VITE_*` variables. |

There is no owner AI key and no fallback to one: a request without a visitor key gets a `401` with `GEMINI_KEY_MISSING` or `AGNES_KEY_MISSING`.

## Read-only demo account

```mermaid
flowchart LR
  V[Visitor in demo] -->|reads| EF[Edge Function]
  V -->|writes| OV[(In-memory overlay<br/>src/app/lib/demo.ts)]
  OV -->|layered over GET results| V
  EF -.->|non-GET from demo user: 403| V
  EF --> KV[(KV table)]
  KV -.->|trigger refuses demo-row writes<br/>even with service role| EF
```

The demo user is identified by `app_metadata.demo = true` in its JWT and in `auth.users`. Three independent guards keep the shared data unchanged: the client never sends demo writes, the Edge Function rejects them, and database triggers/RLS reject them (`supabase/migrations/20261218000000_read_only_demo_account.sql`).

## Failure behaviour

| Failure | What the user sees |
| --- | --- |
| Agnes down or key rejected | A banner on Home; **Dress me** and **Try it on** are disabled |
| Gemini fails while moving an item | The section the user chose is saved |
| Open-Meteo down | An estimate of 30 °C, marked as a fallback |
| Supabase down | Sign-in and the wardrobe stop working. There is no offline mode |

## Folder map

```text
api/[[...route]].ts        Vercel entry: wraps createApp()
server/app.ts              Route table + CORS
server/index.ts            Node entry (dev API; prod also serves dist/)
server/lib/aiKeys.ts       Reads X-Gemini-Key / X-Agnes-Key
server/lib/gemini.ts       Gemini JSON helper, model allowlist, image fetch guard
server/lib/agnesHealth.ts  Agnes probe with per-key cache
server/lib/kvStore.ts      Service-role KV reads + JWT check
server/routes/*.ts         One file per endpoint
src/app/lib/aiKeys.ts      Browser key storage, headers, key popup trigger
src/app/lib/demo.ts        Demo detection + in-memory write overlay
src/app/lib/fitzApi.ts     Client for the Hono API
src/app/lib/api.ts         Client for the Supabase Edge Function
src/app/components/        Screens and the AiKeysPanel
supabase/                  Migrations, Edge Function, demo seed
deploy/deployer.json       Manifest for the self-hosted Deployer
```
