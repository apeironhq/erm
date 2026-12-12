import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import type { PasienData } from "@/lib/schemas/pasien";
import { tanggalKey, ZONA_DEFAULT } from "@/lib/time";
import { tulisAudit } from "../audit";
import { db } from "../db";
import { profilPraktik } from "../profil";
import { polaLiteral } from "@/lib/cari";

type Tx = Prisma.TransactionClient;

export type KandidatDuplikat = {
  id: string;
  nomorRm: string;
  nama: string;
  tanggalLahir: string;
  nikAkhir: string | null;
  aktif: boolean;
  alasan: "NIK sama" | "Nama mirip dan tanggal lahir sama";
};

export class DuplikatError extends DomainError {
  constructor(public kandidat: KandidatDuplikat[]) {
    super("DUPLIKAT", "Ditemukan pasien dengan data serupa. Tinjau sebelum menyimpan.");
  }
}

const FIELD = [
  "nama",
  "nik",
  "tempatLahir",
  "tanggalLahir",
  "jenisKelamin",
  "alamat",
  "agama",
  "pekerjaan",
  "statusPernikahan",
  "kontak",
  "jenisPasienId",
  "riwayatPenyakitStatus",
  "riwayatPenyakit",
  "alergiStatus",
  "alergi",
] as const;

type Field = (typeof FIELD)[number];

export function keTanggal(iso: string) {
  return new Date(`${iso}T00:00:00Z`);
}

export function dariTanggal(d: Date) {
  return d.toISOString().slice(0, 10);
}

function normalisasi(data: PasienData) {
  return {
    nama: data.nama,
    nik: data.nik,
    tempatLahir: data.tempatLahir,
    tanggalLahir: data.tanggalLahir,
    jenisKelamin: data.jenisKelamin,
    alamat: data.alamat,
    agama: data.agama,
    pekerjaan: data.pekerjaan,
    statusPernikahan: data.statusPernikahan,
    kontak: data.kontak,
    jenisPasienId: data.jenisPasienId,
    riwayatPenyakitStatus: data.riwayatPenyakitStatus,
    riwayatPenyakit: data.riwayatPenyakitStatus === "ADA" ? data.riwayatPenyakit : null,
    alergiStatus: data.alergiStatus,
    alergi: data.alergiStatus === "ADA" ? data.alergi : null,
  };
}

type Nilai = ReturnType<typeof normalisasi>;

function keDb(n: Nilai) {
  return { ...n, tanggalLahir: keTanggal(n.tanggalLahir) };
}

function dariDb(p: Record<Field, unknown>): Nilai {
  const out = Object.fromEntries(FIELD.map((f) => [f, p[f] ?? null])) as Record<Field, unknown>;
  out.tanggalLahir = dariTanggal(p.tanggalLahir as Date);
  return out as Nilai;
}

function pesanUnik(err: unknown) {
  if (!err || typeof err !== "object" || (err as { code?: string }).code !== "P2002") return null;
  const teks = `${JSON.stringify((err as { meta?: unknown }).meta ?? {})} ${(err as Error).message}`;
  if (teks.includes("nik"))
    return new DomainError("DUPLIKAT", "NIK sudah terdaftar pada pasien lain.", { nik: "NIK sudah terdaftar" });
  if (teks.includes("nomor_rm") || teks.includes("nomorRm")) {
    return new DomainError("DUPLIKAT", "Nomor RM sudah dipakai pasien lain.", {
      nomorRmManual: "Nomor RM sudah dipakai",
    });
  }
  return null;
}

export async function cariDuplikat(
  data: { nama: string; tanggalLahir: string; nik: string | null },
  kecualiId?: string,
) {
  const rows = await db.$queryRaw<
    {
      id: string;
      nomor_rm: string;
      nama: string;
      tanggal_lahir: Date;
      nik: string | null;
      aktif: boolean;
      nik_sama: boolean;
    }[]
  >`
    SELECT id, nomor_rm, nama, tanggal_lahir, nik, aktif, (${data.nik}::text IS NOT NULL AND nik = ${data.nik}::text) AS nik_sama
    FROM pasien
    WHERE id <> COALESCE(${kecualiId ?? null}::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
      AND (
        (${data.nik}::text IS NOT NULL AND nik = ${data.nik}::text)
        OR (tanggal_lahir = ${keTanggal(data.tanggalLahir)}::date AND similarity(lower(nama), lower(${data.nama})) >= 0.45)
      )
    ORDER BY nik_sama DESC, similarity(lower(nama), lower(${data.nama})) DESC
    LIMIT 5`;
  return rows.map<KandidatDuplikat>((r) => ({
    id: r.id,
    nomorRm: r.nomor_rm,
    nama: r.nama,
    tanggalLahir: dariTanggal(r.tanggal_lahir),
    nikAkhir: r.nik ? r.nik.slice(-4) : null,
    aktif: r.aktif,
    alasan: r.nik_sama ? "NIK sama" : "Nama mirip dan tanggal lahir sama",
  }));
}

