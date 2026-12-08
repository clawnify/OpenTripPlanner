import { useState } from "react";
import { Plus, Star, Check, MapPin, Pencil } from "lucide-react";
import { useApp } from "@/context";
import { formatMoney } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CategoryChip } from "@/components/category-chip";
import { PoiDialog } from "@/components/poi-dialog";
import type { Poi } from "@/types";

export function PlacesPage() {
  const app = useApp();
  const { pois } = app;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Poi | undefined>(undefined);

  const visitedCount = pois.filter((p) => p.visited).length;
  const favoriteCount = pois.filter((p) => p.favorite).length;

  function openNew() {
    setEditing(undefined);
    setDialogOpen(true);
  }
  function openEdit(p: Poi) {
    setEditing(p);
    setDialogOpen(true);
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b bg-background px-4">
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="text-sm font-semibold">Places</h1>
          <span className="tabular truncate text-[0.8125rem] text-muted-foreground">
            {pois.length} place{pois.length === 1 ? "" : "s"} · {visitedCount} visited · {favoriteCount} favorite{favoriteCount === 1 ? "" : "s"}
          </span>
        </div>
        <Button onClick={openNew} aria-label="Add place">
          <Plus /> Add place
        </Button>
      </header>

      <div className="flex-1 overflow-auto">
        {pois.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-24 text-center">
            <MapPin className="h-8 w-8 text-muted-foreground" />
            <p className="text-[0.9375rem] font-semibold">No places yet</p>
            <p className="max-w-xs text-sm text-muted-foreground">Save the spots you want to visit — they'll appear here and on the map.</p>
            <Button variant="outline" className="mt-1" onClick={openNew} aria-label="Add place">
              <Plus /> Add place
            </Button>
          </div>
        ) : (
          // The table is the page: it runs directly on the pane (DESIGN.md → Layout).
          <table className="w-full text-[0.8125rem]">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="h-8 whitespace-nowrap pl-4 pr-3 font-medium">Place</th>
                <th className="h-8 whitespace-nowrap px-3 font-medium">Category</th>
                <th className="h-8 whitespace-nowrap px-3 text-center font-medium">Status</th>
                <th className="h-8 whitespace-nowrap pl-3 pr-4 text-right font-medium">Price</th>
              </tr>
            </thead>
            <tbody>
              {pois.map((p) => (
                <tr
                  key={p.id}
                  className="group cursor-pointer border-b border-rule hover:bg-secondary"
                  onClick={() => openEdit(p)}
                >
                  <td className="py-1.5 pl-4 pr-3">
                    <div className="font-medium text-foreground">{p.name}</div>
                    {p.address && <div className="truncate text-muted-foreground">{p.address}</div>}
                  </td>
                  <td className="px-3 py-1.5">
                    <CategoryChip name={p.category_name} color={p.category_color} icon={p.category_icon} />
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="flex items-center justify-center gap-1.5">
                      {!!p.favorite && <Star className="h-4 w-4 fill-warning-solid text-warning-solid" aria-label="Favorite" />}
                      {!!p.visited && <Check className="h-4 w-4 text-success" strokeWidth={2.5} aria-label="Visited" />}
                      {!p.favorite && !p.visited && <span className="text-muted-foreground">—</span>}
                    </div>
                  </td>
                  <td className="tabular py-1.5 pl-3 pr-4 text-right text-foreground">
                    {p.price != null ? formatMoney(p.price, p.currency ?? app.settings.currency) : <span className="text-muted-foreground">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <PoiDialog open={dialogOpen} onOpenChange={setDialogOpen} poi={editing} />
    </div>
  );
}
