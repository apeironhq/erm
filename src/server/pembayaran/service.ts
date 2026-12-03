import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import type { PembayaranData } from "@/lib/schemas/pembayaran";
import {
  hitungTagihan,
  nomorTransaksi,
  statusPembayaran,
  type JenisItem,
  type JenisPotongan,
  type MetodeBayar,
  type StatusBayar,
} from "@/lib/tagihan";
import { tanggalKey, ZONA_DEFAULT } from "@/lib/time";
import { tulisAudit } from "../audit";
import { db } from "../db";
import { dariTanggal, keTanggal } from "../pasien/service";
import { profilPraktik } from "../profil";

type Tx = Prisma.TransactionClient;

export type ItemPembayaran = {
  jenis: JenisItem;
  masterTindakanId: number | null;
  nama: string;
  jumlah: number;
  tarif: number;
  tarifMaster: number | null;
  subtotal: number;
};

export type DataPembayaran = {
  nomorTransaksi: string;
  /** Jumlah yang diakui sebagai pembayaran: uang diterima dikurangi kembalian. */
  nominal: number;
  tanggalBayar: string;
  catatan: string | null;
  metode: MetodeBayar | null;
  metodeKeterangan: string | null;
  /** Null untuk pembayaran lama yang hanya mencatat satu nominal tanpa rincian tagihan. */
  tagihan: {
    item: ItemPembayaran[];
    subtotal: number;
    potongan: { jenis: JenisPotongan; nilai: number; alasan: string; rupiah: number } | null;
    total: number;
    uangDiterima: number;
    kembalian: number;
    sisa: number;
  } | null;
  status: StatusBayar;
  revisi: number;
  dibuatAt: string;
  diubahAt: string;
};

export type RevisiPembayaran = {
  id: string;
  nominalSebelum: number | null;
  nominalSesudah: number | null;
  tanggalSebelum: string | null;
  tanggalSesudah: string | null;
  catatanSebelum: string | null;
  catatanSesudah: string | null;
  totalSebelum: number | null;
  totalSesudah: number | null;
  alasan: string;
  dibuatAt: string;
};

const sertakan = { item: { orderBy: { urutan: "asc" } } } as const;
type Baris = Prisma.PembayaranGetPayload<{ include: typeof sertakan }>;

const n = (v: bigint | null) => (v === null ? null : Number(v));
const keBigInt = (v: number | null) => (v === null ? null : BigInt(v));

function keData(p: Baris): DataPembayaran {
  const total = n(p.total);
  const nominal = Number(p.nominal);
  const uang = n(p.uangDiterima) ?? nominal;
  return {
    nomorTransaksi: p.nomorTransaksi,
    nominal,
    tanggalBayar: dariTanggal(p.tanggalBayar),
    catatan: p.catatan,
    metode: p.metode,
    metodeKeterangan: p.metodeKeterangan,
    tagihan:
      total === null
        ? null
        : {
            item: p.item.map((i) => ({
              jenis: i.jenis,
              masterTindakanId: i.masterTindakanId,
              nama: i.nama,
              jumlah: i.jumlah,
              tarif: Number(i.tarif),
              tarifMaster: n(i.tarifMaster),
              subtotal: Number(i.subtotal),
            })),
            subtotal: Number(p.subtotal),
            potongan:
              p.potonganJenis && p.potonganNilai !== null
                ? {
                    jenis: p.potonganJenis,
                    nilai: Number(p.potonganNilai),
                    alasan: p.potonganAlasan ?? "",
                    rupiah: Number(p.potongan),
                  }
                : null,
            total,
            uangDiterima: uang,
            kembalian: Math.max(uang - total, 0),
            sisa: Math.max(total - nominal, 0),
          },
    status: statusPembayaran({ total, nominal }),
    revisi: p.revisi,
    dibuatAt: p.dibuatAt.toISOString(),
    diubahAt: p.diubahAt.toISOString(),
  };
}

/** Ringkasan yang disimpan di revisi dan audit, tanpa data klinis. */
function ringkasRincian(d: DataPembayaran) {
  return {
    nomorTransaksi: d.nomorTransaksi,
    nominal: d.nominal,
    tanggalBayar: d.tanggalBayar,
    metode: d.metode,
    total: d.tagihan?.total ?? null,
    subtotal: d.tagihan?.subtotal ?? null,
    potongan: d.tagihan?.potongan ?? null,
    uangDiterima: d.tagihan?.uangDiterima ?? null,
    item: d.tagihan?.item.map((i) => ({ jenis: i.jenis, nama: i.nama, jumlah: i.jumlah, tarif: i.tarif })) ?? [],
  };
}

