import type { Point } from "../../shared/itinerary";
import { photonUrl, readPlaces, type FoundPlace } from "../../shared/places";

/** Places for what was typed so far. Asked from the browser: see shared/places. */
export async function findPlaces(q: string, near?: Point | null): Promise<FoundPlace[]> {
  try {
    const res = await fetch(photonUrl(q, near), { signal: AbortSignal.timeout(6000), referrerPolicy: "no-referrer" });
    if (!res.ok) throw new Error(String(res.status));
    return readPlaces(await res.json()).slice(0, 5);
  } catch {
    throw new Error("Place search can't be reached right now.");
  }
}
