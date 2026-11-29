import * as React from "react";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { cn } from "@/lib/cn";

type AuthPanelProps = {
  title: string;
  description?: React.ReactNode;
  width?: "sm" | "md";
  footer?: React.ReactNode;
  children: React.ReactNode;
};

export function AuthPanel({ title, description, width = "sm", footer, children }: AuthPanelProps) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col items-center gap-6",
        width === "sm" ? "max-w-[400px]" : "max-w-[560px]",
      )}
    >
      <div className="flex items-center gap-2.5">
        <LogoMark className="size-7" />
        <Wordmark className="text-section" />
      </div>
      <section className="w-full rounded-modal border border-border bg-surface p-8" aria-labelledby="judul-auth">
        <h1 id="judul-auth" className="text-panel font-semibold">
          {title}
        </h1>
        {description && <p className="mt-1 text-body text-muted-foreground">{description}</p>}
        <div className="mt-6">{children}</div>
      </section>
      {footer && <div className="text-center text-caption text-muted-foreground">{footer}</div>}
    </div>
  );
}
