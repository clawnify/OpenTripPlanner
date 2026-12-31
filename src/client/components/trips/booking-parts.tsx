import { BedDouble, Bus, CarFront, Plane, Ship, Ticket, TrainFront, Utensils, Bookmark, type LucideIcon } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { isTransport, type BookingType } from "../../../shared/itinerary";
import type { Booking } from "@/types";

const ICONS: Record<BookingType, LucideIcon> = {
  flight: Plane,
  train: TrainFront,
  bus: Bus,
  ferry: Ship,
  car: CarFront,
  stay: BedDouble,
  activity: Ticket,
  restaurant: Utensils,
  other: Bookmark,
};

export function BookingIcon({ type, className }: { type: string; className?: string }) {
  const Icon = ICONS[type as BookingType] ?? Bookmark;
  return <Icon aria-hidden className={className} />;
}

/** What a booking's fields are called for its type. */
export function bookingWords(type: string) {
  if (type === "stay") return { start: "Check in", end: "Check out", from: "Address", to: null };
  if (type === "car") return { start: "Pick up", end: "Drop off", from: "Pick-up place", to: "Drop-off place" };
  if (isTransport(type)) return { start: "Leaves", end: "Arrives", from: "From", to: "To" };
  return { start: "Starts", end: "Ends", from: "Address", to: null };
}

const short = (d: string) => formatDate(d, { weekday: "short", month: "short", day: "numeric" });

/** "Sat, Jan 30, 15:00 to Mon, Feb 1, 11:00" */
export function bookingWhen(b: Booking): string {
  const start = [b.start_date && short(b.start_date), b.start_time].filter(Boolean).join(", ");
  const sameDay = !b.end_date || b.end_date === b.start_date;
  const end = [!sameDay && b.end_date ? short(b.end_date) : null, b.end_time].filter(Boolean).join(", ");
  return [start, end].filter(Boolean).join(" to ");
}

export function bookingWhere(b: Booking): string {
  return b.location && b.end_location ? `${b.location} to ${b.end_location}` : b.location ?? b.end_location ?? "";
}
