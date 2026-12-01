// Perhitungan tagihan kunjungan. Dipakai bersama oleh form (pratinjau angka) dan server (nilai yang disimpan),
// sehingga angka yang dilihat dokter sama persis dengan yang tercatat. Semua nilai rupiah bilangan bulat.

export const METODE_BAYAR = ["TUNAI", "TRANSFER", "QRIS", "DEBIT", "LAINNYA"] as const;
export type MetodeBayar = (typeof METODE_BAYAR)[number];

export const LABEL_METODE: Record<MetodeBayar, string> = {
  TUNAI: "Tunai",
  TRANSFER: "Transfer bank",
  QRIS: "QRIS",
  DEBIT: "Kartu debit",
  LAINNYA: "Lainnya",
};

export const JENIS_ITEM = ["TINDAKAN", "OBAT", "BAHAN", "LAINNYA"] as const;
export type JenisItem = (typeof JENIS_ITEM)[number];
export const JENIS_TAMBAHAN = ["OBAT", "BAHAN", "LAINNYA"] as const satisfies readonly JenisItem[];

export const LABEL_JENIS_ITEM: Record<JenisItem, string> = {
  TINDAKAN: "Tindakan",
  OBAT: "Obat",
  BAHAN: "Bahan medis",
  LAINNYA: "Biaya lain",
};

export type JenisPotongan = "NOMINAL" | "PERSEN";

export type ItemHitung = { jumlah: number; tarif: number };
export type PotonganHitung = { jenis: JenisPotongan; nilai: number } | null;

export type StatusBayar = "BELUM_DIBAYAR" | "SEBAGIAN" | "LUNAS" | "TANPA_BIAYA" | "TERCATAT";

export const LABEL_STATUS_BAYAR: Record<StatusBayar, string> = {
  BELUM_DIBAYAR: "Belum dibayar",
  SEBAGIAN: "Dibayar sebagian",
  LUNAS: "Lunas",
  TANPA_BIAYA: "Tanpa biaya",
  TERCATAT: "Nominal tercatat",
};

export type HasilTagihan = {
  subtotal: number;
  potongan: number;
  total: number;
  dibayar: number;
  kembalian: number;
  sisa: number;
  status: Exclude<StatusBayar, "TERCATAT">;
};

/** Potongan persen dibulatkan ke rupiah terdekat (setengah ke atas) dan tidak pernah melebihi subtotal. */
export function hitungPotongan(subtotal: number, p: PotonganHitung) {
  if (!p || subtotal <= 0) return 0;
  const n = p.jenis === "PERSEN" ? Math.floor((subtotal * p.nilai + 50) / 100) : p.nilai;
  return Math.min(Math.max(n, 0), subtotal);
}

export function statusDari(total: number, dibayar: number): HasilTagihan["status"] {
  if (total === 0) return "TANPA_BIAYA";
  if (dibayar >= total) return "LUNAS";
  return dibayar === 0 ? "BELUM_DIBAYAR" : "SEBAGIAN";
}

export function hitungTagihan(item: ItemHitung[], potongan: PotonganHitung, uangDiterima: number): HasilTagihan {
  const subtotal = item.reduce((n, i) => n + i.jumlah * i.tarif, 0);
  const pot = hitungPotongan(subtotal, potongan);
  const total = subtotal - pot;
  const dibayar = Math.min(uangDiterima, total);
  return {
    subtotal,
    potongan: pot,
    total,
    dibayar,
    kembalian: Math.max(uangDiterima - total, 0),
    sisa: total - dibayar,
    status: statusDari(total, dibayar),
  };
}

/** Status untuk pembayaran yang tersimpan; pembayaran lama tanpa rincian tidak diberi status lunas. */
export function statusPembayaran(p: { total: number | null; nominal: number }): StatusBayar {
  return p.total === null ? "TERCATAT" : statusDari(p.total, p.nominal);
}

export function nomorTransaksi(tanggalIso: string, urut: number) {
  return `TRX-${tanggalIso.replaceAll("-", "")}-${String(urut).padStart(4, "0")}`;
}
