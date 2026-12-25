import * as React from "react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * shadcn-style tabs on Radix. Radix supplies the ARIA this app was
 * missing: role="tablist" / "tab" / "tabpanel", aria-selected and
 * roving-focus arrow-key navigation.
 *
 * `className` passes through so the existing `.tabs` rules keep styling
 * the list and its triggers unchanged.
 */
const Tabs = TabsPrimitive.Root;

const TabsList = React.forwardRef(function TabsList({ className, ...props }, ref) {
  return <TabsPrimitive.List ref={ref} className={cn("", className)} {...props} />;
});

const TabsTrigger = React.forwardRef(function TabsTrigger({ className, ...props }, ref) {
  return <TabsPrimitive.Trigger ref={ref} className={cn("", className)} {...props} />;
});

const TabsContent = React.forwardRef(function TabsContent({ className, ...props }, ref) {
  return <TabsPrimitive.Content ref={ref} className={cn("", className)} {...props} />;
});

export { Tabs, TabsList, TabsTrigger, TabsContent };
