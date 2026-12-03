import { ChevronRight, SearchX, ShieldAlert, ShieldQuestion, UserPlus, UserRoundCheck, Users } from "lucide-react";
import Link from "next/link";
import { TombolEkspor } from "@/components/ekspor/dialog-ekspor";
import { BilahPilihan, KotakPilih, KotakPilihSemua, PilihanBaris } from "@/components/ekspor/pilihan-baris";
import { FilterBar } from "@/components/shell/filter-bar";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { KepalaTabel, SelPasien } from "@/components/ui/identitas";
import { BarisRingkasan } from "@/components/ui/ringkasan";
import { db } from "@/server/db";
import { seriPasienBaru } from "@/server/statistik";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { JENIS_KELAMIN } from "@/lib/schemas/pasien";
import { formatUmur, hitungUmur, ZONA_DEFAULT } from "@/lib/time";
import { cariPasien, jumlahPasien } from "@/server/pasien/service";
import { profilPraktik } from "@/server/profil";

export type ParamDaftarPasien = { q?: string; status?: string; setelah?: string; cari?: string };

/** Baris yang dicentang diberi latar terpilih. */
const DIPILIH = "has-[[data-pilih-baris]:checked]:bg-surface-selected";

const STATUS_PASIEN_EKSPOR = { aktif: "pasien aktif", nonaktif: "pasien nonaktif", semua: "semua pasien" } as const;

function keteranganEksporPasien(q: string, status: keyof typeof STATUS_PASIEN_EKSPOR) {
  return `Mengikuti filter daftar: ${STATUS_PASIEN_EKSPOR[status]}${q ? `, pencarian “${q}”` : ""}.`;
}

