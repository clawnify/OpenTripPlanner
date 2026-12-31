import { createRoute, pageParams, PageQuery, publicOrigin, z } from "@clawnify/app";
import type { Context } from "hono";
import { get, query, run } from "./db";
import type { App } from "./index";
import { dropUpload } from "./uploads";
import {
  addDays, BOOKING_TYPES, daysBetween, isConsecutive, isDate, MAX_DAYS, redate, sumCosts, type Point,
} from "../shared/itinerary";

// ── Shapes ─────────────────────────────────────────────────────────

const date = z.string().refine(isDate, "use a real date, as YYYY-MM-DD").nullable();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use a time, as HH:MM").nullable();
const text = (max: number) => z.string().trim().max(max).nullable();

const TripInput = z.object({
  title: z.string().trim().min(1).max(200),
  destination: text(200).optional(),
  start_date: date.optional(),
  end_date: date.optional(),
  cover_url: text(2000).optional(),
  notes: text(20_000).optional(),
  color: z.string().max(40).optional(),
});

const DayInput = z.object({
  date: date.optional(),
  title: text(200).optional(),
  notes: text(20_000).optional(),
});

const StopInput = z.object({
  poi_id: z.number().int().nullable().optional(),
  title: text(200).optional().openapi({ description: 'What happens there, for a stop that is no saved place: "Free afternoon"' }),
  arrive_time: time.optional(),
  duration_min: z.number().int().min(0).max(1440).nullable().optional(),
  note: text(5000).optional(),
});

const BookingInput = z.object({
  type: z.enum(BOOKING_TYPES).default("other"),
  title: z.string().trim().min(1).max(200).openapi({ description: 'The flight, hotel or ticket by name: "TP 1351 to Lisbon"' }),
  start_date: date.optional().openapi({ description: "The day it shows on" }),
  start_time: time.optional().openapi({ description: "Local to where it starts" }),
  end_date: date.optional(),
  end_time: time.optional().openapi({ description: "Local to where it ends" }),
  location: text(500).optional().openapi({ description: "The address, or where a journey leaves from" }),
  end_location: text(500).optional().openapi({ description: "Where a journey arrives" }),
  confirmation: text(200).optional(),
  price: z.number().min(0).max(1e9).nullable().optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "use a three-letter code, such as EUR").nullable().optional(),
  link: text(2000).optional(),
  note: text(5000).optional(),
});

const Booking = z
  .object({
    id: z.number(),
    trip_id: z.number(),
    type: z.string(),
    title: z.string(),
    start_date: z.string().nullable(),
    start_time: z.string().nullable(),
    end_date: z.string().nullable(),
    end_time: z.string().nullable(),
    location: z.string().nullable(),
    end_location: z.string().nullable(),
    confirmation: z.string().nullable(),
    price: z.number().nullable(),
    currency: z.string().nullable(),
    link: z.string().nullable(),
    note: z.string().nullable(),
    created_at: z.string(),
  })
  .openapi("Booking");

const Stop = z
  .object({
    id: z.number(),
    day_id: z.number(),
    poi_id: z.number().nullable(),
    title: z.string().nullable(),
    sort_order: z.number(),
    arrive_time: z.string().nullable(),
    duration_min: z.number().nullable(),
    note: z.string().nullable(),
    poi_name: z.string().nullable(),
    poi_lat: z.number().nullable(),
    poi_lng: z.number().nullable(),
    poi_address: z.string().nullable(),
    poi_link: z.string().nullable(),
    poi_image_url: z.string().nullable(),
    poi_price: z.number().nullable(),
    poi_currency: z.string().nullable(),
    poi_visited: z.number().nullable(),
    poi_favorite: z.number().nullable(),
    category_name: z.string().nullable(),
    category_color: z.string().nullable(),
    category_icon: z.string().nullable(),
  })
  .openapi("Stop");

const Day = z
  .object({
    id: z.number(),
    trip_id: z.number(),
    day_index: z.number(),
    date: z.string().nullable(),
    title: z.string().nullable(),
    notes: z.string().nullable(),
    stops: z.array(Stop).optional(),
  })
  .openapi("Day");

const Trip = z
  .object({
    id: z.number(),
    title: z.string(),
    destination: z.string().nullable(),
    start_date: z.string().nullable(),
    end_date: z.string().nullable(),
    cover_url: z.string().nullable(),
    notes: z.string().nullable(),
    color: z.string(),
    created_at: z.string(),
  })
  .openapi("Trip");

