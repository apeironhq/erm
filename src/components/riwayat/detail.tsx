"use client";

import {
  Activity,
  BadgeCheck,
  Cake,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CircleSlash,
  ClipboardCheck,
  ClipboardList,
  FileBadge,
  FileSignature,
  Hash,
  HeartPulse,
  Hourglass,
  IdCard,
  ListChecks,
  MapPin,
  MessageSquareText,
  NotebookPen,
  Phone,
  ScanSearch,
  ShieldAlert,
  StickyNote,
  Stethoscope,
  UserRound,
  Users,
  Printer,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { DiagramOdontogram, type KondisiVisual } from "@/components/odontogram/diagram";
import { KELAS_NADA, type Nada } from "@/components/ui/identitas";
import { cn } from "@/lib/cn";
import { LegendaOdontogram } from "@/components/odontogram/legenda";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LABEL_JALUR, LABEL_KEPUTUSAN, LABEL_METODE, labelHubungan, susunRantai } from "@/lib/consent";
import { jalurPratinjau } from "@/lib/dokumen";
import { formatRupiah } from "@/lib/format";
import { LABEL_METODE as LABEL_METODE_BAYAR, LABEL_STATUS_BAYAR } from "@/lib/tagihan";
import { labelPermukaan, LABEL_DENTISI } from "@/lib/odontogram";
import { JENIS_KELAMIN, LABEL_STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";
import { formatJam, formatTanggal, formatTanggalIso, formatUmur, type ZonaPraktik } from "@/lib/time";
import type { KondisiGigi } from "@/server/pemeriksaan/odontogram";
import type { DetailRiwayat } from "@/server/riwayat";

function waktu(iso: string, zona: ZonaPraktik) {
  const d = new Date(iso);
  return `${formatTanggal(d, zona, "panjang")} ${formatJam(d, zona)}`;
}

function Baris({
  label,
  children,
  ikon: Ikon,
  lebar,
}: {
  label: string;
  children: React.ReactNode;
  ikon: LucideIcon;
  lebar?: boolean;
}) {
  return (
    <div className={cn("flex items-start gap-3", lebar && "md:col-span-2")}>
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-surface-subtle text-muted-foreground">
        <Ikon aria-hidden className="size-4" strokeWidth={1.8} />
      </span>
      <div className="min-w-0">
        <dt className="text-caption text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 text-body whitespace-pre-wrap">
          {children || <span className="text-muted-foreground">—</span>}
        </dd>
      </div>
    </div>
  );
}

function Panel({
  judul,
  ikon: Ikon,
  nada = "teal",
  children,
}: {
  judul?: string;
  ikon?: LucideIcon;
  nada?: Nada;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5 rounded-panel border border-border bg-surface p-6">
      {judul && (
        <div className="flex items-center gap-3">
          {Ikon && (
            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px]", KELAS_NADA[nada])}>
              <Ikon aria-hidden className="size-[18px]" strokeWidth={1.8} />
            </span>
          )}
          <h3 className="text-panel font-semibold">{judul}</h3>
        </div>
      )}
      {children}
    </section>
  );
}

function Kosong({ ikon: Ikon, children }: { ikon: LucideIcon; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-3 text-body text-muted-foreground">
      <span className="flex size-8 items-center justify-center rounded-[9px] bg-surface-subtle">
        <Ikon aria-hidden className="size-4" />
      </span>
      {children}
    </p>
  );
}

