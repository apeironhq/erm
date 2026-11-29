"use client";

import { Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { aksiHapusPembayaran, aksiSimpanPembayaran } from "@/app/(app)/rekam-medis/pengesahan-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { formatAngka, formatRupiah, parseRupiah } from "@/lib/format";
import { formatJam, formatTanggal, tanggalKey, type ZonaPraktik } from "@/lib/time";
import type { MasterTindakanItem } from "@/server/master/tindakan";
import type { DataPembayaran, RevisiPembayaran } from "@/server/pembayaran/service";
import type { IsiWorkspace, TindakanWorkspace } from "./tipe";

let urutKunci = 0;
const kunciBaru = () => `baru-${Date.now()}-${urutKunci++}`;

export function TabTindakan({
  isi,
  ubah,
  master,
  readOnly,
  error,
}: {
  isi: IsiWorkspace;
  ubah: (patch: Partial<IsiWorkspace>) => void;
  master: MasterTindakanItem[];
  readOnly: boolean;
  error?: Record<string, string>;
}) {
  const [pilihMaster, setPilihMaster] = React.useState(false);
  const daftar = isi.tindakan;
  const ganti = (kunci: string, patch: Partial<TindakanWorkspace>) =>
    ubah({ tindakan: daftar.map((t) => (t.kunci === kunci ? { ...t, ...patch } : t)) });
  const tambah = (t: Omit<TindakanWorkspace, "kunci">) => ubah({ tindakan: [...daftar, { ...t, kunci: kunciBaru() }] });

  return (
    <section
      aria-labelledby="judul-tindakan"
      className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="judul-tindakan" className="text-panel font-semibold">
          Tindakan medis
        </h3>
        {!readOnly && (
          <div className="ml-auto flex flex-wrap gap-2">
            {master.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setPilihMaster(true)}>
                <Plus /> Tambah dari master
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                tambah({ masterTindakanId: null, nama: "", jumlah: "1", gigiFdi: "", memerlukanConsent: null })
              }
            >
              <Plus /> Tambah tindakan manual
            </Button>
          </div>
        )}
      </div>
      {pilihMaster && !readOnly && (
        <div className="flex flex-wrap items-end gap-2 rounded-field bg-surface-subtle p-3">
          <Field id="pilih-master-tindakan" label="Tindakan dari master" className="min-w-72 flex-1">
            {(a) => (
              <Combobox
                {...a}
                value={null}
                items={master.map((m) => ({
                  value: String(m.id),
                  label: m.nama,
                  detail:
                    [m.kodeIcd9cm, m.memerlukanConsent ? "perlu consent" : null].filter(Boolean).join(" · ") ||
                    undefined,
                }))}
                placeholder="Pilih tindakan"
                searchPlaceholder="Cari tindakan…"
                onValueChange={(v) => {
                  const m = master.find((x) => String(x.id) === v);
                  if (!m) return;
                  tambah({
                    masterTindakanId: m.id,
                    nama: m.nama,
                    jumlah: "1",
                    gigiFdi: "",
                    memerlukanConsent: m.memerlukanConsent,
                  });
                  setPilihMaster(false);
                }}
              />
            )}
          </Field>
          <Button type="button" variant="ghost" size="sm" onClick={() => setPilihMaster(false)}>
            Tutup
          </Button>
        </div>
      )}
      {error?.tindakan && (
        <p role="alert" className="text-body text-danger">
          {error.tindakan}
        </p>
      )}
      {daftar.length === 0 ? (
        <p className="text-body text-muted-foreground">Belum ada tindakan yang dicatat pada kunjungan ini.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama tindakan</TableHead>
              <TableHead className="w-24">Jumlah</TableHead>
              <TableHead className="w-24">Gigi (FDI)</TableHead>
              <TableHead className="w-44">Consent</TableHead>
              {!readOnly && <TableHead className="w-14">Aksi</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {daftar.map((t, i) => {
              const e = (k: string) => error?.[`tindakan.${i}.${k}`];
              const label = t.nama || `Tindakan ${i + 1}`;
              return (
                <TableRow key={t.kunci} data-tindakan={i}>
                  <TableCell className="align-top">
                    {t.masterTindakanId || readOnly ? (
                      <div className="flex flex-wrap items-center gap-2 py-1.5">
                        <span className="font-medium">{t.nama}</span>
                        {t.masterTindakanId && <Badge tone="neutral">Master</Badge>}
                      </div>
                    ) : (
                      <>
                        <Input
                          aria-label={`Nama tindakan ${i + 1}`}
                          aria-invalid={e("nama") ? true : undefined}
                          value={t.nama}
                          maxLength={200}
                          onChange={(ev) => ganti(t.kunci, { nama: ev.target.value })}
                        />
                        {e("nama") && <p className="mt-1 text-caption text-danger">{e("nama")}</p>}
                      </>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    <Input
                      aria-label={`Jumlah ${label}`}
                      aria-invalid={e("jumlah") ? true : undefined}
                      inputMode="numeric"
                      readOnly={readOnly}
                      value={t.jumlah}
                      maxLength={3}
                      onChange={(ev) => ganti(t.kunci, { jumlah: ev.target.value })}
                    />
                    {e("jumlah") && <p className="mt-1 text-caption text-danger">{e("jumlah")}</p>}
                  </TableCell>
                  <TableCell className="align-top">
                    <Input
                      aria-label={`Gigi ${label}`}
                      aria-invalid={e("gigiFdi") ? true : undefined}
                      inputMode="numeric"
                      readOnly={readOnly}
                      placeholder="—"
                      value={t.gigiFdi}
                      maxLength={2}
                      onChange={(ev) => ganti(t.kunci, { gigiFdi: ev.target.value })}
                    />
                    {e("gigiFdi") && <p className="mt-1 text-caption text-danger">{e("gigiFdi")}</p>}
                  </TableCell>
                  <TableCell className="align-top">
                    {t.masterTindakanId || readOnly ? (
                      <p className="py-1.5">
                        {t.memerlukanConsent === null
                          ? "Belum ditentukan"
                          : t.memerlukanConsent
                            ? "Perlu consent"
                            : "Tidak perlu"}
                      </p>
                    ) : (
                      <Select
                        aria-label={`Kebutuhan consent ${label}`}
                        value={t.memerlukanConsent === null ? undefined : t.memerlukanConsent ? "ya" : "tidak"}
                        placeholder="Tentukan"
                        onValueChange={(v) => ganti(t.kunci, { memerlukanConsent: v === "ya" })}
                        options={[
                          { value: "ya", label: "Perlu consent" },
                          { value: "tidak", label: "Tidak perlu" },
                        ]}
                      />
                    )}
                  </TableCell>
                  {!readOnly && (
                    <TableCell className="align-top">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Hapus ${label}`}
                        onClick={() => ubah({ tindakan: daftar.filter((x) => x.kunci !== t.kunci) })}
                      >
                        <Trash2 />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

type FormBayar = { nominal: string; tanggalBayar: string | null; catatan: string };

export function PanelPembayaran({
  pemeriksaanId,
  awal,
  riwayatAwal,
  statusPemeriksaan,
  zona,
  onKotor,
}: {
  pemeriksaanId: string;
  awal: DataPembayaran | null;
  riwayatAwal: RevisiPembayaran[];
  statusPemeriksaan: string;
  zona: ZonaPraktik;
  onKotor: (kotor: boolean) => void;
}) {
  const [data, setData] = React.useState(awal);
  const router = useRouter();
  const riwayat = riwayatAwal;
  const [edit, setEdit] = React.useState(false);
  const [form, setForm] = React.useState<FormBayar>({ nominal: "", tanggalBayar: null, catatan: "" });
  const [alasan, setAlasan] = React.useState("");
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [hapus, setHapus] = React.useState(false);
  const [sibuk, mulai] = React.useTransition();
  const final = statusPemeriksaan === "FINAL";
  const batal = statusPemeriksaan === "BATAL";

  React.useEffect(() => {
    onKotor(edit);
    return () => onKotor(false);
  }, [edit, onKotor]);

  const buka = () => {
    setForm(
      data
        ? { nominal: formatAngka(data.nominal), tanggalBayar: data.tanggalBayar, catatan: data.catatan ?? "" }
        : { nominal: "", tanggalBayar: tanggalKey(new Date(), zona), catatan: "" },
    );
    setAlasan("");
    setErr({});
    setEdit(true);
  };

  const simpan = () =>
    mulai(async () => {
      const r = await aksiSimpanPembayaran(
        pemeriksaanId,
        data?.revisi ?? 0,
        { nominal: form.nominal, tanggalBayar: form.tanggalBayar ?? "", catatan: form.catatan },
        final && data ? alasan : null,
      );
      if (r.ok && r.pembayaran) {
        setData(r.pembayaran);
        setEdit(false);
        toast.success("Pembayaran disimpan");
        if (final && data) router.refresh();
      } else {
        setErr(r.fieldErrors ?? {});
        toast.error(r.error ?? "Pembayaran gagal disimpan");
      }
    });

  return (
    <section
      aria-labelledby="judul-pembayaran"
      className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
      data-pembayaran
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="judul-pembayaran" className="text-panel font-semibold">
          Pembayaran kunjungan
        </h3>
        {!edit && !batal && (
          <div className="ml-auto flex gap-2">
            <Button type="button" variant={data ? "outline" : "primary"} size="sm" onClick={buka}>
              {data ? <Pencil /> : <Wallet />} {data ? "Ubah pembayaran" : "Catat pembayaran"}
            </Button>
            {data && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setHapus(true)}>
                <Trash2 /> Hapus
              </Button>
            )}
          </div>
        )}
      </div>
      <p className="text-caption text-muted-foreground">
        Satu nominal per kunjungan, terpisah dari status rekam medis. Aplikasi tidak menghitung tagihan atau status
        lunas.
      </p>

      {!edit &&
        (data ? (
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 text-body">
            <dt className="text-muted-foreground">Nominal</dt>
            <dd className="font-semibold tabular" data-nominal>
              {formatRupiah(data.nominal)}
            </dd>
            <dt className="text-muted-foreground">Tanggal bayar</dt>
            <dd>{formatTanggal(new Date(`${data.tanggalBayar}T12:00:00Z`), zona, "panjang")}</dd>
            {data.catatan && (
              <>
                <dt className="text-muted-foreground">Catatan</dt>
                <dd className="whitespace-pre-wrap">{data.catatan}</dd>
              </>
            )}
          </dl>
        ) : (
          <p className="text-body" data-nominal>
            Belum diisi
          </p>
        ))}

      {edit && (
        <div className="flex flex-col gap-4">
          {final && data && (
            <Alert tone="info" title="Pemeriksaan sudah final">
              Perubahan pembayaran dicatat dengan alasan dan tidak mengubah isi rekam medis.
            </Alert>
          )}
          <div className="grid gap-4 md:grid-cols-3">
            <Field
              id="nominal-bayar"
              label="Nominal pembayaran (Rp)"
              error={err.nominal}
              hint="Isi 0 jika tidak ada biaya."
            >
              {(a) => (
                <Input
                  {...a}
                  inputMode="numeric"
                  value={form.nominal}
                  maxLength={20}
                  onChange={(e) => setForm({ ...form, nominal: e.target.value })}
                  onBlur={() => {
                    const n = parseRupiah(form.nominal);
                    if (n !== null) setForm((f) => ({ ...f, nominal: formatAngka(n) }));
                  }}
                />
              )}
            </Field>
            <Field id="tanggal-bayar" label="Tanggal bayar" error={err.tanggalBayar}>
              {(a) => (
                <DateInput
                  {...a}
                  value={form.tanggalBayar}
                  onValueChange={(v) => setForm({ ...form, tanggalBayar: v })}
                />
              )}
            </Field>
            <Field id="catatan-bayar" label="Catatan pembayaran" optional error={err.catatan}>
              {(a) => (
                <Input
                  {...a}
                  value={form.catatan}
                  maxLength={500}
                  onChange={(e) => setForm({ ...form, catatan: e.target.value })}
                />
              )}
            </Field>
          </div>
          {final && data && (
            <Field id="alasan-bayar" label="Alasan perubahan" error={err.alasan}>
              {(a) => (
                <Textarea {...a} rows={2} maxLength={500} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
              )}
            </Field>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="primary" loading={sibuk} onClick={simpan}>
              Simpan pembayaran
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEdit(false)}>
              Batal
            </Button>
          </div>
        </div>
      )}

      {riwayat.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <h4 className="text-caption font-medium text-muted-foreground">Riwayat perubahan setelah finalisasi</h4>
          <ul className="flex flex-col gap-2 text-body" aria-label="Riwayat perubahan pembayaran">
            {riwayat.map((r) => (
              <li key={r.id} className="rounded-field bg-surface-subtle p-3">
                <p>
                  {r.nominalSebelum === null ? "Belum diisi" : formatRupiah(r.nominalSebelum)} →{" "}
                  {r.nominalSesudah === null ? "Dihapus" : formatRupiah(r.nominalSesudah)}
                </p>
                <p className="text-caption text-muted-foreground">
                  {formatTanggal(new Date(r.dibuatAt), zona, "panjang")} {formatJam(new Date(r.dibuatAt), zona)} ·
                  Alasan: {r.alasan}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog open={hapus} onOpenChange={setHapus}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Hapus catatan pembayaran?</DialogTitle>
            <DialogDescription>Pembayaran kunjungan ini akan kembali berstatus belum diisi.</DialogDescription>
          </DialogHeader>
          {final && (
            <DialogBody>
              <Field id="alasan-hapus-bayar" label="Alasan" error={err.alasan}>
                {(a) => (
                  <Textarea
                    {...a}
                    rows={2}
                    maxLength={500}
                    value={alasan}
                    onChange={(e) => setAlasan(e.target.value)}
                  />
                )}
              </Field>
            </DialogBody>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" autoFocus>
                Batal
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              loading={sibuk}
              onClick={() =>
                mulai(async () => {
                  const r = await aksiHapusPembayaran(pemeriksaanId, data?.revisi ?? 0, final ? alasan : null);
                  if (r.ok) {
                    setData(null);
                    setHapus(false);
                    toast.success("Catatan pembayaran dihapus");
                    if (final) router.refresh();
                  } else {
                    setErr(r.fieldErrors ?? {});
                    toast.error(r.error ?? "Pembayaran gagal dihapus");
                  }
                })
              }
            >
              Hapus pembayaran
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