const TripSummary = Trip.extend({
  day_count: z.number(),
  stop_count: z.number(),
  booking_count: z.number(),
  route: z.array(z.tuple([z.number(), z.number()])).openapi({ description: "Up to 40 stops as [lat, lng], in order" }),
  photos: z.array(z.string()).openapi({ description: "Up to 3 photos of its places" }),
}).openapi("TripSummary");

const TripDetail = Trip.extend({
  days: z.array(Day),
  bookings: z.array(Booking),
  costs: z
    .array(z.object({ currency: z.string(), amount: z.number() }))
    .openapi({ description: "Bookings plus the prices of the places on it, one total per currency" }),
  share_url: z.string().nullable().openapi({ description: "The read-only page anyone with the link can open; null when it is off" }),
}).openapi("TripDetail");

type TripRow = z.infer<typeof Trip> & { share_token: string | null };
type DayRow = Omit<z.infer<typeof Day>, "stops">;
type StopRow = z.infer<typeof Stop>;
type BookingRow = z.infer<typeof Booking>;

// ── Route helpers ──────────────────────────────────────────────────

const Id = z.object({ id: z.coerce.number().int().positive() });
const json = <T extends z.ZodTypeAny>(schema: T) => ({ content: { "application/json": { schema } } });
const body = <T extends z.ZodTypeAny>(schema: T) => ({ required: true as const, ...json(schema) });
const ok = <T extends z.ZodTypeAny>(description: string, schema: T) => ({ description, ...json(schema) });
const fail = (description: string) => ({ description, ...json(z.object({ error: z.string() })) });
const Done = z.object({ ok: z.literal(true) });

/** SET clause for the fields the caller sent. Empty text is stored as no text. */
function assignments(fields: Record<string, unknown>): { sql: string; params: unknown[] } | null {
  const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
  if (!entries.length) return null;
  return { sql: entries.map(([k]) => `${k} = ?`).join(", "), params: entries.map(([, v]) => (v === "" ? null : v)) };
}

const orNull = <T,>(v: T | null | undefined | ""): T | null => (v === undefined || v === "" ? null : v);

// ── Reads ──────────────────────────────────────────────────────────

const STOP_SELECT = `
  SELECT s.*,
    p.name AS poi_name, p.lat AS poi_lat, p.lng AS poi_lng, p.address AS poi_address, p.link AS poi_link,
    p.image_url AS poi_image_url,
    p.price AS poi_price, p.currency AS poi_currency, p.visited AS poi_visited, p.favorite AS poi_favorite,
    cat.name AS category_name, cat.color AS category_color, cat.icon AS category_icon
  FROM day_stops s
  LEFT JOIN pois p ON p.id = s.poi_id
  LEFT JOIN categories cat ON cat.id = p.category_id
`;

const getTripRow = (id: number) => get<TripRow>("SELECT * FROM trips WHERE id = ?", [id]);
const getDays = (tripId: number) => query<DayRow>("SELECT * FROM trip_days WHERE trip_id = ? ORDER BY day_index, id", [tripId]);
const getStop = (id: number) => get<StopRow>(`${STOP_SELECT} WHERE s.id = ?`, [id]);

/** Everything on one trip. The shared page reads it too, and drops what it must not show. */
export async function loadTrip(trip: TripRow) {
  const [days, stops, bookings, currency] = await Promise.all([
    getDays(trip.id),
    query<StopRow>(
      `${STOP_SELECT} WHERE s.day_id IN (SELECT id FROM trip_days WHERE trip_id = ?) ORDER BY s.day_id, s.sort_order, s.id`,
      [trip.id],
    ),
    query<BookingRow>(
      "SELECT * FROM bookings WHERE trip_id = ? ORDER BY start_date IS NULL, start_date, start_time IS NULL, start_time, id",
      [trip.id],
    ),
    get<{ value: string }>("SELECT value FROM settings WHERE key = 'currency'"),
  ]);
  const byDay = new Map<number, StopRow[]>();
  for (const s of stops) byDay.set(s.day_id, [...(byDay.get(s.day_id) ?? []), s]);
  return {
    days: days.map((d) => ({ ...d, stops: byDay.get(d.id) ?? [] })),
    bookings,
    costs: sumCosts(
      [...bookings, ...stops.map((s) => ({ price: s.poi_price, currency: s.poi_currency }))],
      currency?.value || "USD",
    ),
  };
}

