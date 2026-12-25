import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Native <textarea> sharing the field styling used by <Input>.
 * `resize: vertical` and the placeholder colour come from the global CSS.
 */
const Textarea = React.forwardRef(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      className={cn(
        "min-h-[42px] min-w-0 rounded-card border border-line bg-white px-3 py-[11px] text-[13px] text-ink outline-none",
        className,
      )}
      {...props}
    />
  );
});

export { Textarea };
