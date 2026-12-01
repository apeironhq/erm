"use client";

import { Blocks, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { NAV_ITEMS, type NavItem } from "@/lib/nav";

const NARROW = "(max-width: 1023px)";

function NavLink({ item, active, compact }: { item: NavItem; active: boolean; compact: boolean }) {
  const Icon = item.icon;
  return (
    <Tooltip label={item.label} side="right" disabled={!compact}>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        aria-label={compact ? item.label : undefined}
        className={cn(
          "flex h-11 items-center gap-3 rounded-full px-4 text-body font-medium text-muted-foreground transition-colors duration-150",
          "hover:bg-surface/70 hover:text-foreground",
          active && "bg-primary-fill text-primary-on hover:bg-primary-hover hover:text-primary-on",
          compact && "justify-center px-0",
        )}
      >
        <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={active ? 2 : 1.75} />
        {!compact && <span className="truncate">{item.label}</span>}
      </Link>
    </Tooltip>
  );
}

type SidebarProps = { initialCollapsed: boolean; devTools: boolean };

export function Sidebar({ initialCollapsed, devTools }: SidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const compact = collapsed || narrow;
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    void window.brinadental?.setSidebarCollapsed(next);
  };

  const aktivitas = NAV_ITEMS.filter((i) => i.group === "aktivitas");
  const konfigurasi = NAV_ITEMS.filter((i) => i.group === "konfigurasi");
  const devItem: NavItem = { href: "/dev/komponen", label: "Katalog komponen", icon: Blocks, group: "konfigurasi" };

  return (
    <aside
      data-collapsed={compact}
      className={cn(
        "glass relative z-30 flex h-dvh shrink-0 flex-col border-r transition-[width] duration-200 ease-standard",
        compact ? "w-[72px]" : "w-60",
      )}
    >
      <div className={cn("drag-region flex h-16 shrink-0 items-center gap-3", compact ? "justify-center" : "px-6")}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-primary-fill">
          <LogoMark className="size-5 text-primary-on" />
        </span>
        {!compact && <Wordmark className="truncate text-[17px] tracking-[-0.02em]" />}
      </div>
      <nav aria-label="Navigasi utama" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 pt-3 pb-2">
        {!compact && <p className="px-4 pt-3 pb-2 text-caption font-medium text-muted-foreground">Menu utama</p>}
        {aktivitas.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(item.href)} compact={compact} />
        ))}
        <div className="mt-auto flex flex-col gap-1 pt-4">
          {!compact && <p className="px-4 pb-2 text-caption font-medium text-muted-foreground">Sistem</p>}
          {konfigurasi.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(item.href)} compact={compact} />
          ))}
          {devTools && <NavLink item={devItem} active={isActive(devItem.href)} compact={compact} />}
        </div>
      </nav>
      {!narrow && (
        <div className={cn("flex border-t border-glass-line p-3", compact ? "justify-center" : "justify-end")}>
          <Tooltip label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"} side="right">
            <button
              type="button"
              onClick={toggle}
              aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              aria-expanded={!collapsed}
              className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface/70 hover:text-foreground"
            >
              {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
            </button>
          </Tooltip>
        </div>
      )}
    </aside>
  );
}
