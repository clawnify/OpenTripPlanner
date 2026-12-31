import { useState } from "react";
import { Check, Copy, ExternalLink, Share2 } from "lucide-react";
import { useApp } from "@/context";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { TripDetail } from "@/types";

export function ShareButton({ trip, onChanged }: { trip: TripDetail; onChanged: () => Promise<void> }) {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = trip.share_url;

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
      await onChanged();
    } catch (err) {
      app.setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function copy() {
    if (!url) return;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline"><Share2 /> {url ? "Shared" : "Share"}</Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1rem))] space-y-3 p-4">
        <div className="space-y-1">
          <h2 className="text-[0.9375rem] font-semibold">Share this trip</h2>
          <p className="text-sm text-muted-foreground">
            A page to read on any phone, without an account. Anyone with the link sees the days, times, places and notes, never confirmation numbers or prices.
          </p>
        </div>
        {url ? (
          <>
            <div className="flex items-center gap-1">
              <Input readOnly value={url} aria-label="Link to the shared page" onFocus={(e) => e.target.select()} />
              <IconButton label={copied ? "Copied" : "Copy link"} onClick={copy}>{copied ? <Check /> : <Copy />}</IconButton>
              <IconButton label="Open the page" asChild>
                <a href={url} target="_blank" rel="noreferrer"><ExternalLink /></a>
              </IconButton>
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[0.8125rem] text-muted-foreground">Turning it off ends this link for good.</p>
              <Button variant="ghost" disabled={busy} onClick={() => void run(() => app.unshareTrip(trip.id))}>Turn off</Button>
            </div>
          </>
        ) : (
          <Button disabled={busy} onClick={() => void run(() => app.shareTrip(trip.id))}>Create link</Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
