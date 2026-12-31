import { Fragment, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, CornerDownRight, GripVertical, MoreHorizontal, Navigation, Plus, Trash2, X } from "lucide-react";
import { useApp } from "@/context";
import { cn, dayFamily, formatDate, formatDuration } from "@/lib/utils";
import { CategoryChip } from "@/components/category-chip";
import { ConfirmDialog } from "@/components/confirm-button";
import { PlaceSearch } from "@/components/place-search";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InlineEdit } from "@/components/ui/inline-edit";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { buildTimeline, dayKm, directionsUrl, formatKm, momentLabel, type Point } from "../../../shared/itinerary";
import { BookingIcon, bookingWhere } from "./booking-parts";
import type { Booking, DayStop, FoundPlace, NewDay, NewStop, Poi, TripDay } from "@/types";

export interface DayActions {
  updateDay: (id: number, patch: NewDay) => void;
  deleteDay: (id: number) => void;
  updateStop: (id: number, patch: NewStop) => void;
  removeStop: (id: number) => void;
  /** Put a stop at a place in a day's order, that day or another one. */
  moveStop: (stopId: number, dayId: number, index: number) => void;
  addSaved: (dayId: number, poi: Poi) => void;
  addFound: (dayId: number, place: FoundPlace) => void;
  addText: (dayId: number, text: string) => void;
}

const pointOf = (s: DayStop): Point | null => (s.poi_lat != null && s.poi_lng != null ? { lat: s.poi_lat, lng: s.poi_lng } : null);

export const stopName = (s: DayStop) => s.poi_name ?? s.title ?? "Removed place";

export function DayCard({
  day, index, days, bookings, near, consecutive, activeStop, onHoverStop, actions,
}: {
  day: TripDay;
  index: number;
  days: TripDay[];
  bookings: Booking[];
  near: Point | null;
  /** The trip's days follow each other, so deleting one moves the rest. */
  consecutive: boolean;
  activeStop: number | null;
  onHoverStop: (id: number | null) => void;
  actions: DayActions;
}) {
  const [deleting, setDeleting] = useState(false);
  const family = dayFamily(index);
  const entries = buildTimeline(day.date, day.stops, bookings);
  const km = dayKm(entries);
  const route = directionsUrl(day.stops.flatMap((s) => pointOf(s) ?? []));
  const name = `day ${day.day_index}${day.title ? `, ${day.title}` : ""}`;
  const lost = [
    day.stops.length ? `Its ${day.stops.length} stop${day.stops.length === 1 ? "" : "s"} leave the plan; the places stay saved.` : "",
    consecutive && index < days.length - 1 ? "The days after it move one day earlier, and so does the end of the trip." : "",
  ].filter(Boolean).join(" ");

  return (
    <Card id={`day-${day.id}`} className="scroll-mt-4">
      <div className="reveal-row flex items-start gap-3 border-b border-rule px-5 py-3">
        <span aria-hidden className={cn("mt-1 h-4 w-[3px] shrink-0 rounded-full", `bg-cat-${family}-solid`)} />
        <div className="min-w-0 flex-1">
          <h2 className="card-title flex flex-wrap items-baseline gap-x-2">
            <span className="tabular shrink-0">Day {day.day_index}</span>
            <InlineEdit
              label={`Name of day ${day.day_index}`} placeholder="Name this day" value={day.title}
              onSave={(title) => actions.updateDay(day.id, { title })}
              className={cn("font-semibold", !day.title && "font-normal")}
            />
          </h2>
          <p className="tabular mt-0.5 text-[0.8125rem] text-muted-foreground">
            {[
              day.date && formatDate(day.date, { weekday: "long", month: "short", day: "numeric" }),
              km > 0 && `${formatKm(km)} in a straight line`,
            ].filter(Boolean).join(" · ")}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`More for day ${day.day_index}`}><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {route && (
              <DropdownMenuItem asChild>
                <a href={route} target="_blank" rel="noreferrer"><Navigation /> Open route in Google Maps</a>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setDeleting(true)}><Trash2 /> Delete day</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {entries.length > 0 && (
        <ol className="pt-1">
          {entries.map((e, i) => (e.kind === "stop" ? (
            <Fragment key={`s${e.stop.id}`}>
              <Gap dayId={day.id} index={e.n - 1} />
              <StopRow
                stop={e.stop} n={e.n} legKm={e.legKm} clash={e.clash} day={day} days={days} family={family}
                active={activeStop === e.stop.id} onHover={onHoverStop} actions={actions}
              />
            </Fragment>
          ) : (
            <BookingRow key={`b${e.booking.id}${e.moment}${i}`} booking={e.booking} moment={e.moment} time={e.time} />
          )))}
        </ol>
      )}
      <Gap dayId={day.id} index={day.stops.length} />

      <div className="px-3 py-2">
        <AddStop day={day} near={day.stops.map(pointOf).findLast((p) => p) ?? near} actions={actions} />
      </div>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        prompt={`Delete ${name}?`}
        description={lost || undefined}
        onConfirm={() => actions.deleteDay(day.id)}
      />
    </Card>
  );
}

