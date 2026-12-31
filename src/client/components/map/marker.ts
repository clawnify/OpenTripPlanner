import L from "leaflet";
import { PRINT, printTilt } from "../../../shared/prints";

export interface PinOptions {
  /** One of the category families: "0" to "9", or "neutral". */
  family: string;
  /** What stands in the pin: a stop's number, or a place's initial. A photo stands without it. */
  text: string;
  visited?: boolean;
  /** The printed photo that is the pin, in place of the round one. */
  photo?: { id: number; url: string; slide: number; small: boolean; onBroken: () => void } | null;
  /** The row it belongs to is under the pointer. */
  active?: boolean;
}

const CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;

const el = (tag: string, className: string) => {
  const node = document.createElement(tag);
  node.className = className;
  return node;
};

/**
 * A place on the map. With a photo, the photo is the pin: a print with a white
 * border, wide at the bottom, leaning a little, its tip exactly on the spot.
 * Where photos crowd each other it is a small one, centred on the spot. Without
 * a photo, a small round pin in the place's colour.
 */
export function placeIcon({ family, text, visited, photo, active }: PinOptions): L.DivIcon {
  const root = el("div", `place-pin${active ? " is-active" : ""}`);
  const check = visited ? el("span", "place-check") : null;
  if (check) check.innerHTML = CHECK;

  if (photo) {
    root.style.setProperty("--tilt", `${printTilt(photo.id)}deg`);
    root.style.setProperty("--slide", `${photo.slide}px`);
    const print = el("div", photo.small ? "print print-small" : "print");
    const img = el("img", "print-photo") as HTMLImageElement;
    img.alt = "";
    img.draggable = false;
    img.onerror = photo.onBroken;
    img.src = photo.url;
    print.appendChild(img);
    if (check) print.appendChild(check);
    if (!photo.small) root.appendChild(el("span", "print-tip"));
    root.appendChild(print);
  } else {
    root.style.setProperty("--pin", `var(--cat-${family}-solid)`);
    root.style.setProperty("--pin-fill", `var(--cat-${family}-tint)`);
    root.style.setProperty("--pin-ink", `var(--cat-${family}-text)`);
    const dot = el("span", "place-dot");
    dot.textContent = text;
    root.appendChild(dot);
    if (check) root.appendChild(check);
  }

  return L.divIcon({
    className: "",
    html: root,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, photo && !photo.small ? -(PRINT.height + PRINT.lift) : -12],
    tooltipAnchor: [14, 0],
  });
}

export const initial = (name: string) => (name.trim()[0] ?? "").toUpperCase();