export async function ambilPembayaran(pemeriksaanId: string) {
  const [p, riwayat] = await Promise.all([
    db.pembayaran.findUnique({ where: { pemeriksaanId }, include: sertakan }),
    db.pembayaranRevisi.findMany({ where: { pemeriksaanId }, orderBy: { dibuatAt: "asc" } }),
  ]);
  const total = (j: Prisma.JsonValue | null) => {
    const v = j && typeof j === "object" && !Array.isArray(j) ? j.total : null;
    return typeof v === "number" ? v : null;
  };
  return {
    pembayaran: p ? keData(p) : null,
    riwayat: riwayat.map((r): RevisiPembayaran => ({
      id: r.id,
      nominalSebelum: n(r.nominalSebelum),
      nominalSesudah: n(r.nominalSesudah),
      tanggalSebelum: r.tanggalSebelum ? dariTanggal(r.tanggalSebelum) : null,
      tanggalSesudah: r.tanggalSesudah ? dariTanggal(r.tanggalSesudah) : null,
      catatanSebelum: r.catatanSebelum,
      catatanSesudah: r.catatanSesudah,
      totalSebelum: total(r.rincianSebelum),
      totalSesudah: total(r.rincianSesudah),
      alasan: r.alasan,
      dibuatAt: r.dibuatAt.toISOString(),
    })),
  };
}

function wajibAlasan(alasan: string | null) {
  if (!alasan)
    throw new DomainError("VALIDASI", "Perubahan pembayaran setelah finalisasi wajib disertai alasan.", {
      alasan: "Alasan wajib diisi",
    });
  return alasan;
}

async function kunciPemeriksaan(tx: Tx, pemeriksaanId: string) {
  const [p] = await tx.$queryRaw<{ status: string }[]>`
    SELECT status::text FROM pemeriksaan WHERE id = ${pemeriksaanId}::uuid FOR UPDATE`;
  if (!p) throw new DomainError("TIDAK_DITEMUKAN");
  if (p.status === "BATAL") throw new DomainError("TIDAK_DIIZINKAN", "Pemeriksaan ini sudah dibatalkan.");
  return p.status as "DRAF" | "FINAL";
}

/** Nomor urut per tanggal; nomor yang pernah dipakai tidak dipakai ulang meski pembayarannya dihapus. */
async function nomorBaru(tx: Tx, tanggalIso: string) {
  const [r] = await tx.$queryRaw<{ terakhir: number }[]>`
    INSERT INTO nomor_transaksi_harian (tanggal, terakhir) VALUES (${tanggalIso}::date, 1)
    ON CONFLICT (tanggal) DO UPDATE SET terakhir = nomor_transaksi_harian.terakhir + 1
    RETURNING terakhir`;
  return nomorTransaksi(tanggalIso, r.terakhir);
}

/** Menghitung ulang semua angka di server dan menyalin tarif Data Master yang berlaku saat ini. */
/** Pembayaran dicatat setelah uang diterima, jadi tanggalnya tidak boleh melewati hari ini di zona praktik. */
async function pastikanTanggalBayar(iso: string) {
  const zona = (await profilPraktik())?.zonaWaktu ?? ZONA_DEFAULT;
  if (iso > tanggalKey(new Date(), zona)) {
    throw new DomainError("VALIDASI", "Tanggal bayar tidak boleh di masa depan.", {
      tanggalBayar: "Tanggal bayar tidak boleh di masa depan",
    });
  }
}

async function susunTagihan(tx: Tx, d: PembayaranData) {
  await pastikanTanggalBayar(d.tanggalBayar);
  const idMaster = [...new Set(d.item.map((i) => i.masterTindakanId).filter((v): v is number => v !== null))];
  const master = idMaster.length
    ? await tx.masterTindakan.findMany({ where: { id: { in: idMaster } }, select: { id: true, tarif: true } })
    : [];
  const tarifMaster = new Map(master.map((m) => [m.id, n(m.tarif)]));
  for (const id of idMaster)
    if (!tarifMaster.has(id)) throw new DomainError("VALIDASI", "Tindakan master tidak ditemukan.");
  const hasil = hitungTagihan(d.item, d.potongan, d.uangDiterima);
  if (d.potongan && d.potongan.jenis === "NOMINAL" && d.potongan.nilai > hasil.subtotal)
    throw new DomainError("VALIDASI", "Pengurangan melebihi subtotal.", {
      "potongan.nilai": "Pengurangan tidak boleh melebihi subtotal",
    });
  if (d.metode !== "TUNAI" && d.uangDiterima > hasil.total)
    throw new DomainError("VALIDASI", "Pembayaran non-tunai tidak boleh melebihi total tagihan.", {
      uangDiterima: "Non-tunai tidak memiliki kembalian; isi paling banyak sebesar total",
    });
  return {
    hasil,
    kolom: {
      nominal: BigInt(hasil.dibayar),
      tanggalBayar: keTanggal(d.tanggalBayar),
      catatan: d.catatan,
      metode: d.metode,
      metodeKeterangan: d.metode === "LAINNYA" ? d.metodeKeterangan : null,
      subtotal: BigInt(hasil.subtotal),
      potonganJenis: d.potongan?.jenis ?? null,
      potonganNilai: d.potongan ? BigInt(d.potongan.nilai) : null,
      potonganAlasan: d.potongan?.alasan ?? null,
      potongan: BigInt(hasil.potongan),
      total: BigInt(hasil.total),
      uangDiterima: BigInt(d.uangDiterima),
    },
    item: d.item.map((i, urutan) => ({
      urutan,
      jenis: i.jenis,
      masterTindakanId: i.masterTindakanId,
      nama: i.nama,
      jumlah: i.jumlah,
      tarif: BigInt(i.tarif),
      tarifMaster: keBigInt(i.masterTindakanId === null ? null : (tarifMaster.get(i.masterTindakanId) ?? null)),
      subtotal: BigInt(i.jumlah * i.tarif),
    })),
  };
}

