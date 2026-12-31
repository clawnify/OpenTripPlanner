import { useEffect, useState } from "react";
import { useApp } from "@/context";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BOOKING_LABEL, BOOKING_TYPES, type BookingType } from "../../../shared/itinerary";
import { BookingIcon, bookingWords } from "./booking-parts";
import type { NewBooking, TripDetail } from "@/types";

const NAME_EXAMPLE: Record<BookingType, string> = {
  flight: "TP 1351 to Lisbon",
  train: "Alfa Pendular to Porto",
  bus: "Night bus to Faro",
  ferry: "Ferry to Cacilhas",
  car: "Compact car",
  stay: "Guesthouse in Baixa",
  activity: "Tram tour",
  restaurant: "Dinner for two",
  other: "Travel insurance",
};

const BLANK = {
  title: "", start_date: "", start_time: "", end_date: "", end_time: "", location: "", end_location: "",
  confirmation: "", price: "", currency: "",
};

export function BookingDialog({
  open, onOpenChange, trip, onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: TripDetail;
  onSave: (data: NewBooking) => Promise<void>;
}) {
  const { settings } = useApp();
  // What the last booking was paid in; a trip rarely mixes.
  const currency = trip.bookings.findLast((b) => b.currency)?.currency ?? settings.currency;
  const [type, setType] = useState<BookingType>("flight");
  const [f, setF] = useState(BLANK);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Filled in as it opens and not again: the trip can change underneath while someone types.
  useEffect(() => {
    if (!open) return;
    setType("flight");
    setProblem(null);
    setF({ ...BLANK, start_date: trip.start_date ?? "", currency });
  }, [open]);

  const words = bookingWords(type);
  const text = (key: keyof typeof BLANK) => ({
    id: `booking-${key}`,
    value: f[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF((prev) => ({ ...prev, [key]: e.target.value })),
  });

  async function save() {
    setSaving(true);
    setProblem(null);
    const or = (v: string) => v.trim() || null;
    try {
      await onSave({
        type,
        title: f.title.trim(),
        start_date: or(f.start_date), start_time: or(f.start_time),
        end_date: or(f.end_date), end_time: or(f.end_time),
        location: or(f.location), end_location: words.to ? or(f.end_location) : null,
        confirmation: or(f.confirmation),
        price: f.price ? Number(f.price) : null,
        currency: f.price ? or(f.currency) : null,
      });
      onOpenChange(false);
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Add booking</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="contents">
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Type">
              {BOOKING_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={type === t}
                  onClick={() => setType(t)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-sm px-2 text-[0.8125rem] font-medium transition-colors",
                    type === t ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                  )}
                >
                  <BookingIcon type={t} className="size-3.5" /> {BOOKING_LABEL[t]}
                </button>
              ))}
            </div>
            <Row label="Name" htmlFor="booking-title"><Input {...text("title")} placeholder={NAME_EXAMPLE[type]} autoFocus /></Row>
            <div className="grid gap-4">
              <Row label={words.start} htmlFor="booking-start_date">
                <div className="flex gap-2">
                  <Input type="date" {...text("start_date")} />
                  <Input type="time" {...text("start_time")} aria-label={`${words.start} time`} className="w-32 shrink-0" />
                </div>
              </Row>
              <Row label={words.end} htmlFor="booking-end_date">
                <div className="flex gap-2">
                  <Input type="date" min={f.start_date || undefined} {...text("end_date")} />
                  <Input type="time" {...text("end_time")} aria-label={`${words.end} time`} className="w-32 shrink-0" />
                </div>
              </Row>
            </div>
            <div className={cn("grid grid-cols-1 gap-4", words.to && "sm:grid-cols-2")}>
              <Row label={words.from} htmlFor="booking-location"><Input {...text("location")} /></Row>
              {words.to && <Row label={words.to} htmlFor="booking-end_location"><Input {...text("end_location")} /></Row>}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Row label="Confirmation number" htmlFor="booking-confirmation"><Input {...text("confirmation")} /></Row>
              <Row label="Price" htmlFor="booking-price">
                <div className="flex gap-2">
                  <Input type="number" min="0" step="any" inputMode="decimal" {...text("price")} />
                  <Input {...text("currency")} aria-label="Currency" maxLength={3} className="w-20 shrink-0" />
                </div>
              </Row>
            </div>
            {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost">Cancel</Button></DialogClose>
            <Button type="submit" disabled={saving || !f.title.trim()}>Add booking</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
