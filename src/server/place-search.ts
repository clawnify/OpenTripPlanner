/**
 * Places by name, and the name of a spot on the map, from OpenStreetMap data.
 * Photon (photon.komoot.io) is built for searching as someone types. Its terms
 * ask for fair use, so the client waits for a pause in the typing and answers
 * are kept for a day.
 */
import type { Point } from "../shared/itinerary";

const HOST = "https://photon.komoot.io";
const HEADERS = { "User-Agent": "OpenTripPlanner (github.com/clawnify/OpenTripPlanner)" };

export interface FoundPlace {
  name: string;
  /** Street, area and city, without the name. */
  address: string;
  /** Name and address on one line. */
  display_name: string;
  lat: number;
  lng: number;
  /** The category icon that suits it, when one clearly does. */
  icon: string | null;
}

interface Feature {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, string | undefined>;
}

const EAT = new Set(["restaurant", "cafe", "bar", "pub", "fast_food", "food_court", "ice_cream", "biergarten"]);
const SLEEP = new Set(["hotel", "hostel", "guest_house", "motel", "apartment", "chalet", "camp_site"]);

function iconFor(key = "", value = ""): string | null {
  if (SLEEP.has(value)) return "bed-double";
  if (EAT.has(value)) return "utensils";
  if (key === "shop" || value === "marketplace") return "shopping-bag";
  if (["tourism", "historic", "leisure", "natural"].includes(key)) return "camera";
  return null;
}

function toPlace(f: Feature): FoundPlace | null {
  const p = f.properties ?? {};
  const [lng, lat] = f.geometry?.coordinates ?? [];
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  const street = p.street ? [p.street, p.housenumber].filter(Boolean).join(" ") : undefined;
  const name = p.name ?? street ?? p.city ?? p.country;
  if (!name) return null;
  const parts = [street, p.postcode && p.city ? `${p.postcode} ${p.city}` : p.city ?? p.county ?? p.state, p.country];
  const address = [...new Set(parts.filter((x): x is string => !!x && x !== name))].join(", ");
  return { name, address, display_name: [name, address].filter(Boolean).join(", "), lat, lng, icon: iconFor(p.osm_key, p.osm_value) };
}

async function ask(path: string, params: Record<string, string>): Promise<FoundPlace[]> {
  const res = await fetch(`${HOST}${path}?${new URLSearchParams(params)}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(6000),
    cf: { cacheTtl: 86_400, cacheEverything: true },
  } as RequestInit);
  if (!res.ok) throw new Error(`Place search answered ${res.status}`);
  const data = (await res.json()) as { features?: Feature[] };
  const seen = new Set<string>();
  return (data.features ?? []).flatMap((f) => {
    const place = toPlace(f);
    // One building is often several entries: the shop, the street, the platform.
    if (!place || seen.has(place.display_name)) return [];
    seen.add(place.display_name);
    return [place];
  });
}

export async function findPlaces(q: string, near: Point | null): Promise<FoundPlace[]> {
  const bias: Record<string, string> = near ? { lat: near.lat.toFixed(2), lon: near.lng.toFixed(2) } : {};
  return (await ask("/api/", { q, limit: "8", lang: "en", ...bias })).slice(0, 5);
}

export async function placeAt(at: Point): Promise<FoundPlace | null> {
  return (await ask("/reverse", { lat: String(at.lat), lon: String(at.lng), lang: "en" }))[0] ?? null;
}
