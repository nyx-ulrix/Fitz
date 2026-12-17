/**
 * Public read-only demo account.
 *
 * The shared demo data on Supabase never changes: the Edge Function and
 * database triggers refuse every write from the demo user (see
 * supabase/migrations/20261218000000_read_only_demo_account.sql).
 * In the browser, demo writes are kept in memory and layered over what the
 * server returns, so the app still feels fully usable. Memory is gone on
 * reload, tab close or sign-out.
 *
 * The credentials are public on purpose: the account is read-only.
 * Override them with VITE_DEMO_EMAIL / VITE_DEMO_PASSWORD at build time.
 */
export const DEMO_EMAIL = import.meta.env?.VITE_DEMO_EMAIL || "demo@fitz.example";
export const DEMO_PASSWORD =
  import.meta.env?.VITE_DEMO_PASSWORD || "fitz-demo-closet-2026";

/** Reads app_metadata.demo from the Supabase access token (set server side only). */
export function isDemoToken(token: string | null | undefined) {
  if (!token) return false;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload))?.app_metadata?.demo === true;
  } catch {
    return false;
  }
}

type Row = Record<string, unknown> & { id?: string };
type Collection = "wardrobe" | "outfits" | "jams";

// id -> row (null = deleted). Base rows remember the last server copy for edits.
const changes: Record<Collection, Map<string, Row | null>> = {
  wardrobe: new Map(),
  outfits: new Map(),
  jams: new Map(),
};
const base: Record<Collection, Map<string, Row>> = {
  wardrobe: new Map(),
  outfits: new Map(),
  jams: new Map(),
};
let profileBase: Row = {};
let profileChanges: Row = {};

export function clearDemoChanges() {
  for (const c of Object.keys(changes) as Collection[]) {
    changes[c].clear();
    base[c].clear();
  }
  profileBase = {};
  profileChanges = {};
}

function mergeList(collection: Collection, rows: unknown): Row[] {
  const list = Array.isArray(rows) ? (rows as Row[]) : [];
  const seen = new Set<string>();
  const out: Row[] = [];
  for (const row of list) {
    if (!row?.id) {
      out.push(row);
      continue;
    }
    base[collection].set(row.id, row);
    seen.add(row.id);
    const change = changes[collection].get(row.id);
    if (change === null) continue;
    out.push(change ?? row);
  }
  for (const [id, row] of changes[collection]) {
    if (row && !seen.has(id)) out.push(row);
  }
  return out;
}

/** Layer local demo changes over a GET response. */
export function mergeDemoResponse(path: string, payload: Record<string, unknown>) {
  if (path === "/profile" && payload.profile) {
    profileBase = payload.profile as Row;
    return { ...payload, profile: { ...profileBase, ...profileChanges } };
  }
  if (path === "/wardrobe") return { ...payload, items: mergeList("wardrobe", payload.items) };
  if (path === "/outfits") return { ...payload, outfits: mergeList("outfits", payload.outfits) };
  if (path === "/jams") return { ...payload, jams: mergeList("jams", payload.jams) };
  return payload;
}

/** Merge local wardrobe changes into /api/wardrobe items (Home's mix and match). */
export function mergeDemoWardrobe<T>(items: T[]): T[] {
  return mergeList("wardrobe", items) as T[];
}

const now = () => new Date().toISOString();

function upsert(collection: Collection, id: string, updates: Row) {
  const current = changes[collection].get(id) ?? base[collection].get(id);
  if (!current) throw new Error("Item not found");
  const next = { ...current, ...updates, id, updatedAt: now() };
  changes[collection].set(id, next);
  return next;
}

/**
 * Handle a write locally instead of sending it. Returns the response the
 * Edge Function would have sent, or undefined for requests that are not writes.
 */
export function handleDemoWrite(
  path: string,
  method: string,
  body: Row,
): Record<string, unknown> | undefined {
  if (method === "GET" || path.startsWith("/auth/")) return undefined;
  let m: RegExpMatchArray | null;

  if (path === "/profile" && method === "PUT") {
    profileChanges = { ...profileChanges, ...body };
    return { profile: { ...profileBase, ...profileChanges, updatedAt: now() } };
  }
  if (path === "/wardrobe" && method === "POST") {
    const item = { ...body, id: `demo-${crypto.randomUUID()}`, worn: 0, createdAt: now() };
    changes.wardrobe.set(item.id, item);
    return { item };
  }
  if ((m = path.match(/^\/wardrobe\/([^/]+)$/))) {
    if (method === "DELETE") {
      changes.wardrobe.set(m[1], null);
      return { success: true };
    }
    return { item: upsert("wardrobe", m[1], body) };
  }
  if (path === "/outfits" && method === "POST") {
    const outfit = { ...body, id: `demo-${crypto.randomUUID()}`, liked: false, createdAt: now() };
    changes.outfits.set(outfit.id, outfit);
    return { outfit };
  }
  if ((m = path.match(/^\/outfits\/([^/]+)\/like$/))) {
    return { outfit: upsert("outfits", m[1], { liked: body.liked }) };
  }
  if (path === "/jams" && method === "POST") {
    const name = (profileBase.name as string) ?? "Host";
    const jam = {
      ...body,
      id: `demo-${crypto.randomUUID()}`,
      code: `STYLE-${Math.floor(1000 + Math.random() * 9000)}`,
      hostId: profileBase.id,
      hostName: name,
      members: [{ userId: profileBase.id, name, avatar: profileBase.photoUrl ?? null, items: 0, status: "host" }],
      createdAt: now(),
    };
    changes.jams.set(jam.id, jam);
    return { jam };
  }
  if (path === "/jams/join") {
    throw new Error("Joining other people's jams is turned off in the demo. Create your own jam instead.");
  }
  if ((m = path.match(/^\/jams\/([^/]+)$/))) {
    if (method === "DELETE") {
      changes.jams.set(m[1], null);
      return { ok: true };
    }
    return { jam: upsert("jams", m[1], body) };
  }
  throw new Error("This action isn't available in the demo.");
}
