# Tutorials and how-to guides

## Tutorial: run Fitz locally in 10 minutes

1. Install Node 20+, then:
   ```bash
   git clone https://github.com/nyx-ulrix/Fitz.git
   cd Fitz
   npm install
   cp .env.example .env
   ```
2. In `.env`, fill the Supabase block (Project Settings → API in the Supabase dashboard): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and the server-only `SUPABASE_SERVICE_ROLE_KEY`.
3. `npm run dev` and open http://localhost:5173 (API on :3001).
4. Sign up. When you reach the photo analysis, a popup asks for your Gemini key ([AI Studio](https://aistudio.google.com/apikey)); Dress me asks for an Agnes key the same way. Keys stay in your browser.
5. Upload a photo for the colour analysis, add a few tops and bottoms in **Wardrobe**, and press **Dress me** on Home.

## How to: try Fitz without an account

Press **Try the demo** on the welcome or log-in screen. You get a shared closet with sample clothes, outfits and a Style Jam. Change anything you like: the changes live only in your tab and vanish on reload, tab close or **Exit**, and the server refuses to store them (see the README's *Public demo account* section).

## How to: add your own AI keys

You don't have to look for a settings page: the first time you use a feature that needs a key (photo analysis, re-tagging a garment, Dress me, Try it on), a popup asks for it, saves it and carries on with what you pressed. Esc or the close button cancels. To change or remove a key later, use **Profile → AI keys**. They are stored under `localStorage["fitz.aiKeys"]` and sent as `X-Gemini-Key` / `X-Agnes-Key` on each AI request. Clear both fields and save to remove them.

| Key | Unlocks |
| --- | --- |
| Gemini | Onboarding colour analysis, garment re-tagging in Wardrobe |
| Agnes | Dress me (outfit generation), Try it on |

Wardrobe, Mix & Match, weather and Style Jams work without any key.

## How to: set up a fresh Supabase project

1. Create a project; run `supabase/setup_fitz.sql` (idempotent full schema) or the files in `supabase/migrations/` in the SQL editor.
2. Create a public storage bucket named `Clothes` and run `supabase/migrations/20260615120000_clothes_upload_policies.sql`.
3. Deploy the Edge Function: `npx supabase functions deploy make-server-09284421 --project-ref <ref> --no-verify-jwt`.
4. Put the URL and keys in `.env`.

## How to: deploy

### Vercel (current live site)
The repo is linked to the Vercel project `fitz`; every push to `main` deploys. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in Project → Settings → Environment Variables. `GEMINI_API_KEY` / `AGNES_API_KEY` are no longer read and can be deleted.

### Deployer (self-hosted)
`deploy/deployer.json` describes a single Node process: `npm ci && npm run build`, then `npx tsx server/index.ts`, which serves `/api/*` and the built SPA from `dist/` on `$PORT`. Health check `/api/health`. Provide the five Supabase variables above; `VITE_*` must be present at build time.

### Any Node host
```bash
npm ci && npm run build
PORT=8080 npx tsx server/index.ts
```

## How to: add a new API route

1. Create `server/routes/my-route.ts` exporting `async function myRoute(c: Context)`.
2. Register it in `server/app.ts` (`app.post("/api/my-route", myRoute)`).
3. Call it from `src/app/lib/fitzApi.ts` through `request()`, which already adds the auth and AI-key headers.
4. If it uses Gemini, read the key with `geminiKey(c)` from `server/lib/aiKeys.ts` and return `geminiConfigError()` with `401` when it is empty.

## How to: download the React source from the app

**Profile → Settings → Download React app** serves `fitz-react-app.zip`, rebuilt by `npm run package:react` (also run automatically before every build).
