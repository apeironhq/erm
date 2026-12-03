import {
  CalendarClock,
  ChevronRight,
  CircleAlert,
  FilePlus2,
  FileText,
  HeartPulse,
  History,
  BadgeCheck,
  Briefcase,
  Cake,
  CalendarCheck2,
  CheckCircle2,
  FilePen,
  Hash,
  Heart,
  Hourglass,
  IdCard,
  Landmark,
  MapPin,
  Pencil,
  Phone,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { MenuDokumen } from "@/components/dokumen/menu-dokumen";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { BarisRingkasan } from "@/components/ui/ringkasan";
import { AvatarPasien, KELAS_NADA, type Nada } from "@/components/ui/identitas";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { JENIS_KELAMIN, LABEL_STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";
import {
  formatJam,
  formatTanggal,
  formatTanggalIso,
  formatUmur,
  hitungUmur,
  pecahZona,
  ZONA_DEFAULT,
} from "@/lib/time";
import { db } from "@/server/db";
import { ambilPasien, catatAksesPasien, riwayatRevisi } from "@/server/pasien/service";
import { profilPraktik } from "@/server/profil";
import { StatusPemeriksaanBadge } from "@/components/rekam-medis/status-badge";
import { daftarRiwayat } from "@/server/riwayat";
import { PenandaVersi, ringkasTindakan, tautanKunjungan } from "@/components/riwayat/label";
import { StatusPasien } from "@/app/(app)/pasien/[id]/status-pasien";

const LABEL_FIELD: Record<string, string> = {
  nama: "Nama",
  nik: "NIK",
  tempatLahir: "Tempat lahir",
  tanggalLahir: "Tanggal lahir",
  jenisKelamin: "Jenis kelamin",
  alamat: "Alamat",
  agama: "Agama",
  pekerjaan: "Pekerjaan",
  statusPernikahan: "Status",
  kontak: "Kontak",
  jenisPasienId: "Jenis pasien",
  riwayatPenyakitStatus: "Status riwayat penyakit",
  riwayatPenyakit: "Riwayat penyakit",
  alergiStatus: "Status alergi",
  alergi: "Alergi",
};

function Item({
  label,
  children,
  lebar,
  penuh,
  ikon: Ikon,
}: {
  label: string;
  children: React.ReactNode;
  lebar?: boolean;
  /** Satu baris penuh, juga pada tata letak tiga kolom. */
  penuh?: boolean;
  ikon: LucideIcon;
}) {
  return (
    <div className={cn("flex items-start gap-3", lebar && "sm:col-span-2", penuh && "sm:col-span-2 xl:col-span-3")}>
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-surface-subtle text-muted-foreground">
        <Ikon aria-hidden className="size-4" strokeWidth={1.8} />
      </span>
      <div className="min-w-0">
        <dt className="text-caption text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 text-body whitespace-pre-line">
          {children || <span className="text-muted-foreground">—</span>}
        </dd>
      </div>
    </div>
  );
}

function Ringkas({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 border-border @min-[1100px]:border-l @min-[1100px]:px-5 @min-[1100px]:first:border-l-0 @min-[1100px]:first:pl-0">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className={cn("truncate text-panel font-semibold", mono && "font-mono text-body")}>{children}</dd>
    </div>
  );
}

function JudulKartu({
  ikon: Ikon,
  nada,
  children,
  id,
}: {
  ikon: LucideIcon;
  nada: Nada;
  children: string;
  id: string;
}) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span className={cn("flex size-9 items-center justify-center rounded-[10px]", KELAS_NADA[nada])}>
        <Ikon aria-hidden className="size-[18px]" strokeWidth={1.8} />
      </span>
      <h2 id={id} className="text-panel font-semibold">
        {children}
      </h2>
    </div>
  );
}

function KartuKesehatan({ judul, status, teks }: { judul: string; status: StatusInfo; teks: string | null }) {
  const tone = status === "ADA" ? "danger" : status === "BELUM_DIKETAHUI" ? "warning" : "success";
  return (
    <div className="sub-kartu gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-caption text-muted-foreground">{judul}</span>
        <Badge tone={tone} titik>
          {status === "ADA" ? "Ada" : LABEL_STATUS_INFO[status]}
        </Badge>
      </div>
      {status === "ADA" && <p className="text-body whitespace-pre-line">{teks}</p>}
    </div>
  );
}