export function DetailRiwayatTabs({ d, kamus, zona }: { d: DetailRiwayat; kamus: KondisiGigi[]; zona: ZonaPraktik }) {
  const s = d.snapshotIdentitas;
  const p = d.pasienTerkini;
  const id = s ?? { ...p, umurSaatKunjungan: null };
  const kondisi = new Map<number, KondisiVisual>(kamus.map((k) => [k.id, k]));
  const o = d.odontogram;
  const rantai = susunRantai(d.consent).filter((r) => r.efektif);

  return (
    <Tabs defaultValue="identitas">
      <TabsList aria-label="Bagian pemeriksaan">
        <TabsTrigger value="identitas">
          <IdCard aria-hidden /> Identitas
        </TabsTrigger>
        <TabsTrigger value="anamnesis">
          <ClipboardList aria-hidden /> Anamnesis
        </TabsTrigger>
        <TabsTrigger value="odontogram">
          <LogoMark className="size-4" /> Odontogram
        </TabsTrigger>
        <TabsTrigger value="consent">
          <FileSignature aria-hidden /> Informed Consent
        </TabsTrigger>
        <TabsTrigger value="tindak-lanjut">
          <CalendarClock aria-hidden /> Tindak Lanjut
        </TabsTrigger>
        <TabsTrigger value="tindakan">
          <Stethoscope aria-hidden /> Tindakan
        </TabsTrigger>
      </TabsList>
      <div className="pb-6">
        <TabsContent value="identitas">
          <Panel judul={s ? "Identitas saat disahkan" : "Identitas pasien terkini"} ikon={IdCard}>
            {!s && (
              <p className="text-caption text-muted-foreground">
                Kunjungan ini tidak memiliki snapshot identitas karena tidak disahkan.
              </p>
            )}
            <dl className="grid gap-x-6 gap-y-5 md:grid-cols-3">
              <Baris label="Nama" ikon={UserRound}>
                {id.nama}
              </Baris>
              <Baris label="Nomor RM" ikon={Hash}>
                {id.nomorRm}
              </Baris>
              <Baris label="NIK" ikon={IdCard}>
                {id.nik}
              </Baris>
              <Baris label="Tempat, tanggal lahir" ikon={Cake}>
                {[id.tempatLahir, formatTanggalIso(id.tanggalLahir)].filter(Boolean).join(", ")}
              </Baris>
              <Baris label="Umur saat kunjungan" ikon={Hourglass}>
                {s ? formatUmur(s.umurSaatKunjungan) : null}
              </Baris>
              <Baris label="Jenis kelamin" ikon={Users}>
                {id.jenisKelamin ? JENIS_KELAMIN[id.jenisKelamin as keyof typeof JENIS_KELAMIN] : null}
              </Baris>
              <Baris label="Alamat" ikon={MapPin}>
                {id.alamat}
              </Baris>
              <Baris label="Kontak" ikon={Phone}>
                {id.kontak}
              </Baris>
              <Baris label="Jenis pasien" ikon={BadgeCheck}>
                {id.jenisPasien}
              </Baris>
              <Baris label="Alergi" ikon={ShieldAlert}>
                {LABEL_STATUS_INFO[id.alergiStatus as StatusInfo]}
                {id.alergi ? `: ${id.alergi}` : ""}
              </Baris>
              <Baris label="Riwayat penyakit" ikon={HeartPulse}>
                {LABEL_STATUS_INFO[id.riwayatPenyakitStatus as StatusInfo]}
                {id.riwayatPenyakit ? `: ${id.riwayatPenyakit}` : ""}
              </Baris>
              {/* Konfirmasi peninjauan tidak lagi diminta; kunjungan lama yang mencatatnya tetap menampilkannya. */}
              {d.isi.riwayatDikonfirmasi && (
                <Baris label="Riwayat ditinjau pada kunjungan" ikon={ListChecks}>
                  Ya
                </Baris>
              )}
            </dl>
            {d.snapshotDokter && (
              <dl className="grid gap-x-6 gap-y-5 border-t border-border pt-5 md:grid-cols-3">
                <Baris label="Dokter pengesah" ikon={Stethoscope}>
                  {d.snapshotDokter.nama}
                </Baris>
                <Baris label="STR" ikon={FileBadge}>
                  {d.snapshotDokter.str}
                </Baris>
                <Baris label="SIP" ikon={FileBadge}>
                  {d.snapshotDokter.sip}
                </Baris>
              </dl>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="anamnesis">
          <Panel judul="Catatan klinis" ikon={ClipboardList} nada="aqua">
            <dl className="grid gap-4 md:grid-cols-2">
              <Baris label="Subjektif" ikon={MessageSquareText}>
                {d.isi.subjektif}
              </Baris>
              <Baris label="Objektif" ikon={ScanSearch}>
                {d.isi.objektif}
              </Baris>
            </dl>
            <div className="flex flex-col gap-2 border-t border-border pt-5">
              <p className="flex items-center gap-2 text-caption text-muted-foreground">
                <Activity aria-hidden className="size-4" /> Diagnosis
              </p>
              {d.isi.diagnosis.length === 0 ? (
                <p className="text-body text-muted-foreground">—</p>
              ) : (
                <ul className="mt-1 flex flex-col gap-1 text-body">
                  {d.isi.diagnosis.map((x, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-2">
                      {x.icdKode && (
                        <span className="rounded-[6px] bg-tile-aqua px-1.5 py-0.5 font-mono text-caption text-tile-aqua-text">
                          {x.icdKode}
                        </span>
                      )}{" "}
                      {x.icdNama}
                      {x.icdSumberId === null && <Badge>Manual</Badge>}
                      {x.peran === "UTAMA" && <Badge tone="accent">Utama</Badge>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <dl>
              <Baris label="Rencana perawatan" ikon={ClipboardCheck}>
                {d.isi.rencanaPerawatan}
              </Baris>
            </dl>
          </Panel>
        </TabsContent>

        <TabsContent value="odontogram">
          <Panel judul="Odontogram" ikon={LogoMark as unknown as LucideIcon} nada="mint">
            {!o.dentisi ? (
              <Kosong ikon={CircleSlash}>Odontogram tidak diisi pada kunjungan ini</Kosong>
            ) : (
              <>
                <Badge tone="accent" className="self-start">
                  {LABEL_DENTISI[o.dentisi]}
                </Badge>
                <div className="overflow-auto" data-odontogram-riwayat>
                  <DiagramOdontogram
                    dentisi={o.dentisi}
                    status={new Map(o.gigi.map((g) => [g.fdi, g.status]))}
                    temuan={o.temuan.map((t) => ({
                      id: t.id,
                      fdi: t.fdi,
                      permukaan: t.permukaan,
                      kondisiId: t.kondisiId,
                      dariBaseline: t.dariBaseline,
                    }))}
                    kondisi={kondisi}
                    terpilih={null}
                    label={`Odontogram versi ${d.versi.nomor}, hanya baca`}
                  />
                </div>
                <LegendaOdontogram kamus={kamus.filter((k) => o.temuan.some((t) => t.kondisiId === k.id))} />
                {o.temuan.length > 0 && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-20">Gigi</TableHead>
                        <TableHead>Permukaan</TableHead>
                        <TableHead>Kondisi</TableHead>
                        <TableHead>Catatan</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {o.temuan.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="tabular">{t.fdi}</TableCell>
                          <TableCell>{labelPermukaan(t.fdi, t.permukaan)}</TableCell>
                          <TableCell>{t.kondisiNama}</TableCell>
                          <TableCell className="text-muted-foreground">{t.catatan ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="consent">
          <div className="flex flex-col gap-4">
            {rantai.length === 0 ? (
              <Panel judul="Informed consent" ikon={FileSignature} nada="amber">
                <Kosong ikon={CircleSlash}>Tidak ada keputusan consent pada kunjungan ini</Kosong>
              </Panel>
            ) : (
              rantai.map((r) => (
                <Panel key={r.akar.id} judul={r.akar.isi.tindakan.join(", ")} ikon={FileSignature} nada="amber">
                  <ol className="flex flex-col gap-2">
                    {r.urutan
                      .filter((c) => c.keputusan)
                      .map((c) => (
                        <li key={c.id} className="sub-kartu gap-1 p-4 text-body">
                          <p className="font-medium">
                            {LABEL_KEPUTUSAN[c.keputusan!]} · {waktu(c.diputuskanAt!, zona)}
                          </p>
                          {c.keputusan !== "TIDAK_DIPERLUKAN" && c.isi.pemberiHubungan && (
                            <p>
                              {c.isi.pemberiNama} ({labelHubungan(c.isi)}) ·{" "}
                              {c.isi.metodeBukti ? LABEL_METODE[c.isi.metodeBukti] : ""}
                            </p>
                          )}
                          {c.alasan && <p>Alasan: {c.alasan}</p>}
                          <p className="text-caption text-muted-foreground">
                            {LABEL_JALUR[c.dicatatMelalui!]} · Kode keaslian{" "}
                            <span className="font-mono">{c.hashIsi?.slice(0, 16)}</span>
                          </p>
                        </li>
                      ))}
                  </ol>
                </Panel>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="tindak-lanjut">
          <Panel judul="Tindak lanjut" ikon={CalendarClock} nada="aqua">
            {!d.isi.tindakLanjut ? (
              <Kosong ikon={CircleSlash}>Belum diisi</Kosong>
            ) : d.isi.tindakLanjut.tidakAda ? (
              <Kosong ikon={CheckCircle2}>Tidak ada tindak lanjut</Kosong>
            ) : (
              <dl className="grid gap-4 md:grid-cols-2">
                <Baris label="Instruksi dan rekomendasi" ikon={NotebookPen}>
                  {d.isi.tindakLanjut.instruksi}
                </Baris>
                <Baris label="Tanggal kontrol" ikon={CalendarCheck2}>
                  {d.isi.tindakLanjut.tanggalKontrol ? formatTanggalIso(d.isi.tindakLanjut.tanggalKontrol) : null}
                </Baris>
              </dl>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="tindakan">
          <div className="flex flex-col gap-4">
            <Panel judul="Tindakan medis" ikon={Stethoscope} nada="mint">
              {d.isi.tindakan.length === 0 ? (
                <Kosong ikon={CircleSlash}>Tidak ada tindakan yang dicatat</Kosong>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama tindakan</TableHead>
                      <TableHead className="w-24">Jumlah</TableHead>
                      <TableHead className="w-24">Gigi</TableHead>
                      <TableHead className="w-36">Consent</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.isi.tindakan.map((t, i) => (
                      <TableRow key={i}>
                        <TableCell>
                          {t.nama}
                          {t.kodeIcd9cm && <span className="ml-2 font-mono text-caption">{t.kodeIcd9cm}</span>}
                        </TableCell>
                        <TableCell className="tabular">{t.jumlah}</TableCell>
                        <TableCell className="tabular">{t.gigiFdi ?? "—"}</TableCell>
                        <TableCell>
                          {t.memerlukanConsent ? (
                            <Badge tone="warning" titik>
                              Perlu consent
                            </Badge>
                          ) : (
                            <Badge tone="neutral" titik>
                              Tidak perlu
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Panel>
            <Panel judul="Pembayaran kunjungan" ikon={Wallet} nada="teal">
              {d.pembayaran ? (
                <dl className="grid gap-4 md:grid-cols-3">
                  <Baris label="Nomor transaksi" ikon={Hash}>
                    <span className="font-mono">{d.pembayaran.nomorTransaksi}</span>
                  </Baris>
                  <Baris label={d.pembayaran.tagihan ? "Total tagihan" : "Nominal"} ikon={Wallet}>
                    {formatRupiah(d.pembayaran.tagihan?.total ?? d.pembayaran.nominal)}
                    {d.pembayaran.tagihan && (
                      <span className="block text-caption text-muted-foreground">
                        Dibayar {formatRupiah(d.pembayaran.nominal)} · {LABEL_STATUS_BAYAR[d.pembayaran.status]}
                        {d.pembayaran.metode ? ` · ${LABEL_METODE_BAYAR[d.pembayaran.metode]}` : ""}
                      </span>
                    )}
                  </Baris>
                  <Baris label="Tanggal bayar" ikon={CalendarDays}>
                    {formatTanggalIso(d.pembayaran.tanggalBayar)}
                  </Baris>
                  {d.pembayaran.catatan && (
                    <Baris label="Catatan" ikon={StickyNote} lebar>
                      {d.pembayaran.catatan}
                    </Baris>
                  )}
                </dl>
              ) : null}
              {d.pembayaran ? (
                <div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={jalurPratinjau("pembayaran", d.pemeriksaan.id)}>
                      <Printer /> Cetak ulang struk
                    </Link>
                  </Button>
                </div>
              ) : (
                <Kosong ikon={CircleSlash}>Belum diisi</Kosong>
              )}
              {d.riwayatPembayaran.length > 0 && (
                <ul className="flex flex-col gap-2 border-t border-border pt-4 text-body">
                  {d.riwayatPembayaran.map((r) => (
                    <li key={r.id}>
                      {r.nominalSebelum === null ? "Belum diisi" : formatRupiah(r.nominalSebelum)} →{" "}
                      {r.nominalSesudah === null ? "Dihapus" : formatRupiah(r.nominalSesudah)}
                      <span className="text-caption text-muted-foreground">
                        {" "}
                        · {waktu(r.dibuatAt, zona)} · Alasan: {r.alasan}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </TabsContent>
      </div>
    </Tabs>
  );
}
