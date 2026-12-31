import { useEffect, useMemo, useRef, useState } from "react";
import { point } from "leaflet";
import { MapContainer, useMap, useMapEvents, ZoomControl } from "react-leaflet";
import { useHostChanges } from "@clawnify/app/client";
import { Check, ExternalLink, MapPinned, Plus, Star } from "lucide-react";
import { useApp } from "@/context";
import { api } from "@/api";
import { categoryFamily, cn, formatMoney } from "@/lib/utils";
import { CategoryChip } from "@/components/category-chip";
import { PlaceSearch } from "@/components/place-search";
import { PhotoCredit, PoiDialog, type PoiDraft } from "@/components/poi-dialog";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { initial } from "./marker";
import { KeepSize, PlaceMarkers, type MapPlace } from "./place-markers";
import { MapTiles } from "./tile-layer";
import type { FoundPlace, Poi } from "@/types";

/** Right-click on the map opens the add-place dialog on that spot, named and
 *  addressed when the spot is known. Leaflet suppresses the browser's own menu
 *  on the map, so the gesture is unambiguous. */
function RightClickToAdd({ onPick }: { onPick: (draft: PoiDraft) => void }) {
  useMapEvents({
    async contextmenu(e) {
      const { lat, lng } = e.latlng;
      const at = await api<{ display_name: string | null }>("GET", `/api/reverse?lat=${lat}&lng=${lng}`).catch(() => null);
      onPick({ lat, lng, address: at?.display_name ?? null });
    },
  });
  return null;
}

/** Fly to a place that was just added. */
function GoTo({ place }: { place: Poi | null }) {
  const map = useMap();
  const latest = useRef(place);
  latest.current = place;
  const id = place?.id;
  useEffect(() => {
    if (id === undefined || !latest.current) return;
    map.flyTo([latest.current.lat, latest.current.lng], Math.max(map.getZoom(), 15), { duration: 0.8 });
  }, [map, id]);
  return null;
}

/**
 * Never a map without the places it counts: when a filter leaves some out of
 * view, it moves to show them all. It opens on the area set in Settings, and
 * leaves it only for places just outside, or when none is in view.
 */
function ShowPlaces({ places, filter }: { places: MapPlace[]; filter: string }) {
  const map = useMap();
  const latest = useRef(places);
  latest.current = places;
  const any = places.length > 0;
  useEffect(() => {
    const points = latest.current.map((p) => [p.lat, p.lng] as [number, number]);
    if (!points.length) return;
    const view = map.getBounds().pad(-0.1);
    const seen = points.filter((p) => view.contains(p)).length;
    if (seen === points.length) return;
    const near = map.getBoundsZoom(points, false, point(96, 172)) >= map.getZoom() - 2;
    if (filter || near || seen === 0) {
      map.fitBounds(points, { paddingTopLeft: [48, 132], paddingBottomRight: [48, 40], maxZoom: Math.max(map.getZoom(), 13) });
    }
  }, [map, any, filter]);
  return null;
}

