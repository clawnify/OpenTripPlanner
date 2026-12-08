import { useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * A destructive button that asks first, in a dialog that names the object and
 * says what is lost (DESIGN.md → Interaction). Native confirm() is blocked
 * when the app runs inside an embedded workspace frame, where it silently
 * returns false and the delete never happens.
 */
export function ConfirmButton({
  prompt,
  description,
  confirmLabel = "Delete",
  onConfirm,
  children,
  ...button
}: Omit<ButtonProps, "onClick"> & {
  /** Names the object: `Delete "3 Days in Lisbon"?` */
  prompt: string;
  /** What is lost. */
  description?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  children: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const trigger = (
    <Button type="button" {...button} onClick={() => setAsking(true)}>
      {children}
    </Button>
  );
  // An icon-only trigger shows its name in a tooltip, like IconButton.
  const label = button.size === "icon" ? button["aria-label"] : undefined;
  return (
    <>
      {label ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ) : trigger}
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent role="alertdialog" className="sm:max-w-md">
          <form
            className="min-w-0 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setAsking(false);
              onConfirm();
            }}
          >
            <DialogHeader>
              <DialogTitle>{prompt}</DialogTitle>
              {description && <DialogDescription>{description}</DialogDescription>}
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
              <Button type="submit" variant="destructive" autoFocus>{confirmLabel}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
