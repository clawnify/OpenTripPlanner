import { useEffect, useMemo } from "react";
import { MapContainer, Polyline, ZoomControl, useMap } from "react-leaflet";
import { useApp } from "@/context";
import { cn, dayFamily } from "@/lib/utils";
import { KeepSize, PlaceMarkers, type MapPlace } from "@/components/map/place-markers";
import { MapTiles } from "@/components/map/tile-layer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Point } from "../../../shared/itinerary";
import type { TripDay } from "@/types";

/** More days than this do not fit side by side, and are picked from a list. */
const CHIPS = 4;

interface Leg {
  dayId: number;
  family: string;
  line: Array<[number, number]>;
}

/** The trip on a map: each day a colour, its stops numbered in order and joined by a line. */
export function TripMap({
  days, start, focusDay, onFocusDay, activeStop, onHoverStop,
}: {
  days: TripDay[];
  /** Where to look while no stop is on the map yet: the destination. */
  start: Point | null;
  /** The day shown on its own, or null for the whole trip. */
  focusDay: number | null;
  onFocusDay: (dayId: number | null) => void;
  activeStop: number | null;
  onHoverStop: (stopId: number | null) => void;
}) {
  const { mapConfig } = useApp();

  const { places, legs, shownAs } = useMemo(() => {
    const places: MapPlace[] = [];
    // A place visited twice has two numbers but only one photo: its first stop shows it.
    const photoOf = new Map<number, number>();
    const shownAs = new Map<number, number>();
    const legs: Leg[] = [];
    days.forEach((day, i) => {
      if (focusDay !== null && day.id !== focusDay) return;
      const family = dayFamily(i);
      const line: Leg["line"] = [];
      day.stops.forEach((s, n) => {
        if (s.poi_lat == null || s.poi_lng == null) return;
        line.push([s.poi_lat, s.poi_lng]);
        if (s.poi_id != null && s.poi_image_url) {
          const first = photoOf.get(s.poi_id);
          if (first !== undefined) return void shownAs.set(s.id, first);
          photoOf.set(s.poi_id, s.id);
        }
        places.push({
          id: s.id, lat: s.poi_lat, lng: s.poi_lng, name: s.poi_name ?? "Stop", family, text: String(n + 1),
          photo: s.poi_image_url, rank: s.poi_favorite ? 1 : 0,
        });
      });
      if (line.length > 1) legs.push({ dayId: day.id, family, line });
    });
    return { places, legs, shownAs };
  }, [days, focusDay]);

  if (!mapConfig) return null;

  return (
    <div className="absolute inset-0">
      <MapContainer center={mapConfig.defaultCenter} zoom={mapConfig.defaultZoom} className="h-full w-full" zoomControl={false} scrollWheelZoom>
        <MapTiles url={mapConfig.tileUrl} attribution={mapConfig.attribution} />
        <ZoomControl position="bottomright" />
        <KeepSize />
        <FitTo places={places} />
        {places.length === 0 && <LookAt spot={start} />}
        {legs.map((leg) => (
          // The line is keyed by its day's colour: Leaflet reads a class only once.
          <Polyline
            key={`${leg.dayId}-${leg.family}`}
            positions={leg.line}
            className={`stroke-cat-${leg.family}-solid`}
            pathOptions={{ weight: 3, opacity: 0.9, dashArray: "2 7", lineCap: "round" }}
            interactive={false}
          />
        ))}
        <PlaceMarkers places={places} activeId={activeStop === null ? null : shownAs.get(activeStop) ?? activeStop} onHover={onHoverStop} />
      </MapContainer>

      {days.length > CHIPS && (
        <div className="absolute left-3 top-3 z-[1000] rounded-sm bg-popover shadow-float">
          <Select value={String(focusDay ?? "all")} onValueChange={(v) => onFocusDay(v === "all" ? null : Number(v))}>
            <SelectTrigger aria-label="Show on the map" className="tabular h-8 w-auto max-w-64 gap-2 border-0 text-left bg-transparent shadow-none"><SelectValue /></SelectTrigger>
            <SelectContent className="max-w-[min(20rem,calc(100vw-1.5rem))]">
              <SelectItem value="all">All days</SelectItem>
              {days.map((d, i) => (
                // Plain inline text, so a long name is cut with "…" here and in the closed field.
                <SelectItem key={d.id} value={String(d.id)} className="[&>span]:min-w-0 [&>span]:truncate">
                  <span aria-hidden className={cn("mr-2 inline-block size-2 rounded-full align-middle", `bg-cat-${dayFamily(i)}-solid`)} />
                  Day {d.day_index}{d.title ? `, ${d.title}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {days.length > 1 && days.length <= CHIPS && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] overflow-x-auto p-3 [scrollbar-width:none]">
          <div className="pointer-events-auto flex w-max gap-0.5 rounded-sm bg-popover p-0.5 shadow-float" role="group" aria-label="Show on the map">
            <DayChip active={focusDay === null} onClick={() => onFocusDay(null)}>All days</DayChip>
            {days.map((d, i) => (
              <DayChip key={d.id} active={focusDay === d.id} onClick={() => onFocusDay(focusDay === d.id ? null : d.id)}>
                <span aria-hidden className={cn("size-2 rounded-full", `bg-cat-${dayFamily(i)}-solid`)} />
                Day {d.day_index}
              </DayChip>
            ))}
          </div>
        </div>
      )}

      {places.length === 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-10 z-[1000] flex justify-center px-4">
          <p className="rounded-sm bg-popover px-3 py-1.5 text-sm text-muted-foreground shadow-float">
            {focusDay === null ? "Stops appear here as you add places." : "Nothing on the map for this day yet."}
          </p>
        </div>
      )}
    </div>
  );
}

function LookAt({ spot }: { spot: Point | null }) {
  const map = useMap();
  const lat = spot?.lat, lng = spot?.lng;
  useEffect(() => {
    if (lat !== undefined && lng !== undefined) map.setView([lat, lng], 12);
  }, [map, lat, lng]);
  return null;
}

/** Show every place, again whenever which places those are changes. */
function FitTo({ places }: { places: MapPlace[] }) {
  const map = useMap();
  const key = places.map((p) => `${p.lat},${p.lng}`).sort().join(" ");
  useEffect(() => {
    if (!key) return;
    const points = key.split(" ").map((p) => p.split(",").map(Number) as [number, number]);
    const fit = () => {
      // A map still hidden behind the plan has no size to fit into.
      if (!map.getSize().x) return;
      // Room at the top for a photo above its pin and for the day buttons.
      map.fitBounds(points, { paddingTopLeft: [48, 132], paddingBottomRight: [48, 40], maxZoom: 15 });
    };
    map.invalidateSize();
    fit();
    // The first time it gets a size, fit once more.
    if (map.getSize().x) return;
    map.once("resize", fit);
    return () => { map.off("resize", fit); };
  }, [map, key]);
  return null;
}

function DayChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "tabular inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-xs px-2 text-[0.8125rem] font-medium transition-colors",
        active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
