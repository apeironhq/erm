import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { Slot } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-field font-medium transition-colors duration-150 select-none disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary-fill text-primary-on hover:bg-primary-hover",
        secondary: "bg-surface-subtle text-foreground hover:bg-surface-hover",
        outline: "border border-border bg-surface text-foreground hover:bg-surface-hover",
        ghost: "text-foreground hover:bg-surface-hover",
        destructive: "bg-danger text-white hover:opacity-90 dark:text-[#2a1215]",
      },
      size: {
        sm: "h-8 px-3 text-table",
        md: "h-9 px-4 text-body",
        lg: "h-11 px-5 text-body",
        icon: "size-9",
        "icon-sm": "size-8",
      },
      pill: { true: "rounded-full", false: "" },
    },
    defaultVariants: { variant: "secondary", size: "md", pill: false },
  },
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };

export function Button({
  className,
  variant,
  size,
  pill,
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, pill }), className)}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          <span className={cn("inline-flex items-center gap-2", loading && "invisible")}>{children}</span>
          {loading && <Loader2 aria-hidden className="absolute animate-spin" />}
        </>
      )}
    </Comp>
  );
}
