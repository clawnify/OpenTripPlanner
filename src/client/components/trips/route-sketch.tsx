import { colorClasses, cn } from "@/lib/utils";
import { printTilt } from "../../../shared/prints";
import type { Trip } from "@/types";

const W = 320;
const H = 112;
const PAD = 22;

/**
 * A trip without a cover photo, drawn from what it holds: its route as a line,
 * and the photos of up to three of its places, laid on top as prints.
 */
export function RouteSketch({ trip }: { trip: Trip }) {
  const palette = colorClasses(trip.color);
  const photos = trip.photos ?? [];
  const points = project(trip.route ?? [], photos.length ? W * 0.5 : W);
  return (
    <div className={cn("relative h-28 w-full overflow-hidden", palette.bg)}>
      {points.length > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMinYMid slice" className={cn("absolute inset-0 h-full w-full", palette.text)} aria-hidden>
          <polyline points={points.map((p) => p.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="1 5" strokeLinecap="round" opacity="0.7" />
          {points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.5" fill="currentColor" />)}
        </svg>
      )}
      {photos.length > 0 && (
        <div className="absolute inset-y-0 right-4 flex items-center">
          {photos.map((src, i) => (
            <span key={src} className="print -ml-4 first:ml-0" style={{ "--tilt": `${printTilt(i) * 1.6}deg` } as React.CSSProperties}>
              <img src={src} alt="" loading="lazy" className="print-photo" />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Fit [lat, lng] points into the box, keeping their proportions. */
function project(route: Array<[number, number]>, width: number): Array<[number, number]> {
  if (!route.length) return [];
  // A degree of longitude is shorter than one of latitude, by the cosine.
  const squeeze = Math.cos((route[0][0] * Math.PI) / 180);
  const xs = route.map(([, lng]) => lng * squeeze);
  const ys = route.map(([lat]) => -lat);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const [spanX, spanY] = [Math.max(...xs) - minX, Math.max(...ys) - minY];
  const scale = Math.min((width - PAD * 2) / (spanX || Infinity), (H - PAD * 2) / (spanY || Infinity)) || 0;
  const [dx, dy] = [(width - spanX * scale) / 2, (H - spanY * scale) / 2];
  return xs.map((x, i) => [Math.round((x - minX) * scale + dx), Math.round((ys[i] - minY) * scale + dy)]);
}
