/** A printed photo on the map, in pixels: the white border included, and the gap down to its pin. */
export const PRINT = { width: 68, height: 76, lift: 10 } as const;

export interface PrintSpot {
  id: number;
  /** Where the pin is, in pixels. */
  x: number;
  y: number;
}

/** A print stands straight above its pin, or slides to one side to make room. */
const SLIDES = [0, -24, 24];

/**
 * Which photos the map has room to show, taking them in the order given, and
 * how far each slides sideways. Prints may lie over each other a little, as
 * they do on a table, but none may hide most of another or cover a pin. The
 * places left out keep their pin.
 */
export function fitPrints(spots: ReadonlyArray<PrintSpot>, pins: ReadonlyArray<PrintSpot> = spots): Map<number, number> {
  const { width, height, lift } = PRINT;
  const shown = new Map<number, number>();
  const laid: Array<{ x: number; y: number }> = [];
  for (const s of spots) {
    const slide = SLIDES.find((dx) => {
      const x = s.x + dx;
      if (laid.some((o) => Math.abs(o.x - x) < width * 0.8 && Math.abs(o.y - s.y) < height * 0.8)) return false;
      // A pin inside the photo's own area would be hidden under it.
      return !pins.some((p) => p.id !== s.id && Math.abs(p.x - x) < width / 2 && p.y < s.y - lift && p.y > s.y - lift - height);
    });
    if (slide === undefined) continue;
    shown.set(s.id, slide);
    laid.push({ x: s.x + slide, y: s.y });
  }
  return shown;
}

/** How far a print leans, in degrees: small, and always the same for one place. */
export const printTilt = (id: number): number => [-3, 2, -1.5, 3.5, 1, -4][Math.abs(id) % 6];
