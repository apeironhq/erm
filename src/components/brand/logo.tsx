import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-5 text-primary", className)} fill="none">
      <path
        d="M7.2 3C5 3 3.2 4.8 3.2 7.1c0 2.2.8 3.9 1.5 6 .6 1.7.9 3.5 1.2 5.3.2 1.4.7 2.6 1.8 2.6 1.2 0 1.6-1.3 1.9-2.8l.4-2.3c.2-1 .9-1.6 2-1.6s1.8.6 2 1.6l.4 2.3c.3 1.5.7 2.8 1.9 2.8 1.1 0 1.6-1.2 1.8-2.6.3-1.8.6-3.6 1.2-5.3.7-2.1 1.5-3.8 1.5-6C20.8 4.8 19 3 16.8 3c-1.7 0-2.8.9-4.8.9S8.9 3 7.2 3Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-semibold tracking-tight text-foreground", className)}>
      BrinaDental <span className="text-primary-text">ERM</span>
    </span>
  );
}
