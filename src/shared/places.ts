/**
 * Places by name, from OpenStreetMap data. Two services answer in nearly the
 * same GeoJSON, each where its rules and its servers allow it:
 * - Photon, asked by the browser as someone types. It refuses many hosting
 *   providers, so a server cannot rely on it.
 * - Nominatim, asked by the server for one lookup at a time. Its rules forbid
 *   searching as someone types.
 */
import type { Point } from "./itinerary";

/** A place found by name, not saved yet. */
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

type Props = Record<string, string | undefined>;
interface Feature {
  geometry?: { coordinates?: [number, number] };
  /** Photon's fields stand here; Nominatim keeps the same ones under `geocoding`. */
  properties?: Props | { geocoding?: Props };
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
  const props = f.properties ?? {};
  const p = (props.geocoding && typeof props.geocoding === "object" ? props.geocoding : props) as Props;
  const [lng, lat] = f.geometry?.coordinates ?? [];
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  const street = p.street ? [p.street, p.housenumber].filter(Boolean).join(" ") : undefined;
  const name = p.name || street || p.city || p.country;
  if (!name) return null;
  const parts = [street, p.postcode && p.city ? `${p.postcode} ${p.city}` : p.city || p.county || p.state, p.country];
  const address = [...new Set(parts.filter((x): x is string => !!x && x !== name))].join(", ");
  return { name, address, display_name: [name, address].filter(Boolean).join(", "), lat, lng, icon: iconFor(p.osm_key, p.osm_value) };
}

export function readPlaces(data: { features?: Feature[] }): FoundPlace[] {
  const seen = new Set<string>();
  return (data.features ?? []).flatMap((f) => {
    const place = toPlace(f);
    // One building is often several entries: the shop, the street, the platform.
    if (!place || seen.has(place.display_name)) return [];
    seen.add(place.display_name);
    return [place];
  });
}

/** The address Photon answers at, for what was typed so far. */
export function photonUrl(q: string, near?: Point | null): string {
  const bias: Record<string, string> = near ? { lat: near.lat.toFixed(2), lon: near.lng.toFixed(2) } : {};
  return `https://photon.komoot.io/api/?${new URLSearchParams({ q, limit: "8", lang: "en", ...bias })}`;
}
