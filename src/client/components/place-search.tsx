import { useEffect, useMemo, useState, type ReactNode } from "react";
import { MapPin, Plus } from "lucide-react";
import { api } from "@/api";
import { categoryIcon } from "@/lib/icons";
import { categoryFamily, cn } from "@/lib/utils";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import type { FoundPlace, Poi } from "@/types";

const PAUSE_MS = 350;

type Search = { q: string; found: FoundPlace[]; problem: string | null };

/**
 * Find a place by typing: first among the saved ones, then on the map of the
 * world. What is typed can also stand on its own, where the caller allows it.
 */
export function PlaceSearch({
  saved = [], near, placeholder, onSaved, onFound, onText,
}: {
  saved?: Poi[];
  /** Results close to here come first. */
  near?: { lat: number; lng: number } | null;
  placeholder: string;
  onSaved?: (poi: Poi) => void;
  onFound: (place: FoundPlace) => void;
  onText?: { label: (text: string) => ReactNode; run: (text: string) => void };
}) {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState<Search | null>(null);
  const text = q.trim();
  const at = near ? `&lat=${near.lat}&lng=${near.lng}` : "";

  useEffect(() => {
    if (text.length < 3) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const res = await api<{ results: FoundPlace[] }>("GET", `/api/geocode?q=${encodeURIComponent(text)}${at}`);
        if (!stale) setSearch({ q: text, found: res.results, problem: null });
      } catch (err) {
        if (!stale) setSearch({ q: text, found: [], problem: (err as Error).message });
      }
    }, PAUSE_MS);
    return () => { stale = true; clearTimeout(timer); };
  }, [text, at]);

  const mine = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return saved
      .filter((p) => words.every((w) => `${p.name} ${p.address ?? ""}`.toLowerCase().includes(w)))
      .slice(0, text ? 6 : 8);
  }, [saved, text]);

  const searching = text.length >= 3 && search?.q !== text;
  const answer = search?.q === text ? search : null;

  return (
    <Command shouldFilter={false} label={placeholder}>
      <CommandInput value={q} onValueChange={setQ} placeholder={placeholder} autoFocus />
      <CommandList>
        {mine.length > 0 && onSaved && (
          <CommandGroup heading="Saved places">
            {mine.map((p) => {
              const Icon = categoryIcon(p.category_icon);
              return (
                <CommandItem key={p.id} value={`saved-${p.id}`} onSelect={() => onSaved(p)}>
                  <Icon className={cn(`text-cat-${categoryFamily(p.category_color)}-text`)} />
                  <Line name={p.name} address={p.address} />
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
        {text.length >= 3 && (
          <CommandGroup heading="On the map">
            {searching && (
              <div className="space-y-2.5 px-2 py-2" aria-label="Searching">
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
            )}
            {answer?.problem && <p className="px-2 py-1.5 text-sm text-muted-foreground">{answer.problem}</p>}
            {answer && !answer.problem && !answer.found.length && (
              <p className="px-2 py-1.5 text-sm text-muted-foreground">No place found by that name.</p>
            )}
            {answer?.found.map((f, i) => (
              <CommandItem key={`${f.lat},${f.lng},${i}`} value={`found-${i}`} onSelect={() => onFound(f)}>
                <MapPin className="text-muted-foreground" />
                <Line name={f.name} address={f.address} />
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {text && onText && (
          <CommandGroup>
            <CommandItem value="text" onSelect={() => onText.run(text)}>
              <Plus className="text-muted-foreground" />
              <span className="min-w-0 truncate">{onText.label(text)}</span>
            </CommandItem>
          </CommandGroup>
        )}
        {!text && !mine.length && (
          <p className="px-2 py-3 text-sm text-muted-foreground">Type the name of a sight, a restaurant or an address.</p>
        )}
      </CommandList>
    </Command>
  );
}

function Line({ name, address }: { name: string; address?: string | null }) {
  return (
    <span className="min-w-0">
      <span className="block truncate font-medium">{name}</span>
      {address && <span className="block truncate text-[0.8125rem] text-muted-foreground">{address}</span>}
    </span>
  );
}
