import { useEffect, useMemo, useState } from "react";
import { useHostChanges } from "@clawnify/app/client";
import { Plus, Route as RouteIcon } from "lucide-react";
import { useApp } from "@/context";
import { cn, colorClasses, formatDateRange } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { daysBetween } from "../../../shared/itinerary";
import { RouteSketch } from "./route-sketch";
import { TripDialog } from "./trip-dialog";
import type { Trip } from "@/types";

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export function TripsList({ navigate }: { navigate: (to: string) => void }) {
  const { trips, tripTotal, settings, refreshTrips, loadMoreTrips, setError } = useApp();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [page, setPage] = useState(1);
  // A card adds up its trip, which may have been edited since the list was read.
  useEffect(() => { void refreshTrips().catch(() => {}); }, [refreshTrips]);
  useHostChanges(() => { setPage(1); void refreshTrips().catch(() => {}); });

  const groups = useMemo(() => {
    const now = today();
    const upcoming: Trip[] = [], ideas: Trip[] = [], past: Trip[] = [];
    for (const t of trips) {
      const last = t.end_date ?? t.start_date;
      (!last ? ideas : last >= now ? upcoming : past).push(t);
    }
    return [
      { title: "Upcoming", trips: upcoming },
      { title: "Ideas", trips: ideas },
      { title: "Past", trips: past },
    ].filter((g) => g.trips.length);
  }, [trips]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b bg-background px-4">
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="truncate text-sm font-semibold">{settings.home_title || "Trips"}</h1>
          <span className="tabular text-[0.8125rem] text-muted-foreground">{tripTotal}</span>
        </div>
        <Button onClick={() => setDialogOpen(true)}><Plus /> New trip</Button>
      </header>

      <div className="flex-1 overflow-y-auto">
        {trips.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-24 text-center">
            <RouteIcon className="size-8 text-muted-foreground" />
            <p className="text-[0.9375rem] font-semibold">No trips yet</p>
            <p className="max-w-xs text-sm text-muted-foreground">Start with where and when. The days appear on their own, ready for places.</p>
            <Button variant="outline" className="mt-1" onClick={() => setDialogOpen(true)}><Plus /> New trip</Button>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[1280px] space-y-6 p-4 md:p-6">
            {groups.map((g) => (
              <section key={g.title} aria-label={g.title}>
                <h2 className="mb-2 text-sm font-semibold">{g.title}</h2>
                <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {g.trips.map((t) => <TripTile key={t.id} trip={t} onOpen={() => navigate(`/trips/${t.id}`)} />)}
                </div>
              </section>
            ))}
            {trips.length < tripTotal && (
              <Button
                variant="outline"
                onClick={() => { setPage(page + 1); loadMoreTrips(page + 1).catch((err: Error) => setError(err.message)); }}
              >
                Show more
              </Button>
            )}
          </div>
        )}
      </div>

      <TripDialog open={dialogOpen} onOpenChange={setDialogOpen} onCreated={(t) => navigate(`/trips/${t.id}`)} />
    </div>
  );
}

const count = (n: number | undefined, one: string) => `${n ?? 0} ${one}${n === 1 ? "" : "s"}`;

/** "In 14 days", "Now", or nothing for a trip that is over or has no date. */
function whenFrom(t: Trip): string | null {
  if (!t.start_date) return null;
  const now = today();
  const away = daysBetween(now, t.start_date);
  if (away > 1) return `In ${away} days`;
  if (away === 1) return "Tomorrow";
  return (t.end_date ?? t.start_date) >= now ? (away === 0 ? "Today" : "Now") : null;
}

function TripTile({ trip: t, onOpen }: { trip: Trip; onOpen: () => void }) {
  const when = whenFrom(t);
  const drawn = !!t.route?.length;
  return (
    <Card className="overflow-hidden transition-shadow focus-within:shadow-float hover:shadow-float">
      <button type="button" onClick={onOpen} className="block w-full text-left outline-none">
        {t.cover_url ? <img src={t.cover_url} alt="" className="h-28 w-full object-cover" /> : drawn && <RouteSketch trip={t} />}
        <span className="block space-y-0.5 px-5 py-4">
          <span className="flex items-baseline gap-2">
            {!t.cover_url && !drawn && <span aria-hidden className={cn("h-4 w-[3px] shrink-0 self-center rounded-full", colorClasses(t.color).dot)} />}
            <span className="card-title min-w-0 flex-1 truncate">{t.title}</span>
            {when && <span className="tabular shrink-0 text-[0.8125rem] text-muted-foreground">{when}</span>}
          </span>
          <span className="tabular block truncate text-sm text-muted-foreground">
            {[t.destination, formatDateRange(t.start_date, t.end_date)].filter(Boolean).join(" · ") || "No date yet"}
          </span>
          <span className="tabular block truncate text-[0.8125rem] text-muted-foreground">
            {[count(t.day_count, "day"), count(t.stop_count, "stop"), !!t.booking_count && count(t.booking_count, "booking")].filter(Boolean).join(" · ")}
          </span>
        </span>
      </button>
    </Card>
  );
}
