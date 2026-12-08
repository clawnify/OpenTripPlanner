import { useState } from "react";
import { Plus, MapPin, CalendarDays, Route as RouteIcon } from "lucide-react";
import { useApp } from "@/context";
import { cn, colorClasses, formatDateRange } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TripDialog } from "./trip-dialog";

export function TripsList({ navigate }: { navigate: (to: string) => void }) {
  const { trips, settings } = useApp();
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b bg-background px-4">
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="truncate text-sm font-semibold">{settings.home_title || "Trips"}</h1>
          <span className="tabular text-[0.8125rem] text-muted-foreground">
            {trips.length} trip{trips.length === 1 ? "" : "s"}
          </span>
        </div>
        <Button onClick={() => setDialogOpen(true)} aria-label="New trip">
          <Plus /> New trip
        </Button>
      </header>

      <div className="flex-1 overflow-auto">
        <div className="mx-auto w-full max-w-[1280px] p-4 md:p-6">
          {trips.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
              <RouteIcon className="h-8 w-8 text-muted-foreground" />
              <p className="text-[0.9375rem] font-semibold">No trips yet</p>
              <p className="max-w-xs text-sm text-muted-foreground">Plan your first trip — add days and pull in the places you've saved.</p>
              <Button variant="outline" className="mt-1" onClick={() => setDialogOpen(true)} aria-label="New trip">
                <Plus /> New trip
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {trips.map((t) => {
                const palette = colorClasses(t.color);
                return (
                  <Card
                    key={t.id}
                    role="link"
                    tabIndex={0}
                    aria-label={t.title}
                    className="group cursor-pointer overflow-hidden transition-colors hover:bg-secondary/40"
                    onClick={() => navigate(`/trips/${t.id}`)}
                    onKeyDown={(e) => { if (e.key === "Enter") navigate(`/trips/${t.id}`); }}
                  >
                    {t.cover_url ? (
                      <div className="h-28 w-full overflow-hidden bg-secondary">
                        <img src={t.cover_url} alt="" className="h-full w-full object-cover" />
                      </div>
                    ) : (
                      <div className={cn("h-28 w-full", palette.bg)} />
                    )}
                    <div className="space-y-1.5 p-4">
                      <h3 className="card-title">{t.title}</h3>
                      {t.destination && (
                        <p className="flex items-center gap-1 text-sm text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0" /> {t.destination}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {(t.start_date || t.end_date) && (
                          <span className="tabular inline-flex h-5 items-center gap-1 rounded-full bg-secondary px-2 text-[0.8125rem] text-muted-foreground">
                            <CalendarDays className="h-3 w-3" /> {formatDateRange(t.start_date, t.end_date)}
                          </span>
                        )}
                        <span className="tabular inline-flex h-5 items-center rounded-full bg-secondary px-2 text-[0.8125rem] text-muted-foreground">
                          {t.day_count ?? 0} day{(t.day_count ?? 0) === 1 ? "" : "s"}
                        </span>
                        <span className="tabular inline-flex h-5 items-center rounded-full bg-secondary px-2 text-[0.8125rem] text-muted-foreground">
                          {t.stop_count ?? 0} stop{(t.stop_count ?? 0) === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <TripDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}
