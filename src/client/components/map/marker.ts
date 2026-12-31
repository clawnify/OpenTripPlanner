import L from "leaflet";
import { PRINT, printTilt } from "../../../shared/prints";

export interface PinOptions {
  /** One of the category families: "0" to "9", or "neutral". */
  family: string;
  /** What stands in the pin: a stop's number, or a place's initial. */
  text: string;
  visited?: boolean;
  /** Shown above the pin as a printed photo. */
  photo?: { id: number; url: string; slide: number } | null;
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
 * A place on the map: a small pin in its colour, exactly on the spot. A place
 * with a photo also has the photo itself, printed: white border, wide at the
 * bottom, leaning a little, standing on its pin.
 */
export function placeIcon({ family, text, visited, photo, active }: PinOptions): L.DivIcon {
  const root = el("div", `place-pin${active ? " is-active" : ""}`);
  root.style.setProperty("--pin", `var(--cat-${family}-solid)`);
  root.style.setProperty("--pin-fill", `var(--cat-${family}-tint)`);
  root.style.setProperty("--pin-ink", `var(--cat-${family}-text)`);

  if (photo) {
    const print = el("div", "print");
    print.style.setProperty("--tilt", `${printTilt(photo.id)}deg`);
    print.style.setProperty("--slide", `${photo.slide}px`);
    const img = el("img", "print-photo") as HTMLImageElement;
    img.src = photo.url;
    img.alt = "";
    img.draggable = false;
    // A photo that will not load leaves the pin on its own, not a blank card.
    img.onerror = () => print.remove();
    print.appendChild(img);
    root.appendChild(print);
  }

  const dot = el("span", "place-dot");
  dot.textContent = text;
  root.appendChild(dot);

  if (visited) {
    const check = el("span", "place-check");
    check.innerHTML = CHECK;
    root.appendChild(check);
  }

  return L.divIcon({
    className: "",
    html: root,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, photo ? -(PRINT.height + PRINT.lift) : -12],
    tooltipAnchor: [14, 0],
  });
}

export const initial = (name: string) => (name.trim()[0] ?? "").toUpperCase();
