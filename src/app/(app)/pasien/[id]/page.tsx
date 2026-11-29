import { FilePlus2, FileText, History, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { JENIS_KELAMIN, LABEL_STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";
import { formatJam, formatTanggal, formatTanggalIso, formatUmur, hitungUmur, ZONA_DEFAULT } from "@/lib/time";
import { db } from "@/server/db";
import { ambilPasien, catatAksesPasien, riwayatRevisi } from "@/server/pasien/service";
import { profilPraktik } from "@/server/profil";
import { StatusPemeriksaanBadge } from "@/components/rekam-medis/status-badge";
import { daftarRiwayat } from "@/server/riwayat";
import { PenandaVersi, ringkasTindakan, tautanKunjungan } from "@/components/riwayat/label";
import { StatusPasien } from "./status-pasien";

export const dynamic = "force-dynamic";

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

function Item({ label, children, lebar }: { label: string; children: React.ReactNode; lebar?: boolean }) {
  return (
    <div className={lebar ? "sm:col-span-2" : undefined}>
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-body whitespace-pre-line">
        {children || <span className="text-muted-foreground">—</span>}
      </dd>
    </div>
  );
}

function InfoKesehatan({ status, teks }: { status: StatusInfo; teks: string | null }) {
  if (status === "ADA") return <>{teks}</>;
  return <span className="text-muted-foreground">{LABEL_STATUS_INFO[status]}</span>;
}

export default async function DetailPasienPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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
      <PageHeader
        title={p.nama}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono text-foreground">{p.nomorRm}</span>
            <span>{formatUmur(umur)}</span>
            {p.jenisKelamin && <span>{JENIS_KELAMIN[p.jenisKelamin as keyof typeof JENIS_KELAMIN]}</span>}
            <span>{p.jenisPasien.nama}</span>
            {!p.aktif && <Badge>Nonaktif</Badge>}
          </span>
        }
        actions={
          <>
            <StatusPasien id={p.id} aktif={p.aktif} nama={p.nama} />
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
          </>
        }
      />

      <div className="mb-6 flex flex-col gap-3">
        {p.alergiStatus === "ADA" && (
          <Alert tone="danger" title="Alergi">
            <span className="whitespace-pre-line">{p.alergi}</span>
          </Alert>
        )}
        {p.alergiStatus === "BELUM_DIKETAHUI" && (
          <Alert tone="warning" title="Status alergi belum diketahui">
            Tanyakan dan konfirmasi riwayat alergi sebelum tindakan.
          </Alert>
        )}
        {!p.aktif && (
          <Alert tone="info" title="Pasien nonaktif">
            {p.dinonaktifkanAlasan}
            {p.dinonaktifkanAt && ` · sejak ${formatTanggal(p.dinonaktifkanAt, zona, "pendek")}`}
          </Alert>
        )}
      </div>

      <Tabs defaultValue="identitas">
        <TabsList aria-label="Informasi pasien">
          <TabsTrigger value="identitas">Identitas & Riwayat Kesehatan</TabsTrigger>
          <TabsTrigger value="pemeriksaan">Riwayat Pemeriksaan</TabsTrigger>
          <TabsTrigger value="perubahan">Riwayat perubahan</TabsTrigger>
        </TabsList>
        <TabsContent value="identitas">
          <div className="grid gap-8 lg:grid-cols-2">
            <section aria-labelledby="judul-identitas" className="rounded-panel border border-border bg-surface p-5">
              <h2 id="judul-identitas" className="mb-4 text-panel font-semibold">
                Identitas
              </h2>
              <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                <Item label="Nama lengkap" lebar>
                  {p.nama}
                </Item>
                <Item label="Nomor RM">
                  <span className="font-mono">{p.nomorRm}</span>
                </Item>
                <Item label="NIK">{p.nik && <span className="font-mono">{p.nik}</span>}</Item>
                <Item label="Tempat, tanggal lahir">
                  {[p.tempatLahir, formatTanggalIso(p.tanggalLahir)].filter(Boolean).join(", ")}
                </Item>
                <Item label="Umur hari ini">{formatUmur(umur)}</Item>
                <Item label="Jenis kelamin">
                  {p.jenisKelamin && JENIS_KELAMIN[p.jenisKelamin as keyof typeof JENIS_KELAMIN]}
                </Item>
                <Item label="Jenis pasien">{p.jenisPasien.nama}</Item>
                <Item label="Alamat" lebar>
                  {p.alamat}
                </Item>
                <Item label="Agama">{p.agama}</Item>
                <Item label="Pekerjaan">{p.pekerjaan}</Item>
                <Item label="Status">{p.statusPernikahan}</Item>
                <Item label="Kontak">{p.kontak}</Item>
              </dl>
            </section>
            <section aria-labelledby="judul-kesehatan" className="rounded-panel border border-border bg-surface p-5">
              <h2 id="judul-kesehatan" className="mb-4 text-panel font-semibold">
                Riwayat kesehatan
              </h2>
              <dl className="grid gap-y-4">
                <Item label="Riwayat alergi">
                  <InfoKesehatan status={p.alergiStatus} teks={p.alergi} />
                </Item>
                <Item label="Riwayat penyakit">
                  <InfoKesehatan status={p.riwayatPenyakitStatus} teks={p.riwayatPenyakit} />
                </Item>
              </dl>
              <p className="mt-6 text-caption text-muted-foreground">
                Diperbarui {formatTanggal(p.updatedAt, zona, "pendek")} pukul {formatJam(p.updatedAt, zona)}
              </p>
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
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-panel border border-border bg-surface px-4 py-3"
                  >
                    <span className="w-44 tabular">
                      {formatTanggal(k.waktuKunjungan, zona, "pendek")}{" "}
                      <span className="text-muted-foreground">{formatJam(k.waktuKunjungan, zona)}</span>
                    </span>
                    <span className="text-caption text-muted-foreground">Kunjungan ke-{k.nomorKunjungan}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {dx ? (
                        <>
                          <span className="font-mono">{dx.icdKode}</span> {dx.icdNama}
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