export async function HalamanDetailPasien({ id }: { id: string }) {
  const p = await ambilPasien(id);
  if (!p) notFound();
  const [profil, revisi, jenis, kunjungan] = await Promise.all([
    profilPraktik(),
    riwayatRevisi(p.id),
    db.masterJenisPasien.findMany({ select: { id: true, nama: true } }),
    daftarRiwayat({ pasienId: p.id, status: "semua", periode: "semua", ukuran: 200 }).then((r) => r.data),
  ]);
  await catatAksesPasien(p.id);
  const zona = profil?.zonaWaktu ?? ZONA_DEFAULT;
  const umur = hitungUmur(p.tanggalLahir, new Date(), zona);
  const hariIni = pecahZona(new Date(), zona).tanggal;
  const kontrol =
    kunjungan
      .map((k) => k.tanggalKontrol)
      .filter((t): t is string => !!t && t >= hariIni)
      .sort()[0] ?? null;
  // Definisi sama dengan Dashboard dan Rekam Medis: pemeriksaan batal bukan kunjungan, ditampilkan terpisah.
  const berlaku = kunjungan.filter((k) => k.status !== "BATAL");
  const jumlahBatal = kunjungan.length - berlaku.length;
  const jumlahFinal = berlaku.filter((k) => k.status === "FINAL").length;
  const jumlahDraf = berlaku.filter((k) => k.status === "DRAF").length;
  const namaJenis = new Map(jenis.map((j) => [String(j.id), j.nama]));
  const tampilNilai = (field: string, v: unknown) => {
    if (v === null || v === undefined || v === "") return "—";
    if (field === "jenisPasienId") return namaJenis.get(String(v)) ?? String(v);
    if (field === "tanggalLahir") return formatTanggalIso(String(v));
    if (field === "jenisKelamin") return JENIS_KELAMIN[v as keyof typeof JENIS_KELAMIN] ?? String(v);
    if (field.endsWith("Status")) return LABEL_STATUS_INFO[v as StatusInfo] ?? String(v);
    if (field === "nik") return `••••${String(v).slice(-4)}`;
    return String(v);
  };

  return (
    <>
      <nav aria-label="Lokasi" className="mb-2 text-caption text-muted-foreground">
        <Link href="/pasien" className="hover:text-foreground hover:underline">
          Data Pasien
        </Link>{" "}
        / Detail pasien
      </nav>
      <section className="@container mb-5 rounded-panel border border-border bg-surface p-6">
        <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
          <AvatarPasien nama={p.nama} kunci={p.id} className="size-16 text-[20px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[28px] leading-9 font-semibold tracking-[-0.02em]">{p.nama}</h1>
              {p.aktif ? (
                <Badge tone="success" titik>
                  Aktif
                </Badge>
              ) : (
                <Badge>Nonaktif</Badge>
              )}
            </div>
            <p className="text-body text-muted-foreground">
              {berlaku.length ? `${berlaku.length} kunjungan tercatat` : "Belum ada kunjungan"}
              {berlaku[0] && ` · terakhir ${formatTanggal(berlaku[0].waktuKunjungan, zona, "panjang")}`}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <StatusPasien id={p.id} aktif={p.aktif} nama={p.nama} />
            <MenuDokumen
              item={[
                { jenis: "identitas", id: p.id, keterangan: "Identitas dan riwayat kesehatan" },
                {
                  jenis: "riwayat",
                  id: p.id,
                  keterangan: "Daftar seluruh kunjungan",
                  nonaktif: kunjungan.length ? undefined : "Belum ada kunjungan",
                },
                {
                  jenis: "salinan",
                  id: p.id,
                  keterangan: "Isi semua kunjungan final dalam satu berkas",
                  nonaktif: kunjungan.some((k) => k.status === "FINAL") ? undefined : "Belum ada kunjungan final",
                },
              ]}
              eksporPasien={{
                id: p.id,
                nonaktif: kunjungan.some((k) => k.status !== "DRAF")
                  ? undefined
                  : "Belum ada kunjungan final atau batal",
              }}
            />
            <Button asChild variant="outline">
              <Link href={`/pasien/${p.id}/ubah`}>
                <Pencil /> Ubah data
              </Link>
            </Button>
            {p.aktif && (
              <Button asChild variant="primary">
                <Link href={`/rekam-medis/baru?pasien=${p.id}`}>
                  <FilePlus2 /> Pemeriksaan baru
                </Link>
              </Button>
            )}
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-border pt-5 @min-[700px]:grid-cols-3 @min-[1100px]:grid-cols-6 @min-[1100px]:gap-x-0">
          <Ringkas label="No. RM" mono>
            {p.nomorRm}
          </Ringkas>
          <Ringkas label="Usia">{formatUmur(umur)}</Ringkas>
          <Ringkas label="Jenis kelamin">
            {p.jenisKelamin ? JENIS_KELAMIN[p.jenisKelamin as keyof typeof JENIS_KELAMIN] : "—"}
          </Ringkas>
          <Ringkas label="Jenis pasien">{p.jenisPasien.nama}</Ringkas>
          <Ringkas label="Kontak">{p.kontak || "—"}</Ringkas>
          <Ringkas label="Alergi">
            {p.alergiStatus === "ADA" ? (
              <span className="flex items-center gap-1.5 text-danger">
                <CircleAlert aria-hidden className="size-4" /> Ada alergi
              </span>
            ) : p.alergiStatus === "BELUM_DIKETAHUI" ? (
              <span className="flex items-center gap-1.5 text-warning">
                <CircleAlert aria-hidden className="size-4" /> Belum diketahui
              </span>
            ) : (
              "Tidak ada"
            )}
          </Ringkas>
        </dl>
      </section>

      {!p.aktif && (
        <Alert tone="info" title="Pasien nonaktif" className="mb-5">
          {p.dinonaktifkanAlasan}
          {p.dinonaktifkanAt && ` · sejak ${formatTanggal(p.dinonaktifkanAt, zona, "pendek")}`}
        </Alert>
      )}

      <BarisRingkasan
        item={[
          {
            label: "Total kunjungan",
            nilai: berlaku.length,
            keterangan: [
              berlaku[0]
                ? `Terakhir ${formatTanggal(berlaku[0].waktuKunjungan, zona, "pendek")}`
                : "Belum ada kunjungan",
              jumlahBatal ? `${jumlahBatal} batal tidak dihitung` : null,
            ]
              .filter(Boolean)
              .join(" · "),
            ikon: CalendarClock,
            nada: "teal",
          },
          {
            label: "Final",
            nilai: jumlahFinal,
            keterangan: "Pemeriksaan yang sudah disahkan",
            ikon: CheckCircle2,
            nada: "mint",
            bagian: { nilai: jumlahFinal, total: berlaku.length, label: "Dari semua kunjungan" },
          },
          {
            label: "Draf",
            nilai: jumlahDraf,
            keterangan: "Masih bisa dilanjutkan",
            ikon: FilePen,
            nada: "amber",
            bagian: { nilai: jumlahDraf, total: berlaku.length, label: "Dari semua kunjungan" },
          },
          {
            label: "Kontrol berikutnya",
            nilai: kontrol ? formatTanggalIso(kontrol, "pendek") : "—",
            keterangan: kontrol ? "Dari tindak lanjut terakhir" : "Belum dijadwalkan",
            ikon: CalendarCheck2,
            nada: "aqua",
          },
        ]}
      />

      <Tabs defaultValue="identitas">
        <TabsList aria-label="Informasi pasien">
          <TabsTrigger value="identitas">Identitas & Riwayat Kesehatan</TabsTrigger>
          <TabsTrigger value="pemeriksaan">Riwayat Pemeriksaan</TabsTrigger>
          <TabsTrigger value="perubahan">Riwayat perubahan</TabsTrigger>
        </TabsList>
        <TabsContent value="identitas">
          <div className="bertahap grid items-stretch gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <section aria-labelledby="judul-identitas" className="rounded-panel border border-border bg-surface p-6">
              <JudulKartu ikon={IdCard} nada="teal" id="judul-identitas">
                Identitas
              </JudulKartu>
              <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
                <Item label="Nama lengkap" lebar ikon={UserRound}>
                  {p.nama}
                </Item>
                <Item label="Nomor RM" ikon={Hash}>
                  <span className="font-mono">{p.nomorRm}</span>
                </Item>
                <Item label="NIK" ikon={IdCard}>
                  {p.nik && <span className="font-mono">{p.nik}</span>}
                </Item>
                <Item label="Tempat, tanggal lahir" ikon={Cake}>
                  {[p.tempatLahir, formatTanggalIso(p.tanggalLahir)].filter(Boolean).join(", ")}
                </Item>
                <Item label="Umur hari ini" ikon={Hourglass}>
                  {formatUmur(umur)}
                </Item>
                <Item label="Jenis kelamin" ikon={Users}>
                  {p.jenisKelamin && JENIS_KELAMIN[p.jenisKelamin as keyof typeof JENIS_KELAMIN]}
                </Item>
                <Item label="Jenis pasien" ikon={BadgeCheck}>
                  {p.jenisPasien.nama}
                </Item>
                <Item label="Agama" ikon={Landmark}>
                  {p.agama}
                </Item>
                <Item label="Pekerjaan" ikon={Briefcase}>
                  {p.pekerjaan}
                </Item>
                <Item label="Status" ikon={Heart}>
                  {p.statusPernikahan}
                </Item>
                <Item label="Kontak" ikon={Phone}>
                  {p.kontak}
                </Item>
                <Item label="Alamat" penuh ikon={MapPin}>
                  {p.alamat}
                </Item>
              </dl>
            </section>
            <section
              aria-labelledby="judul-kesehatan"
              className="flex flex-col rounded-panel border border-border bg-surface p-6"
            >
              <JudulKartu ikon={HeartPulse} nada="rose" id="judul-kesehatan">
                Riwayat kesehatan
              </JudulKartu>
              <div className="flex flex-col gap-3">
                <KartuKesehatan judul="Riwayat alergi" status={p.alergiStatus} teks={p.alergi} />
                <KartuKesehatan judul="Riwayat penyakit" status={p.riwayatPenyakitStatus} teks={p.riwayatPenyakit} />
              </div>
              <p className="mt-auto pt-4 text-caption text-muted-foreground">
                Diperbarui {formatTanggal(p.updatedAt, zona, "pendek")} pukul {formatJam(p.updatedAt, zona)}
              </p>
            </section>
            <section
              aria-labelledby="judul-kunjungan"
              className="rounded-panel border border-border bg-surface p-6 xl:col-span-2"
              data-kunjungan-terakhir
            >
              <JudulKartu ikon={CalendarClock} nada="aqua" id="judul-kunjungan">
                Kunjungan terakhir
              </JudulKartu>
              {kunjungan.length === 0 ? (
                <p className="text-body text-muted-foreground">Belum ada pemeriksaan untuk pasien ini</p>
              ) : (
                <>
                  <div className="-mx-3">
                    <Table aria-label="Kunjungan terakhir">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-40">Tanggal</TableHead>
                          <TableHead className="w-28">Kunjungan</TableHead>
                          <TableHead>Diagnosis utama</TableHead>
                          <TableHead className="hidden lg:table-cell">Tindakan</TableHead>
                          <TableHead className="w-32">Kontrol</TableHead>
                          <TableHead className="w-32">Status</TableHead>
                          <TableHead className="w-12">
                            <span className="sr-only">Buka</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {kunjungan.slice(0, 5).map((k) => {
                          const dx = k.diagnosisUtama;
                          const tindakan = ringkasTindakan(k.tindakan);
                          return (
                            <TableRow key={k.id} data-kunjungan-ringkas={k.id}>
                              <TableCell className="tabular">
                                {formatTanggal(k.waktuKunjungan, zona, "pendek")}
                                <span className="block text-caption text-muted-foreground">
                                  {formatJam(k.waktuKunjungan, zona)}
                                </span>
                              </TableCell>
                              <TableCell className="tabular">Ke-{k.nomorKunjungan}</TableCell>
                              <TableCell className="max-w-0">
                                {dx ? (
                                  <span className="flex min-w-0 items-center gap-2">
                                    <span className="shrink-0 rounded-[6px] bg-tile-aqua px-1.5 py-0.5 font-mono text-caption text-tile-aqua-text">
                                      {dx.icdKode}
                                    </span>
                                    <span className="truncate">{dx.icdNama}</span>
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">Belum diisi</span>
                                )}
                              </TableCell>
                              <TableCell className="hidden max-w-0 lg:table-cell">
                                <span className="block truncate">
                                  {tindakan || <span className="text-muted-foreground">—</span>}
                                </span>
                              </TableCell>
                              <TableCell className="tabular">
                                {k.tanggalKontrol ? (
                                  formatTanggalIso(k.tanggalKontrol, "pendek")
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                              <TableCell>
                                <StatusPemeriksaanBadge status={k.status} koreksi={k.koreksiDraf} />
                              </TableCell>
                              <TableCell className="text-right">
                                <Button asChild variant="ghost" size="icon-sm">
                                  <Link href={tautanKunjungan(k)} aria-label={`Buka kunjungan ke-${k.nomorKunjungan}`}>
                                    <ChevronRight />
                                  </Link>
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  {kunjungan.length > 5 && (
                    <p className="mt-2 text-caption text-muted-foreground">
                      Menampilkan 5 dari {kunjungan.length} kunjungan · selengkapnya di tab Riwayat Pemeriksaan
                    </p>
                  )}
                </>
              )}
            </section>
          </div>
        </TabsContent>
        <TabsContent value="pemeriksaan">
          {kunjungan.length === 0 ? (
            <div className="rounded-panel border border-border bg-surface">
              <EmptyState
                icon={FileText}
                title="Belum ada pemeriksaan"
                description="Pemeriksaan pasien ini akan tercatat di sini."
              />
            </div>
          ) : (
            <ol className="flex flex-col gap-2">
              {kunjungan.map((k) => {
                const dx = k.diagnosisUtama;
                const tindakan = ringkasTindakan(k.tindakan);
                return (
                  <li
                    key={k.id}
                    data-kunjungan={k.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-panel border border-border bg-surface px-5 py-4"
                  >
                    <span className="w-44 tabular">
                      {formatTanggal(k.waktuKunjungan, zona, "pendek")}{" "}
                      <span className="text-muted-foreground">{formatJam(k.waktuKunjungan, zona)}</span>
                    </span>
                    <span className="text-caption text-muted-foreground">Kunjungan ke-{k.nomorKunjungan}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {dx ? (
                        <>
                          <span className="mr-1.5 rounded-[6px] bg-tile-aqua px-1.5 py-0.5 font-mono text-caption text-tile-aqua-text">
                            {dx.icdKode}
                          </span>
                          {dx.icdNama}
                        </>
                      ) : (
                        <span className="text-muted-foreground">Diagnosis belum diisi</span>
                      )}
                      {tindakan && <span className="text-muted-foreground"> · {tindakan}</span>}
                      {k.tanggalKontrol && (
                        <span className="text-muted-foreground">
                          {" "}
                          · kontrol {formatTanggalIso(k.tanggalKontrol, "pendek")}
                        </span>
                      )}
                    </span>
                    <StatusPemeriksaanBadge status={k.status} koreksi={k.koreksiDraf} />
                    <PenandaVersi r={k} />
                    <Button asChild variant={k.status === "DRAF" ? "outline" : "ghost"} size="sm">
                      <Link href={tautanKunjungan(k)}>{k.status === "DRAF" ? "Lanjutkan" : "Lihat"}</Link>
                    </Button>
                  </li>
                );
              })}
            </ol>
          )}
        </TabsContent>
        <TabsContent value="perubahan">
          {revisi.length === 0 ? (
            <div className="rounded-panel border border-border bg-surface">
              <EmptyState
                icon={History}
                title="Belum ada perubahan"
                description="Data pasien belum pernah diubah sejak didaftarkan."
              />
            </div>
          ) : (
            <ol className="flex flex-col gap-3">
              {revisi.map((r) => {
                const sebelum = r.nilaiSebelum as Record<string, unknown>;
                const sesudah = r.nilaiSesudah as Record<string, unknown>;
                return (
                  <li key={r.id} className="rounded-panel border border-border bg-surface p-4">
                    <p className="text-caption text-muted-foreground">
                      {formatTanggal(r.createdAt, zona, "pendek")} pukul {formatJam(r.createdAt, zona)} ·{" "}
                      {r.sumber === "WORKSPACE" ? "dari pemeriksaan" : "dari Data Pasien"}
                      {r.alasan && <> · Alasan: {r.alasan}</>}
                    </p>
                    <dl className="mt-2 grid gap-1.5">
                      {Object.keys(sesudah).map((k) => (
                        <div key={k} className="grid gap-x-4 text-body sm:grid-cols-[180px_minmax(0,1fr)]">
                          <dt className="text-muted-foreground">{LABEL_FIELD[k] ?? k}</dt>
                          <dd className="min-w-0 break-words">
                            <span className="text-muted-foreground line-through">{tampilNilai(k, sebelum[k])}</span>
                            <span aria-hidden className="mx-2 text-muted-foreground">
                              →
                            </span>
                            <span className="sr-only">menjadi</span>
                            {tampilNilai(k, sesudah[k])}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                );
              })}
            </ol>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
