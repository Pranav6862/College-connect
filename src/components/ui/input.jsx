import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Native <input> with the app's default field styling (measured from
 * styles.css + workspace.css: 1px #dde4d9 border, 8px radius, 42px
 * min-height, 13px type, 11px/12px padding).
 *
 * Contextual rules such as `.modal input` or `.filter-row input` still
 * apply because they target the element itself.
 */
const Input = React.forwardRef(function Input({ className, type, ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      data-slot="input"
      className={cn(
        "min-h-[42px] min-w-0 rounded-card border border-line bg-white px-3 py-[11px] text-[13px] text-ink outline-none",
        className,
      )}
      {...props}
    />
  );
});

export { Input };
