"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { FOKUS_CARI } from "@/app/(app)/pasien/toolbar";

export function Shortcuts() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
      if (document.querySelector("[role=dialog]")) return;
      e.preventDefault();
      if (pathname === "/pasien") window.dispatchEvent(new Event(FOKUS_CARI));
      else router.push("/pasien?cari=1");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname, router]);

  return null;
}
