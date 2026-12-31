/**
 * A trip's read-only page: /t/<token>.
 *
 * For whoever is travelling, not for whoever is planning: it opens on a phone
 * without an account, and prints. It is one HTML document with nothing to fetch.
 *
 * Anyone holding the link can read it, so it leaves out what a stranger could
 * use: confirmation numbers, and what anything costs.
 */
import { get } from "./db";
import type { App } from "./index";
import { loadTrip } from "./trips";
import { buildTimeline, directionsUrl, formatKm, isTransport, momentLabel, type Point } from "../shared/itinerary";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);

/** Only web links: a saved "javascript:" address must not run on the page. */
const webLink = (url: string | null) => (url && /^https?:\/\//i.test(url) ? url : null);

const day = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });

function dateRange(start: string | null, end: string | null): string {
  if (!start) return "";
  const long: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };
  return !end || end === start ? day(start, long) : `${day(start, { day: "numeric", month: "long" })} to ${day(end, long)}`;
}

const length = (min: number | null) =>
  min ? [Math.floor(min / 60) ? `${Math.floor(min / 60)}h` : "", min % 60 ? `${min % 60}m` : ""].filter(Boolean).join(" ") : "";

const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

export function registerShare(app: App) {
  app.get("/t/:token", async (c) => {
    const token = c.req.param("token");
    const trip = token.length >= 16 ? await get<Parameters<typeof loadTrip>[0]>("SELECT * FROM trips WHERE share_token = ?", [token]) : null;
    if (!trip) {
      return c.html(page("Link not active", `<h1>This link is not active</h1><p class="lead">Ask whoever sent it for a new one.</p>`), 404, HEADERS);
    }

    const { days, bookings } = await loadTrip(trip);
    const sections = days.map((d) => {
      const entries = buildTimeline(d.date, d.stops, bookings);
      const points = d.stops.flatMap((s): Point[] => (s.poi_lat != null && s.poi_lng != null ? [{ lat: s.poi_lat, lng: s.poi_lng }] : []));
      const route = points.length > 1 ? directionsUrl(points) : null;

      const rows = entries.map((e) => {
        if (e.kind === "booking") {
          const b = e.booking;
          const moment = momentLabel(b.type, e.moment);
          const journey = isTransport(b.type) && b.location && b.end_location ? `${b.location} to ${b.end_location}` : b.location;
          const arrives = e.moment === "start" && isTransport(b.type) && b.type !== "car" && b.end_time ? `Arrives ${b.end_time}` : "";
          return row(e.time, `${moment ? `${moment}: ` : ""}${b.title}`, [journey, arrives]);
        }
        const s = e.stop;
        const name = s.poi_name ?? s.title ?? "A place no longer saved";
        const at = s.poi_lat != null && s.poi_lng != null ? directionsUrl([{ lat: s.poi_lat, lng: s.poi_lng }]) : null;
        const facts = [s.poi_address, length(s.duration_min), e.legKm != null ? `${formatKm(e.legKm)} from the last stop` : ""];
        return row(s.arrive_time, name, facts, { note: s.note, map: at, link: webLink(s.poi_link) });
      });

      return `<section>
  <h2><span>Day ${d.day_index}</span>${d.title ? ` ${esc(d.title)}` : ""}</h2>
  <p class="when">${d.date ? esc(day(d.date, { weekday: "long", day: "numeric", month: "long" })) : ""}${
    route ? `${d.date ? " · " : ""}<a href="${esc(route)}" target="_blank" rel="noreferrer">Route in Google Maps</a>` : ""
  }</p>
  ${d.notes ? `<p class="note">${esc(d.notes)}</p>` : ""}
  ${rows.length ? `<ol>${rows.join("")}</ol>` : `<p class="open">Nothing planned yet.</p>`}
</section>`;
    });

    const when = dateRange(trip.start_date, trip.end_date);
    return c.html(
      page(
        trip.title,
        `<header>
  <h1>${esc(trip.title)}</h1>
  <p class="lead">${[trip.destination, when].filter((x): x is string => !!x).map(esc).join(" · ")}</p>
  ${trip.notes ? `<p class="note">${esc(trip.notes)}</p>` : ""}
</header>
${sections.join("\n") || `<p class="open">The days are not planned yet.</p>`}`,
      ),
      200,
      HEADERS,
    );
  });
}

