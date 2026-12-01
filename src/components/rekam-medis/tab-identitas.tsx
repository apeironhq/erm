"use client";

import { HeartPulse, Pencil, Save } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { aksiPerbaruiRiwayatPasien } from "@/app/(app)/rekam-medis/actions";
import { StatusInfoField } from "@/components/pasien/status-info-field";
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
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { LABEL_STATUS_INFO, type StatusInfo } from "@/lib/schemas/pasien";
import { formatTanggalIso, keIsoZona, parseJamInput, pecahZona, ZONA_PRAKTIK } from "@/lib/time";
import type { DataWorkspace, IsiWorkspace, PasienWorkspace } from "./tipe";

type Props = {
  data: DataWorkspace;
  isi: IsiWorkspace;
  ubah: (patch: Partial<IsiWorkspace>) => void;
  pasien: PasienWorkspace;
  setPasien: (p: PasienWorkspace) => void;
  readOnly: boolean;
  waktuTerkunci?: boolean;
  error?: Record<string, string>;
};

function diMasaDepan(iso: string) {
  return Date.parse(iso) > Date.now() + 5 * 60_000;
}

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-body">{children || <span className="text-muted-foreground">—</span>}</dd>
    </div>
  );
}

function WaktuKunjungan({
  isi,
  ubah,
  zona,
  readOnly,
  error,
}: Pick<Props, "isi" | "ubah" | "readOnly" | "error"> & { zona: DataWorkspace["zona"] }) {
  const awal = pecahZona(new Date(isi.waktuKunjungan), zona);
  const [jam, setJam] = React.useState(awal.jam.replace(":", "."));
  const [errLokal, setErrLokal] = React.useState<string>();
  const terapkan = (tanggal: string, jamTeks: string) => {
    const j = parseJamInput(jamTeks);
    if (!j) return setErrLokal("Jam tidak valid. Gunakan format 09.30");
    const iso = keIsoZona(tanggal, j, zona);
    if (!iso) return setErrLokal("Waktu tidak valid");
    if (diMasaDepan(iso)) return setErrLokal("Waktu kunjungan tidak boleh di masa depan");
    setErrLokal(undefined);
    if (iso !== isi.waktuKunjungan) ubah({ waktuKunjungan: iso });
  };
  return (
    <div className="flex flex-wrap items-start gap-3">
      <Field id="tanggalKunjungan" label="Tanggal kunjungan" error={errLokal ?? error?.waktuKunjungan} className="w-48">
        {(a) => (
          <DateInput
            {...a}
            value={awal.tanggal}
            disabled={readOnly}
            fromYear={2000}
            toYear={new Date().getFullYear()}
            onValueChange={(v) => v && terapkan(v, jam)}
          />
        )}
      </Field>
      <Field id="jamKunjungan" label={`Jam (${ZONA_PRAKTIK[zona]})`} className="w-28">
        {(a) => (
          <Input
            {...a}
            value={jam}
            readOnly={readOnly}
            inputMode="numeric"
            className="tabular"
            onChange={(e) => setJam(e.target.value)}
            onBlur={() => terapkan(awal.tanggal, jam)}
          />
        )}
      </Field>
    </div>
  );
}

