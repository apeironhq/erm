"use client";

import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/cn";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const overlay =
  "fixed inset-0 z-50 bg-overlay backdrop-blur-[3px] data-[state=open]:animate-[fade-in_150ms_ease-out] data-[state=closed]:animate-[fade-out_120ms_ease-in]";

type DialogContentProps = React.ComponentProps<typeof DialogPrimitive.Content> & {
  size?: "sm" | "md" | "lg";
  dismissible?: boolean;
};

const widths = {
  sm: "w-[min(440px,calc(100vw-32px))]",
  md: "w-[min(560px,calc(100vw-32px))]",
  lg: "w-[min(720px,calc(100vw-32px))]",
};

export function DialogContent({ className, size = "sm", dismissible = true, children, ...props }: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={overlay} />
      <DialogPrimitive.Content
        onEscapeKeyDown={dismissible ? undefined : (e) => e.preventDefault()}
        onPointerDownOutside={dismissible ? undefined : (e) => e.preventDefault()}
        className={cn(
          "glass-strong glass-edge elevasi fixed border top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-48px)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-modal outline-none",
          widths[size],
          className,
        )}
        {...props}
      >
        {children}
        {dismissible && (
          <DialogPrimitive.Close
            aria-label="Tutup"
            className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-field text-muted-foreground hover:bg-surface-hover hover:text-foreground"
          >
            <X aria-hidden className="size-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex flex-col gap-1.5 border-b border-transparent px-6 pt-6 pr-14 pb-4 transition-colors duration-150",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Focus trap Radix memindahkan fokus tanpa menggulir saat Tab berputar ke kontrol pertama,
 * sehingga kontrol yang aktif bisa berada di luar area gulir. Gulir seperlunya agar tetap terlihat.
 */
export function tampakkanFokus(e: React.FocusEvent<HTMLElement>) {
  if (e.target instanceof HTMLElement && e.target !== e.currentTarget) e.target.scrollIntoView({ block: "nearest" });
}

/** Garis di bawah kepala dialog muncul saat isi digulir, agar isi tidak tampak terpotong tepat di bawah judul. */
function tandaiGulir(e: React.UIEvent<HTMLDivElement>) {
  const el = e.currentTarget;
  if (el.scrollTop > 0) el.setAttribute("data-tergulir", "");
  else el.removeAttribute("data-tergulir");
}

export function DialogBody({ className, onFocus, onScroll, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn("min-h-0 flex-1 overflow-y-auto px-6 pt-1 pb-5", className)}
      onScroll={(e) => {
        onScroll?.(e);
        tandaiGulir(e);
      }}
      onFocus={(e) => {
        onFocus?.(e);
        tampakkanFokus(e);
      }}
      {...props}
    />
  );
}

export function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("flex flex-wrap justify-end gap-2 border-t border-border px-6 py-4", className)} {...props} />
  );
}

export function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn("text-panel font-semibold text-foreground", className)} {...props} />;
}

export function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn("text-body text-muted-foreground", className)} {...props} />;
}
