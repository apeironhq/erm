import { LogoMark } from "@/components/brand/logo";

export function TitleBar() {
  return (
    <header
      className="drag-region flex h-10 shrink-0 items-center gap-2 border-b border-border bg-surface pl-4"
      style={{ paddingRight: "calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 12px)" }}
    >
      <LogoMark className="size-4" />
      <span className="truncate text-table font-medium text-foreground">BrinaDental ERM</span>
    </header>
  );
}
