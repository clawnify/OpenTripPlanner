import { useEffect, useState } from "react";
import { useApp } from "@/context";
import { TRIP_COLORS } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Trip } from "@/types";

/** Start a trip: where and when. The rest is filled in on its own page. */
export function TripDialog({
  open, onOpenChange, onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (trip: Trip) => void;
}) {
  const app = useApp();
  const [title, setTitle] = useState("");
  const [destination, setDestination] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(""); setDestination(""); setStart(""); setEnd(""); setProblem(null);
  }, [open]);

  const name = title.trim() || destination.trim();

  async function save() {
    if (!name) return;
    setSaving(true);
    setProblem(null);
    try {
      const trip = await app.createTrip({
        title: name,
        destination: destination.trim() || null,
        start_date: start || null,
        end_date: end || null,
        // The next colour along, so trips side by side differ.
        color: TRIP_COLORS[app.tripTotal % TRIP_COLORS.length],
      });
      onOpenChange(false);
      onCreated(trip);
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>New trip</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="contents">
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="trip-dest">Where to</Label>
              <Input id="trip-dest" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Lisbon, Portugal" autoFocus />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="trip-start">Start date</Label>
                <Input id="trip-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="trip-end">End date</Label>
                <Input id="trip-end" type="date" min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="trip-title">Title</Label>
              <Input id="trip-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={destination.trim() || "3 days in Lisbon"} />
            </div>
            {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost">Cancel</Button></DialogClose>
            <Button type="submit" disabled={saving || !name}>Create trip</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