async function nomorRmBerikutnya(tx: Tx) {
  const [f] = await tx.$queryRaw<{ prefix: string; panjang_angka: number; nomor_berikutnya: number }[]>`
    SELECT prefix, panjang_angka, nomor_berikutnya FROM format_rm WHERE id = 1 FOR UPDATE`;
  if (!f) throw new DomainError("TIDAK_DITEMUKAN", "Format nomor RM belum diatur.");
  let n = f.nomor_berikutnya;
  for (;;) {
    const kandidat = `${f.prefix}${String(n).padStart(f.panjang_angka, "0")}`;
    const dipakai = await tx.pasien.findUnique({ where: { nomorRm: kandidat }, select: { id: true } });
    if (!dipakai) {
      await tx.formatRm.update({ where: { id: 1 }, data: { nomorBerikutnya: n + 1 } });
      return kandidat;
    }
    n++;
  }
}

async function pastikanTanggalLahir(iso: string) {
  const zona = (await profilPraktik())?.zonaWaktu ?? ZONA_DEFAULT;
  if (iso > tanggalKey(new Date(), zona)) {
    throw new DomainError("VALIDASI", "Tanggal lahir tidak boleh di masa depan.", {
      tanggalLahir: "Tanggal lahir tidak boleh di masa depan",
    });
  }
}

async function pastikanJenisPasien(id: number) {
  const j = await db.masterJenisPasien.findUnique({ where: { id } });
  if (!j || !j.aktif)
    throw new DomainError("VALIDASI", "Jenis pasien tidak tersedia.", {
      jenisPasienId: "Pilih jenis pasien yang aktif",
    });
}

export async function buatPasien(data: PasienData, opsi: { konfirmasiDuplikat: boolean }) {
  await pastikanJenisPasien(data.jenisPasienId);
  await pastikanTanggalLahir(data.tanggalLahir);
  const kandidat = await cariDuplikat(data);
  const nikSama = kandidat.find((k) => k.alasan === "NIK sama");
  if (nikSama) throw new DuplikatError([nikSama]);
  if (kandidat.length && !opsi.konfirmasiDuplikat) throw new DuplikatError(kandidat);
  const nilai = normalisasi(data);
  try {
    return await db.$transaction(async (tx) => {
      const nomorRm = data.nomorRmManual ?? (await nomorRmBerikutnya(tx));
      const p = await tx.pasien.create({ data: { ...keDb(nilai), nomorRm }, select: { id: true, nomorRm: true } });
      await tulisAudit(tx, {
        aksi: "pasien.buat",
        entitas: "pasien",
        entitasId: p.id,
        ringkasan: { nomorRm, nomorRmManual: !!data.nomorRmManual, duplikatDikonfirmasi: kandidat.length > 0 },
      });
      return p;
    });
  } catch (err) {
    throw pesanUnik(err) ?? err;
  }
}

export async function ubahPasien(
  id: string,
  revisi: number,
  data: PasienData,
  opsi: {
    alasan: string | null;
    konfirmasiDuplikat: boolean;
    sumber?: "DATA_PASIEN" | "WORKSPACE";
    pemeriksaanId?: string;
  },
) {
  await pastikanJenisPasien(data.jenisPasienId);
  await pastikanTanggalLahir(data.tanggalLahir);
  const baru = normalisasi(data);
  const kandidat = await cariDuplikat(baru, id);
  const nikSama = kandidat.find((k) => k.alasan === "NIK sama");
  if (nikSama) throw new DuplikatError([nikSama]);
  try {
    return await db.$transaction(async (tx) => {
      const lama = await tx.pasien.findUnique({ where: { id } });
      if (!lama) throw new DomainError("TIDAK_DITEMUKAN");
      if (lama.revisi !== revisi) throw new DomainError("KONFLIK_REVISI");
      const nilaiLama = dariDb(lama as unknown as Record<Field, unknown>);
      const berubah = FIELD.filter((f) => JSON.stringify(nilaiLama[f]) !== JSON.stringify(baru[f]));
      if (berubah.length === 0) return { id, berubah };
      const identitasBerubah = berubah.some((f) => f === "nama" || f === "tanggalLahir" || f === "nik");
      if (identitasBerubah && kandidat.length && !opsi.konfirmasiDuplikat) throw new DuplikatError(kandidat);
      await tx.pasien.update({ where: { id }, data: { ...keDb(baru), revisi: { increment: 1 } } });
      await tx.pasienRevisi.create({
        data: {
          pasienId: id,
          nilaiSebelum: Object.fromEntries(berubah.map((f) => [f, nilaiLama[f]])) as Prisma.InputJsonValue,
          nilaiSesudah: Object.fromEntries(berubah.map((f) => [f, baru[f]])) as Prisma.InputJsonValue,
          alasan: opsi.alasan,
          sumber: opsi.sumber ?? "DATA_PASIEN",
          pemeriksaanId: opsi.pemeriksaanId ?? null,
        },
      });
      await tulisAudit(tx, {
        aksi: "pasien.ubah",
        entitas: "pasien",
        entitasId: id,
        ringkasan: { field: berubah, sumber: opsi.sumber ?? "DATA_PASIEN" },
      });
      return { id, berubah };
    });
  } catch (err) {
    throw pesanUnik(err) ?? err;
  }
}

