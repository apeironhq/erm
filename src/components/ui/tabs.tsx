"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Tabs as TabsPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/cn";

export const Tabs = TabsPrimitive.Root;

export function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [gulir, setGulir] = React.useState({ meluap: false, kiri: false, kanan: false });

  const ukur = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const meluap = el.scrollWidth > el.clientWidth + 1;
    const kiri = meluap && el.scrollLeft > 1;
    const kanan = meluap && el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setGulir((g) => (g.meluap === meluap && g.kiri === kiri && g.kanan === kanan ? g : { meluap, kiri, kanan }));
  }, []);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Tab aktif selalu terlihat, termasuk saat jendela dipersempit atau tab dipilih lewat keyboard.
    const tampilkanAktif = () => {
      const aktif = el.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
      if (aktif) {
        const awal = aktif.offsetLeft - 4;
        const akhir = aktif.offsetLeft + aktif.offsetWidth + 4;
        if (awal < el.scrollLeft) el.scrollLeft = awal;
        else if (akhir > el.scrollLeft + el.clientWidth) el.scrollLeft = akhir - el.clientWidth;
      }
      ukur();
    };
    // Roda tetikus vertikal menggeser daftar tab yang meluap, karena kebanyakan tetikus tidak punya gulir samping.
    const roda = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      const bisa = e.deltaY > 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 1;
      if (!bisa) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    tampilkanAktif();
    const ro = new ResizeObserver(tampilkanAktif);
    ro.observe(el);
    const mo = new MutationObserver(tampilkanAktif);
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
    el.addEventListener("wheel", roda, { passive: false });
    return () => {
      ro.disconnect();
      mo.disconnect();
      el.removeEventListener("wheel", roda);
    };
  }, [ukur]);

  const geser = (arah: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    const halus = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: arah * Math.max(120, el.clientWidth * 0.6), behavior: halus ? "smooth" : "auto" });
  };

  // Pembungkus selalu ada agar elemen daftar tidak dipasang ulang saat tombol geser muncul atau hilang.
  // Tombol geser hanya bantuan tetikus; pengguna keyboard berpindah tab dengan panah dan tab aktif tergulir sendiri.
  return (
    <div className="flex max-w-full items-center gap-1" data-tab-meluap={gulir.meluap || undefined}>
      {gulir.meluap && <TombolGeser arah="kiri" aktif={gulir.kiri} onClick={() => geser(-1)} />}
      <TabsPrimitive.List
        ref={ref}
        onScroll={ukur}
        className={cn(
          "relative flex w-fit max-w-full items-center gap-1 overflow-x-auto overflow-y-hidden glass-edge rounded-full border glass p-1 [scrollbar-width:none]",
          className,
        )}
        {...props}
      />
      {gulir.meluap && <TombolGeser arah="kanan" aktif={gulir.kanan} onClick={() => geser(1)} />}
    </div>
  );
}

function TombolGeser({ arah, aktif, onClick }: { arah: "kiri" | "kanan"; aktif: boolean; onClick: () => void }) {
  const Ikon = arah === "kiri" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden
      disabled={!aktif}
      onClick={onClick}
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-surface-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
    >
      <Ikon className="size-4" />
    </button>
  );
}

export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "relative flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-body whitespace-nowrap text-muted-foreground transition-colors duration-150",
        "hover:bg-surface-hover hover:text-foreground data-[state=active]:bg-primary-fill data-[state=active]:font-semibold data-[state=active]:text-primary-on",
        "focus-visible:outline-offset-[-2px] [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn(
        "rounded-field pt-5 outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-solid focus-visible:outline-focus-ring",
        className,
      )}
      {...props}
    />
  );
}
