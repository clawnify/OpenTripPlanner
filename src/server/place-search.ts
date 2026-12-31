/** One place at a time, by name or by spot, from Nominatim. Its rules: name the app, keep the answers, never search as someone types. */
import type { Point } from "../shared/itinerary";
import { readPlaces, type FoundPlace } from "../shared/places";

const HOST = "https://nominatim.openstreetmap.org";
const HEADERS = { "User-Agent": "OpenTripPlanner (github.com/clawnify/OpenTripPlanner)" };
/** How far around a spot counts as near, in degrees: about a city and its surroundings. */
const NEAR = 0.5;

async function ask(path: string, params: Record<string, string>): Promise<FoundPlace[]> {
  const query = new URLSearchParams({ ...params, format: "geocodejson", addressdetails: "1", "accept-language": "en" });
  const res = await fetch(`${HOST}${path}?${query}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(6000),
    cf: { cacheTtl: 86_400, cacheEverything: true },
  } as RequestInit);
  if (!res.ok) throw new Error(`Place search answered ${res.status}`);
  return readPlaces(await res.json());
}

export async function findPlaces(q: string, near: Point | null): Promise<FoundPlace[]> {
  // Prefers that area, without leaving out the rest of the world.
  const bias: Record<string, string> = near
    ? { viewbox: [near.lng - NEAR, near.lat + NEAR, near.lng + NEAR, near.lat - NEAR].map((n) => n.toFixed(2)).join(",") }
    : {};
  return (await ask("/search", { q, limit: "8", ...bias })).slice(0, 5);
}

export async function placeAt(at: Point): Promise<FoundPlace | null> {
  return (await ask("/reverse", { lat: String(at.lat), lon: String(at.lng) }))[0] ?? null;
}
