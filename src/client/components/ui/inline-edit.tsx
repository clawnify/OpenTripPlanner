import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  value: string | null | undefined;
  /** Saves the trimmed text, or null when it was emptied. */
  onSave: (value: string | null) => void;
  /** What the field is, for a screen reader: "Trip title". */
  label: string;
  /** Shown, faintly, when there is no value: "Set destination". */
  placeholder: string;
  type?: "text" | "time" | "date" | "number" | "url";
  multiline?: boolean;
  /** The field cannot be emptied: clearing it puts the old value back. */
  required?: boolean;
  /** How the value reads when it is not being edited. */
  display?: ReactNode;
  className?: string;
  inputClassName?: string;
}

/**
 * A value edited where it stands: click it, type, and Enter or leaving the
 * field saves. Escape puts it back. There is no edit mode to enter first.
 */
export function InlineEdit({
  value, onSave, label, placeholder, type = "text", multiline = false, required = false, display, className, inputClassName,
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (editing) {
      field.current?.focus();
      if (type === "text" && !multiline) field.current?.select();
    } else if (refocus.current) {
      refocus.current = false;
      button.current?.focus();
    }
  }, [editing, multiline, type]);

  function save() {
    if (draft === null) return;
    const next = draft.trim() || null;
    setDraft(null);
    if (next === (value || null) || (required && !next)) return;
    onSave(next);
  }

  if (editing) {
    const shared = {
      ref: field,
      value: draft,
      "aria-label": label,
      placeholder,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
      onBlur: save,
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          refocus.current = true;
          setDraft(null);
        } else if (e.key === "Enter" && (!multiline || e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          refocus.current = true;
          save();
        }
      },
      className: cn(
        "-mx-1.5 rounded-xs bg-card px-1.5 outline-none shadow-[inset_0_0_0_1px_var(--ring),0_0_0_3px_var(--ring-halo)] placeholder:text-faint",
        multiline ? "block w-[calc(100%+0.75rem)] resize-none py-1 field-sizing-content" : "min-w-0 max-w-full",
        className,
        inputClassName,
      ),
    };
    return multiline ? <textarea rows={3} {...shared} /> : <input type={type} step={type === "number" ? "any" : undefined} {...shared} />;
  }

  return (
    <button
      ref={button}
      type="button"
      aria-label={value ? `${label}: ${value}. Edit` : placeholder}
      onClick={() => setDraft(value ?? "")}
      className={cn(
        "-mx-1.5 max-w-full rounded-xs px-1.5 text-left transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring",
        multiline && "block w-[calc(100%+0.75rem)] whitespace-pre-wrap py-1",
        className,
        !value && "whitespace-nowrap text-faint",
      )}
    >
      {value ? display ?? value : placeholder}
    </button>
  );
}
