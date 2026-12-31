/**
 * The itinerary's arithmetic: day dates, the order a day reads in, distances
 * and costs. Pure functions, shared by the API, the trip page and the shared
 * page, so the three can never disagree.
 */

/** A trip can hold this many days: past it, a mistyped year is likelier than a trip. */
export const MAX_DAYS = 90;

const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** A real calendar date as YYYY-MM-DD ("2027-02-30" is not one). */
export function isDate(v: string | null | undefined): v is string {
  if (!v || !DATE_RE.test(v)) return false;
  const t = utc(v);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

export function addDays(iso: string, n: number): string {
  return new Date(utc(iso) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from a to b; negative when b is earlier. */
export function daysBetween(a: string, b: string): number {
  return Math.round((utc(b) - utc(a)) / DAY_MS);
}

/** Every day follows the one before it. An undated day counts as the date that would fit there. */
export function isConsecutive(dates: ReadonlyArray<string | null>): boolean {
  const first = dates.findIndex((d) => d);
  return dates.every((d, i) => !d || daysBetween(dates[first]!, d) === i - first);
}

/**
 * The dates a trip's days take when its start moves. Days that ran one after
 * another still do, from the new start. A trip planned with gaps (two cities, a
 * week apart) keeps its gaps and moves as a whole.
 */
export function redate(dates: ReadonlyArray<string | null>, oldStart: string | null, newStart: string): Array<string | null> {
  if (isConsecutive(dates) || !oldStart) return dates.map((_, i) => addDays(newStart, i));
  const shift = daysBetween(oldStart, newStart);
  return dates.map((d) => (d ? addDays(d, shift) : null));
}

// ── Distance ────────────────────────────────────────────────────────

export interface Point {
  lat: number;
  lng: number;
}

/** Straight-line distance in km. Not a route: streets are always longer. */
export function distanceKm(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatKm(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString("en")} km`;
}

/** Google Maps takes nine places between the first and the last. */
const MAX_WAYPOINTS = 9;

/** The day's route in Google Maps, in order. Null when there is nowhere to go. */
export function directionsUrl(points: ReadonlyArray<Point>): string | null {
  if (points.length === 0) return null;
  const at = (p: Point) => `${p.lat},${p.lng}`;
  if (points.length === 1) return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: at(points[0]) })}`;
  const params = new URLSearchParams({ api: "1", origin: at(points[0]), destination: at(points[points.length - 1]) });
  const between = points.slice(1, -1).slice(0, MAX_WAYPOINTS);
  if (between.length) params.set("waypoints", between.map(at).join("|"));
  return `https://www.google.com/maps/dir/?${params}`;
}

// ── A day, in the order it happens ──────────────────────────────────

export interface TimelineStop {
  arrive_time: string | null;
  duration_min: number | null;
  poi_lat?: number | null;
  poi_lng?: number | null;
}

export interface TimelineBooking {
  type: string;
  start_date: string | null;
  start_time: string | null;
  end_date: string | null;
  end_time: string | null;
}

export type TimelineEntry<S, B> =
  | {
      kind: "stop";
      stop: S;
      /** Its number on the map, from 1. */
      n: number;
      /** Straight-line km from the stop before it that is on the map. */
      legKm: number | null;
      /** It starts before a stop above it is over. */
      clash: boolean;
    }
  | { kind: "booking"; booking: B; moment: "start" | "end"; time: string | null };

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Bookings that finish on another day and are worth a line there. */
const ENDS_LATER = new Set(["stay", "car"]);

/**
 * A day's stops with its bookings between them. Stops keep the order the
 * planner gave them; a booking goes before the first stop that starts after it.
 * One without a time opens the day.
 */
export function buildTimeline<S extends TimelineStop, B extends TimelineBooking>(
  date: string | null,
  stops: ReadonlyArray<S>,
  bookings: ReadonlyArray<B>,
): TimelineEntry<S, B>[] {
  const out: TimelineEntry<S, B>[] = [];
  let last: Point | null = null;
  let freeAt: number | null = null;

  stops.forEach((stop, i) => {
    const here = stop.poi_lat != null && stop.poi_lng != null ? { lat: stop.poi_lat, lng: stop.poi_lng } : null;
    const at = stop.arrive_time ? minutes(stop.arrive_time) : null;
    out.push({
      kind: "stop",
      stop,
      n: i + 1,
      legKm: here && last ? distanceKm(last, here) : null,
      clash: at !== null && freeAt !== null && at < freeAt,
    });
    if (here) last = here;
    if (at !== null) freeAt = Math.max(freeAt ?? 0, at + (stop.duration_min ?? 0));
  });

  if (!date) return out;

  const events: Array<Extract<TimelineEntry<S, B>, { kind: "booking" }>> = [];
  for (const booking of bookings) {
    if (booking.start_date === date) events.push({ kind: "booking", booking, moment: "start", time: booking.start_time });
    if (ENDS_LATER.has(booking.type) && booking.end_date === date && booking.end_date !== booking.start_date) {
      events.push({ kind: "booking", booking, moment: "end", time: booking.end_time });
    }
  }
  events.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));

  let untimed = 0;
  for (const e of events) {
    if (!e.time) {
      out.splice(untimed++, 0, e);
      continue;
    }
    const before = out.findIndex((x) => {
      const t = x.kind === "stop" ? x.stop.arrive_time : null;
      return !!t && t > e.time!;
    });
    out.splice(before === -1 ? out.length : before, 0, e);
  }
  return out;
}

/** What a day covers on foot or by car, as the crow flies. */
export function dayKm(entries: ReadonlyArray<TimelineEntry<unknown, unknown>>): number {
  return entries.reduce((sum, e) => sum + (e.kind === "stop" ? (e.legKm ?? 0) : 0), 0);
}

// ── Costs ───────────────────────────────────────────────────────────

export interface Cost {
  currency: string;
  amount: number;
}

/** One total per currency: adding euros to dollars would invent a number. */
export function sumCosts(items: ReadonlyArray<{ price: number | null; currency: string | null }>, fallback: string): Cost[] {
  const totals = new Map<string, number>();
  for (const { price, currency } of items) {
    if (!price) continue;
    const key = (currency || fallback).toUpperCase();
    totals.set(key, (totals.get(key) ?? 0) + price);
  }
  return [...totals].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => b.amount - a.amount);
}

// ── Bookings ────────────────────────────────────────────────────────

export const BOOKING_TYPES = ["flight", "train", "bus", "ferry", "car", "stay", "activity", "restaurant", "other"] as const;
export type BookingType = (typeof BOOKING_TYPES)[number];

export const BOOKING_LABEL: Record<BookingType, string> = {
  flight: "Flight",
  train: "Train",
  bus: "Bus",
  ferry: "Ferry",
  car: "Car",
  stay: "Stay",
  activity: "Activity",
  restaurant: "Restaurant",
  other: "Other",
};

/** Going from one place to another, so it has two ends. */
export const isTransport = (type: string) => type === "flight" || type === "train" || type === "bus" || type === "ferry" || type === "car";

/** "Check in", "Pick up": what a booking's line says on the day. */
export function momentLabel(type: string, moment: "start" | "end"): string | null {
  if (type === "stay") return moment === "start" ? "Check in" : "Check out";
  if (type === "car") return moment === "start" ? "Pick up" : "Drop off";
  return null;
}
