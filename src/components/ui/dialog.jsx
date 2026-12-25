import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * Dialog — the shadcn/ui pattern on top of Radix UI.
 *
 * Radix supplies the behaviour this app used to hand-roll inside `Modal`:
 * focus trapping, focus return to the opener, Escape, outside-click, and the
 * dialog ARIA (`role`, `aria-modal`, `aria-labelledby` from `DialogTitle`).
 *
 * The classNames are the app's existing `.modal` / `.modal-backdrop`, so every
 * stylesheet rule and responsive tweak keeps working unchanged — only the
 * behaviour moved.
 */
const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef(function DialogOverlay(
  { className, ...props },
  ref,
) {
  return (
    <DialogPrimitive.Overlay
      ref={ref}
      className={cn("modal-backdrop", className)}
      {...props}
    />
  );
});

const DialogContent = React.forwardRef(function DialogContent(
  { className, children, ...props },
  ref,
) {
  return (
    <DialogPortal>
      {/* The app's own backdrop rather than Radix's Overlay: it has to stay the
          PARENT of the panel, otherwise its flex centering and z-index stop
          applying (Radix renders Overlay and Content as siblings). Radix still
          receives outside-click and Escape through the Content layer. */}
      <div className="modal-backdrop">
        <DialogPrimitive.Content
          ref={ref}
          className={cn("modal", className)}
          {...props}
        >
          {children}
        </DialogPrimitive.Content>
      </div>
    </DialogPortal>
  );
});

/** Renders an <h2>, which is what `.modal-heading h2` styles. */
const DialogTitle = React.forwardRef(function DialogTitle(
  { className, ...props },
  ref,
) {
  return (
    <DialogPrimitive.Title ref={ref} className={cn(className)} {...props} />
  );
});

const DialogDescription = React.forwardRef(function DialogDescription(
  { className, ...props },
  ref,
) {
  return (
    <DialogPrimitive.Description
      ref={ref}
      className={cn(className)}
      {...props}
    />
  );
});

export {
  Dialog,
  DialogTrigger,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
};
