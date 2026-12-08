import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft, Pencil, Plus, ChevronUp, ChevronDown, X,
  Clock, MapPin, Trash2, CalendarDays,
} from "lucide-react";
import { useApp } from "@/context";
import { cn, colorClasses, formatDate, formatDateRange, formatDuration } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/confirm-button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { PageSkeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CategoryChip } from "@/components/category-chip";
import { TripDialog } from "./trip-dialog";
import { AddStopDialog } from "./add-stop-dialog";
import { TripMiniMap } from "./trip-mini-map";
import type { Trip, TripDay, DayStop } from "@/types";

export function TripPage({ id, navigate }: { id: number; navigate: (to: string) => void }) {
  const app = useApp();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [addStopDay, setAddStopDay] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const t = await app.getTrip(id);
      setTrip(t);
    } catch (err) {
      app.setError((err as Error).message);
      setTrip(null);
    } finally {
      setLoading(false);
    }
  }, [app, id]);

  useEffect(() => { load(); }, [load]);

  const days = trip?.days ?? [];

  async function addDay() {
    if (!trip) return;
    try {
      await app.addDay(trip.id, {});
      await load();
    } catch (err) {
      app.setError((err as Error).message);
    }
  }

  async function deleteDay(dayId: number) {
    try {
      await app.deleteDay(dayId);
      await load();
    } catch (err) {
      app.setError((err as Error).message);
    }
  }

  async function removeStop(stopId: number) {
    try {
      await app.deleteStop(stopId);
      await load();
    } catch (err) {
      app.setError((err as Error).message);
    }
  }

  async function moveStop(day: TripDay, index: number, dir: -1 | 1) {
    const stops = [...(day.stops ?? [])];
    const target = index + dir;
    if (target < 0 || target >= stops.length) return;
    [stops[index], stops[target]] = [stops[target], stops[index]];
    try {
      await app.reorderStops(day.id, stops.map((s) => s.id));
      await load();
    } catch (err) {
      app.setError((err as Error).message);
    }
  }

  if (loading) {
    return <PageSkeleton rows={4} />;
  }
  if (!trip) {
    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-10 shrink-0 items-center gap-2 border-b bg-background pl-2 pr-4">
          <IconButton label="Back to trips" onClick={() => navigate("/trips")}>
            <ArrowLeft />
          </IconButton>
          <h1 className="text-sm font-semibold">Trip</h1>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
          <p className="text-[0.9375rem] font-semibold">Trip not found</p>
          <p className="max-w-xs text-sm text-muted-foreground">It may have been deleted, or the link may be wrong.</p>
          <Button variant="outline" className="mt-1" onClick={() => navigate("/trips")}>Back to trips</Button>
        </div>
      </div>
    );
  }

  const palette = colorClasses(trip.color);
  const totalStops = days.reduce((a, d) => a + (d.stops?.length ?? 0), 0);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <header className="flex h-10 shrink-0 items-center gap-2 border-b bg-background pl-2 pr-4">
        <IconButton label="Back to trips" onClick={() => navigate("/trips")}>
          <ArrowLeft />
        </IconButton>
        <div className="flex min-w-0 flex-1 items-baseline gap-2">
          <h1 className="truncate text-sm font-semibold">{trip.title}</h1>
          {trip.destination && (
            <span className="hidden truncate text-[0.8125rem] text-muted-foreground sm:inline">{trip.destination}</span>
          )}
        </div>
        <Button variant="outline" onClick={() => setEditOpen(true)} aria-label="Edit trip">
          <Pencil /> Edit
        </Button>
      </header>

      <div className="flex-1 overflow-auto">
      <div className="mx-auto w-full max-w-4xl space-y-4 p-4 md:p-6">
        {/* The trip: its cover, where and when, and its notes. */}
        <Card className="overflow-hidden">
          {trip.cover_url ? (
            <div className="h-36 w-full overflow-hidden bg-secondary">
              <img src={trip.cover_url} alt="" className="h-full w-full object-cover" />
            </div>
          ) : (
            <div className={cn("h-16 w-full", palette.bg)} />
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-4">
            {trip.destination && (
              <span className="inline-flex items-center gap-1 text-sm">
                <MapPin className="h-3.5 w-3.5 text-muted-foreground" /> {trip.destination}
              </span>
            )}
            {(trip.start_date || trip.end_date) && (
              <span className="tabular inline-flex h-5 items-center gap-1 rounded-full bg-secondary px-2 text-[0.8125rem] text-muted-foreground">
                <CalendarDays className="h-3 w-3" /> {formatDateRange(trip.start_date, trip.end_date)}
              </span>
            )}
            <span className="tabular inline-flex h-5 items-center rounded-full bg-secondary px-2 text-[0.8125rem] text-muted-foreground">
              {days.length} day{days.length === 1 ? "" : "s"} · {totalStops} stop{totalStops === 1 ? "" : "s"}
            </span>
          </div>
          {trip.notes && (
            <div className="border-t px-5 py-3">
              <div className="section-label mb-1">Notes</div>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{trip.notes}</p>
            </div>
          )}
        </Card>

        {/* Mini map */}
        {totalStops > 0 && (
          <Card className="overflow-hidden">
            <div className="px-5 pb-3 pt-4">
              <h2 className="card-title">Route</h2>
            </div>
            <div className="px-3 pb-3">
              <TripMiniMap days={days} />
            </div>
          </Card>
        )}

        {/* Itinerary */}
        <div className="flex items-center justify-between pt-2">
          <h2 className="card-title">Itinerary</h2>
          <Button variant="outline" onClick={addDay} aria-label="Add day">
            <Plus /> Add day
          </Button>
        </div>

        {days.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <CalendarDays className="h-8 w-8 text-muted-foreground" />
            <p className="text-[0.9375rem] font-semibold">No days planned</p>
            <p className="max-w-xs text-sm text-muted-foreground">Add a day, then pull in the places you've saved.</p>
            <Button className="mt-1" variant="outline" onClick={addDay} aria-label="Add day">
              <Plus /> Add day
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {days.map((day) => (
              <DayCard
                key={day.id}
                day={day}
                onAddStop={() => setAddStopDay(day.id)}
                onDeleteDay={() => deleteDay(day.id)}
                onRemoveStop={removeStop}
                onMove={(index, dir) => moveStop(day, index, dir)}
              />
            ))}
          </div>
        )}
      </div>
      </div>

      <TripDialog open={editOpen} onOpenChange={(o) => { setEditOpen(o); if (!o) load(); }} trip={trip} onDeleted={() => navigate("/trips")} />
      {addStopDay != null && (
        <AddStopDialog
          open={addStopDay != null}
          onOpenChange={(o) => { if (!o) setAddStopDay(null); }}
          dayId={addStopDay}
          onAdded={load}
        />
      )}
    </div>
  );
}

