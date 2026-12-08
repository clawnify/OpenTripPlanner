import L from "leaflet";
import { categoryFamily } from "@/lib/utils";

export interface PoiPinOptions {
  color?: string | null;
  /** Photo preview shown inside the circle; falls back to a colored disc + initial. */
  imageUrl?: string | null;
  name?: string | null;
  visited?: boolean;
  /** Circle diameter in px (default 42; the trip mini-map uses a smaller dot). */
  size?: number;
}

const escapeAttr = (s: string) => s.replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** A circular photo-preview pin as a Leaflet divIcon — the place's image inside a
 *  ring in its category's family: the solid ring around the tint, the initial in
 *  the family's text colour, so it reads in light and dark. Just a circle,
 *  centred on its coordinate (no pointer tip). No marker image assets, so it's
 *  bundler-safe. */
export function poiDivIcon(opts: PoiPinOptions): L.DivIcon {
  const n = categoryFamily(opts.color);
  const size = opts.size ?? 42;
  const initial = (opts.name?.trim()?.[0] ?? "").toUpperCase();

  const inner = opts.imageUrl
    ? `<span class="poi-pin-img" style="background-image:url('${escapeAttr(opts.imageUrl)}')"></span>`
    : `<span class="poi-pin-letter">${initial}</span>`;

  const check = opts.visited
    ? `<span class="poi-pin-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>`
    : "";

  return L.divIcon({
    className: "",
    html:
      `<div class="poi-pin-wrap${opts.visited ? " is-visited" : ""}" style="--pin:var(--cat-${n}-solid);--pin-fill:var(--cat-${n}-tint);--pin-ink:var(--cat-${n}-text);--pin-size:${size}px">` +
      `<span class="poi-pin-circle">${inner}</span>${check}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}
