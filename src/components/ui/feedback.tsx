import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/cn";

type ProgressProps = { value: number | null; label: string; detail?: string; className?: string };

export function Progress({ value, label, detail, className }: ProgressProps) {
  const pct = value === null ? null : Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between gap-4 text-caption">
        <span className="text-foreground">{label}</span>
        <span className="tabular text-muted-foreground">
          {pct === null ? detail : `${pct}%${detail ? ` · ${detail}` : ""}`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
        className="h-1.5 overflow-hidden rounded-full bg-surface-hover"
      >
        {pct === null ? (
          <div className="h-full w-2/5 animate-[indeterminate_1.2s_ease-in-out_infinite] rounded-full bg-primary-fill" />
        ) : (
          <div
            className="h-full rounded-full bg-primary-fill transition-[width] duration-200"
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-field bg-surface-hover", className)} />;
}

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
};

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-14 text-center", className)}>
      <div className="flex size-11 items-center justify-center rounded-full bg-surface-subtle text-muted-foreground">
        <Icon aria-hidden className="size-5" strokeWidth={1.75} />
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <p className="text-panel font-semibold text-foreground">{title}</p>
        {description && <p className="text-body text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

const alertTone: Record<"info" | "success" | "warning" | "danger", { icon: LucideIcon; cls: string }> = {
  info: { icon: Info, cls: "bg-info-bg text-info" },
  success: { icon: CircleCheck, cls: "bg-success-bg text-success" },
  warning: { icon: TriangleAlert, cls: "bg-warning-bg text-warning" },
  danger: { icon: CircleAlert, cls: "bg-danger-bg text-danger" },
};

type AlertProps = {
  tone?: keyof typeof alertTone;
  title: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
};

export function Alert({ tone = "info", title, children, action, className }: AlertProps) {
  const { icon: Icon, cls } = alertTone[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-panel px-4 py-3", cls, className)}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium">{title}</p>
        {children && <div className="mt-0.5 text-body text-foreground">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export function Separator({
  orientation = "horizontal",
  className,
}: {
  orientation?: "horizontal" | "vertical";
  className?: string;
}) {
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      className={cn(
        "shrink-0 bg-border",
        orientation === "horizontal" ? "h-px w-full" : "w-px self-stretch",
        className,
      )}
    />
  );
}
