"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { RadioCards } from "@/components/ui/radio-group";
import { toast } from "@/components/ui/toast";
import type { ThemePref } from "@/types/brinadental";

const OPTIONS = [
  {
    value: "light",
    label: "Terang",
    description: "Default untuk ruang klinis",
    icon: <Sun aria-hidden className="size-4" />,
  },
  { value: "dark", label: "Gelap", description: "Charcoal netral", icon: <Moon aria-hidden className="size-4" /> },
  {
    value: "system",
    label: "Ikuti sistem",
    description: "Mengikuti tema Windows",
    icon: <Monitor aria-hidden className="size-4" />,
  },
];

export function PengaturanTampilan() {
  const [theme, setTheme] = useState<ThemePref | null>(null);

  useEffect(() => {
    void window.brinadental?.info().then((i) => setTheme(i.theme));
  }, []);

  if (!theme) return <div className="h-[74px]" aria-busy="true" />;

  return (
    <RadioCards
      label="Tema"
      value={theme}
      options={OPTIONS}
      onValueChange={async (v) => {
        const prev = theme;
        const next = v as ThemePref;
        setTheme(next);
        try {
          await window.brinadental?.setTheme(next);
        } catch {
          setTheme(prev);
          toast.error("Tema belum dapat disimpan. Coba lagi.");
        }
      }}
    />
  );
}
