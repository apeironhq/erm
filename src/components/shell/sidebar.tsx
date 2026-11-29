"use client";

import { Blocks, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { ProfileMenu } from "./profile-menu";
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
          "flex h-9 items-center gap-3 rounded-field px-2.5 text-body text-muted-foreground transition-colors duration-150",
          "hover:bg-surface-hover hover:text-foreground",
          active &&
            "bg-surface-selected font-medium text-primary-text hover:bg-surface-selected hover:text-primary-text",
          compact && "justify-center px-0",
        )}
      >
        <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={1.75} />
        {!compact && <span className="truncate">{item.label}</span>}
      </Link>
    </Tooltip>
  );
}

type SidebarProps = { initialCollapsed: boolean; devTools: boolean; dokter: string; praktik: string };

export function Sidebar({ initialCollapsed, devTools, dokter, praktik }: SidebarProps) {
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
        "flex shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 ease-standard",
        compact ? "w-16" : "w-56",
      )}
    >
      <nav aria-label="Navigasi utama" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
        {aktivitas.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(item.href)} compact={compact} />
        ))}
        <div className="mt-auto flex flex-col gap-1 border-t border-border pt-3">
          {konfigurasi.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(item.href)} compact={compact} />
          ))}
          {devTools && <NavLink item={devItem} active={isActive(devItem.href)} compact={compact} />}
        </div>
      </nav>
      <div className={cn("flex gap-1 border-t border-border p-3", compact ? "flex-col items-center" : "items-center")}>
        <div className={cn("min-w-0", !compact && "flex-1")}>
          <ProfileMenu nama={dokter} praktik={praktik} compact={compact} />
        </div>
        {!narrow && (
          <Tooltip label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"} side="right">
            <button
              type="button"
              onClick={toggle}
              aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              aria-expanded={!collapsed}
              className="flex size-9 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
            </button>
          </Tooltip>
        )}
      </div>
    </aside>
  );
}
