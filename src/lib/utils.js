import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Join class names, letting the later Tailwind utility win on conflicts.
 * Every shadcn/ui component routes its classes through this.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
