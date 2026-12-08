import { categoryFamily, cn } from "@/lib/utils";
import { categoryIcon } from "@/lib/icons";

/** A category chip: a fact, not a status. A 20px pill in the category's
 *  family (tint fill, same-hue text) with its lucide icon. Renders nothing
 *  when there's no category. */
export function CategoryChip({
  name,
  color,
  icon,
  className,
}: {
  name: string | null | undefined;
  color: string | null | undefined;
  icon?: string | null;
  className?: string;
}) {
  if (!name) return null;
  const Icon = categoryIcon(icon);
  const n = categoryFamily(color);
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[0.8125rem] font-medium",
        `bg-cat-${n}-tint text-cat-${n}-text`,
        className,
      )}
    >
      <Icon className="h-3 w-3" />
      {name}
    </span>
  );
}
