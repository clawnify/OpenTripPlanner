import { Fragment, useRef, useState } from "react";
import { CalendarDays, ImagePlus, MoreHorizontal, Trash2 } from "lucide-react";
import { useApp } from "@/context";
import { uploadImage } from "@/api";
import { cn, colorClasses, formatDateRange, formatMoney, TRIP_COLORS } from "@/lib/utils";
import { ConfirmDialog } from "@/components/confirm-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InlineEdit } from "@/components/ui/inline-edit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NewTrip, TripDetail } from "@/types";

/** What the trip is: its name, where, when, notes, and what it adds up to. */
export function TripCard({
  trip, onSave, onChanged,
}: {
  trip: TripDetail;
  onSave: (patch: Partial<NewTrip>) => Promise<boolean>;
  onChanged: () => Promise<void>;
}) {
  const stops = trip.days.reduce((n, d) => n + d.stops.length, 0);
  const cost = trip.costs.map((c) => formatMoney(c.amount, c.currency));
  return (
    <Card className="overflow-hidden">
      {trip.cover_url && <img src={trip.cover_url} alt="" className="h-40 w-full object-cover" />}
      <div className="space-y-1 px-5 py-4">
        <h1 className="flex text-xl font-semibold leading-snug">
          <InlineEdit required label="Trip title" placeholder="Name this trip" value={trip.title} onSave={(title) => title && void onSave({ title })} inputClassName="w-full" />
        </h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <InlineEdit label="Destination" placeholder="Set destination" value={trip.destination} onSave={(destination) => void onSave({ destination })} />
          <TripDates trip={trip} onChanged={onChanged} />
        </div>
        <InlineEdit multiline label="Notes" placeholder="Set notes" value={trip.notes} onSave={(notes) => void onSave({ notes })} className="text-sm" />
      </div>
      {/* By the card's own width: beside the map it is narrow in a wide window. */}
      <div className="@container">
        <dl className="grid grid-cols-2 border-t border-rule @lg:grid-cols-[repeat(3,minmax(5.5rem,1fr))_minmax(0,auto)]">
          <Metric label={trip.days.length === 1 ? "Day" : "Days"} value={trip.days.length} />
          <Metric label={stops === 1 ? "Stop" : "Stops"} value={stops} />
          <Metric label={trip.bookings.length === 1 ? "Booking" : "Bookings"} value={trip.bookings.length} />
          <Metric label="Cost so far" value={cost.length ? cost.map((c, i) => <Fragment key={c}>{i > 0 && " + "}<span className="whitespace-nowrap">{c}</span></Fragment>) : "–"} />
        </dl>
      </div>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end border-rule px-5 py-3 @max-lg:odd:border-r @max-lg:[&:nth-child(n+3)]:border-t @lg:border-r @lg:last:border-r-0">
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd className="tabular text-xl font-semibold">{value}</dd>
    </div>
  );
}

function TripDates({ trip, onChanged }: { trip: TripDetail; onChanged: () => Promise<void> }) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const range = formatDateRange(trip.start_date, trip.end_date);

  async function save() {
    try {
      await app.updateTrip(trip.id, { start_date: start || null, end_date: end || null });
      await onChanged();
      setOpen(false);
    } catch (err) {
      setProblem((err as Error).message);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setStart(trip.start_date ?? "");
          setEnd(trip.end_date ?? "");
          setProblem(null);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={range ? `Dates: ${range}. Edit` : "Set dates"}
          className={cn("tabular -mx-1.5 inline-flex items-center gap-1.5 rounded-xs px-1.5 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring", !range && "text-faint")}
        >
          <CalendarDays className="size-3.5" /> {range || "Set dates"}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-1rem))] p-4">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="trip-from">Start</Label>
              <Input id="trip-from" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="trip-to">End</Label>
              <Input id="trip-to" type="date" min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          <p className="text-[0.8125rem] text-muted-foreground">The days move with the start. Bookings keep their own dates.</p>
          {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
          <Button type="submit">Save dates</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/** The trip's colour, cover photo and deletion. */
export function TripMenu({
  trip, onSave, onDelete,
}: {
  trip: TripDetail;
  onSave: (patch: Partial<NewTrip>) => Promise<boolean>;
  onDelete: () => void;
}) {
  const app = useApp();
  const file = useRef<HTMLInputElement>(null);
  const [deleting, setDeleting] = useState(false);

  async function setCover(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    try {
      await onSave({ cover_url: await uploadImage(picked) });
    } catch (err) {
      app.setError((err as Error).message);
    }
  }

  return (
    <>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={setCover} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More for this trip"><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[17.5rem]">
          <div className="flex flex-wrap gap-1 px-2 py-1.5" role="group" aria-label="Trip color">
            {TRIP_COLORS.map((c) => (
              <DropdownMenuItem
                key={c}
                aria-label={`Color ${c}`}
                onSelect={(e) => { e.preventDefault(); void onSave({ color: c }); }}
                className="p-1"
              >
                <span className={cn("size-4 rounded-full ring-offset-2 ring-offset-popover", colorClasses(c).dot, trip.color === c && "ring-2 ring-foreground")} />
              </DropdownMenuItem>
            ))}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => file.current?.click()}><ImagePlus /> {trip.cover_url ? "Change cover photo" : "Add cover photo"}</DropdownMenuItem>
          {trip.cover_url && <DropdownMenuItem inset onSelect={() => void onSave({ cover_url: null })}>Remove cover photo</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => setDeleting(true)}><Trash2 /> Delete trip</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        prompt={`Delete "${trip.title}"?`}
        description="Its days, stops and bookings go with it. Your saved places stay."
        onConfirm={onDelete}
      />
    </>
  );
}
