# Decision records

The decisions that shape Fitz and what each one costs. They were written up on 24 December 2026 from the code and commit history.

| # | Decision | Status |
| --- | --- | --- |
| [1](#adr-1-visitors-bring-their-own-ai-keys) | Visitors bring their own AI keys | Accepted |
| [2](#adr-2-keep-ai-calls-and-user-data-in-separate-back-ends) | Keep AI calls and user data in separate back ends | Accepted |
| [3](#adr-3-store-user-data-in-one-key-value-table) | Store user data in one key-value table | Accepted |
| [4](#adr-4-let-code-have-the-last-word-on-outfits) | Let code have the last word on outfits | Accepted |
| [5](#adr-5-use-one-model-to-read-and-another-to-generate) | Use one model to read and another to generate | Accepted |
| [6](#adr-6-protect-the-shared-demo-account-in-three-places) | Protect the shared demo account in three places | Accepted |
| [7](#adr-7-run-the-api-as-a-function-or-a-process) | Run the API as a function or a process | Accepted |

## ADR 1: Visitors bring their own AI keys

**18 December 2026**

- **Context.** The app is public and every AI feature costs money or quota.
- **Decision.** The server has no AI key. Each visitor pastes their own, the browser keeps it, and each request carries it in a header. A missing key gets `401`, never a fallback.
- **Consequences.** There is no shared key to steal or exhaust. In return, a visitor needs two keys to see everything, and a key in `localStorage` can be read by any script running on the page. The key still passes through the Fitz server, which doesn't store or log it.

## ADR 2: Keep AI calls and user data in separate back ends

**June 2026**

- **Context.** Accounts and wardrobe data live in Supabase. AI calls need long timeouts, image handling and provider headers.
- **Decision.** The browser calls a Supabase Edge Function for user data and a Hono API for AI and weather.
- **Consequences.** A problem in the AI layer doesn't stop the wardrobe from loading. In return, there are two things to deploy, and the outfit route reads the same table as the Edge Function with the service-role key.

## ADR 3: Store user data in one key-value table

**June 2026**

- **Context.** The project began from a generated template with a key-value table. Relational `wardrobe_items` and `marketplace_items` tables also exist, but current routes don't read them.
- **Decision.** Keep profiles, items, outfits and jams as JSON values with structured keys.
- **Consequences.** A new field needs no migration, and one prefix query loads a wardrobe. In return, Postgres can't check the fields, link records or search inside them well. Finding a jam by its code means reading every jam.

## ADR 4: Let code have the last word on outfits

**August 2026**

- **Context.** A language model can invent item ids, forget the trousers or ignore a locked item, even when the prompt forbids it.
- **Decision.** Treat the reply as a draft. The server filters ids, completes the outfit, removes duplicates and applies locks. If nothing usable is left, it builds outfits without AI.
- **Consequences.** Every outfit uses real items and can be worn. In return, a repaired outfit may no longer match the reason the model wrote, and items added in a repair are simply the first match in the wardrobe.

## ADR 5: Use one model to read and another to generate

- **Context.** Reading a photo needs consistent, structured answers. Writing outfits and drawing images needs a generative service.
- **Decision.** Gemini analyses photos and garments. Agnes writes outfits and makes images. Splitting the work this way improves control and cost.
- **Consequences.** Each prompt has one job, and the app still analyses photos when Agnes is down. In return, there are two providers, two keys and two sets of errors to handle.

## ADR 6: Protect the shared demo account in three places

**18 December 2026**

- **Context.** The demo sign-in is public on purpose. Anyone could use it to call the API directly.
- **Decision.** The app keeps demo changes in memory, the Edge Function answers `403` to demo writes, and database triggers and storage policies refuse them, even from the service role.
- **Consequences.** Visitors can edit freely and the closet never changes. In return, the same rule exists in three places, and the owner must switch off the protection to update the demo data. [Development](DEVELOPMENT.md#demo-account) has the steps.

## ADR 7: Run the API as a function or a process

**15 June 2026, extended 18 December 2026**

- **Context.** The app was first deployed on Vercel. It later moved to a self-hosted Node service.
- **Decision.** `server/app.ts` builds the API and knows nothing about its host. A thin entry file wraps it for Vercel, and another serves it from Node together with the built site.
- **Consequences.** Moving hosts needed no route changes. In return, caches live in the memory of one process, so they are short-lived on a serverless host and aren't shared between copies.
