"use client";

import { DiagramOdontogram, type KondisiVisual } from "@/components/odontogram/diagram";
import { LegendaOdontogram } from "@/components/odontogram/legenda";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LABEL_JALUR, LABEL_KEPUTUSAN, LABEL_METODE, LABEL_PEMBERI, susunRantai } from "@/lib/consent";
import { formatRupiah } from "@/lib/format";
import { labelPermukaan, LABEL_DENTISI } from "@/lib/odontogram";
import { JENIS_KELAMIN, LABEL_STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";
import { formatJam, formatTanggal, formatTanggalIso, formatUmur, type ZonaPraktik } from "@/lib/time";
import type { KondisiGigi } from "@/server/pemeriksaan/odontogram";
import type { DetailRiwayat } from "@/server/riwayat";

function waktu(iso: string, zona: ZonaPraktik) {
  const d = new Date(iso);
  return `${formatTanggal(d, zona, "panjang")} ${formatJam(d, zona)}`;
}

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-body whitespace-pre-wrap">
        {children || <span className="text-muted-foreground">—</span>}
      </dd>
    </div>
  );
}

function Panel({ judul, children }: { judul?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5">
      {judul && <h3 className="text-panel font-semibold">{judul}</h3>}
      {children}
    </section>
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
        <TabsTrigger value="identitas">Identitas</TabsTrigger>
        <TabsTrigger value="anamnesis">Anamnesis</TabsTrigger>
        <TabsTrigger value="odontogram">Odontogram</TabsTrigger>
        <TabsTrigger value="consent">Informed Consent</TabsTrigger>
        <TabsTrigger value="tindak-lanjut">Tindak Lanjut</TabsTrigger>
        <TabsTrigger value="tindakan">Tindakan</TabsTrigger>
      </TabsList>
      <div className="pb-6">
        <TabsContent value="identitas">
          <Panel judul={s ? "Identitas saat disahkan" : "Identitas pasien terkini"}>
            {!s && (
              <p className="text-caption text-muted-foreground">
                Kunjungan ini tidak memiliki snapshot identitas karena tidak disahkan.
              </p>
            )}
            <dl className="grid gap-4 md:grid-cols-3">
              <Baris label="Nama">{id.nama}</Baris>
              <Baris label="Nomor RM">{id.nomorRm}</Baris>
              <Baris label="NIK">{id.nik}</Baris>
              <Baris label="Tempat, tanggal lahir">
                {[id.tempatLahir, formatTanggalIso(id.tanggalLahir)].filter(Boolean).join(", ")}
              </Baris>
              <Baris label="Umur saat kunjungan">{s ? formatUmur(s.umurSaatKunjungan) : null}</Baris>
              <Baris label="Jenis kelamin">
                {id.jenisKelamin ? JENIS_KELAMIN[id.jenisKelamin as keyof typeof JENIS_KELAMIN] : null}
              </Baris>
              <Baris label="Alamat">{id.alamat}</Baris>
              <Baris label="Kontak">{id.kontak}</Baris>
              <Baris label="Jenis pasien">{id.jenisPasien}</Baris>
              <Baris label="Alergi">
                {LABEL_STATUS_INFO[id.alergiStatus as StatusInfo]}
                {id.alergi ? `: ${id.alergi}` : ""}
              </Baris>
              <Baris label="Riwayat penyakit">
                {LABEL_STATUS_INFO[id.riwayatPenyakitStatus as StatusInfo]}
                {id.riwayatPenyakit ? `: ${id.riwayatPenyakit}` : ""}
              </Baris>
              <Baris label="Riwayat ditinjau pada kunjungan">{d.isi.riwayatDikonfirmasi ? "Ya" : "Tidak"}</Baris>
            </dl>
            {d.snapshotDokter && (
              <dl className="grid gap-4 border-t border-border pt-4 md:grid-cols-3">
                <Baris label="Dokter pengesah">{d.snapshotDokter.nama}</Baris>
                <Baris label="STR">{d.snapshotDokter.str}</Baris>
                <Baris label="SIP">{d.snapshotDokter.sip}</Baris>
              </dl>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="anamnesis">
          <Panel>
            <dl className="grid gap-4 md:grid-cols-2">
              <Baris label="Subjektif">{d.isi.subjektif}</Baris>
              <Baris label="Objektif">{d.isi.objektif}</Baris>
            </dl>
            <div>
              <p className="text-caption text-muted-foreground">Diagnosis (ICD-10)</p>
              {d.isi.diagnosis.length === 0 ? (
                <p className="text-body text-muted-foreground">—</p>
              ) : (
                <ul className="mt-1 flex flex-col gap-1 text-body">
                  {d.isi.diagnosis.map((x) => (
                    <li key={x.icdKode} className="flex flex-wrap items-center gap-2">
                      <span className="font-mono">{x.icdKode}</span> {x.icdNama}
                      {x.peran === "UTAMA" && <Badge tone="accent">Utama</Badge>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <dl>
              <Baris label="Rencana perawatan">{d.isi.rencanaPerawatan}</Baris>
            </dl>
          </Panel>
        </TabsContent>

        <TabsContent value="odontogram">
          <Panel>
            {!o.dentisi ? (
              <p className="text-body text-muted-foreground">Odontogram tidak diisi pada kunjungan ini.</p>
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
              <Panel>
                <p className="text-body text-muted-foreground">Tidak ada keputusan consent pada kunjungan ini.</p>
              </Panel>
            ) : (
              rantai.map((r) => (
                <Panel key={r.akar.id} judul={r.akar.isi.tindakan.join(", ")}>
                  <ol className="flex flex-col gap-2">
                    {r.urutan
                      .filter((c) => c.keputusan)
                      .map((c) => (
                        <li key={c.id} className="rounded-field bg-surface-subtle p-3 text-body">
                          <p className="font-medium">
                            {LABEL_KEPUTUSAN[c.keputusan!]} · {waktu(c.diputuskanAt!, zona)}
                          </p>
                          {c.keputusan !== "TIDAK_DIPERLUKAN" && c.isi.pemberiHubungan && (
                            <p>
                              {c.isi.pemberiNama} ({LABEL_PEMBERI[c.isi.pemberiHubungan]}) ·{" "}
                              {c.isi.metodeBukti ? LABEL_METODE[c.isi.metodeBukti] : ""}
                            </p>
                          )}
                          {c.alasan && <p>Alasan: {c.alasan}</p>}
                          <p className="text-caption text-muted-foreground">
                            {LABEL_JALUR[c.dicatatMelalui!]} · Sidik isi{" "}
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
          <Panel>
            {!d.isi.tindakLanjut ? (
              <p className="text-body text-muted-foreground">—</p>
            ) : d.isi.tindakLanjut.tidakAda ? (
              <p className="text-body">Tidak ada tindak lanjut.</p>
            ) : (
              <dl className="grid gap-4 md:grid-cols-2">
                <Baris label="Instruksi dan rekomendasi">{d.isi.tindakLanjut.instruksi}</Baris>
                <Baris label="Tanggal kontrol">
                  {d.isi.tindakLanjut.tanggalKontrol ? formatTanggalIso(d.isi.tindakLanjut.tanggalKontrol) : null}
                </Baris>
              </dl>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="tindakan">
          <div className="flex flex-col gap-4">
            <Panel judul="Tindakan medis">
              {d.isi.tindakan.length === 0 ? (
                <p className="text-body text-muted-foreground">Tidak ada tindakan yang dicatat.</p>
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
                        <TableCell>{t.memerlukanConsent ? "Perlu consent" : "Tidak perlu"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Panel>
            <Panel judul="Pembayaran kunjungan">
              {d.pembayaran ? (
                <dl className="grid gap-4 md:grid-cols-3">
                  <Baris label="Nominal">{formatRupiah(d.pembayaran.nominal)}</Baris>
                  <Baris label="Tanggal bayar">{formatTanggalIso(d.pembayaran.tanggalBayar)}</Baris>
                  <Baris label="Catatan">{d.pembayaran.catatan}</Baris>
                </dl>
              ) : (
                <p className="text-body">Belum diisi</p>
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
