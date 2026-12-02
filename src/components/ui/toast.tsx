"use client";

import * as React from "react";
import { Toaster as Sonner, toast } from "sonner";

export { toast };

export function useNotifGalat(state: { error?: string } | null | undefined, aktif = true) {
  React.useEffect(() => {
    if (!aktif || !state?.error) return;
    const id = toast.error(state.error);
    return () => {
      toast.dismiss(id);
    };
  }, [state, aktif]);
}

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      // Di atas status bar (40) dan footer aksi workspace (~65), agar toast tidak
      // menutupi Simpan draf/Finalisasi; hover pada toast menahannya tetap tampil.
      offset={{ bottom: 120, right: 16 }}
      duration={4000}
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "glass-strong elevasi !shadow-none !rounded-[16px] !border !border-transparent ![background:linear-gradient(var(--glass-strong),var(--glass-strong))_padding-box,var(--edge)_border-box] !text-foreground !font-sans !text-body",
          description: "!text-muted-foreground",
          success: "[&_[data-icon]]:!text-success",
          error: "[&_[data-icon]]:!text-danger",
          closeButton: "!border-border !bg-surface !text-muted-foreground",
        },
      }}
    />
  );
}
