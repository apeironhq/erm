import { Badge } from "@/components/ui/badge";
import type { BarisRiwayat } from "@/server/riwayat";

export function tautanKunjungan(r: Pick<BarisRiwayat, "id" | "status">) {
  return r.status === "DRAF" ? `/rekam-medis/${r.id}` : `/riwayat/${r.id}`;
}

export function ringkasTindakan(tindakan: BarisRiwayat["tindakan"]) {
  if (tindakan.length === 0) return null;
  const teks = tindakan.map((t) => (t.jumlah > 1 ? `${t.nama} ×${t.jumlah}` : t.nama));
  return teks.length > 2 ? `${teks.slice(0, 2).join(", ")} +${teks.length - 2}` : teks.join(", ");
}

export function PenandaVersi({ r }: { r: Pick<BarisRiwayat, "dikoreksi" | "nomorVersi"> }) {
  if (!r.dikoreksi) return null;
  return <Badge tone="info">Dikoreksi · versi {r.nomorVersi}</Badge>;
}