export async function ubahStatusAktif(id: string, aktif: boolean, alasan: string | null) {
  if (!aktif && !alasan?.trim())
    throw new DomainError("VALIDASI", "Alasan penonaktifan wajib diisi.", { alasan: "Alasan wajib diisi" });
  await db.$transaction(async (tx) => {
    const p = await tx.pasien.findUnique({ where: { id }, select: { aktif: true } });
    if (!p) throw new DomainError("TIDAK_DITEMUKAN");
    if (p.aktif === aktif) return;
    await tx.pasien.update({
      where: { id },
      data: aktif
        ? { aktif: true, dinonaktifkanAlasan: null, dinonaktifkanAt: null, revisi: { increment: 1 } }
        : { aktif: false, dinonaktifkanAlasan: alasan!.trim(), dinonaktifkanAt: new Date(), revisi: { increment: 1 } },
    });
    await tulisAudit(tx, {
      aksi: aktif ? "pasien.aktifkan" : "pasien.nonaktifkan",
      entitas: "pasien",
      entitasId: id,
      ringkasan: aktif ? {} : { alasan: alasan!.trim() },
    });
  });
}

export type FilterPasien = { q: string; status: "aktif" | "nonaktif" | "semua"; cursor: string | null };

export const UKURAN_HALAMAN = 25;

/** Filter daftar Data Pasien; dipakai juga oleh ekspor. */
export function wherePasien(f: Pick<FilterPasien, "q" | "status">) {
  const q = f.q.trim();
  const where: Prisma.PasienWhereInput = {};
  if (f.status === "aktif") where.aktif = true;
  if (f.status === "nonaktif") where.aktif = false;
  let cocokNik = false;
  if (/^\d{16}$/.test(q)) {
    where.nik = q;
    cocokNik = true;
  } else if (q) {
    const pola = polaLiteral(q);
    where.OR = [
      { nama: { contains: pola, mode: "insensitive" } },
      { nomorRm: { startsWith: pola, mode: "insensitive" } },
    ];
  }
  return { where, cocokNik };
}

export async function cariPasien(f: FilterPasien) {
  const { where, cocokNik } = wherePasien(f);
  const rows = await db.pasien.findMany({
    where,
    orderBy: [{ nama: "asc" }, { id: "asc" }],
    take: UKURAN_HALAMAN + 1,
    ...(f.cursor ? { cursor: { id: f.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      nomorRm: true,
      nama: true,
      tanggalLahir: true,
      jenisKelamin: true,
      alergiStatus: true,
      aktif: true,
      jenisPasien: { select: { nama: true } },
    },
  });
  const ada = rows.length > UKURAN_HALAMAN;
  const data = ada ? rows.slice(0, UKURAN_HALAMAN) : rows;
  return {
    data: data.map((r) => ({ ...r, tanggalLahir: dariTanggal(r.tanggalLahir), jenisPasien: r.jenisPasien.nama })),
    berikutnya: ada ? data[data.length - 1].id : null,
    cocokNik,
  };
}

export async function ambilPasien(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const p = await db.pasien.findUnique({
    where: { id },
    include: { jenisPasien: { select: { id: true, nama: true } } },
  });
  if (!p) return null;
  return { ...p, tanggalLahir: dariTanggal(p.tanggalLahir) };
}

export async function catatAksesPasien(id: string) {
  await db.$transaction((tx) => tulisAudit(tx, { aksi: "pasien.lihat", entitas: "pasien", entitasId: id }));
}

export async function riwayatRevisi(id: string) {
  return db.pasienRevisi.findMany({ where: { pasienId: id }, orderBy: { createdAt: "desc" }, take: 100 });
}

export async function daftarJenisPasien() {
  return db.masterJenisPasien.findMany({ where: { aktif: true }, orderBy: [{ urutan: "asc" }, { nama: "asc" }] });
}

/**
 * Semua hitungan kartu Data Pasien dalam satu kali baca tabel (PERFORMANCE_AUDIT P3); sebelumnya lima COUNT
 * terpisah yang masing-masing membaca seluruh tabel pasien. Definisinya sama: alergi dan "belum diketahui"
 * hanya dari pasien aktif, "baru" dihitung dari semua pasien sejak `sejak`.
 */
export async function statistikPasien(sejak: Date) {
  const [r] = await db.$queryRaw<{ aktif: number; total: number; alergi: number; belumTahu: number; baru: number }[]>`
    SELECT count(*) FILTER (WHERE aktif)::int AS aktif,
      count(*)::int AS total,
      count(*) FILTER (WHERE aktif AND alergi_status = 'ADA')::int AS alergi,
      count(*) FILTER (WHERE aktif AND alergi_status = 'BELUM_DIKETAHUI')::int AS "belumTahu",
      count(*) FILTER (WHERE created_at >= ${sejak})::int AS baru
    FROM pasien`;
  return r!;
}
