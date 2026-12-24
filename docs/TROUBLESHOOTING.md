# Troubleshooting and FAQ

| Symptom | Cause and fix |
| --- | --- |
| "Gemini key needed" during onboarding or re-tagging | You closed the key popup. Try the action again and paste a key, or add it under **Profile → AI keys**. |
| "AI request failed: ... API key not valid" | The saved Gemini key is wrong or revoked. Replace it in **Profile → AI keys**. |
| "Agnes AI key needed" after Dress me / Try it on | You closed the key popup; press the button again and paste your Agnes key. |
| Home banner "Agnes AI key rejected" | Agnes returned 401/403 for your key. |
| Home banner "Agnes AI is down" | Agnes timed out or returned 5xx/429. Press **Check again** later; the rest of the app keeps working. |
| "Model ... is not allowed" (400) | `GEMINI_MODEL_*` must be `gemini-2.5-flash` or `gemini-2.5-flash-lite`. |
| "Garment image must be a data URL or come from this app's storage" | `classify-garment` only fetches images from your own Supabase host; re-upload the item through Wardrobe. |
| Dress me returns 502 or 504 | Agnes answered with an error (502) or took over 50 seconds (504). Try again. |
| "A valid uploaded person image is required" on Try it on | You changed your photo in Profile. Try-on needs the photo as uploaded data, not a link. This is a [known limitation](IMPLEMENTATION.md#known-limitations). |
| The first visit to the live site shows 503 | Reload the page. The first request can fail while later ones work. |
| Outfit returns 422 "Could not build complete outfits" | The wardrobe needs at least one top and one bottom. |
| `/api/wardrobe` or `/api/outfit` returns 500 "Server configuration error" | `SUPABASE_SERVICE_ROLE_KEY` missing on the server. |
| Blank screen / "Missing VITE_SUPABASE_URL" | `VITE_*` vars were not set at build time. Set them and rebuild. |
| "Demo account is read-only" (403) | Expected: the demo cannot save to the server. In the app the change is kept locally instead. |
| My demo changes disappeared | Demo changes live in the tab's memory only; reload, closing the tab or Exit clears them by design. |
| "Try the demo" fails to sign in | The demo user does not exist on this Supabase project, or the free-tier project is paused (restore it in the Supabase dashboard). |
| Local API port busy | `npm run dev:api` frees 3001 first; or set `API_PORT`. |

## FAQ

**Are my AI keys sent to the Fitz owner?** They pass through the Fitz API on each request (so the browser does not hit CORS limits and image handling stays server side) and go straight to Google or Agnes. They are not logged or stored; only the Agnes health probe result is cached in memory for 60 seconds.

**Why two AI providers?** Gemini is used for perception (reading a photo or a garment) with a strict JSON schema; Agnes handles generation (outfits, try-on images).

**Does it work without keys?** Yes for wardrobe management, Mix & Match, weather and Style Jams.

**Why is the Supabase anon key in the repo?** `utils/supabase/info.tsx` holds the public anon key, which is meant to ship to browsers; data is protected by row-level security and the Edge Function. Garment photos are the exception: their bucket is public to anyone with the link. The service role key is never committed or bundled.