export async function HalamanDaftarPasien({ sp }: { sp: ParamDaftarPasien }) {
  const q = (sp.q ?? "").slice(0, 100);
  const status = sp.status === "nonaktif" || sp.status === "semua" ? sp.status : "aktif";
  const cursor = sp.setelah && /^[0-9a-f-]{36}$/i.test(sp.setelah) ? sp.setelah : null;
  const awalBulan = new Date();
  awalBulan.setDate(1);
  awalBulan.setHours(0, 0, 0, 0);
  const [hasil, jumlah, profil, alergi, belumTahu, baru, seriBaru] = await Promise.all([
    cariPasien({ q, status, cursor }),
    jumlahPasien(),
    profilPraktik(),
    db.pasien.count({ where: { aktif: true, alergiStatus: "ADA" } }),
    db.pasien.count({ where: { aktif: true, alergiStatus: "BELUM_DIKETAHUI" } }),
    db.pasien.count({ where: { createdAt: { gte: awalBulan } } }),
    seriPasienBaru(),
  ]);
  const zona = profil?.zonaWaktu ?? ZONA_DEFAULT;
  const sekarang = new Date();
  const tautanBerikutnya = (id: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (status !== "aktif") p.set("status", status);
    p.set("setelah", id);
    return `/pasien?${p}`;
  };

  return (
    <>
      <PageHeader
        title="Data Pasien"
        description={`${jumlah.aktif} pasien aktif${jumlah.total > jumlah.aktif ? ` · ${jumlah.total - jumlah.aktif} nonaktif` : ""}`}
        actions={
          <>
            <TombolEkspor
              pilihanData={["pasien"]}
              filter={{ q, status }}
              keterangan={keteranganEksporPasien(q, status)}
            />
            <Button asChild variant="primary">
              <Link href="/pasien/baru">
                <UserPlus /> Tambah pasien
              </Link>
            </Button>
          </>
        }
      />
      <BarisRingkasan
        item={[
          {
            label: "Pasien aktif",
            nilai: jumlah.aktif,
            keterangan: `${jumlah.total} terdaftar`,
            ikon: Users,
            nada: "teal",
            bagian: { nilai: jumlah.aktif, total: jumlah.total, label: "Aktif dari semua pasien" },
          },
          {
            label: "Baru bulan ini",
            nilai: baru,
            keterangan: "Didaftarkan sejak tanggal 1",
            ikon: UserRoundCheck,
            nada: "mint",
            seri: { data: seriBaru, jenis: "batang", label: "Pendaftaran 14 hari" },
          },
          {
            label: "Ada alergi",
            nilai: alergi,
            keterangan: "Perlu perhatian saat tindakan",
            ikon: ShieldAlert,
            nada: "rose",
            bagian: { nilai: alergi, total: jumlah.aktif, label: "Dari pasien aktif" },
          },
          {
            label: "Alergi belum diketahui",
            nilai: belumTahu,
            keterangan: "Tanyakan pada kunjungan berikutnya",
            ikon: ShieldQuestion,
            nada: "amber",
            bagian: { nilai: belumTahu, total: jumlah.aktif, label: "Dari pasien aktif" },
          },
        ]}
      />
      <FilterBar
        q={q}
        labelCari="Cari pasien"
        placeholder="Cari nama, nomor RM, atau NIK (16 digit)"
        fokus={sp.cari === "1"}
        dengarShortcut
        pilihan={[
          {
            param: "status",
            label: "Status pasien",
            nilai: status,
            bawaan: "aktif",
            opsi: [
              { value: "aktif", label: "Pasien aktif" },
              { value: "nonaktif", label: "Nonaktif" },
              { value: "semua", label: "Semua pasien" },
            ],
          },
        ]}
      />
      <div className="rounded-panel border border-border bg-surface">
        {jumlah.total === 0 ? (
          <EmptyState
            icon={Users}
            title="Belum ada pasien"
            description="Daftarkan pasien pertama untuk mulai mencatat pemeriksaan. Nomor rekam medis dibuat otomatis."
            action={
              <Button asChild variant="primary">
                <Link href="/pasien/baru">
                  <UserPlus /> Tambah pasien
                </Link>
              </Button>
            }
          />
        ) : hasil.data.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Tidak ada pasien yang cocok"
            description={
              q
                ? `Tidak ada pasien ${status === "aktif" ? "aktif " : ""}yang cocok dengan “${q}”.`
                : "Tidak ada pasien pada filter ini."
            }
          />
        ) : (
          <>
            <PilihanBaris kunci={`${q}|${status}`}>
              <KepalaTabel
                ikon={Users}
                judul="Daftar pasien"
                jumlah={`${hasil.data.length}${hasil.berikutnya ? "+" : ""} ditampilkan`}
              />
              <BilahPilihan pilihanData={["pasien"]} satuan="pasien" />
              {hasil.cocokNik && (
                <p className="px-5 pb-3 text-caption text-muted-foreground">Hasil berdasarkan NIK yang sama persis.</p>
              )}
              <Table>
                <TableCaption>Daftar pasien</TableCaption>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-12 pr-0">
                      <KotakPilihSemua ids={hasil.data.map((p) => p.id)} />
                    </TableHead>
                    <TableHead>Pasien</TableHead>
                    <TableHead className="w-[22%]">Umur</TableHead>
                    <TableHead className="w-[16%]">Jenis pasien</TableHead>
                    <TableHead className="w-[18%]">Alergi</TableHead>
                    <TableHead className="w-28 text-right">
                      <span className="sr-only">Aksi</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hasil.data.map((p) => (
                    <TableRow key={p.id} className={DIPILIH}>
                      <TableCell className="pr-0">
                        <KotakPilih id={p.id} label={p.nama} />
                      </TableCell>
                      <TableCell>
                        <SelPasien
                          id={p.id}
                          nama={p.nama}
                          nomorRm={p.nomorRm}
                          href={`/pasien/${p.id}`}
                          akhiran={!p.aktif && <Badge tone="neutral">Nonaktif</Badge>}
                        />
                      </TableCell>
                      <TableCell className="tabular">
                        <div className="flex flex-col">
                          <span>{formatUmur(hitungUmur(p.tanggalLahir, sekarang, zona))}</span>
                          <span className="text-caption text-muted-foreground">
                            {p.jenisKelamin
                              ? JENIS_KELAMIN[p.jenisKelamin as keyof typeof JENIS_KELAMIN]
                              : "Jenis kelamin tidak diisi"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge tone="info">{p.jenisPasien}</Badge>
                      </TableCell>
                      <TableCell>
                        {p.alergiStatus === "ADA" ? (
                          <Badge tone="danger" titik>
                            Ada alergi
                          </Badge>
                        ) : p.alergiStatus === "BELUM_DIKETAHUI" ? (
                          <Badge tone="warning" titik>
                            Belum diketahui
                          </Badge>
                        ) : (
                          <Badge tone="success" titik>
                            Tidak ada
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/pasien/${p.id}`} aria-label={`Lihat ${p.nama}`}>
                            Lihat <ChevronRight />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </PilihanBaris>
          </>
        )}
      </div>
      {(cursor || hasil.berikutnya) && (
        <div className="flex items-center justify-between pt-4 text-body">
          {cursor ? (
            <Link
              href={`/pasien?${new URLSearchParams({ ...(q ? { q } : {}), ...(status !== "aktif" ? { status } : {}) })}`}
              className="text-primary-text hover:underline"
            >
              Kembali ke awal daftar
            </Link>
          ) : (
            <span />
          )}
          {hasil.berikutnya && (
            <Button asChild variant="outline" size="sm">
              <Link href={tautanBerikutnya(hasil.berikutnya)}>Halaman berikutnya</Link>
            </Button>
          )}
        </div>
      )}
    </>
  );
}