export function MapPage() {
  const app = useApp();
  const { pois, categories, mapConfig, refreshPois } = app;

  const [cats, setCats] = useState<Set<number>>(new Set());
  const [onlyFavorite, setOnlyFavorite] = useState(false);
  const [onlyUnvisited, setOnlyUnvisited] = useState(false);

  const [searching, setSearching] = useState(false);
  const [added, setAdded] = useState<Poi | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Poi | undefined>(undefined);
  const [draft, setDraft] = useState<PoiDraft | undefined>(undefined);
  useHostChanges(() => void refreshPois().catch(() => {}));

  const places = useMemo<MapPlace[]>(() => pois
    .filter((p) => (cats.size === 0 || (p.category_id != null && cats.has(p.category_id))) && (!onlyFavorite || p.favorite) && (!onlyUnvisited || !p.visited))
    .map((p) => ({
      id: p.id, lat: p.lat, lng: p.lng, name: p.name, family: categoryFamily(p.category_color), text: initial(p.name),
      photo: p.image_url, visited: !!p.visited, rank: (p.favorite ? 10 : 0) + (p.rating ?? 0),
    })), [pois, cats, onlyFavorite, onlyUnvisited]);

  function toggleCat(id: number) {
    setCats((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function openDialog(poi?: Poi, from?: PoiDraft) {
    setEditing(poi);
    setDraft(from);
    setDialogOpen(true);
  }

  /** Drop a filter that hides a new place: it would look as if nothing was added. */
  function unhide(poi: Poi) {
    setCats((prev) => (prev.size > 0 && (poi.category_id == null || !prev.has(poi.category_id)) ? new Set() : prev));
    if (!poi.favorite) setOnlyFavorite(false);
    if (poi.visited) setOnlyUnvisited(false);
  }

  async function addFound(f: FoundPlace) {
    setSearching(false);
    try {
      const poi = await app.createPoi({
        name: f.name, address: f.address || null, lat: f.lat, lng: f.lng,
        category_id: categories.find((cat) => cat.icon === f.icon)?.id ?? null,
      });
      unhide(poi);
      setAdded(poi);
    } catch (err) {
      app.setError((err as Error).message);
    }
  }

  const center = mapConfig?.defaultCenter ?? [38.7223, -9.1393];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b bg-background px-4">
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="text-sm font-semibold">Map</h1>
          <p className="tabular truncate text-[0.8125rem] text-muted-foreground">
            {places.length === pois.length ? pois.length : `${places.length} of ${pois.length}`} place{pois.length === 1 ? "" : "s"}
          </p>
        </div>
        <Popover open={searching} onOpenChange={setSearching}>
          <PopoverTrigger asChild><Button><Plus /> Add place</Button></PopoverTrigger>
          <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1rem))] p-0">
            <PlaceSearch
              near={{ lat: center[0], lng: center[1] }}
              placeholder="Search a place or address"
              onFound={(f) => void addFound(f)}
              onText={{
                label: (t) => <>Add “{t}” by hand</>,
                run: (name) => { setSearching(false); openDialog(undefined, { name }); },
              }}
            />
          </PopoverContent>
        </Popover>
      </header>

      <div className="relative min-h-0 flex-1">
        {mapConfig && (
          <MapContainer center={center} zoom={mapConfig.defaultZoom} className="h-full w-full" zoomControl={false} scrollWheelZoom>
            <MapTiles url={mapConfig.tileUrl} attribution={mapConfig.attribution} />
            <ZoomControl position="bottomright" />
            <KeepSize />
            <RightClickToAdd onPick={(d) => openDialog(undefined, d)} />
            <ShowPlaces places={places} filter={[...cats, onlyFavorite && "favorite", onlyUnvisited && "new"].filter(Boolean).join()} />
            <GoTo place={added} />
            <PlaceMarkers
              places={places}
              popup={(id) => {
                const poi = pois.find((p) => p.id === id);
                return poi && <PoiPopup poi={poi} currency={app.settings.currency} onEdit={() => openDialog(poi)} />;
              }}
            />
          </MapContainer>
        )}

        {pois.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] overflow-x-auto p-3 [scrollbar-width:none]">
            <div className="pointer-events-auto flex w-max gap-0.5 rounded-sm bg-popover p-0.5 shadow-float" role="group" aria-label="Filter places">
              {categories.map((cat) => (
                <FilterChip key={cat.id} active={cats.has(cat.id)} onClick={() => toggleCat(cat.id)}>
                  <span aria-hidden className={cn("size-2 rounded-full", `bg-cat-${categoryFamily(cat.color)}-solid`)} /> {cat.name}
                </FilterChip>
              ))}
              <FilterChip active={onlyFavorite} onClick={() => setOnlyFavorite(!onlyFavorite)}>
                <Star className={cn("size-3.5", onlyFavorite && "fill-current")} /> Favorites
              </FilterChip>
              <FilterChip active={onlyUnvisited} onClick={() => setOnlyUnvisited(!onlyUnvisited)}>Not visited yet</FilterChip>
            </div>
          </div>
        )}

        {pois.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[900] flex items-center justify-center p-4">
            <div className="pointer-events-auto flex flex-col items-center gap-2 rounded-md bg-popover p-6 text-center shadow-float">
              <MapPinned className="size-8 text-muted-foreground" />
              <p className="text-[0.9375rem] font-semibold">No places yet</p>
              <p className="max-w-xs text-sm text-muted-foreground">Search for a sight, or right-click anywhere on the map.</p>
              <Button variant="outline" className="mt-1" onClick={() => setSearching(true)}><Plus /> Add place</Button>
            </div>
          </div>
        )}
      </div>

      <PoiDialog open={dialogOpen} onOpenChange={setDialogOpen} poi={editing} draft={draft} onSaved={(p) => { if (!editing) unhide(p); }} />
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-xs px-2 text-[0.8125rem] font-medium transition-colors",
        active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function PoiPopup({ poi, currency, onEdit }: { poi: Poi; currency: string; onEdit: () => void }) {
  return (
    <div className="text-foreground">
      {poi.image_url && <img src={poi.image_url} alt="" className="h-36 w-full rounded-t-md object-cover" />}
      <div className="space-y-2 p-3">
        <div className={cn("flex items-start justify-between gap-2", !poi.image_url && "pr-7")}>
          <div className="text-sm font-semibold">{poi.name}</div>
          <div className="flex shrink-0 items-center gap-1">
            {!!poi.favorite && <Star aria-label="Favorite" className="size-3.5 fill-warning-solid text-warning-solid" />}
            {!!poi.visited && <Check aria-label="Visited" className="size-3.5 text-success" strokeWidth={2.5} />}
          </div>
        </div>
        <CategoryChip name={poi.category_name} color={poi.category_color} icon={poi.category_icon} />
        {poi.address && <div className="text-[0.8125rem] text-muted-foreground">{poi.address}</div>}
        {poi.notes && <div className="text-[0.8125rem]">{poi.notes}</div>}
        <div className="flex items-center gap-3 text-[0.8125rem]">
          {poi.price != null && <span className="tabular font-medium">{formatMoney(poi.price, poi.currency ?? currency)}</span>}
          {poi.link && /^https?:/i.test(poi.link) && (
            <a href={poi.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
              <ExternalLink className="size-3" /> Website
            </a>
          )}
          <Button variant="outline" className="ml-auto" onClick={onEdit} aria-label={`Edit ${poi.name}`}>Edit</Button>
        </div>
        <PhotoCredit poi={poi} />
      </div>
    </div>
  );
}
