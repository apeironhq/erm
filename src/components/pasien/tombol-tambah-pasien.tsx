"use client";

import { UserPlus } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { DialogFormPasien } from "./dialog-form-pasien";
import type { PropsFormPasien } from "./form-pasien";
import { JUDUL_TAMBAH_PASIEN } from "./judul-form";

/**
 * Membuka formulir pasien baru di atas daftar tanpa berpindah halaman, sehingga pencarian, filter, dan posisi daftar
 * tetap dan tidak ada render ulang dari server (ANALISIS_T5_T6.md). Formulir dipasang hanya selama dialog terbuka,
 * jadi isian selalu mulai kosong.
 */
export function TombolTambahPasien({ form }: { form: PropsFormPasien }) {
  const [buka, setBuka] = React.useState(false);
  const tombol = React.useRef<HTMLButtonElement>(null);
  const pernahDibuka = React.useRef(false);
  // Dialog tidak memakai DialogTrigger, jadi Radix tidak tahu ke mana fokus kembali. Kembalikan ke tombol ini agar
  // pengguna keyboard dan pembaca layar tetap di tempat yang sama setelah popup ditutup.
  React.useEffect(() => {
    if (buka) pernahDibuka.current = true;
    else if (pernahDibuka.current) tombol.current?.focus();
  }, [buka]);
  return (
    <>
      <Button ref={tombol} type="button" variant="primary" onClick={() => setBuka(true)}>
        <UserPlus /> Tambah pasien
      </Button>
      {buka && <DialogFormPasien {...JUDUL_TAMBAH_PASIEN} form={form} onTutup={() => setBuka(false)} />}
    </>
  );
}
