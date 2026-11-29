"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { aksiKunci } from "@/app/(app)/actions";

const TICK_MS = 15_000;
const EVENTS = ["pointerdown", "keydown", "wheel", "pointermove", "touchstart"] as const;

export function SessionGuard({ idleMenit }: { idleMenit: number }) {
  const router = useRouter();
  const lastActivity = useRef(0);
  const lastBeat = useRef(0);
  const locking = useRef(false);

  useEffect(() => {
    const now = Date.now();
    lastActivity.current = now;
    lastBeat.current = now;
    const mark = () => {
      lastActivity.current = Date.now();
    };
    for (const e of EVENTS) window.addEventListener(e, mark, { passive: true });

    const lock = () => {
      if (locking.current) return;
      locking.current = true;
      void aksiKunci("idle");
    };

    const tick = async () => {
      const t = Date.now();
      if (t - lastActivity.current >= idleMenit * 60_000) return lock();
      if (lastActivity.current > lastBeat.current) {
        lastBeat.current = t;
        try {
          const res = await fetch("/api/sesi/aktif", { method: "POST", cache: "no-store" });
          const body = (await res.json()) as { status: string };
          if (body.status === "terkunci") router.replace("/terkunci");
          else if (body.status === "tidak-ada") router.replace("/login");
        } catch {}
      }
    };

    const timer = setInterval(tick, TICK_MS);
    const off = window.brinadental?.onSessionLocked(() => router.replace("/terkunci"));
    return () => {
      clearInterval(timer);
      off?.();
      for (const e of EVENTS) window.removeEventListener(e, mark);
    };
  }, [idleMenit, router]);

  return null;
}
