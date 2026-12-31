import { type Context } from "hono";
import { z } from "zod";
import { createApp } from "@clawnify/app";
import { query, get, run } from "./db";
import { initUploads, putUpload, getUpload, deleteUpload } from "./uploads";
import { findPlaces, placeAt } from "./place-search";
import { findPhoto } from "./photos";
import { registerShare } from "./share";
import { registerTrips } from "./trips";
import { addDays } from "../shared/itinerary";
import {
  DEFAULT_SETTINGS,
  SEED_BOOKINGS,
  SEED_CATEGORIES,
  SEED_POIS,
  SEED_TRIP,
  SEED_DAYS,
  SEED_STOPS,
} from "./seed";

type Env = {
  Bindings: {
    DB: D1Database;
    UPLOADS: R2Bucket;
    MAPTILER_KEY?: string;
    CLAWNIFY_PUBLIC_ORIGIN?: string;
  };
};

const app = createApp<Env>({
  title: "OpenTripPlanner",
  version: "1.0.0",
  description: "Day-by-day itineraries on a map, with the bookings in them",
});
export type App = typeof app;

// A route's body that fails its schema answers { error } like every other failure.
app.defaultHook = (result, c) => {
  if (!result.success) {
    return c.json({ error: result.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") }, 400);
  }
};

app.use("*", async (c, next) => {
  initUploads(c.env.UPLOADS);
  await ensureSeeded();
  await next();
});

// ── Seed ───────────────────────────────────────────────────────────
// schema.sql is applied as DDL only by the Clawnify deploy pipeline, so the
// default settings and the sample Lisbon trip are written from here instead.
// Settings are upserted every time (they are load-bearing: the map centres on
// them); the demo graph is only written into a database that is still empty,
// so a redeploy never resurrects rows the user deleted.

// One in-flight promise, not a boolean: the client opens with five parallel
// API calls, and a boolean would let all five seed at once on a cold isolate.
let seeded: Promise<void> | null = null;

function ensureSeeded(): Promise<void> {
  if (!seeded) {
    seeded = seed().catch(() => {
      seeded = null;
    });
  }
  return seeded;
}

async function seed(): Promise<void> {
  for (const [key, value] of DEFAULT_SETTINGS) {
    await run("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", [key, value]);
  }

  const counts = await get<{ categories: number; pois: number; trips: number }>(
    `SELECT (SELECT COUNT(*) FROM categories) AS categories,
            (SELECT COUNT(*) FROM pois) AS pois,
            (SELECT COUNT(*) FROM trips) AS trips`,
  );
  if (counts && counts.categories === 0 && counts.pois === 0 && counts.trips === 0) {
    await seedSampleTrip();
  }
}

// Inserts parents first and reads their ids back, so every child row points at
// a real parent instead of assuming the table started at id 1.
async function seedSampleTrip(): Promise<void> {
  for (const c of SEED_CATEGORIES) {
    await run("INSERT INTO categories (name, color, icon) VALUES (?, ?, ?)", [c.name, c.color, c.icon]);
  }
  const categoryIds = await idsByName("SELECT id, name FROM categories");

  for (const p of SEED_POIS) {
    await run(
      `INSERT INTO pois (name, category_id, lat, lng, address, price, currency, visited, favorite, rating, image_url, image_credit, image_source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.name, categoryIds.get(p.category) ?? null, p.lat, p.lng, p.address, p.price, p.currency, p.visited, p.favorite, p.rating,
        p.image, p.credit, p.source,
      ],
    );
  }
  const poiIds = await idsByName("SELECT id, name FROM pois");

  // The sample trip is always a month away, so it opens as an upcoming one.
  const start = addDays(new Date().toISOString().slice(0, 10), 30);
  await run(
    `INSERT INTO trips (title, destination, start_date, end_date, notes, color)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [SEED_TRIP.title, SEED_TRIP.destination, start, addDays(start, SEED_DAYS.length - 1), SEED_TRIP.notes, SEED_TRIP.color],
  );
  const trip = await get<{ id: number }>("SELECT id FROM trips ORDER BY id DESC LIMIT 1");
  if (!trip) return;

  for (const d of SEED_DAYS) {
    await run("INSERT INTO trip_days (trip_id, day_index, date, title) VALUES (?, ?, ?, ?)", [trip.id, d.day_index, addDays(start, d.day_index - 1), d.title]);
  }
  const dayRows = await query<{ id: number; day_index: number }>("SELECT id, day_index FROM trip_days WHERE trip_id = ?", [trip.id]);
  const dayIds = new Map(dayRows.map((r) => [r.day_index, r.id]));

  for (const s of SEED_STOPS) {
    const dayId = dayIds.get(s.day_index);
    const poiId = poiIds.get(s.poi);
    if (dayId === undefined || poiId === undefined) continue;
    await run(
      "INSERT INTO day_stops (day_id, poi_id, sort_order, arrive_time, duration_min) VALUES (?, ?, ?, ?, ?)",
      [dayId, poiId, s.sort_order, s.arrive_time, s.duration_min],
    );
  }

  for (const b of SEED_BOOKINGS) {
    await run(
      `INSERT INTO bookings (trip_id, type, title, start_date, start_time, end_date, end_time, location, end_location, confirmation, price, currency)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        trip.id, b.type, b.title, addDays(start, b.start_day - 1), b.start_time, addDays(start, b.end_day - 1), b.end_time,
        b.location, b.end_location, b.confirmation, b.price, b.currency,
      ],
    );
  }
}

async function idsByName(sql: string): Promise<Map<string, number>> {
  const rows = await query<{ id: number; name: string }>(sql);
  return new Map(rows.map((r) => [r.name, r.id]));
}

// ── Helpers ────────────────────────────────────────────────────────

const intParam = (raw: string | undefined | null): number | null => {
  if (raw === undefined || raw === null || raw === "") return null;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
};

async function parseJson<T>(c: Context, schema: z.ZodType<T>): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return { ok: false, error: "Invalid JSON" };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ") };
  return { ok: true, data: parsed.data };
}

function buildUpdate(fields: Record<string, unknown>): { sets: string[]; params: unknown[] } {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) { sets.push(`${k} = ?`); params.push(v); }
  }
  return { sets, params };
}

// Accept booleans (from the UI) or 0/1 ints (the on-disk shape agents see), normalize to 0/1.
const bool = (v: boolean | number | undefined): number | undefined => (v === undefined ? undefined : v ? 1 : 0);
const boolish = z.union([z.boolean(), z.number().int().min(0).max(1)]);

async function readSettings(): Promise<Record<string, string>> {
  const rows = await query<{ key: string; value: string }>("SELECT key, value FROM settings").catch(() => []);
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

// ── Config (map tiles + default view) ──────────────────────────────

app.get("/api/config", async (c) => {
  const s = await readSettings();
  const lat = parseFloat(s.default_center_lat ?? "38.7223");
  const lng = parseFloat(s.default_center_lng ?? "-9.1393");
  const zoom = parseInt(s.default_zoom ?? "12", 10);
  const key = c.env.MAPTILER_KEY;

  if (key) {
    return c.json({
      tileUrl: `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${key}`,
      attribution: '© <a href="https://www.maptiler.com/copyright/">MapTiler</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maptiler: true,
      defaultCenter: [Number.isFinite(lat) ? lat : 38.7223, Number.isFinite(lng) ? lng : -9.1393] as [number, number],
      defaultZoom: Number.isFinite(zoom) ? zoom : 12,
    });
  }

  return c.json({
    tileUrl: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    maptiler: false,
    defaultCenter: [Number.isFinite(lat) ? lat : 38.7223, Number.isFinite(lng) ? lng : -9.1393] as [number, number],
    defaultZoom: Number.isFinite(zoom) ? zoom : 12,
  });
});

// ── Place search ───────────────────────────────────────────────────

app.get("/api/geocode", async (c) => {
  const q = c.req.query("q")?.trim().slice(0, 200);
  if (!q) return c.json({ results: [] });
  const lat = parseFloat(c.req.query("lat") ?? "");
  const lng = parseFloat(c.req.query("lng") ?? "");
  const near = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  try {
    return c.json({ results: await findPlaces(q, near) });
  } catch {
    // Not an empty list: "no such place" and "could not look" lead to different next steps.
    return c.json({ error: "Place search can't be reached right now." }, 502);
  }
});

app.get("/api/reverse", async (c) => {
  const lat = parseFloat(c.req.query("lat") ?? "");
  const lng = parseFloat(c.req.query("lng") ?? "");
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return c.json({ error: "lat and lng required" }, 400);
  const place = await placeAt({ lat, lng }).catch(() => null);
  return c.json({ display_name: place?.display_name ?? null, name: place?.name ?? null });
});

// ── Image uploads (R2) ─────────────────────────────────────────────
// A place photo can be uploaded here; the returned URL goes in poi.image_url.

const UPLOAD_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

app.post("/api/uploads", async (c) => {
  const body = await c.req.parseBody();
  const file = body["file"];
  if (!file || typeof file === "string") return c.json({ error: "No file provided" }, 400);

  const ext = file.name?.split(".").pop()?.toLowerCase() || "png";
  const mime = UPLOAD_MIME[ext];
  if (!mime) return c.json({ error: "Unsupported file type — use JPG, PNG, GIF or WebP" }, 400);
  if (file.size > 8 * 1024 * 1024) return c.json({ error: "Image too large (max 8 MB)" }, 400);

  const filename = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const url = await putUpload(filename, await file.arrayBuffer(), mime);
  return c.json({ url }, 200);
});

app.get("/api/uploads/:filename", async (c) => {
  const result = await getUpload(c.req.param("filename"));
  if (!result) return c.json({ error: "Not found" }, 404);
  return new Response(result.data, {
    headers: { "Content-Type": result.contentType, "Cache-Control": "public, max-age=31536000" },
  });
});

// ── Categories ─────────────────────────────────────────────────────

const CategoryInput = z.object({
  name: z.string().min(1),
  color: z.string().optional(),
  icon: z.string().optional(),
});

app.get("/api/categories", async (c) => {
  const rows = await query(
    `SELECT cat.*, (SELECT COUNT(*) FROM pois p WHERE p.category_id = cat.id) as poi_count
     FROM categories cat ORDER BY cat.name`,
  );
  return c.json({ categories: rows });
});

app.post("/api/categories", async (c) => {
  const parsed = await parseJson(c, CategoryInput);
  if (!parsed.ok) return c.json({ error: parsed.error }, 400);
  const d = parsed.data;
  const result = await run(
    "INSERT INTO categories (name, color, icon) VALUES (?, ?, ?)",
    [d.name, d.color ?? "#2563EB", d.icon ?? "map-pin"],
  );
  const row = await get("SELECT * FROM categories WHERE id = ?", [result.lastInsertRowid]);
  return c.json({ category: row }, 201);
});

app.patch("/api/categories/:id", async (c) => {
  const id = intParam(c.req.param("id"));
  if (!id) return c.json({ error: "Invalid ID" }, 400);
  const parsed = await parseJson(c, CategoryInput.partial());
  if (!parsed.ok) return c.json({ error: parsed.error }, 400);
  const { sets, params } = buildUpdate(parsed.data);
  if (!sets.length) return c.json({ error: "No fields" }, 400);
  params.push(id);
  const r = await run(`UPDATE categories SET ${sets.join(", ")} WHERE id = ?`, params);
  if (!r.changes) return c.json({ error: "Not found" }, 404);
  const row = await get("SELECT * FROM categories WHERE id = ?", [id]);
  return c.json({ category: row });
});

app.delete("/api/categories/:id", async (c) => {
  const id = intParam(c.req.param("id"));
  if (!id) return c.json({ error: "Invalid ID" }, 400);
  const r = await run("DELETE FROM categories WHERE id = ?", [id]);
  if (!r.changes) return c.json({ error: "Not found" }, 404);
  return c.json({ ok: true });
});

// ── Points of interest (places) ────────────────────────────────────

const PoiInput = z.object({
  name: z.string().min(1),
  category_id: z.number().int().nullable().optional(),
  lat: z.number(),
  lng: z.number(),
  address: z.string().optional().nullable(),
  price: z.number().optional().nullable(),
  currency: z.string().optional().nullable(),
  visited: boolish.optional(),
  favorite: boolish.optional(),
  rating: z.number().int().min(1).max(5).optional().nullable(),
  notes: z.string().optional().nullable(),
  image_url: z.string().optional().nullable(),
  link: z.string().optional().nullable(),
});

/** Delete a photo that is one of ours. A link to someone else's is left alone. */
async function dropUpload(url: string | null | undefined): Promise<void> {
  if (!url?.startsWith("/api/uploads/")) return;
  try { await deleteUpload(url.replace("/api/uploads/", "")); } catch { /* best-effort */ }
}

const POI_SELECT = `
  SELECT p.*,
    cat.name as category_name,
    cat.color as category_color,
    cat.icon as category_icon
  FROM pois p
  LEFT JOIN categories cat ON cat.id = p.category_id
`;

app.get("/api/pois", async (c) => {
  const categoryId = intParam(c.req.query("category_id"));
  const favorite = c.req.query("favorite");
  const visited = c.req.query("visited");
  const search = c.req.query("search")?.trim();
  const where: string[] = [];
  const params: unknown[] = [];
  if (search) { where.push("(p.name LIKE ? OR p.address LIKE ?)"); params.push(`%${search}%`, `%${search}%`); }
  if (categoryId) { where.push("p.category_id = ?"); params.push(categoryId); }
  if (favorite === "1" || favorite === "true") where.push("p.favorite = 1");
  if (visited === "1" || visited === "true") where.push("p.visited = 1");
  if (visited === "0" || visited === "false") where.push("p.visited = 0");
  const filter = where.length ? ` WHERE ${where.join(" AND ")}` : "";
  // The map needs every place, so a page is large; it is still bounded.
  const limit = Math.min(intParam(c.req.query("limit")) || 500, 500);
  const page = Math.max(intParam(c.req.query("page")) || 1, 1);
  const [count, rows] = await Promise.all([
    get<{ n: number }>(`SELECT COUNT(*) AS n FROM pois p${filter}`, params),
    query(`${POI_SELECT}${filter} ORDER BY p.name, p.id LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]),
  ]);
  return c.json({ pois: rows, total: count?.n ?? 0, page, limit });
});