async function tripDetail(c: Context, row: TripRow): Promise<z.infer<typeof TripDetail>> {
  const { share_token, ...trip } = row;
  return { ...trip, ...(await loadTrip(row)), share_url: share_token ? `${publicOrigin(c)}/t/${share_token}` : null };
}

// ── Days follow the trip's dates ───────────────────────────────────

async function insertDays(tripId: number, firstIndex: number, dates: Array<string | null>): Promise<void> {
  // 25 rows of three values stay under the 100-parameter limit of a statement.
  for (let i = 0; i < dates.length; i += 25) {
    const chunk = dates.slice(i, i + 25);
    await run(
      `INSERT INTO trip_days (trip_id, day_index, date) VALUES ${chunk.map(() => "(?, ?, ?)").join(", ")}`,
      chunk.flatMap((d, j) => [tripId, firstIndex + i + j, d]),
    );
  }
}

/** Why these dates cannot be a trip's, or null. */
function datesProblem(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  const span = daysBetween(start, end) + 1;
  if (span < 1) return "The trip ends before it starts.";
  if (span > MAX_DAYS) return `A trip can have up to ${MAX_DAYS} days; these dates make ${span}.`;
  return null;
}

/**
 * Give the trip one day per date, and move the days it has with its start.
 * Never deletes a day that holds anything: it says which one is in the way.
 */
async function planDays(trip: TripRow, start: string | null, end: string | null): Promise<{ problem: string } | { apply: () => Promise<void> }> {
  const days = await getDays(trip.id);
  if (!start) return { apply: async () => {} };

  const dates = days.map((d) => d.date);
  const next = redate(dates, trip.start_date, start);
  const span = end ? daysBetween(start, end) + 1 : days.length;
  // A trip planned with gaps between its days keeps exactly the days it has.
  const gapped = !isConsecutive(dates);

  const extra = gapped ? [] : days.slice(span);
  if (extra.length) {
    const used = await query<{ day_id: number }>(
      "SELECT DISTINCT day_id FROM day_stops WHERE day_id IN (SELECT id FROM trip_days WHERE trip_id = ?)",
      [trip.id],
    );
    const withStops = new Set(used.map((r) => r.day_id));
    const kept = extra.filter((d) => withStops.has(d.id) || d.title || d.notes);
    if (kept.length) {
      const names = kept.map((d) => d.day_index).join(", ");
      return { problem: `These dates leave out day ${names}, which already has a plan. Move or delete it first.` };
    }
  }

  return {
    apply: async () => {
      for (const d of extra) await run("DELETE FROM trip_days WHERE id = ?", [d.id]);
      const left = days.length - extra.length;
      for (let i = 0; i < left; i++) {
        if (next[i] !== days[i].date) await run("UPDATE trip_days SET date = ? WHERE id = ?", [next[i], days[i].id]);
      }
      if (!gapped && span > days.length) {
        const from = days.length;
        await insertDays(trip.id, from + 1, Array.from({ length: span - from }, (_, i) => addDays(start, from + i)));
      }
    },
  };
}

/** After a day goes: number the rest from 1, and close the gap it left in the dates. */
async function closeGap(tripId: number, wereConsecutive: boolean): Promise<void> {
  const [trip, days] = await Promise.all([getTripRow(tripId), getDays(tripId)]);
  if (!trip) return;
  const dated = wereConsecutive && !!trip.start_date;
  for (const [i, d] of days.entries()) {
    const on = dated ? addDays(trip.start_date!, i) : d.date;
    if (d.day_index !== i + 1 || d.date !== on) {
      await run("UPDATE trip_days SET day_index = ?, date = ? WHERE id = ?", [i + 1, on, d.id]);
    }
  }
  if (dated && trip.end_date && days.length) {
    await run("UPDATE trips SET end_date = ? WHERE id = ?", [addDays(trip.start_date!, days.length - 1), tripId]);
  }
}

// ── Routes ─────────────────────────────────────────────────────────

