"use client";

import { DatabaseBackup, FolderOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  aksiBackupSekarang,
  aksiBatalRestore,
  aksiInfoLokasi,
  aksiSiapkanRestore,
  aksiSimpanPengaturanBackup,
  aksiTerapkanRestore,
} from "@/app/(app)/pengaturan/backup-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { formatUkuran, LABEL_JENIS_BACKUP, type JenisBackup } from "@/lib/backup";
import { formatJam, formatTanggal, type ZonaPraktik } from "@/lib/time";
import type { InfoBackupMain } from "@/server/main-bridge";
import { PanelPraktikBaru } from "./panel-praktik-baru";
import { PanelRestore } from "./panel-restore";

export type DataBackup = {
  pengaturan: { lokasi: string | null; otomatis: boolean; retensiHarian: number; retensiMingguan: number };
  info: InfoBackupMain | null;
  status: { terakhir: string | null; terlambat: boolean };
  riwayat: {
    id: string;
    jenis: JenisBackup;
    status: "BERHASIL" | "GAGAL" | "DIHAPUS";
    lokasi: string | null;
    ukuran: number | null;
    pesan: string | null;
    selesaiAt: string;
  }[];
};

function namaBerkas(p: string) {
  return p.split(/[\\/]/).pop() ?? p;
}

