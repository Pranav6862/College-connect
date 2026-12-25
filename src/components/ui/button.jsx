import * as React from "react"
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

/**
 * The app's single button component.
 *
 * Variant sizes and colours reproduce exactly what `.primary`, `.secondary`
 * and `.danger` used to do in styles.css / workspace.css, so replacing
 * `<button className="primary">` with `<Button>` does not change how a page
 * looks. Height and radius live on the variant because that is how the old
 * classes were split (primary and secondary share a 42px/8px box, danger does
 * not); `size` is for the occasional exception.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /* old .primary — 42px, 8px radius, brand green, white text */
        default:
          "min-h-[42px] px-4 py-[11px] text-xs font-[550] rounded-card bg-primary text-primary-foreground border border-primary hover:bg-brand-dark",
        /* old .secondary — 42px, 8px radius, white, forest-green text */
        secondary:
          "min-h-[42px] px-4 py-[11px] text-xs font-semibold rounded-card bg-white text-[#354e37] border border-line hover:bg-[#f0f4e9] hover:border-[#b9cbb0]",
        /* old .danger — 4px radius, muted red */
        destructive:
          "min-h-[42px] px-4 py-[11px] text-xs font-[550] rounded-sm bg-[#a83d36] text-white border border-[#a83d36] hover:opacity-90",
        outline:
          "min-h-[42px] px-4 py-[11px] text-xs font-[550] rounded-card border border-line bg-transparent text-ink hover:bg-brand-soft",
        ghost:
          "min-h-[42px] px-4 py-[11px] text-xs font-[550] rounded-card text-ink hover:bg-brand-soft",
        link:
          "px-0 text-xs font-[550] text-primary underline underline-offset-4 hover:opacity-80",
      },
      size: {
        default: "",
        xs: "min-h-[30px] px-2.5 text-[11px]",
        sm: "min-h-[34px] px-3",
        lg: "min-h-[48px] px-6 text-sm",
        icon: "min-w-[38px] min-h-[38px] px-0 rounded-card",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/**
 * The old stylesheet classes, kept on the element so contextual rules that
 * adjust a button inside a particular panel (`.home-create-actions > .primary`,
 * `.attention-item .secondary`, …) still apply. The base `.primary`/`.secondary`
 * rules were removed — the variants above now provide that styling.
 */
const LEGACY = { default: "primary", secondary: "secondary", destructive: "danger" };

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size }), LEGACY[variant], className)}
      {...props}
    />
  )
}

export { Button, buttonVariants }