function row(
  time: string | null,
  name: string,
  facts: Array<string | null>,
  more: { note?: string | null; map?: string | null; link?: string | null } = {},
): string {
  const links = [
    more.map ? `<a href="${esc(more.map)}" target="_blank" rel="noreferrer">Map</a>` : "",
    more.link ? `<a href="${esc(more.link)}" target="_blank" rel="noreferrer">Website</a>` : "",
  ].filter(Boolean);
  const line = facts.filter((x): x is string => !!x).map(esc);
  return `<li><time>${time ? esc(time) : ""}</time><div>
  <strong>${esc(name)}</strong>
  ${line.length || links.length ? `<p class="facts">${[...line, ...links].join(" · ")}</p>` : ""}
  ${more.note ? `<p class="note">${esc(more.note)}</p>` : ""}
</div></li>`;
}

function page(title: string, main: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<style>
:root { color-scheme: light dark; --canvas: oklch(0.955 0.004 85); --card: oklch(1 0 0); --ink: oklch(0.22 0.002 85); --muted: oklch(0.5 0.005 85); --border: oklch(0.915 0.007 85); --rule: oklch(0.958 0 0); }
@media (prefers-color-scheme: dark) { :root { --canvas: oklch(0.19 0.003 85); --card: oklch(0.235 0.004 85); --ink: oklch(0.95 0.002 85); --muted: oklch(0.8 0.007 85); --border: oklch(0.31 0.003 85); --rule: oklch(0.26 0.003 85); } }
* { box-sizing: border-box; margin: 0; }
body { background: var(--canvas); color: var(--ink); font: 400 1rem/1.5 Inter, system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; }
main { max-width: 42rem; margin: 0 auto; padding: 2rem 1rem 4rem; }
header { margin-bottom: 1.5rem; }
h1 { font-size: 1.625rem; line-height: 1.2; letter-spacing: -0.01em; font-weight: 600; overflow-wrap: anywhere; }
.lead { margin-top: .25rem; color: var(--muted); }
section { margin-top: 1rem; padding: 1rem 1.25rem .25rem; background: var(--card); border-radius: .75rem; box-shadow: inset 0 0 0 1px var(--border); }
h2 { font-size: 1.0625rem; line-height: 1.3; font-weight: 600; overflow-wrap: anywhere; }
h2 span { color: var(--muted); font-weight: 500; margin-right: .25rem; }
.when, .facts { color: var(--muted); font-size: .875rem; overflow-wrap: anywhere; }
.note { margin-top: .375rem; font-size: .9375rem; white-space: pre-wrap; overflow-wrap: anywhere; }
.open { padding: .75rem 0; color: var(--muted); }
a { color: inherit; text-underline-offset: .125rem; }
ol { list-style: none; padding: 0; margin: .75rem -1.25rem 0; }
li { display: flex; gap: .875rem; padding: .75rem 1.25rem; border-top: 1px solid var(--rule); }
li > div { min-width: 0; flex: 1; }
time { flex: 0 0 3rem; font-variant-numeric: tabular-nums; font-size: .9375rem; color: var(--muted); }
strong { font-weight: 600; overflow-wrap: anywhere; }
@media print { :root { color-scheme: light; --canvas: white; --card: white; } main { padding: 0; max-width: none; } section { break-inside: avoid-page; } li { break-inside: avoid; } }
</style>
</head>
<body><main>
${main}
</main></body>
</html>`;
}
