import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Tags } from "lucide-react";
import { useApp } from "@/context";
import { categoryFamily, cn, CATEGORY_SWATCHES } from "@/lib/utils";
import { categoryIcon, CATEGORY_ICON_NAMES } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Category } from "@/types";
import { ConfirmButton } from "@/components/confirm-button";

export function CategoriesPage() {
  const app = useApp();
  const { categories } = app;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | undefined>(undefined);

  function openNew() {
    setEditing(undefined);
    setOpen(true);
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b bg-background px-4">
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="text-sm font-semibold">Categories</h1>
          <span className="tabular text-[0.8125rem] text-muted-foreground">
            {categories.length} categor{categories.length === 1 ? "y" : "ies"}
          </span>
        </div>
        <Button onClick={openNew} aria-label="New category">
          <Plus /> New category
        </Button>
      </header>

      <div className="flex-1 overflow-auto bg-background">
        {categories.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-24 text-center">
            <Tags className="h-8 w-8 text-muted-foreground" />
            <p className="text-[0.9375rem] font-semibold">No categories yet</p>
            <p className="max-w-xs text-sm text-muted-foreground">Categories color your places on the map. Add one to get started.</p>
            <Button variant="outline" className="mt-1" onClick={openNew} aria-label="New category">
              <Plus /> New category
            </Button>
          </div>
        ) : (
          // A list page: the rows run directly on the pane.
          <ul>
            {categories.map((cat) => {
              const Icon = categoryIcon(cat.icon);
              const n = categoryFamily(cat.color);
              return (
                <li key={cat.id} className="flex h-12 items-center justify-between gap-3 border-b border-rule pl-4 pr-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-sm", `bg-cat-${n}-tint text-cat-${n}-text`)}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-medium">{cat.name}</div>
                      <div className="tabular text-[0.8125rem] text-muted-foreground">
                        {cat.poi_count ?? 0} place{(cat.poi_count ?? 0) === 1 ? "" : "s"}
                      </div>
                    </div>
                  </div>
                  <IconButton label={`Edit ${cat.name}`} onClick={() => { setEditing(cat); setOpen(true); }}>
                    <Pencil />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <CategoryDialog open={open} onOpenChange={setOpen} category={editing} />
    </div>
  );
}

function CategoryDialog({
  open,
  onOpenChange,
  category,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  category?: Category;
}) {
  const app = useApp();
  const [name, setName] = useState("");
  const [color, setColor] = useState(CATEGORY_SWATCHES[0]);
  const [icon, setIcon] = useState("map-pin");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? "");
    setColor(category?.color ?? CATEGORY_SWATCHES[0]);
    setIcon(category?.icon ?? "map-pin");
  }, [open, category]);

  async function save() {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = { name: name.trim(), color, icon };
      if (category) await app.updateCategory(category.id, payload);
      else await app.createCategory(payload);
      onOpenChange(false);
    } catch (err) {
      app.setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!category) return;
    try {
      await app.deleteCategory(category.id);
      onOpenChange(false);
    } catch (err) {
      app.setError((err as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? "Edit category" : "New category"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="contents">
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="cat-name">Name</Label>
            <Input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Food" />
          </div>

          <div className="grid gap-1.5">
            <Label>Color</Label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_SWATCHES.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${i + 1}`}
                  aria-pressed={categoryFamily(color) === String(i)}
                  onClick={() => setColor(c)}
                  className={cn(
                    "h-6 w-6 rounded-full ring-offset-2 ring-offset-background transition",
                    `bg-cat-${i}-solid`,
                    categoryFamily(color) === String(i) && "ring-2 ring-foreground",
                  )}
                />
              ))}
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label>Icon</Label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_ICON_NAMES.map((n) => {
                const Icon = categoryIcon(n);
                return (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Icon ${n}`}
                    aria-pressed={icon === n}
                    onClick={() => setIcon(n)}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-sm transition-colors",
                      icon === n ? "bg-secondary text-foreground shadow-raised" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter className="mt-2">
          {category && (
            <ConfirmButton
              variant="destructive"
              className="sm:mr-auto"
              prompt={`Delete "${category.name}"?`}
              description={`Its ${category.poi_count ?? 0} place${(category.poi_count ?? 0) === 1 ? "" : "s"} stay, without a category.`}
              onConfirm={remove}
            >
              <Trash2 /> Delete
            </ConfirmButton>
          )}
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" disabled={saving || !name.trim()}>
            {category ? "Save changes" : "Create"}
          </Button>
        </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
