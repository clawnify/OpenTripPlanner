import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { closestCenter, DndContext, DragOverlay, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { useChatContext, useHostChanges } from "@clawnify/app/client";
import { ArrowLeft, CalendarDays, List, Map as MapIcon, Plus } from "lucide-react";
import { api } from "@/api";
import { useApp } from "@/context";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { PageSkeleton } from "@/components/ui/skeleton";
import { isConsecutive, type Point } from "../../../shared/itinerary";
import { BookingsCard } from "./bookings-card";
import { DayCard, stopName, type DayActions } from "./day-card";
import { ShareButton } from "./share-button";
import { TripCard, TripMenu } from "./trip-card";
import { TripMap } from "./trip-map";
import type { FoundPlace, NewTrip, TripDetail } from "@/types";

export function TripPage({ id, navigate }: { id: number; navigate: (to: string) => void }) {
  const app = useApp();
  // These never change identity; `app` itself does, on every render.
  const { getTrip, setError, pois } = app;
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"plan" | "map">("plan");
  const [focusDay, setFocusDay] = useState<number | null>(null);
  const [activeStop, setActiveStop] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const plan = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setTrip(await getTrip(id));
    } catch (err) {
      setError((err as Error).message);
      setTrip(null);
    } finally {
      setLoading(false);
    }
  }, [getTrip, setError, id]);

  useEffect(() => { void load(); }, [load]);
  useHostChanges(() => void load());
  useChatContext(trip ? { label: "Trip", record: { type: "trip", id: String(trip.id), label: trip.title } } : null);

  // A photo found for a place shows here without asking for the trip again.
  const days = useMemo(() => {
    const photo = new Map(pois.map((p) => [p.id, p.image_url]));
    return (trip?.days ?? []).map((d) => ({
      ...d,
      stops: d.stops.map((s) => ({ ...s, poi_image_url: s.poi_id !== null && photo.has(s.poi_id) ? photo.get(s.poi_id) : s.poi_image_url })),
    }));
  }, [trip, pois]);

  // Until a stop is on the map, look at the destination and search around it.
  const first = days.flatMap((d) => d.stops).find((s) => s.poi_lat != null && s.poi_lng != null);
  const destination = trip && !first ? trip.destination : null;
  const [start, setStart] = useState<Point | null>(null);
  useEffect(() => {
    setStart(null);
    if (!destination) return;
    let stale = false;
    api<{ results: FoundPlace[] }>("GET", `/api/geocode?q=${encodeURIComponent(destination)}`)
      .then(({ results: [found] }) => { if (!stale && found) setStart({ lat: found.lat, lng: found.lng }); })
      .catch(() => {});
    return () => { stale = true; };
  }, [destination]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  /** Do it, then show what the server has now. False when it was refused. */
  async function change(work: () => Promise<unknown>): Promise<boolean> {
    let ok = true;
    try {
      await work();
    } catch (err) {
      ok = false;
      setError((err as Error).message);
    }
    await load();
    return ok;
  }

  function moveStop(stopId: number, dayId: number, index: number) {
    const from = days.find((d) => d.stops.some((s) => s.id === stopId));
    const to = days.find((d) => d.id === dayId);
    const stop = from?.stops.find((s) => s.id === stopId);
    if (!trip || !from || !to || !stop) return;
    const next = to.stops.slice();
    next.splice(index, 0, { ...stop, id: -1 });
    const order = next.filter((s) => s.id !== stopId).map((s) => (s.id === -1 ? { ...stop, day_id: dayId } : s));
    if (from === to && order.every((s, i) => s.id === to.stops[i].id)) return;
    // Show it moved at once; the server's answer replaces it.
    setTrip({
      ...trip,
      days: days.map((d) => (d.id === dayId ? { ...d, stops: order } : d.id === from.id ? { ...d, stops: d.stops.filter((s) => s.id !== stopId) } : d)),
    });
    void change(() => app.reorderStops(dayId, order.map((s) => s.id)));
  }

  const actions: DayActions = {
    updateDay: (dayId, patch) => void change(() => app.updateDay(dayId, patch)),
    deleteDay: (dayId) => {
      if (focusDay === dayId) setFocusDay(null);
      void change(() => app.deleteDay(dayId));
    },
    updateStop: (stopId, patch) => void change(() => app.updateStop(stopId, patch)),
    removeStop: (stopId) => void change(() => app.deleteStop(stopId)),
    moveStop,
    addSaved: (dayId, poi) => void change(() => app.addStop(dayId, { poi_id: poi.id })),
    addFound: (dayId, f) => void change(async () => {
      const poi = await app.createPoi({
        name: f.name, address: f.address || null, lat: f.lat, lng: f.lng,
        category_id: app.categories.find((cat) => cat.icon === f.icon)?.id ?? null,
      });
      await app.addStop(dayId, { poi_id: poi.id });
    }),
    addText: (dayId, title) => void change(() => app.addStop(dayId, { title })),
  };

  if (loading) return <PageSkeleton rows={4} />;
  if (!trip) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-[0.9375rem] font-semibold">Trip not found</p>
        <p className="max-w-xs text-sm text-muted-foreground">It may have been deleted, or the link may be wrong.</p>
        <Button variant="outline" className="mt-1" onClick={() => navigate("/")}>Back to trips</Button>
      </div>
    );
  }

  const saveTrip = (patch: Partial<NewTrip>) => change(() => app.updateTrip(trip.id, patch));
  const near = first ? { lat: first.poi_lat!, lng: first.poi_lng! } : start;
  const consecutive = isConsecutive(days.map((d) => d.date));
  const held = dragging === null ? undefined : days.flatMap((d) => d.stops).find((s) => s.id === dragging);

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const to = e.over?.data.current as { dayId: number; index: number } | undefined;
    if (to) moveStop(e.active.data.current!.stopId as number, to.dayId, to.index);
  }

  function showDay(dayId: number | null) {
    setFocusDay(dayId);
    if (dayId !== null) plan.current?.querySelector(`#day-${dayId}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-10 shrink-0 items-center gap-2 border-b bg-background pl-2 pr-4">
        <IconButton label="Back to trips" onClick={() => navigate("/")}><ArrowLeft /></IconButton>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{trip.title}</p>
        <Button variant="ghost" className="split:hidden" onClick={() => setView(view === "plan" ? "map" : "plan")}>
          {view === "plan" ? <><MapIcon /> Map</> : <><List /> Plan</>}
        </Button>
        <ShareButton trip={trip} onChanged={load} />
        <TripMenu
          trip={trip}
          onSave={saveTrip}
          onDelete={() => { app.deleteTrip(trip.id).then(() => navigate("/")).catch((err: Error) => setError(err.message)); }}
        />
      </header>

      <div className="flex min-h-0 flex-1">
        <div ref={plan} className={cn("min-w-0 flex-1 overflow-y-auto", view === "map" && "max-split:hidden")}>
          <div className="mx-auto w-full max-w-3xl space-y-4 p-4 md:p-6">
            <TripCard trip={trip} onSave={saveTrip} onChanged={load} />
            <BookingsCard trip={trip} onChanged={load} />

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={(e) => setDragging(e.active.data.current!.stopId as number)}
              onDragCancel={() => setDragging(null)}
              onDragEnd={onDragEnd}
            >
              {days.map((day, i) => (
                <DayCard
                  key={day.id}
                  day={day} index={i} days={days} bookings={trip.bookings} near={near} consecutive={consecutive}
                  activeStop={activeStop} onHoverStop={setActiveStop} actions={actions}
                />
              ))}
              <DragOverlay dropAnimation={null}>
                {held && (
                  <div className="inline-flex max-w-64 cursor-grabbing items-center rounded-sm bg-card px-3 py-1.5 text-sm font-medium shadow-float">
                    <span className="truncate">{stopName(held)}</span>
                  </div>
                )}
              </DragOverlay>
            </DndContext>

            {days.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <CalendarDays className="size-8 text-muted-foreground" />
                <p className="text-[0.9375rem] font-semibold">No days yet</p>
                <p className="max-w-xs text-sm text-muted-foreground">Set the dates above and the days appear, or add them one at a time.</p>
              </div>
            )}
            <Button variant="outline" onClick={() => void change(() => app.addDay(trip.id))}><Plus /> Add a day</Button>
          </div>
        </div>

        <div className={cn("relative min-w-0 max-split:flex-1 split:w-[42%] split:border-l", view === "plan" && "max-split:hidden")}>
          <TripMap days={days} start={start} focusDay={focusDay} onFocusDay={showDay} activeStop={activeStop} onHoverStop={setActiveStop} />
        </div>
      </div>
    </div>
  );
}