function samaDengan(a: DataPembayaran, b: DataPembayaran) {
  return (
    JSON.stringify({ ...ringkasRincian(a), catatan: a.catatan, ket: a.metodeKeterangan }) ===
    JSON.stringify({ ...ringkasRincian(b), catatan: b.catatan, ket: b.metodeKeterangan })
  );
}

export async function simpanPembayaran(
  pemeriksaanId: string,
  revisiHarapan: number,
  d: PembayaranData,
  alasan: string | null,
): Promise<DataPembayaran> {
  return db.$transaction(async (tx) => {
    const status = await kunciPemeriksaan(tx, pemeriksaanId);
    const ada = await tx.pembayaran.findUnique({ where: { pemeriksaanId }, include: sertakan });
    const t = await susunTagihan(tx, d);
    if (!ada) {
      if (revisiHarapan !== 0) throw new DomainError("KONFLIK_REVISI");
      const baru = await tx.pembayaran.create({
        data: {
          pemeriksaanId,
          nomorTransaksi: await nomorBaru(tx, d.tanggalBayar),
          ...t.kolom,
          item: { create: t.item },
        },
        include: sertakan,
      });
      const data = keData(baru);
      await tulisAudit(tx, {
        aksi: "pembayaran.catat",
        entitas: "pemeriksaan",
        entitasId: pemeriksaanId,
        ringkasan: { ...ringkasRincian(data), status: data.status, statusPemeriksaan: status },
      });
      return data;
    }
    const sebelum = keData(ada);
    const calon = keData({
      ...ada,
      ...t.kolom,
      item: t.item.map((i) => ({ ...i, id: "", pembayaranId: ada.id })),
    });
    // Klik berulang dengan isi yang sama tidak membuat revisi atau entri baru.
    if (samaDengan(sebelum, calon)) return sebelum;
    if (ada.revisi !== revisiHarapan) throw new DomainError("KONFLIK_REVISI");
    const a = status === "FINAL" ? wajibAlasan(alasan) : null;
    if (a) {
      await tx.$executeRaw`
        INSERT INTO pembayaran_revisi (id, pemeriksaan_id, nominal_sebelum, nominal_sesudah, tanggal_sebelum,
          tanggal_sesudah, catatan_sebelum, catatan_sesudah, rincian_sebelum, rincian_sesudah, alasan)
        VALUES (gen_random_uuid(), ${pemeriksaanId}::uuid, ${ada.nominal}, ${t.kolom.nominal},
          ${sebelum.tanggalBayar}::date, ${d.tanggalBayar}::date, ${ada.catatan}, ${d.catatan},
          ${JSON.stringify(ringkasRincian(sebelum))}::jsonb, ${JSON.stringify(ringkasRincian(calon))}::jsonb, ${a})`;
    }
    await tx.pembayaranItem.deleteMany({ where: { pembayaranId: ada.id } });
    const hasil = await tx.pembayaran.update({
      where: { pemeriksaanId },
      data: { ...t.kolom, revisi: { increment: 1 }, item: { create: t.item } },
      include: sertakan,
    });
    const data = keData(hasil);
    await tulisAudit(tx, {
      aksi: "pembayaran.ubah",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: {
        sebelum: ringkasRincian(sebelum),
        sesudah: ringkasRincian(data),
        status: data.status,
        statusPemeriksaan: status,
        alasan: a,
      },
    });
    return data;
  });
}

export async function hapusPembayaran(pemeriksaanId: string, revisi: number, alasan: string | null) {
  await db.$transaction(async (tx) => {
    const status = await kunciPemeriksaan(tx, pemeriksaanId);
    const ada = await tx.pembayaran.findUnique({ where: { pemeriksaanId }, include: sertakan });
    if (!ada) return;
    if (ada.revisi !== revisi) throw new DomainError("KONFLIK_REVISI");
    const sebelum = keData(ada);
    const a = status === "FINAL" ? wajibAlasan(alasan) : null;
    if (a) {
      await tx.$executeRaw`
        INSERT INTO pembayaran_revisi (id, pemeriksaan_id, nominal_sebelum, tanggal_sebelum, catatan_sebelum,
          rincian_sebelum, alasan)
        VALUES (gen_random_uuid(), ${pemeriksaanId}::uuid, ${ada.nominal}, ${sebelum.tanggalBayar}::date,
          ${ada.catatan}, ${JSON.stringify(ringkasRincian(sebelum))}::jsonb, ${a})`;
    }
    await tx.pembayaran.delete({ where: { pemeriksaanId } });
    await tulisAudit(tx, {
      aksi: "pembayaran.hapus",
      entitas: "pemeriksaan",
      entitasId: pemeriksaanId,
      ringkasan: { ...ringkasRincian(sebelum), statusPemeriksaan: status, alasan: a },
    });
  });
}