function RiwayatKesehatan({
  data,
  pasien,
  setPasien,
  readOnly,
}: Pick<Props, "data" | "pasien" | "setPasien" | "readOnly">) {
  const [edit, setEdit] = React.useState(false);
  const [nilai, setNilai] = React.useState({
    alergiStatus: pasien.alergiStatus,
    alergi: pasien.alergi ?? "",
    riwayatPenyakitStatus: pasien.riwayatPenyakitStatus,
    riwayatPenyakit: pasien.riwayatPenyakit ?? "",
  });
  const [error, setError] = React.useState<{ pesan?: string; field?: Record<string, string> }>({});
  const [pending, start] = React.useTransition();

  const tampil = (status: StatusInfo, teks: string | null) =>
    status === "ADA" ? (
      <span className="whitespace-pre-line">{teks}</span>
    ) : (
      <span className="text-muted-foreground">{LABEL_STATUS_INFO[status]}</span>
    );

  const buka = () => {
    setNilai({
      alergiStatus: pasien.alergiStatus,
      alergi: pasien.alergi ?? "",
      riwayatPenyakitStatus: pasien.riwayatPenyakitStatus,
      riwayatPenyakit: pasien.riwayatPenyakit ?? "",
    });
    setError({});
    setEdit(true);
  };

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid gap-4 sm:grid-cols-2">
        <Baris label="Riwayat alergi">{tampil(pasien.alergiStatus, pasien.alergi)}</Baris>
        <Baris label="Riwayat penyakit">{tampil(pasien.riwayatPenyakitStatus, pasien.riwayatPenyakit)}</Baris>
      </dl>
      {!readOnly && (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={buka}>
            <Pencil /> Perbarui riwayat kesehatan
          </Button>
        </div>
      )}
      <Dialog open={edit} onOpenChange={setEdit}>
        <DialogContent className="w-[min(880px,calc(100vw-48px))]">
          <DialogHeader className="flex-row items-center gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary-fill text-primary-on">
              <HeartPulse aria-hidden className="size-6" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle className="text-section">Perbarui riwayat kesehatan</DialogTitle>
              <DialogDescription>
                Disimpan ke data pasien dan tercatat di riwayat perubahan dengan sumber pemeriksaan ini.
              </DialogDescription>
            </div>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            {error.pesan && <Alert tone="danger" title={error.pesan} />}
            <div className="grid gap-6 md:grid-cols-2">
              <StatusInfoField
                id="ws-alergi"
                label="Riwayat alergi"
                status={nilai.alergiStatus}
                teks={nilai.alergi}
                onStatus={(s) => setNilai((n) => ({ ...n, alergiStatus: s }))}
                onTeks={(t) => setNilai((n) => ({ ...n, alergi: t }))}
                placeholder="Obat, bahan, atau makanan beserta reaksinya"
                error={error.field?.alergi}
              />
              <StatusInfoField
                id="ws-riwayat"
                label="Riwayat penyakit"
                status={nilai.riwayatPenyakitStatus}
                teks={nilai.riwayatPenyakit}
                onStatus={(s) => setNilai((n) => ({ ...n, riwayatPenyakitStatus: s }))}
                onTeks={(t) => setNilai((n) => ({ ...n, riwayatPenyakit: t }))}
                placeholder="Penyakit terdahulu atau yang sedang diderita"
                error={error.field?.riwayatPenyakit}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEdit(false)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const r = await aksiPerbaruiRiwayatPasien(data.id, pasien.id, pasien.revisi, nilai);
                  if (r.ok && r.revisi) {
                    setPasien({
                      ...pasien,
                      revisi: r.revisi,
                      alergiStatus: nilai.alergiStatus,
                      alergi: nilai.alergiStatus === "ADA" ? nilai.alergi : null,
                      riwayatPenyakitStatus: nilai.riwayatPenyakitStatus,
                      riwayatPenyakit: nilai.riwayatPenyakitStatus === "ADA" ? nilai.riwayatPenyakit : null,
                    });
                    setEdit(false);
                    setError({});
                    toast.success("Riwayat kesehatan pasien diperbarui");
                  } else setError({ pesan: r.error, field: r.fieldErrors });
                })
              }
            >
              <Save /> Simpan ke data pasien
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function TabIdentitas({ data, isi, ubah, pasien, setPasien, readOnly, waktuTerkunci, error }: Props) {
  return (
    <div className="bertahap flex flex-col gap-5">
      <div className="grid items-stretch gap-5 xl:grid-cols-2">
        <section aria-labelledby="judul-ws-kunjungan" className="rounded-panel border border-border bg-surface p-6">
          <h3 id="judul-ws-kunjungan" className="mb-4 text-panel font-semibold">
            Kunjungan
          </h3>
          <WaktuKunjungan isi={isi} ubah={ubah} zona={data.zona} readOnly={readOnly || !!waktuTerkunci} error={error} />
          <dl className="mt-5 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <Baris label="Dokter pelaksana">{data.dokter.nama}</Baris>
            <Baris label="STR / SIP">{[data.dokter.str ?? "—", data.dokter.sip ?? "—"].join(" / ")}</Baris>
          </dl>
        </section>
        <section
          aria-labelledby="judul-ws-identitas"
          className="flex flex-1 flex-col rounded-panel border border-border bg-surface p-6"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 id="judul-ws-identitas" className="text-panel font-semibold">
              Data pribadi
            </h3>
            <Link href={`/pasien/${pasien.id}`} className="text-caption text-primary-text hover:underline">
              Lihat profil terkini
            </Link>
          </div>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Baris label="Tempat, tanggal lahir">
              {[pasien.tempatLahir, formatTanggalIso(pasien.tanggalLahir)].filter(Boolean).join(", ")}
            </Baris>
            <Baris label="NIK">{pasien.nik && <span className="font-mono">{pasien.nik}</span>}</Baris>
            <div className="sm:col-span-2">
              <Baris label="Alamat">{pasien.alamat}</Baris>
            </div>
          </dl>
        </section>
      </div>
      <section
        aria-labelledby="judul-ws-riwayat"
        className="flex flex-col rounded-panel border border-border bg-surface p-6"
      >
        <h3 id="judul-ws-riwayat" className="mb-4 text-panel font-semibold">
          Riwayat kesehatan
        </h3>
        <div>
          <RiwayatKesehatan data={data} pasien={pasien} setPasien={setPasien} readOnly={readOnly} />
        </div>
        <label className="mt-5 flex items-start gap-2.5 border-t border-border pt-4 text-body">
          <input
            type="checkbox"
            checked={isi.riwayatDikonfirmasi}
            disabled={readOnly}
            onChange={(e) => ubah({ riwayatDikonfirmasi: e.target.checked })}
            className="mt-1 size-4 accent-[var(--primary-fill)]"
          />
          Riwayat alergi dan penyakit telah ditinjau untuk kunjungan ini.
        </label>
      </section>
    </div>
  );
}
