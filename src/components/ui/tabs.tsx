"use client";

import { Tabs as TabsPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/cn";

export const Tabs = TabsPrimitive.Root;

export function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn(
        "flex w-fit max-w-full items-center gap-1 overflow-x-auto overflow-y-hidden glass-edge rounded-full border glass p-1",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "relative flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-body whitespace-nowrap text-muted-foreground transition-colors duration-150",
        "hover:bg-surface-hover hover:text-foreground data-[state=active]:bg-primary-fill data-[state=active]:font-semibold data-[state=active]:text-primary-on",
        "focus-visible:outline-offset-[-2px] [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn(
        "rounded-field pt-5 outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-solid focus-visible:outline-focus-ring",
        className,
      )}
      {...props}
    />
  );
}
