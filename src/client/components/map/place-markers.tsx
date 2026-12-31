import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Marker, Popup, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { LeafletEvent, Marker as LeafletMarker } from "leaflet";
import { fitPrints } from "../../../shared/prints";
import { placeIcon } from "./marker";

export interface MapPlace {
  id: number;
  lat: number;
  lng: number;
  name: string;
  /** A category family: "0" to "9", or "neutral". */
  family: string;
  /** What stands in the pin. */
  text: string;
  photo?: string | null;
  visited?: boolean;
  /** Whose photo shows when two would cover each other: the higher one's. */
  rank?: number;
}

/**
 * The places on a map. One with a photo is that photo, small where there is no
 * room at this zoom; zooming in makes room for more. The rest are round pins.
 */
export function PlaceMarkers({
  places, activeId, onHover, popup,
}: {
  places: MapPlace[];
  activeId?: number | null;
  onHover?: (id: number | null) => void;
  popup?: (id: number) => ReactNode;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  // A photo that will not load leaves its place a round pin, not a blank card.
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const onBroken = useCallback((url: string) => setBroken((prev) => (prev.has(url) ? prev : new Set(prev).add(url))), []);

  const printed = useMemo(() => {
    const spot = (p: MapPlace) => ({ id: p.id, ...map.project([p.lat, p.lng], zoom) }) as { id: number; x: number; y: number };
    const hasPhoto = (p: MapPlace) => !!p.photo && !broken.has(p.photo);
    const photos = places.filter(hasPhoto).sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
    return fitPrints(photos.map(spot), places.map((p) => ({ ...spot(p), round: !hasPhoto(p) })));
  }, [map, places, zoom, broken]);

  return places.map((p) => (
    <PlaceMarker
      key={p.id}
      place={p.photo && broken.has(p.photo) ? { ...p, photo: null } : p}
      slide={printed.get(p.id)}
      active={p.id === activeId}
      onHover={onHover}
      onBroken={onBroken}
    >
      {popup && <Popup minWidth={232} maxWidth={264} autoPanPaddingTopLeft={[12, 56]} autoPanPaddingBottomRight={[12, 12]}>{popup(p.id)}</Popup>}
    </PlaceMarker>
  ));
}

function PlaceMarker({
  place, slide, active, onHover, onBroken, children,
}: {
  place: MapPlace;
  /** How far its photo slides to one side; undefined when there is only room for a small one. */
  slide: number | undefined;
  active: boolean;
  onHover?: (id: number | null) => void;
  onBroken: (url: string) => void;
  children?: ReactNode;
}) {
  const { id, family, text, visited, photo } = place;
  const url = photo || null;
  // The row under the pointer shows its photo in full even where the map had no
  // room. A small photo under the pointer itself stays: it would move away.
  const [hovered, setHovered] = useState(false);
  const small = slide === undefined && (!active || hovered);
  const icon = useMemo(
    () => placeIcon({ family, text, visited, photo: url ? { id, url, slide: slide ?? 0, small, onBroken: () => onBroken(url) } : null }),
    [id, family, text, visited, url, slide, small, onBroken],
  );
  // Set on the marker, not drawn into the icon: a new icon under the pointer
  // would lose the event that says the pointer left. Leaflet names only images.
  const marker = useRef<LeafletMarker>(null);
  useEffect(() => {
    const el = marker.current?.getElement();
    el?.classList.toggle("is-active", active);
    el?.setAttribute("aria-label", place.name);
  }, [active, icon, place.name]);
  // Zooming can redraw a photo away from under a still pointer, which then never
  // "leaves" it: the hover ends when the zoom starts.
  useMapEvents({
    zoomstart: () => {
      if (!hovered) return;
      setHovered(false);
      onHover?.(null);
      marker.current?.closeTooltip();
    },
  });
  const handlers = useMemo(
    () => ({
      mouseover: () => { setHovered(true); onHover?.(id); },
      mouseout: () => { setHovered(false); onHover?.(null); },
      // Its name is in the popup too.
      popupopen: (e: LeafletEvent) => e.target.closeTooltip(),
    }),
    [id, onHover],
  );
  return (
    <Marker
      position={[place.lat, place.lng]}
      icon={icon}
      ref={marker}
      zIndexOffset={active ? 5000 : !url ? 0 : small ? 500 : 1000}
      eventHandlers={handlers}
    >
      <Tooltip direction="auto" className="place-tip">{place.name}</Tooltip>
      {children}
    </Marker>
  );
}

/** Leaflet measures once: tell it when its box changes (a pane opening, a phone turning). */
export function KeepSize() {
  const map = useMap();
  useEffect(() => {
    const box = new ResizeObserver(() => map.invalidateSize());
    box.observe(map.getContainer());
    return () => box.disconnect();
  }, [map]);
  return null;
}