app.get("/api/pois/:id", async (c) => {
  const id = intParam(c.req.param("id"));
  if (!id) return c.json({ error: "Invalid ID" }, 400);
  const row = await get(`${POI_SELECT} WHERE p.id = ?`, [id]);
  if (!row) return c.json({ error: "Not found" }, 404);
  return c.json({ poi: row });
});

app.post("/api/pois", async (c) => {
  const parsed = await parseJson(c, PoiInput);
  if (!parsed.ok) return c.json({ error: parsed.error }, 400);
  const d = parsed.data;
  const result = await run(
    `INSERT INTO pois (name, category_id, lat, lng, address, price, currency, visited, favorite, rating, notes, image_url, link)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.name, d.category_id ?? null, d.lat, d.lng,
      d.address ?? null, d.price ?? null, d.currency ?? null,
      bool(d.visited) ?? 0, bool(d.favorite) ?? 0, d.rating ?? null,
      d.notes ?? null, d.image_url ?? null, d.link ?? null,
    ],
  );
  const row = await get(`${POI_SELECT} WHERE p.id = ?`, [result.lastInsertRowid]);
  return c.json({ poi: row }, 201);
});

app.patch("/api/pois/:id", async (c) => {
  const id = intParam(c.req.param("id"));
  if (!id) return c.json({ error: "Invalid ID" }, 400);
  const parsed = await parseJson(c, PoiInput.partial());
  if (!parsed.ok) return c.json({ error: parsed.error }, 400);
  const before = await get<{ image_url: string | null }>("SELECT image_url FROM pois WHERE id = ?", [id]);
  if (!before) return c.json({ error: "Not found" }, 404);
  const image = parsed.data.image_url;
  const newPhoto = image !== undefined && image !== before.image_url;
  const d = {
    ...parsed.data,
    visited: bool(parsed.data.visited),
    favorite: bool(parsed.data.favorite),
    // The credit belongs to the photo it came with.
    ...(newPhoto ? { image_credit: null, image_source: null } : {}),
  };
  const { sets, params } = buildUpdate(d);
  if (!sets.length) return c.json({ error: "No fields" }, 400);
  params.push(id);
  await run(`UPDATE pois SET ${sets.join(", ")} WHERE id = ?`, params);
  if (newPhoto) await dropUpload(before.image_url);
  const row = await get(`${POI_SELECT} WHERE p.id = ?`, [id]);
  return c.json({ poi: row });
});

app.delete("/api/pois/:id", async (c) => {
  const id = intParam(c.req.param("id"));
  if (!id) return c.json({ error: "Invalid ID" }, 400);
  const row = await get<{ image_url: string | null }>("SELECT image_url FROM pois WHERE id = ?", [id]);
  const r = await run("DELETE FROM pois WHERE id = ?", [id]);
  if (!r.changes) return c.json({ error: "Not found" }, 404);
  await dropUpload(row?.image_url);
  return c.json({ ok: true });
});

// A real photo of the place, from Wikimedia. The map shows a place with a photo
// as a small print instead of a dot.
app.post("/api/pois/:id/photo", async (c) => {
  const id = intParam(c.req.param("id"));
  if (!id) return c.json({ error: "Invalid ID" }, 400);
  const poi = await get<{ name: string; lat: number; lng: number; image_url: string | null }>("SELECT * FROM pois WHERE id = ?", [id]);
  if (!poi) return c.json({ error: "Not found" }, 404);
  let photo;
  try {
    photo = await findPhoto(poi.name, poi);
  } catch {
    return c.json({ error: "The photo library can't be reached right now." }, 502);
  }
  if (!photo) return c.json({ error: `No free photo of ${poi.name} was found. Upload one instead.` }, 404);
  await run("UPDATE pois SET image_url = ?, image_credit = ?, image_source = ? WHERE id = ?", [
    photo.image_url, photo.image_credit, photo.image_source, id,
  ]);
  await dropUpload(poi.image_url);
  return c.json({ poi: await get(`${POI_SELECT} WHERE p.id = ?`, [id]) });
});

// ── Trips, days, stops, bookings, and the page they are shared on ──

registerTrips(app);
registerShare(app);

// ── Settings (key/value) ───────────────────────────────────────────

app.get("/api/settings", async (c) => {
  const out = await readSettings();
  return c.json({ settings: out });
});

app.patch("/api/settings", async (c) => {
  let body: unknown;
  try { body = await c.req.json(); } catch { return c.json({ error: "Invalid JSON" }, 400); }
  if (!body || typeof body !== "object") return c.json({ error: "Body must be an object" }, 400);
  const entries = Object.entries(body as Record<string, unknown>).filter(([, v]) => v !== undefined && v !== null);
  for (const [key, value] of entries) {
    await run(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
      [key, String(value)],
    );
  }
  const out = await readSettings();
  return c.json({ settings: out });
});

// ── Stats (dashboard counts) ───────────────────────────────────────

app.get("/api/stats", async (c) => {
  const safeGet = <T,>(sql: string, fallback: T) =>
    get<T>(sql).catch(() => fallback as T | undefined).then((v) => v ?? fallback);
  const [trips, pois, visited, favorites] = await Promise.all([
    safeGet<{ n: number }>("SELECT COUNT(*) as n FROM trips", { n: 0 }),
    safeGet<{ n: number }>("SELECT COUNT(*) as n FROM pois", { n: 0 }),
    safeGet<{ n: number }>("SELECT COUNT(*) as n FROM pois WHERE visited = 1", { n: 0 }),
    safeGet<{ n: number }>("SELECT COUNT(*) as n FROM pois WHERE favorite = 1", { n: 0 }),
  ]);
  return c.json({ trips: trips.n, pois: pois.n, visited: visited.n, favorites: favorites.n });
});

// ── Health ─────────────────────────────────────────────────────────

app.get("/api/health", (c) => c.json({ ok: true }));

export default app;