export function registerTrips(app: App) {
  // ── Trips

  app.openapi(
    createRoute({
      method: "get",
      path: "/api/trips",
      tags: ["Trips"],
      summary: "Trips: upcoming first, then undated ideas, then past ones",
      request: { query: PageQuery },
      responses: {
        200: ok("A page of trips", z.object({ trips: z.array(TripSummary), total: z.number(), page: z.number(), limit: z.number() })),
      },
    }),
    async (c) => {
      const { page, limit, offset, search } = pageParams(c.req.valid("query"));
      const where = search ? "WHERE t.title LIKE ? OR t.destination LIKE ?" : "";
      const params = search ? [`%${search}%`, `%${search}%`] : [];
      const [count, trips] = await Promise.all([
        get<{ n: number }>(`SELECT COUNT(*) AS n FROM trips t ${where}`, params),
        query<TripRow & { day_count: number; stop_count: number; booking_count: number }>(
          `SELECT t.*,
             (SELECT COUNT(*) FROM trip_days d WHERE d.trip_id = t.id) AS day_count,
             (SELECT COUNT(*) FROM day_stops s JOIN trip_days d ON d.id = s.day_id WHERE d.trip_id = t.id) AS stop_count,
             (SELECT COUNT(*) FROM bookings b WHERE b.trip_id = t.id) AS booking_count
           FROM trips t ${where}
           ORDER BY
             CASE WHEN COALESCE(t.end_date, t.start_date) >= date('now') THEN 0 WHEN t.start_date IS NULL THEN 1 ELSE 2 END,
             CASE WHEN COALESCE(t.end_date, t.start_date) >= date('now') THEN t.start_date END,
             t.start_date DESC, t.created_at DESC
           LIMIT ? OFFSET ?`,
          [...params, limit, offset],
        ),
      ]);

      const points = await query<{ trip_id: number; image_url: string | null } & Point>(
        `SELECT d.trip_id, p.lat, p.lng, p.image_url
         FROM day_stops s JOIN trip_days d ON d.id = s.day_id JOIN pois p ON p.id = s.poi_id
         WHERE d.trip_id IN (SELECT value FROM json_each(?))
         ORDER BY d.trip_id, d.day_index, s.sort_order`,
        [JSON.stringify(trips.map((t) => t.id))],
      );
      const routes = new Map(trips.map((t) => [t.id, { route: [] as Array<[number, number]>, photos: [] as string[] }]));
      for (const p of points) {
        const { route, photos } = routes.get(p.trip_id)!;
        if (route.length < 40) route.push([p.lat, p.lng]);
        if (p.image_url && photos.length < 3 && !photos.includes(p.image_url)) photos.push(p.image_url);
      }

      return c.json(
        { trips: trips.map(({ share_token: _, ...t }) => ({ ...t, ...routes.get(t.id)! })), total: count?.n ?? 0, page, limit },
        200,
      );
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/api/trips/{id}",
      tags: ["Trips"],
      summary: "One trip: its days with their stops in order, its bookings and its costs",
      request: { params: Id },
      responses: { 200: ok("The trip", z.object({ trip: TripDetail })), 404: fail("No such trip") },
    }),
    async (c) => {
      const row = await getTripRow(c.req.valid("param").id);
      if (!row) return c.json({ error: "Trip not found" }, 404);
      return c.json({ trip: await tripDetail(c, row) }, 200);
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/api/trips",
      tags: ["Trips"],
      summary: "Create a trip. With a start and an end date it comes back with one day per date",
      request: { body: body(TripInput) },
      responses: { 201: ok("The new trip, its days included", z.object({ trip: TripDetail })), 400: fail("Not a valid trip") },
    }),
    async (c) => {
      const d = c.req.valid("json");
      const start = orNull(d.start_date);
      const end = orNull(d.end_date);
      const problem = datesProblem(start, end);
      if (problem) return c.json({ error: problem }, 400);
      const { lastInsertRowid } = await run(
        "INSERT INTO trips (title, destination, start_date, end_date, cover_url, notes, color) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [d.title, orNull(d.destination), start, end, orNull(d.cover_url), orNull(d.notes), d.color || "sky"],
      );
      const id = Number(lastInsertRowid);
      if (start && end) await insertDays(id, 1, Array.from({ length: daysBetween(start, end) + 1 }, (_, i) => addDays(start, i)));
      return c.json({ trip: await tripDetail(c, (await getTripRow(id))!) }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/api/trips/{id}",
      tags: ["Trips"],
      summary: "Change a trip. New dates move its days with them and add the missing ones; bookings keep their own dates",
      request: { params: Id, body: body(TripInput.partial()) },
      responses: {
        200: ok("The trip", z.object({ trip: TripDetail })),
        400: fail("Nothing to change, or dates that cannot be a trip's"),
        404: fail("No such trip"),
        409: fail("The new dates leave out a day that has a plan"),
      },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const d = c.req.valid("json");
      const trip = await getTripRow(id);
      if (!trip) return c.json({ error: "Trip not found" }, 404);
      const set = assignments({ ...d, color: d.color || undefined });
      if (!set) return c.json({ error: "No fields" }, 400);

      const start = d.start_date === undefined ? trip.start_date : orNull(d.start_date);
      const end = d.end_date === undefined ? trip.end_date : orNull(d.end_date);
      if (start !== trip.start_date || end !== trip.end_date) {
        const problem = datesProblem(start, end);
        if (problem) return c.json({ error: problem }, 400);
        const plan = await planDays(trip, start, end);
        if ("problem" in plan) return c.json({ error: plan.problem }, 409);
        await plan.apply();
      }
      await run(`UPDATE trips SET ${set.sql} WHERE id = ?`, [...set.params, id]);
      if (d.cover_url !== undefined && d.cover_url !== trip.cover_url) await dropUpload(trip.cover_url);
      return c.json({ trip: await tripDetail(c, (await getTripRow(id))!) }, 200);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/api/trips/{id}",
      tags: ["Trips"],
      summary: "Delete a trip with its days, stops and bookings. Saved places stay",
      request: { params: Id },
      responses: { 200: ok("Deleted", Done), 404: fail("No such trip") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const trip = await getTripRow(id);
      const r = await run("DELETE FROM trips WHERE id = ?", [id]);
      if (!r.changes) return c.json({ error: "Trip not found" }, 404);
      await dropUpload(trip?.cover_url);
      return c.json({ ok: true as const }, 200);
    },
  );

  // ── Sharing

  app.openapi(
    createRoute({
      method: "post",
      path: "/api/trips/{id}/share",
      tags: ["Sharing"],
      summary: "Turn on the read-only page and return its link. Anyone with the link can open it; it never shows confirmation numbers or prices",
      request: { params: Id },
      responses: { 200: ok("The link", z.object({ share_url: z.string() })), 404: fail("No such trip") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const trip = await getTripRow(id);
      if (!trip) return c.json({ error: "Trip not found" }, 404);
      let token = trip.share_token;
      if (!token) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        await run("UPDATE trips SET share_token = ? WHERE id = ?", [token, id]);
      }
      return c.json({ share_url: `${publicOrigin(c)}/t/${token}` }, 200);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/api/trips/{id}/share",
      tags: ["Sharing"],
      summary: "Turn the page off. The old link stops working for good; sharing again makes a new one",
      request: { params: Id },
      responses: { 200: ok("Off", Done), 404: fail("No such trip") },
    }),
    async (c) => {
      const r = await run("UPDATE trips SET share_token = NULL WHERE id = ?", [c.req.valid("param").id]);
      if (!r.changes) return c.json({ error: "Trip not found" }, 404);
      return c.json({ ok: true as const }, 200);
    },
  );

  // ── Days

  app.openapi(
    createRoute({
      method: "post",
      path: "/api/trips/{id}/days",
      tags: ["Days"],
      summary: "Add a day at the end. A dated trip already has its days: patch those. Sending the date of an empty day fills that day in",
      request: { params: Id, body: body(DayInput) },
      responses: {
        200: ok("The empty day that already had this date, filled in", z.object({ day: Day })),
        201: ok("The new day", z.object({ day: Day })),
        400: fail("Not a valid day"),
        404: fail("No such trip"),
      },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const d = c.req.valid("json");
      const trip = await getTripRow(id);
      if (!trip) return c.json({ error: "Trip not found" }, 404);
      const days = await getDays(id);
      if (days.length >= MAX_DAYS) return c.json({ error: `A trip can have up to ${MAX_DAYS} days.` }, 400);

      const wanted = orNull(d.date);
      const same = wanted ? days.find((x) => x.date === wanted && !x.title && !x.notes) : undefined;
      if (same && !(await get("SELECT id FROM day_stops WHERE day_id = ? LIMIT 1", [same.id]))) {
        await run("UPDATE trip_days SET title = ?, notes = ? WHERE id = ?", [orNull(d.title), orNull(d.notes), same.id]);
        return c.json({ day: (await get<DayRow>("SELECT * FROM trip_days WHERE id = ?", [same.id]))! }, 200);
      }

      const last = days[days.length - 1];
      const on = wanted ?? (last?.date ? addDays(last.date, 1) : trip.start_date && !days.length ? trip.start_date : null);
      const { lastInsertRowid } = await run(
        "INSERT INTO trip_days (trip_id, day_index, date, title, notes) VALUES (?, ?, ?, ?, ?)",
        [id, (last?.day_index ?? 0) + 1, on, orNull(d.title), orNull(d.notes)],
      );
      if (on && trip.end_date && on > trip.end_date) await run("UPDATE trips SET end_date = ? WHERE id = ?", [on, id]);
      return c.json({ day: (await get<DayRow>("SELECT * FROM trip_days WHERE id = ?", [Number(lastInsertRowid)]))! }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/api/days/{id}",
      tags: ["Days"],
      summary: "Name a day, write its notes, or give it a date",
      request: { params: Id, body: body(DayInput.extend({ day_index: z.number().int().min(1).optional() })) },
      responses: { 200: ok("The day", z.object({ day: Day })), 400: fail("Nothing to change"), 404: fail("No such day") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const set = assignments(c.req.valid("json"));
      if (!set) return c.json({ error: "No fields" }, 400);
      await run(`UPDATE trip_days SET ${set.sql} WHERE id = ?`, [...set.params, id]);
      const day = await get<DayRow>("SELECT * FROM trip_days WHERE id = ?", [id]);
      return day ? c.json({ day }, 200) : c.json({ error: "Day not found" }, 404);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/api/days/{id}",
      tags: ["Days"],
      summary: "Delete a day and its stops. The days after it move one day earlier, and so does the trip's end",
      request: { params: Id },
      responses: { 200: ok("Deleted", Done), 404: fail("No such day") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const day = await get<DayRow>("SELECT * FROM trip_days WHERE id = ?", [id]);
      if (!day) return c.json({ error: "Day not found" }, 404);
      const before = await getDays(day.trip_id);
      await run("DELETE FROM trip_days WHERE id = ?", [id]);
      await closeGap(day.trip_id, isConsecutive(before.map((d) => d.date)));
      return c.json({ ok: true as const }, 200);
    },
  );

  // ── Stops

  app.openapi(
    createRoute({
      method: "post",
      path: "/api/days/{id}/stops",
      tags: ["Stops"],
      summary: "Add a stop at the end of a day: a saved place by poi_id, or a title for anything that is not one",
      request: { params: Id, body: body(StopInput) },
      responses: { 201: ok("The stop", z.object({ stop: Stop })), 400: fail("Not a valid stop"), 404: fail("No such day") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const d = c.req.valid("json");
      if (!(await get("SELECT id FROM trip_days WHERE id = ?", [id]))) return c.json({ error: "Day not found" }, 404);
      if (!d.poi_id && !d.title) return c.json({ error: "Give the stop a poi_id or a title." }, 400);
      if (d.poi_id && !(await get("SELECT id FROM pois WHERE id = ?", [d.poi_id]))) {
        return c.json({ error: `No saved place has the id ${d.poi_id}.` }, 400);
      }
      const next = await get<{ n: number }>("SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM day_stops WHERE day_id = ?", [id]);
      const { lastInsertRowid } = await run(
        "INSERT INTO day_stops (day_id, poi_id, title, sort_order, arrive_time, duration_min, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [id, d.poi_id ?? null, orNull(d.title), next?.n ?? 0, orNull(d.arrive_time), d.duration_min ?? null, orNull(d.note)],
      );
      return c.json({ stop: (await getStop(Number(lastInsertRowid)))! }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/api/stops/{id}",
      tags: ["Stops"],
      summary: "Change a stop's time, length, note or place",
      request: { params: Id, body: body(StopInput.extend({ sort_order: z.number().int().optional() })) },
      responses: { 200: ok("The stop", z.object({ stop: Stop })), 400: fail("Nothing to change"), 404: fail("No such stop") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const d = c.req.valid("json");
      const set = assignments(d);
      if (!set) return c.json({ error: "No fields" }, 400);
      if (d.poi_id && !(await get("SELECT id FROM pois WHERE id = ?", [d.poi_id]))) {
        return c.json({ error: `No saved place has the id ${d.poi_id}.` }, 400);
      }
      await run(`UPDATE day_stops SET ${set.sql} WHERE id = ?`, [...set.params, id]);
      const stop = await getStop(id);
      return stop ? c.json({ stop }, 200) : c.json({ error: "Stop not found" }, 404);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/api/stops/{id}",
      tags: ["Stops"],
      summary: "Take a stop off its day. The saved place stays",
      request: { params: Id },
      responses: { 200: ok("Removed", Done), 404: fail("No such stop") },
    }),
    async (c) => {
      const r = await run("DELETE FROM day_stops WHERE id = ?", [c.req.valid("param").id]);
      if (!r.changes) return c.json({ error: "Stop not found" }, 404);
      return c.json({ ok: true as const }, 200);
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/api/days/{id}/reorder",
      tags: ["Stops"],
      summary: "Set a day's stops, in order. A stop from another day of the same trip moves here",
      request: { params: Id, body: body(z.object({ stop_ids: z.array(z.number().int()).max(200) })) },
      responses: { 200: ok("The day's stops", z.object({ stops: z.array(Stop) })), 404: fail("No such day") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const day = await get<DayRow>("SELECT * FROM trip_days WHERE id = ?", [id]);
      if (!day) return c.json({ error: "Day not found" }, 404);
      const { stop_ids } = c.req.valid("json");
      // One statement, so a reorder never lands half done. It only reaches this trip's stops.
      await run(
        `UPDATE day_stops SET day_id = ?, sort_order = (SELECT key FROM json_each(?) WHERE value = day_stops.id)
         WHERE id IN (SELECT value FROM json_each(?)) AND day_id IN (SELECT id FROM trip_days WHERE trip_id = ?)`,
        [id, JSON.stringify(stop_ids), JSON.stringify(stop_ids), day.trip_id],
      );
      return c.json({ stops: await query<StopRow>(`${STOP_SELECT} WHERE s.day_id = ? ORDER BY s.sort_order, s.id`, [id]) }, 200);
    },
  );

  // ── Bookings

  app.openapi(
    createRoute({
      method: "post",
      path: "/api/trips/{id}/bookings",
      tags: ["Bookings"],
      summary: "Add what is already reserved: a flight, a stay, a ticket. It shows on the day it starts",
      request: { params: Id, body: body(BookingInput) },
      responses: { 201: ok("The booking", z.object({ booking: Booking })), 400: fail("Not a valid booking"), 404: fail("No such trip") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const d = c.req.valid("json");
      if (!(await getTripRow(id))) return c.json({ error: "Trip not found" }, 404);
      const { lastInsertRowid } = await run(
        `INSERT INTO bookings (trip_id, type, title, start_date, start_time, end_date, end_time, location, end_location,
           confirmation, price, currency, link, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, d.type, d.title, orNull(d.start_date), orNull(d.start_time), orNull(d.end_date), orNull(d.end_time),
          orNull(d.location), orNull(d.end_location), orNull(d.confirmation), d.price ?? null, orNull(d.currency),
          orNull(d.link), orNull(d.note),
        ],
      );
      return c.json({ booking: (await get<BookingRow>("SELECT * FROM bookings WHERE id = ?", [Number(lastInsertRowid)]))! }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/api/bookings/{id}",
      tags: ["Bookings"],
      summary: "Change a booking",
      request: { params: Id, body: body(BookingInput.extend({ type: z.enum(BOOKING_TYPES) }).partial()) },
      responses: { 200: ok("The booking", z.object({ booking: Booking })), 400: fail("Nothing to change"), 404: fail("No such booking") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      const set = assignments(c.req.valid("json"));
      if (!set) return c.json({ error: "No fields" }, 400);
      await run(`UPDATE bookings SET ${set.sql} WHERE id = ?`, [...set.params, id]);
      const booking = await get<BookingRow>("SELECT * FROM bookings WHERE id = ?", [id]);
      return booking ? c.json({ booking }, 200) : c.json({ error: "Booking not found" }, 404);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/api/bookings/{id}",
      tags: ["Bookings"],
      summary: "Delete a booking from the plan. It cancels nothing with the airline or hotel",
      request: { params: Id },
      responses: { 200: ok("Deleted", Done), 404: fail("No such booking") },
    }),
    async (c) => {
      const r = await run("DELETE FROM bookings WHERE id = ?", [c.req.valid("param").id]);
      if (!r.changes) return c.json({ error: "Booking not found" }, 404);
      return c.json({ ok: true as const }, 200);
    },
  );
}