/** Where a dragged stop can land. It takes no room; the line shows while one is over it. */
function Gap({ dayId, index }: { dayId: number; index: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `gap-${dayId}-${index}`, data: { dayId, index } });
  return (
    <div ref={setNodeRef} role="presentation" className="relative h-0">
      {isOver && <span className="absolute inset-x-3 -top-px z-10 h-0.5 rounded-full bg-foreground" />}
    </div>
  );
}

function StopRow({
  stop, n, legKm, clash, day, days, family, active, onHover, actions,
}: {
  stop: DayStop;
  n: number;
  legKm: number | null;
  clash: boolean;
  day: TripDay;
  days: TripDay[];
  family: string;
  active: boolean;
  onHover: (id: number | null) => void;
  actions: DayActions;
}) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: `stop-${stop.id}`, data: { stopId: stop.id } });
  const at = pointOf(stop);
  const i = n - 1;
  const others = days.filter((d) => d.id !== day.id);
  const name = stopName(stop);
  // What is not filled in yet comes last on the line, so nothing stands beside a gap.
  const length = (
    <InlineEdit
      key="length" type="number" label={`Minutes at ${name}`} placeholder="Set length"
      value={stop.duration_min ? String(stop.duration_min) : null} display={formatDuration(stop.duration_min)}
      onSave={(v) => {
        const min = v === null ? null : Math.round(Number(v));
        if (min === null || (min >= 0 && min <= 1440)) actions.updateStop(stop.id, { duration_min: min });
      }}
      className={cn("tabular", !stop.duration_min && "reveal")}
      inputClassName="w-24"
    />
  );
  const note = (
    <InlineEdit
      key="note" multiline={!!stop.note} label={`Note on ${name}`} placeholder="Set note" value={stop.note}
      onSave={(text) => actions.updateStop(stop.id, { note: text })}
      className={cn("text-[0.8125rem]", !stop.note && "reveal")}
      inputClassName="basis-full"
    />
  );

  return (
    <li
      ref={setNodeRef}
      onMouseEnter={() => onHover(stop.id)}
      onMouseLeave={() => onHover(null)}
      className={cn("reveal-row relative flex gap-2 py-2 pl-1 pr-5 transition-colors", "max-sm:flex-wrap max-sm:gap-1.5 max-sm:pl-5", active && "bg-secondary/50", isDragging && "opacity-40")}
    >
      <button
        type="button"
        {...listeners}
        {...attributes}
        aria-label={`Drag ${name}`}
        className="reveal mt-0.5 flex h-6 w-4 max-sm:hidden shrink-0 cursor-grab touch-none items-center justify-center rounded-xs text-faint hover:text-foreground"
      >
        <GripVertical className="size-4" />
      </button>
      {/* On a phone the open field takes a line of its own, so the text beside it keeps its width. */}
      <div className="mt-0.5 w-12 shrink-0 has-[input]:w-28 max-sm:w-10 max-sm:has-[input]:w-full">
        <InlineEdit
          type="time" label={`Time at ${name}`} placeholder="Time" value={stop.arrive_time}
          onSave={(arrive_time) => actions.updateStop(stop.id, { arrive_time })}
          className={cn("tabular h-6 max-w-none text-sm", clash && "text-warning")}
          inputClassName="mx-0 w-full max-w-full max-sm:w-36"
        />
      </div>
      <span
        aria-hidden
        className={cn("tabular mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold", `bg-cat-${family}-tint text-cat-${family}-text`)}
      >
        {n}
      </span>
      <div className="min-w-0 flex-1 pl-1 max-sm:pl-0">
        <div className="flex min-h-7 flex-wrap items-center gap-x-2">
          {stop.poi_id === null && stop.title ? (
            <InlineEdit
              required label="What happens" placeholder="Name it" value={stop.title} className="text-sm font-medium"
              onSave={(title) => title && actions.updateStop(stop.id, { title })}
            />
          ) : (
            <span className={cn("min-w-0 text-sm font-medium", stop.poi_id === null && "text-muted-foreground")}>{name}</span>
          )}
          <CategoryChip name={stop.category_name} color={stop.category_color} icon={stop.category_icon} />
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2 text-[0.8125rem] text-muted-foreground">
          {!!stop.duration_min && length}
          {legKm !== null && <span className="tabular">{formatKm(legKm)} from the last stop</span>}
          {clash && <span className="text-warning">Starts before an earlier stop ends</span>}
          {!stop.duration_min && length}
          {!stop.note && note}
        </div>
        {stop.note && note}
      </div>
      {stop.poi_image_url && (
        <img src={stop.poi_image_url} alt="" loading="lazy" className="size-12 shrink-0 rounded-sm object-cover max-sm:size-10" />
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="reveal max-sm:-ml-1.5" aria-label={`More for ${name}`}><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
          <DropdownMenuItem disabled={i === 0} onSelect={() => actions.moveStop(stop.id, day.id, i - 1)}><ArrowUp /> Move up</DropdownMenuItem>
          <DropdownMenuItem disabled={n === day.stops.length} onSelect={() => actions.moveStop(stop.id, day.id, i + 2)}><ArrowDown /> Move down</DropdownMenuItem>
          {at && (
            <DropdownMenuItem asChild>
              <a href={directionsUrl([at])!} target="_blank" rel="noreferrer"><Navigation /> Open in Google Maps</a>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => actions.removeStop(stop.id)}><X /> Remove from the day</DropdownMenuItem>
          {others.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Move to</DropdownMenuLabel>
              {others.map((d) => (
                <DropdownMenuItem key={d.id} onSelect={() => actions.moveStop(stop.id, d.id, d.stops.length)}>
                  <CornerDownRight /> Day {d.day_index}{d.title ? `, ${d.title}` : ""}
                </DropdownMenuItem>
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function BookingRow({ booking, moment, time }: { booking: Booking; moment: "start" | "end"; time: string | null }) {
  const label = momentLabel(booking.type, moment);
  const where = bookingWhere(booking);
  return (
    <li className="flex gap-2 py-2 pl-7 pr-5 max-sm:gap-1.5 max-sm:pl-5">
      <span className="tabular mt-0.5 w-12 shrink-0 text-sm leading-6 max-sm:w-10">{time}</span>
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
        <BookingIcon type={booking.type} className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1 pl-1 max-sm:pl-0">
        <div className="flex min-h-7 items-center text-sm font-medium"><span className="truncate">{label ? `${label}: ` : ""}{booking.title}</span></div>
        {where && <p className="truncate text-[0.8125rem] text-muted-foreground">{where}</p>}
      </div>
    </li>
  );
}

function AddStop({ day, near, actions }: { day: TripDay; near: Point | null; actions: DayActions }) {
  const { pois } = useApp();
  const [open, setOpen] = useState(false);
  const pick = (run: () => void) => { setOpen(false); run(); };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" aria-label={`Add a stop to day ${day.day_index}`}><Plus /> Add a stop</Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(24rem,calc(100vw-2rem))] p-0">
        <PlaceSearch
          saved={pois}
          near={near}
          placeholder="Search a place, or type anything"
          onSaved={(p) => pick(() => actions.addSaved(day.id, p))}
          onFound={(p) => pick(() => actions.addFound(day.id, p))}
          onText={{ label: (t) => <>Add “{t}” without a place</>, run: (t) => pick(() => actions.addText(day.id, t)) }}
        />
      </PopoverContent>
    </Popover>
  );
}
