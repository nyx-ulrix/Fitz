# Development

How to set up, change, check and deploy Fitz.

- [Set up the project](#set-up-the-project)
- [Set up Supabase](#set-up-supabase)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [Checks](#checks)
- [Add an API route](#add-an-api-route)
- [Demo account](#demo-account)
- [Source download](#source-download)
- [Deployment](#deployment)

## Set up the project

You need Node.js 20 or later.

```bash
git clone https://github.com/nyx-ulrix/Fitz.git
cd Fitz
npm install
cp .env.example .env
```

Fill in the Supabase values in `.env`, then:

```bash
npm run dev
```

| Service | Address |
| --- | --- |
| Web app | <http://localhost:5173> |
| API | <http://localhost:3001> |

Vite sends `/api` requests to port 3001. `npm run dev` stops whatever is using that port before it starts the API.

## Set up Supabase

1. Create a project and copy the URL, anon key and service-role key from **Project Settings → API** into `.env`.
2. In the SQL editor, run [`supabase/setup_fitz.sql`](../supabase/setup_fitz.sql). It creates the tables, the public `Clothes` bucket (5 MB, JPEG, PNG or WebP) and the policies, and is safe to run again. The files in [`supabase/migrations/`](../supabase/migrations) are the step-by-step version.
3. Deploy the Edge Function to your project:

   ```bash
   npx supabase functions deploy make-server-09284421 --project-ref <your-project-ref> --no-verify-jwt
   ```

   `npm run deploy:functions` does the same, but its project reference is fixed to the live project.
4. Restart `npm run dev` and sign up.

`supabase/functions/server/` is an older copy of the function and isn't deployed.

## Environment variables

Copy `.env.example` to `.env` and never commit `.env`.

| Variable | Needed | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Project URL without `/rest/v1`. Built into the browser code |
| `VITE_SUPABASE_ANON_KEY` | Yes | Public key |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | No | Newer form of the public key |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Yes | The same values for the API |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | **Secret.** Server only. Never add a `VITE_` prefix |
| `GEMINI_MODEL_APPEARANCE`, `GEMINI_MODEL_CLASSIFY` | No | `gemini-2.5-flash` (default) or `gemini-2.5-flash-lite` |
| `AGNES_ENDPOINT`, `AGNES_IMAGE_ENDPOINT` | No | Agnes chat and image addresses |
| `API_PORT`, `PORT` | No | API port, 3001 by default |
| `VITE_API_BASE_URL` | No | Leave empty when the API shares the site's address |
| `VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD` | No | Replace the built-in demo sign-in |

There is no variable for a Gemini or Agnes key. Visitors enter their own in the app.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Web app and API together |
| `npm run dev:web`, `npm run dev:api` | One of them |
| `npm run check` | Self-checks for keys and the demo overlay |
| `npm run build` | Rebuilds the source zip, then builds the site into `dist/` |
| `npm start` | Runs the API, which also serves `dist/` |
| `npm run package:react` | Rebuilds only the source zip |
| `npm run deploy:functions` | Deploys the Edge Function to the live project |
| `npm run deploy:web` | Builds and deploys to Vercel |

## Checks

`npm run check` runs [`server/byo-keys.check.ts`](../server/byo-keys.check.ts) and [`src/app/lib/demo.check.ts`](../src/app/lib/demo.check.ts). They need no network, keys or database. [Implementation](IMPLEMENTATION.md#testing) lists what they prove.

`tsconfig.server.json` covers the API. The React code has no type-check script, and Vite doesn't check types, so watch your editor for errors.

## Add an API route

1. Create `server/routes/my-route.ts` and export `async function myRoute(c: Context)`.
2. Register it in [`server/app.ts`](../server/app.ts): `app.post("/api/my-route", myRoute)`.
3. Call it from [`src/app/lib/fitzApi.ts`](../src/app/lib/fitzApi.ts) through `request()`, which adds the session and AI-key headers.
4. If it uses Gemini, read the key with `geminiKey(c)` and return `geminiConfigError()` with `401` when it's empty.
5. Add it to the [API reference](API.md).

## Demo account

**Try the demo** signs in to one shared account. Its sign-in is public on purpose and lives in [`src/app/lib/demo.ts`](../src/app/lib/demo.ts), because the account can't change anything.

To create it on a new project:

1. Run [`supabase/migrations/20261218000000_read_only_demo_account.sql`](../supabase/migrations/20261218000000_read_only_demo_account.sql).
2. Deploy the Edge Function.
3. Create the user through the sign-up endpoint. The exact command is at the top of the seed file.
4. Run [`supabase/demo/seed_demo_account.sql`](../supabase/demo/seed_demo_account.sql). It adds a closet, a colour profile and a jam, then sets the demo flag last.

To edit the demo data later:

1. Run `alter table auth.users disable trigger protect_demo_account;`
2. Remove the `demo` flag from the user's `app_metadata`.
3. Make the changes.
4. Set the flag again and re-enable the trigger.

## Source download

**Profile → Settings → Download React app** serves a zip of the project. [`scripts/package-react-app.mjs`](../scripts/package-react-app.mjs) rebuilds it before every build. The zip holds the app, the API, the configuration and `.env.example`, with no secrets. It leaves out `docs/`.

The zip's getting-started note still says to put AI keys in `.env`. That is out of date: paste them into the app.

## Deployment

### Node host or Deployer

The live app uses this method. Deployer is the author's self-hosted deployment service, and [`deploy/deployer.json`](../deploy/deployer.json) is its manifest. Any Node host can do the same:

```bash
npm ci && npm run build
PORT=8080 npm start
```

One process serves `/api/*` and the site. The health check is `/api/health`. Set the five Supabase variables, and make sure the `VITE_` ones exist when you build.

### Vercel

[`vercel.json`](../vercel.json) builds to `dist/` and sends every path outside `/api` to `index.html`. The API runs from `api/[[...route]].ts` with a 60-second limit.

1. Run `npx vercel` to link a project.
2. Add the five Supabase variables for Production and Preview.
3. Run `npm run deploy:web`.

Redeploy after changing a `VITE_` variable. The project's earlier Vercel address no longer exists.
