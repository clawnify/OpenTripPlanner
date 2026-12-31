import { useState } from "react";
import { ChevronDown, Copy, ExternalLink, Plus, Trash2 } from "lucide-react";
import { openChat, useHasChat } from "@clawnify/app/client";
import { useApp } from "@/context";
import { cn, formatDate, formatMoney } from "@/lib/utils";
import { ConfirmButton } from "@/components/confirm-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { InlineEdit } from "@/components/ui/inline-edit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BOOKING_LABEL, BOOKING_TYPES } from "../../../shared/itinerary";
import { BookingDialog } from "./booking-dialog";
import { BookingIcon, bookingWhen, bookingWhere, bookingWords } from "./booking-parts";
import type { Booking, NewBooking, TripDetail } from "@/types";

const DAY = { weekday: "short", month: "short", day: "numeric", year: "numeric" } as const;

/** What is already reserved: each on one line, opened for the rest. */
export function BookingsCard({ trip, onChanged }: { trip: TripDetail; onChanged: () => Promise<void> }) {
  const app = useApp();
  const hasChat = useHasChat();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const { bookings } = trip;

  async function change(work: Promise<unknown>) {
    try {
      await work;
      await onChanged();
    } catch (err) {
      app.setError((err as Error).message);
    }
  }

  return (
    <Card>
      <div className={cn("flex items-center gap-2 px-5 py-3", bookings.length > 0 && "border-b border-rule")}>
        <h2 className="card-title">Bookings</h2>
        <span className="tabular text-sm text-muted-foreground">{bookings.length}</span>
        <div className="ml-auto flex items-center gap-1">
          {hasChat && (
            <Button
              variant="ghost"
              onClick={() => openChat(`Add this booking to the trip "${trip.title}" (trip ${trip.id}). Here is the confirmation: `)}
            >
              From a confirmation
            </Button>
          )}
          <IconButton label="Add booking" onClick={() => setAdding(true)}><Plus /></IconButton>
        </div>
      </div>

      {bookings.length > 0 && (
        <ul>
          {bookings.map((b) => {
            const expanded = open === b.id;
            const where = bookingWhere(b);
            return (
              <li key={b.id} className="border-b border-rule last:border-0">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : b.id)}
                  className="flex min-h-12 w-full items-center gap-3 px-5 py-2 text-left transition-colors hover:bg-secondary/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <BookingIcon type={b.type} className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{b.title}</span>
                    <span className="tabular block truncate text-[0.8125rem] text-muted-foreground">
                      {[bookingWhen(b), where].filter(Boolean).join(" · ") || BOOKING_LABEL[b.type as keyof typeof BOOKING_LABEL]}
                    </span>
                  </span>
                  {b.price != null && (
                    <span className="tabular shrink-0 text-sm">{formatMoney(b.price, b.currency ?? app.settings.currency)}</span>
                  )}
                  <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />
                </button>
                {expanded && (
                  <BookingDetail
                    booking={b}
                    onSave={(patch) => change(app.updateBooking(b.id, patch))}
                    onDelete={() => { setOpen(null); void change(app.deleteBooking(b.id)); }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      <BookingDialog
        open={adding}
        onOpenChange={setAdding}
        trip={trip}
        onSave={async (data) => {
          await app.addBooking(trip.id, data);
          await onChanged();
        }}
      />
    </Card>
  );
}

function BookingDetail({ booking: b, onSave, onDelete }: { booking: Booking; onSave: (patch: NewBooking) => void; onDelete: () => void }) {
  const app = useApp();
  const words = bookingWords(b.type);
  const currency = b.currency ?? app.settings.currency;
  return (
    <div className="px-5 pb-4 pl-12">
      <dl className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-4 gap-y-1.5 text-sm">
        <Field label="Name">
          <InlineEdit label="Name" placeholder="Set name" required value={b.title} onSave={(v) => v && onSave({ title: v })} />
        </Field>
        <Field label="Type">
          <Select value={b.type} onValueChange={(type) => onSave({ type })}>
            <SelectTrigger aria-label="Type" className="-my-1 -ml-1.5 h-7 w-auto gap-1.5 border-0 bg-transparent px-1.5 shadow-none hover:bg-secondary"><SelectValue /></SelectTrigger>
            <SelectContent>
              {BOOKING_TYPES.map((t) => <SelectItem key={t} value={t}>{BOOKING_LABEL[t]}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field label={words.start} className="flex flex-wrap gap-x-3">
          <InlineEdit type="date" label={`${words.start} date`} placeholder="Set date" value={b.start_date} display={formatDate(b.start_date, DAY)} onSave={(v) => onSave({ start_date: v })} />
          <InlineEdit type="time" label={`${words.start} time`} placeholder="Set time" value={b.start_time} onSave={(v) => onSave({ start_time: v })} />
        </Field>
        <Field label={words.end} className="flex flex-wrap gap-x-3">
          <InlineEdit type="date" label={`${words.end} date`} placeholder="Set date" value={b.end_date} display={formatDate(b.end_date, DAY)} onSave={(v) => onSave({ end_date: v })} />
          <InlineEdit type="time" label={`${words.end} time`} placeholder="Set time" value={b.end_time} onSave={(v) => onSave({ end_time: v })} />
        </Field>
        <Field label={words.from}>
          <InlineEdit label={words.from} placeholder="Set place" value={b.location} onSave={(v) => onSave({ location: v })} />
        </Field>
        {words.to && (
          <Field label={words.to}>
            <InlineEdit label={words.to} placeholder="Set place" value={b.end_location} onSave={(v) => onSave({ end_location: v })} />
          </Field>
        )}
        <Field label="Confirmation">
          <span className="-ml-1.5 inline-flex max-w-full items-center gap-0.5">
            <InlineEdit label="Confirmation number" placeholder="Set number" value={b.confirmation} onSave={(v) => onSave({ confirmation: v })} className="tabular mx-0" />
            {b.confirmation && <CopyButton text={b.confirmation} />}
          </span>
        </Field>
        <Field label="Price">
          <InlineEdit
            type="number" label="Price" placeholder="Set price"
            value={b.price == null ? null : String(b.price)}
            display={formatMoney(b.price, currency)}
            onSave={(v) => {
              const price = v === null ? null : Number(v);
              if (price === null || price >= 0) onSave({ price, currency });
            }}
          />
        </Field>
        <Field label="Link">
          <span className="-ml-1.5 inline-flex max-w-full items-center gap-0.5">
            <InlineEdit type="url" label="Link" placeholder="Set link" value={b.link} onSave={(v) => onSave({ link: v })} className="mx-0 truncate" />
            {b.link && /^https?:/i.test(b.link) && (
              <a href={b.link} target="_blank" rel="noreferrer" aria-label="Open the link" className="shrink-0 text-muted-foreground hover:text-foreground"><ExternalLink className="size-3.5" /></a>
            )}
          </span>
        </Field>
        <Field label="Note">
          <InlineEdit multiline label="Note" placeholder="Set note" value={b.note} onSave={(v) => onSave({ note: v })} />
        </Field>
      </dl>
      <ConfirmButton
        variant="ghost"
        className="-ml-1.5 mt-3"
        prompt={`Delete "${b.title}"?`}
        description="It leaves this trip. Nothing is cancelled with the company you booked with."
        onConfirm={onDelete}
      >
        <Trash2 /> Delete booking
      </ConfirmButton>
    </div>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-[0.8125rem] leading-5 text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0", className)}>{children}</dd>
    </>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <IconButton
      label={copied ? "Copied" : "Copy"}
      className="size-6"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }).catch(() => {});
      }}
    >
      <Copy className="!size-3.5" />
    </IconButton>
  );
}
