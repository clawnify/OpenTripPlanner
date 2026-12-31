import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** A stored trip colour name ("sky", "teal"…) mapped to the nearest category
 *  family from DESIGN.md: tint (fill) / text / solid (dot, bar), generated at
 *  fixed lightness and chroma per role so every family reads equally vivid and
 *  every text-on-tint pair passes contrast. The names stay, so saved trips
 *  keep their colour. */
const family = (n: string) => ({
  bg: `bg-cat-${n}-tint`,
  border: `border-cat-${n}-solid`,
  text: `text-cat-${n}-text`,
  ring: `ring-cat-${n}-solid`,
  dot: `bg-cat-${n}-solid`,
});

export const colorPalette = {
  sky:     family("9"),
  emerald: family("7"),
  amber:   family("5"),
  rose:    family("3"),
  violet:  family("1"),
  fuchsia: family("2"),
  teal:    family("8"),
  orange:  family("4"),
  slate:   family("neutral"),
} as const;

export type ColorToken = keyof typeof colorPalette;

export const TRIP_COLORS: ColorToken[] = ["sky", "emerald", "amber", "rose", "violet", "fuchsia", "teal", "orange", "slate"];

export function colorClasses(token: string | null | undefined): typeof colorPalette[ColorToken] {
  return colorPalette[(token as ColorToken)] ?? colorPalette.sky;
}

/** The ten category families' hues (DESIGN.md → Colors), in stop order. */
const FAMILY_HUES = [265, 301, 337, 13, 49, 85, 121, 157, 193, 229];

/** A category's stored colour (a hex such as "#EA580C", picked in the editor or
 *  sent by the agent through the API) as the category family nearest its hue,
 *  so chips and pins draw from the tokens and read in light and dark. A colour
 *  with almost no hue (white, greys) is the neutral family. */
export function categoryFamily(color: string | null | undefined): string {
  let hex = (color ?? "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.replace(/./g, (c) => c + c);
  if (!/^[0-9a-f]{6}$/i.test(hex)) return "neutral";
  // sRGB → OKLab (Björn Ottosson's matrices), for the hue the tokens are built on.
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  if (Math.hypot(A, B) < 0.04) return "neutral";
  const hue = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  const distance = (h: number) => Math.abs(((hue - h + 540) % 360) - 180);
  let best = 0;
  FAMILY_HUES.forEach((h, i) => { if (distance(h) < distance(FAMILY_HUES[best])) best = i; });
  return String(best);
}

/** The colours offered in the category editor, one per family: the value saved
 *  is the family's solid as a hex, so the API keeps returning a plain colour
 *  and it maps straight back to the same family. */
export const CATEGORY_SWATCHES = ["#4977EC", "#9952ED", "#CD34B0", "#DE355D", "#C0632A", "#9D7B2A", "#768B2C", "#329562", "#32918E", "#2F8BB0"];

/** A day's colour on the map and in the plan: neighbours in the trip are far apart in hue. */
const DAY_FAMILIES = ["9", "4", "7", "1", "5", "3", "8", "2", "6", "0"];
export const dayFamily = (index: number): string => DAY_FAMILIES[index % DAY_FAMILIES.length];

/** Format an ISO date 'YYYY-MM-DD' (or datetime) to a short label. */
export function formatDate(iso: string | null | undefined, opts?: Intl.DateTimeFormatOptions): string {
  if (!iso) return "";
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, opts ?? { year: "numeric", month: "short", day: "numeric" });
}

/** "Sep 12 – 14, 2026" style range for a trip. */
export function formatDateRange(start: string | null | undefined, end: string | null | undefined): string {
  if (!start && !end) return "";
  if (start && !end) return formatDate(start);
  if (!start && end) return formatDate(end);
  if (start === end) return formatDate(start);
  return `${formatDate(start, { month: "short", day: "numeric" })} – ${formatDate(end)}`;
}

/** Format a number as currency. Uses USD by default. */
export function formatMoney(n: number | null | undefined, currency = "USD"): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const digits = Number.isInteger(n) ? 0 : 2;
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
  } catch {
    return `${n} ${currency}`; // a currency typed by hand that is no real code
  }
}

/** "1h 30m" from a minute count. */
export function formatDuration(min: number | null | undefined): string {
  if (!min || min <= 0) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h}h` : "", m ? `${m}m` : ""].filter(Boolean).join(" ");
}
