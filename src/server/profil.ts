import "server-only";
import { cache } from "react";
import type { z } from "zod";
import type { praktikSchema, profilDokterSchema } from "@/lib/schemas/auth";
import { isZonaPraktik, ZONA_DEFAULT, type ZonaPraktik } from "@/lib/time";
import { tulisAudit } from "./audit";
import type { Logo } from "./auth/service";
import { db } from "./db";

export type ProfilInput = z.output<typeof profilDokterSchema> & z.output<typeof praktikSchema>;

export async function ubahProfil(input: ProfilInput, logo: Logo | "hapus" | null) {
  await db.$transaction(async (tx) => {
    const lama = await tx.profilPraktik.findUniqueOrThrow({ where: { id: 1 } });
    const berubah = (Object.keys(input) as (keyof ProfilInput)[]).filter(
      (k) => (lama[k] ?? null) !== (input[k] ?? null),
    );
    await tx.profilPraktik.update({
      where: { id: 1 },
      data: {
        ...input,
        ...(logo === "hapus"
          ? { logo: null, logoMime: null }
          : logo
            ? { logo: new Uint8Array(logo.data), logoMime: logo.mime }
            : {}),
      },
    });
    if (logo) berubah.push("logo" as keyof ProfilInput);
    if (berubah.length) {
      await tulisAudit(tx, {
        aksi: "profil.ubah",
        entitas: "profil_praktik",
        entitasId: "1",
        ringkasan: { field: berubah },
      });
    }
  });
}

export async function logoPraktik() {
  return db.profilPraktik.findUnique({ where: { id: 1 }, select: { logo: true, logoMime: true, updatedAt: true } });
}

export const profilPraktik = cache(async () => {
  const p = await db.profilPraktik.findUnique({
    where: { id: 1 },
    select: {
      namaDokter: true,
      str: true,
      sip: true,
      namaPraktik: true,
      alamatPraktik: true,
      teleponPraktik: true,
      zonaWaktu: true,
      idleMenit: true,
      logoMime: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!p) return null;
  return {
    ...p,
    zonaWaktu: (isZonaPraktik(p.zonaWaktu) ? p.zonaWaktu : ZONA_DEFAULT) as ZonaPraktik,
    punyaLogo: !!p.logoMime,
  };
});
