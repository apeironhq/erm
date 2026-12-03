import { db } from "@/server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  // Satu kali ulang: koneksi pool yang sudah basi (misalnya setelah komputer bangun dari sleep) dibuang pada
  // percobaan pertama, percobaan kedua memakai koneksi baru.
  for (let percobaan = 1; percobaan <= 2; percobaan++) {
    try {
      await db.$queryRaw`SELECT 1`;
      return Response.json({ ok: true });
    } catch {
      if (percobaan === 1) await new Promise((r) => setTimeout(r, 300));
    }
  }
  return Response.json({ ok: false }, { status: 503 });
}