function DayCard({
  day,
  onAddStop,
  onDeleteDay,
  onRemoveStop,
  onMove,
}: {
  day: TripDay;
  onAddStop: () => void;
  onDeleteDay: () => void;
  onRemoveStop: (stopId: number) => void;
  onMove: (index: number, dir: -1 | 1) => void;
}) {
  const stops = day.stops ?? [];
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
        <div className="min-w-0">
          <div className="section-label tabular">
            Day {day.day_index}{day.date ? ` · ${formatDate(day.date, { weekday: "short", month: "short", day: "numeric" })}` : ""}
          </div>
          {day.title && <div className="mt-1 truncate text-[0.9375rem] font-medium">{day.title}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button variant="ghost" onClick={onAddStop} aria-label={`Add stop to day ${day.day_index}`}>
            <Plus /> Stop
          </Button>
          <ConfirmButton
            variant="ghost"
            size="icon"
            aria-label={`Delete day ${day.day_index}`}
            prompt={`Delete day ${day.day_index}${day.title ? `, ${day.title}` : ""}?`}
            description={stops.length ? `Its ${stops.length} stop${stops.length === 1 ? "" : "s"} leave the itinerary; the places stay saved.` : undefined}
            onConfirm={onDeleteDay}
          >
            <Trash2 />
          </ConfirmButton>
        </div>
      </div>

      {stops.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-5 py-6 text-center">
          <p className="text-sm text-muted-foreground">No stops on this day yet.</p>
          <Button variant="outline" onClick={onAddStop}><Plus /> Add a stop</Button>
        </div>
      ) : (
        <ul>
          {stops.map((s: DayStop, i) => (
            <li key={s.id} className="flex items-center gap-3 border-b border-rule px-5 py-2.5 last:border-0">
              <div className="flex flex-col">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Move up"
                      disabled={i === 0}
                      onClick={() => onMove(i, -1)}
                      className="rounded-xs p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                    >
                      <ChevronUp className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Move up</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Move down"
                      disabled={i === stops.length - 1}
                      onClick={() => onMove(i, 1)}
                      className="rounded-xs p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Move down</TooltipContent>
                </Tooltip>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium">{s.poi_name ?? "Removed place"}</span>
                  <CategoryChip name={s.category_name} color={s.category_color} icon={s.category_icon} />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted-foreground">
                  {s.arrive_time && <span className="tabular inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {s.arrive_time}</span>}
                  {s.duration_min ? <span className="tabular">{formatDuration(s.duration_min)}</span> : null}
                  {s.note && <span className="truncate">· {s.note}</span>}
                </div>
              </div>
              <IconButton label="Remove stop" onClick={() => onRemoveStop(s.id)}>
                <X />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
