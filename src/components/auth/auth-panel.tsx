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
        width === "sm" ? "max-w-[480px]" : "max-w-[640px]",
      )}
    >
      <div className="flex items-center gap-3">
        <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-fill">
          <LogoMark className="size-6 text-primary-on" />
        </span>
        <Wordmark className="text-[24px] tracking-[-0.02em]" />
      </div>
      <section
        className="glass-strong glass-edge w-full rounded-[28px] border-[1.5px] p-10"
        aria-labelledby="judul-auth"
      >
        <h1 id="judul-auth" className="text-[24px] leading-8 font-semibold tracking-[-0.02em]">
          {title}
        </h1>
        {description && <p className="mt-1 text-body text-muted-foreground">{description}</p>}
        <div className="mt-7">{children}</div>
      </section>
      {footer && <div className="text-center text-caption text-muted-foreground">{footer}</div>}
    </div>
  );
}
