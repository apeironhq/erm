"use client";

import { Toaster as Sonner, toast } from "sonner";

export { toast };

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      offset={{ bottom: 40, right: 16 }}
      duration={4000}
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "!rounded-panel !border !border-border !bg-surface !text-foreground !font-sans !text-body !shadow-none",
          description: "!text-muted-foreground",
          success: "[&_[data-icon]]:!text-success",
          error: "[&_[data-icon]]:!text-danger",
          closeButton: "!border-border !bg-surface !text-muted-foreground",
        },
      }}
    />
  );
}