export function PanelBackup({ data, zona }: { data: DataBackup; zona: ZonaPraktik }) {
  const router = useRouter();
  const [form, setForm] = React.useState(data.pengaturan);
  const [info, setInfo] = React.useState(data.info);
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [sibuk, mulai] = React.useTransition();
  const [mencadangkan, mulaiCadang] = React.useTransition();
  const kotor = JSON.stringify(form) !== JSON.stringify(data.pengaturan);
  const waktu = (iso: string) => `${formatTanggal(new Date(iso), zona, "pendek")} ${formatJam(new Date(iso), zona)}`;

  const pilihFolder = async () => {
    const p = await window.brinadental?.pilihFolderBackup();
    if (!p) return;
    setForm((f) => ({ ...f, lokasi: p }));
    const r = await aksiInfoLokasi(p);
    if (r.ok && r.info) setInfo(r.info);
  };

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <div className="sub-kartu h-full" data-status-backup>
        <h3 className="text-panel font-semibold">Status backup</h3>
        {data.status.terlambat ? (
          <Alert tone="warning" title="Backup harian terlewat">
            {data.status.terakhir
              ? `Backup terakhir ${waktu(data.status.terakhir)}.`
              : "Belum ada backup yang berhasil."}{" "}
            Buat backup sekarang untuk melindungi data.
          </Alert>
        ) : (
          <p className="text-body">
            {data.status.terakhir ? `Backup terakhir berhasil ${waktu(data.status.terakhir)}.` : "Belum ada backup."}
          </p>
        )}
        <div>
          <Button
            type="button"
            variant="primary"
            loading={mencadangkan}
            onClick={() =>
              mulaiCadang(async () => {
                const r = await aksiBackupSekarang();
                if (r.ok) toast.success(`Backup tersimpan: ${namaBerkas(r.lokasi ?? "")}`);
                else toast.error(r.error ?? "Backup gagal dibuat");
                router.refresh();
              })
            }
          >
            <DatabaseBackup /> Cadangkan sekarang
          </Button>
        </div>
      </div>

      <section className="sub-kartu h-full" aria-labelledby="judul-lokasi-backup">
        <h3 id="judul-lokasi-backup" className="text-panel font-semibold">
          Lokasi dan jadwal
        </h3>
        <div className="flex flex-col gap-2">
          <span className="text-caption font-medium text-muted-foreground">Folder backup</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 truncate font-mono text-table" data-lokasi-backup>
              {form.lokasi ?? info?.folderBawaan ?? "Folder bawaan aplikasi"}
            </span>
            {!form.lokasi && <Badge tone="neutral">Bawaan</Badge>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={pilihFolder}>
              <FolderOpen /> Pilih folder
            </Button>
            {form.lokasi && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={async () => {
                  setForm((f) => ({ ...f, lokasi: null }));
                  const r = await aksiInfoLokasi(null);
                  if (r.ok && r.info) setInfo(r.info);
                }}
              >
                Gunakan folder bawaan
              </Button>
            )}
          </div>
          {info?.satuDriveDenganData && (
            <Alert tone="warning" title="Backup berada di drive yang sama dengan data">
              Backup di drive yang sama tidak melindungi dari kerusakan disk atau perangkat hilang. Gunakan drive
              eksternal atau lokasi lain.
            </Alert>
          )}
          {info?.ruangKosong !== null && info?.ruangKosong !== undefined && (
            <p className="text-caption text-muted-foreground">Ruang kosong: {formatUkuran(info.ruangKosong)}</p>
          )}
        </div>
        <label className="flex items-center gap-2 text-body">
          <input
            type="checkbox"
            checked={form.otomatis}
            onChange={(e) => setForm({ ...form, otomatis: e.target.checked })}
            className="size-4 accent-[var(--primary-fill)]"
          />
          Backup otomatis sekali sehari saat aplikasi berjalan
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="retensi-harian"
            label="Simpan backup harian"
            hint="Jumlah backup terbaru"
            error={err.retensiHarian}
          >
            {(a) => (
              <Input
                {...a}
                inputMode="numeric"
                value={String(form.retensiHarian)}
                onChange={(e) => setForm({ ...form, retensiHarian: Number(e.target.value.replace(/[^0-9]/g, "")) })}
              />
            )}
          </Field>
          <Field
            id="retensi-mingguan"
            label="Simpan backup mingguan"
            hint="Satu per minggu"
            error={err.retensiMingguan}
          >
            {(a) => (
              <Input
                {...a}
                inputMode="numeric"
                value={String(form.retensiMingguan)}
                onChange={(e) => setForm({ ...form, retensiMingguan: Number(e.target.value.replace(/[^0-9]/g, "")) })}
              />
            )}
          </Field>
        </div>
        <p className="text-caption text-muted-foreground">
          Retensi hanya menghapus backup harian otomatis. Backup manual dan backup sebelum pemulihan tidak dihapus.
          Nilai bawaan menunggu kesepakatan dokter.
        </p>
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={!kotor}
            loading={sibuk}
            onClick={() =>
              mulai(async () => {
                const r = await aksiSimpanPengaturanBackup(form);
                if (r.ok) {
                  toast.success("Pengaturan backup disimpan");
                  setErr({});
                  router.refresh();
                } else {
                  setErr(r.fieldErrors ?? {});
                  toast.error(r.error ?? "Pengaturan gagal disimpan");
                }
              })
            }
          >
            Simpan pengaturan backup
          </Button>
        </div>
      </section>

      {data.riwayat.length > 0 && (
        <section className="sub-kartu xl:col-span-2" aria-labelledby="judul-riwayat-backup">
          <h3 id="judul-riwayat-backup" className="text-panel font-semibold">
            Riwayat backup
          </h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Waktu</TableHead>
                <TableHead className="w-40">Jenis</TableHead>
                <TableHead>Berkas</TableHead>
                <TableHead className="w-24 text-right">Ukuran</TableHead>
                <TableHead className="w-28">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.riwayat.map((r) => (
                <TableRow key={r.id} data-riwayat-backup={r.status}>
                  <TableCell className="tabular">{waktu(r.selesaiAt)}</TableCell>
                  <TableCell>{LABEL_JENIS_BACKUP[r.jenis]}</TableCell>
                  <TableCell className="max-w-72 truncate font-mono text-caption" title={r.lokasi ?? r.pesan ?? ""}>
                    {r.lokasi ? namaBerkas(r.lokasi) : <span className="font-sans text-danger">{r.pesan}</span>}
                  </TableCell>
                  <TableCell className="text-right tabular">{r.ukuran ? formatUkuran(r.ukuran) : "—"}</TableCell>
                  <TableCell>
                    {r.status === "BERHASIL" ? (
                      <Badge tone="success">Berhasil</Badge>
                    ) : r.status === "GAGAL" ? (
                      <Badge tone="danger">Gagal</Badge>
                    ) : (
                      <Badge tone="neutral">Dihapus</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      <section className="sub-kartu xl:col-span-2" aria-labelledby="judul-pulihkan">
        <h3 id="judul-pulihkan" className="text-panel font-semibold">
          Pulihkan data
        </h3>
        <PanelRestore
          mode="pengaturan"
          siapkan={aksiSiapkanRestore}
          batal={aksiBatalRestore}
          terapkan={aksiTerapkanRestore}
        />
      </section>

      <section className="sub-kartu xl:col-span-2" aria-labelledby="judul-praktik-baru">
        <h3 id="judul-praktik-baru" className="text-panel font-semibold">
          Mulai praktik baru
        </h3>
        <PanelPraktikBaru />
      </section>
    </div>
  );
}
