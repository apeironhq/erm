"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { FOKUS_CARI } from "./filter-bar";
import { navigasiTerjaga } from "./unsaved-guard";

export function Shortcuts() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
      if (document.querySelector("[role=dialog]")) return;
      e.preventDefault();
      if (pathname === "/pasien") window.dispatchEvent(new Event(FOKUS_CARI));
      else navigasiTerjaga("/pasien?cari=1", (t) => router.push(t));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname, router]);

  return null;
}
