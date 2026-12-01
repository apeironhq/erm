"use client";

import { Save, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { aksiSimpanPasien, type SimpanPasienState } from "@/app/(app)/pasien/actions";
import { UnsavedGuard } from "@/components/shell/unsaved-guard";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast, useNotifGalat } from "@/components/ui/toast";
import { AGAMA, JENIS_KELAMIN, STATUS_PERNIKAHAN } from "@/lib/schemas/pasien";
import { formatTanggalIso, formatUmur, hitungUmur, tanggalKey, type ZonaPraktik } from "@/lib/time";
import type { NilaiPasien } from "./nilai";
import { StatusInfoField } from "./status-info-field";

export type PropsFormPasien = {
  mode: "buat" | "ubah";
  awal: NilaiPasien;
  id?: string;
  revisi?: number;
  nomorRm?: string;
  contohNomorRm?: string;
  jenisOpsi: { value: string; label: string }[];
  zona: ZonaPraktik;
  tandaiMenunggu: boolean;
  lanjutPemeriksaan?: boolean;
};

type Props = PropsFormPasien & { onBatal: () => void; onDirty?: (dirty: boolean) => void };

function Bagian({ judul, deskripsi, children }: { judul: string; deskripsi?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-t border-border py-6 first:border-t-0 first:pt-1 lg:grid-cols-[200px_minmax(0,1fr)]">
      <div>
        <h2 className="text-panel font-semibold">{judul}</h2>
        {deskripsi && <p className="mt-1 text-caption text-muted-foreground">{deskripsi}</p>}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

const opsi = (daftar: readonly string[]) => daftar.map((v) => ({ value: v, label: v }));
const KOSONGKAN = "__kosong";

function pilihan(daftar: { value: string; label: string }[]) {
  return [{ value: KOSONGKAN, label: "— Tidak diisi —" }, ...daftar];
}

export function FormPasien({
  mode,
  awal,
  id,
  revisi,
  nomorRm,
  contohNomorRm,
  jenisOpsi,
  zona,
  tandaiMenunggu,
  lanjutPemeriksaan = false,
  onBatal,
  onDirty,
}: Props) {
  const router = useRouter();
  const [nilai, setNilai] = React.useState<NilaiPasien>(awal);
  const [rmManual, setRmManual] = React.useState(!!awal.nomorRmManual);
  const [alasan, setAlasan] = React.useState("");
  const [state, setState] = React.useState<SimpanPasienState>({});
  const [errTanggal, setErrTanggal] = React.useState<string>();
  const [pending, startTransition] = React.useTransition();
  const [dupOpen, setDupOpen] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);
  React.useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);

  const set = <K extends keyof NilaiPasien>(k: K, v: NilaiPasien[K]) => {
    setNilai((n) => ({ ...n, [k]: v }));
    setDirty(true);
  };
  useNotifGalat(state, !state.duplikat);
  const fe = state.fieldErrors ?? {};
  const umur = nilai.tanggalLahir ? hitungUmur(nilai.tanggalLahir, new Date(), zona) : null;

  const simpan = (konfirmasiDuplikat: boolean) => {
    if (errTanggal) return;
    startTransition(async () => {
      const r = await aksiSimpanPasien({
        mode,
        id,
        revisi,
        alasan,
        konfirmasiDuplikat,
        nilai: { ...nilai, nomorRmManual: rmManual ? nilai.nomorRmManual : "" },
      });
      setState(r);
      if (r.duplikat?.length) setDupOpen(true);
      if (r.ok && r.id) {
        setDirty(false);
        toast.success(mode === "buat" ? "Pasien terdaftar" : "Perubahan data pasien tersimpan");
        router.push(lanjutPemeriksaan ? `/rekam-medis/baru?pasien=${r.id}` : `/pasien/${r.id}`);
      }
    });
  };

  const nikSama = state.duplikat?.some((d) => d.alasan === "NIK sama");
  const menunggu = tandaiMenunggu ? "Opsi menunggu konfirmasi klien." : undefined;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        simpan(false);
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <UnsavedGuard aktif={dirty && !pending} />
      <DialogBody className="flex flex-col">
        <Bagian judul="Identitas" deskripsi="Nomor RM dibuat otomatis sesuai format praktik.">
          <Field id="nama" label="Nama lengkap" required error={fe.nama} className="sm:col-span-2">
            {(a) => (
              <Input
                {...a}
                value={nilai.nama}
                onChange={(e) => set("nama", e.target.value)}
                autoFocus={mode === "buat"}
              />
            )}
          </Field>
          {mode === "buat" ? (
            <Field
              id="nomorRmManual"
              label="Nomor RM"
              hint={
                rmManual ? "Gunakan untuk melanjutkan nomor RM lama pasien." : `Otomatis, berikutnya: ${contohNomorRm}`
              }
              error={fe.nomorRmManual}
            >
              {(a) => (
                <div className="flex flex-col gap-2">
                  {rmManual ? (
                    <Input
                      {...a}
                      value={nilai.nomorRmManual}
                      onChange={(e) => set("nomorRmManual", e.target.value.toUpperCase())}
                      className="font-mono uppercase"
                    />
                  ) : (
                    <Input {...a} readOnly value="Dibuat otomatis" className="text-muted-foreground" />
                  )}
                  <label className="flex items-center gap-2 text-caption text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={rmManual}
                      onChange={(e) => setRmManual(e.target.checked)}
                      className="size-3.5 accent-[var(--primary-fill)]"
                    />
                    Isi nomor RM lama secara manual
                  </label>
                </div>
              )}
            </Field>
          ) : (
            <Field id="nomorRm" label="Nomor RM" hint="Nomor RM tidak dapat diubah.">
              {(a) => <Input {...a} readOnly value={nomorRm} className="font-mono" />}
            </Field>
          )}
          <Field id="nik" label="NIK" optional hint="16 digit. Kosongkan jika tidak diketahui." error={fe.nik}>
            {(a) => (
              <Input
                {...a}
                inputMode="numeric"
                maxLength={16}
                value={nilai.nik}
                onChange={(e) => set("nik", e.target.value.replace(/\D/g, ""))}
                className="font-mono tabular"
              />
            )}
          </Field>
          <Field id="tempatLahir" label="Tempat lahir" optional error={fe.tempatLahir}>
            {(a) => <Input {...a} value={nilai.tempatLahir} onChange={(e) => set("tempatLahir", e.target.value)} />}
          </Field>
          <Field
            id="tanggalLahir"
            label="Tanggal lahir"
            required
            error={errTanggal ?? fe.tanggalLahir}
            hint={
              nilai.tanggalLahir
                ? `${formatTanggalIso(nilai.tanggalLahir)} · umur hari ini ${formatUmur(umur)}`
                : "Ketik dd/mm/yyyy atau pilih dari kalender."
            }
          >
            {(a) => (
              <DateInput
                {...a}
                value={nilai.tanggalLahir || null}
                toYear={new Date().getFullYear()}
                onValueChange={(v) => {
                  setErrTanggal(undefined);
                  if (v && v > tanggalKey(new Date(), zona)) setErrTanggal("Tanggal lahir tidak boleh di masa depan");
                  set("tanggalLahir", v ?? "");
                }}
                onInvalid={() => setErrTanggal("Tanggal tidak valid. Gunakan format dd/mm/yyyy.")}
              />
            )}
          </Field>
          <Field id="jenisKelamin" label="Jenis kelamin" optional error={fe.jenisKelamin}>
            {(a) => (
              <Select
                {...a}
                value={nilai.jenisKelamin || KOSONGKAN}
                onValueChange={(v) => set("jenisKelamin", v === KOSONGKAN ? "" : v)}
                options={pilihan(Object.entries(JENIS_KELAMIN).map(([value, label]) => ({ value, label })))}
              />
            )}
          </Field>
        </Bagian>

        <Bagian judul="Sosial dan kontak">
          <Field id="alamat" label="Alamat" optional error={fe.alamat} className="sm:col-span-2">
            {(a) => (
              <Textarea
                {...a}
                rows={2}
                className="min-h-16"
                value={nilai.alamat}
                onChange={(e) => set("alamat", e.target.value)}
              />
            )}
          </Field>
          <Field id="agama" label="Agama" optional error={fe.agama}>
            {(a) => (
              <Select
                {...a}
                value={nilai.agama || KOSONGKAN}
                onValueChange={(v) => set("agama", v === KOSONGKAN ? "" : v)}
                options={pilihan(opsi(AGAMA))}
              />
            )}
          </Field>
          <Field id="pekerjaan" label="Pekerjaan" optional error={fe.pekerjaan}>
            {(a) => <Input {...a} value={nilai.pekerjaan} onChange={(e) => set("pekerjaan", e.target.value)} />}
          </Field>
          <Field
            id="statusPernikahan"
            label="Status"
            optional
            hint={menunggu ?? "Status pernikahan."}
            error={fe.statusPernikahan}
          >
            {(a) => (
              <Select
                {...a}
                value={nilai.statusPernikahan || KOSONGKAN}
                onValueChange={(v) => set("statusPernikahan", v === KOSONGKAN ? "" : v)}
                options={pilihan(opsi(STATUS_PERNIKAHAN))}
              />
            )}
          </Field>
          <Field id="kontak" label="Kontak" optional hint="Nomor telepon atau WhatsApp pasien/wali." error={fe.kontak}>
            {(a) => (
              <Input {...a} inputMode="tel" value={nilai.kontak} onChange={(e) => set("kontak", e.target.value)} />
            )}
          </Field>
          <Field id="jenisPasienId" label="Jenis pasien" required hint={menunggu} error={fe.jenisPasienId}>
            {(a) => (
              <Select
                {...a}
                value={nilai.jenisPasienId}
                onValueChange={(v) => set("jenisPasienId", v)}
                options={jenisOpsi}
              />
            )}
          </Field>
        </Bagian>

        <Bagian
          judul="Riwayat kesehatan"
          deskripsi="Bedakan informasi yang belum diketahui dari yang memang tidak ada."
        >
          <div className="sm:col-span-2">
            <StatusInfoField
              id="alergi"
              label="Riwayat alergi"
              status={nilai.alergiStatus}
              teks={nilai.alergi}
              onStatus={(s) => set("alergiStatus", s)}
              onTeks={(t) => set("alergi", t)}
              placeholder="Contoh: obat, bahan, atau makanan beserta reaksinya"
              error={fe.alergi}
            />
          </div>
          <div className="sm:col-span-2">
            <StatusInfoField
              id="riwayatPenyakit"
              label="Riwayat penyakit"
              status={nilai.riwayatPenyakitStatus}
              teks={nilai.riwayatPenyakit}
              onStatus={(s) => set("riwayatPenyakitStatus", s)}
              onTeks={(t) => set("riwayatPenyakit", t)}
              placeholder="Penyakit terdahulu atau yang sedang diderita"
              error={fe.riwayatPenyakit}
            />
          </div>
        </Bagian>

        {mode === "ubah" && (
          <Bagian judul="Alasan perubahan" deskripsi="Disimpan bersama riwayat perubahan data pasien.">
            <Field id="alasan" label="Alasan" optional className="sm:col-span-2">
              {(a) => (
                <Input
                  {...a}
                  value={alasan}
                  onChange={(e) => setAlasan(e.target.value)}
                  placeholder="Contoh: koreksi ejaan nama"
                />
              )}
            </Field>
          </Bagian>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBatal}>
          Batal
        </Button>
        <Button type="submit" variant="primary" loading={pending}>
          <Save /> {mode === "buat" ? "Simpan pasien" : "Simpan perubahan"}
        </Button>
      </DialogFooter>

      <Dialog open={dupOpen} onOpenChange={setDupOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TriangleAlert aria-hidden className="size-5 text-warning" />
              {nikSama ? "NIK sudah terdaftar" : "Kemungkinan pasien yang sama"}
            </DialogTitle>
            <DialogDescription>
              {nikSama
                ? "NIK ini dipakai pasien lain. Buka data pasien tersebut, atau periksa kembali NIK yang diisi."
                : "Data ini mirip dengan pasien yang sudah terdaftar. Periksa sebelum membuat identitas baru agar riwayat tidak terpecah."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <ul className="flex flex-col divide-y divide-border rounded-panel border border-border">
              {state.duplikat?.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {d.nama}
                      {!d.aktif && <span className="ml-2 text-caption text-muted-foreground">(nonaktif)</span>}
                    </p>
                    <p className="text-caption text-muted-foreground">
                      <span className="font-mono">{d.nomorRm}</span> · lahir{" "}
                      {formatTanggalIso(d.tanggalLahir, "pendek")}
                      {d.nikAkhir && <> · NIK ••••{d.nikAkhir}</>} · {d.alasan}
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/pasien/${d.id}`}>Buka</Link>
                  </Button>
                </li>
              ))}
            </ul>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDupOpen(false)}>
              Kembali ke formulir
            </Button>
            {!nikSama && (
              <Button
                type="button"
                variant="primary"
                loading={pending}
                onClick={() => {
                  setDupOpen(false);
                  simpan(true);
                }}
              >
                Tetap simpan sebagai pasien {mode === "buat" ? "baru" : "ini"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
