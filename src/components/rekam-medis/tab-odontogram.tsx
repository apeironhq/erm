"use client";

import { Contrast, History, Minus, Info, Plus, Smile, TriangleAlert } from "lucide-react";
import { KartuModelGigi } from "@/components/dashboard/kartu-model-gigi";
import { DialogCatatanTemuan, DialogKondisiGigi } from "@/components/odontogram/dialog-kondisi";
import * as React from "react";
import {
  aksiHapusTemuan,
  aksiPilihDentisi,
  aksiSalinBaseline,
  aksiStatusGigi,
  aksiTambahTemuan,
  aksiUbahCatatanTemuan,
  type HasilOdontogram,
} from "@/app/(app)/rekam-medis/odontogram-actions";
import { DiagramOdontogram, type KondisiVisual } from "@/components/odontogram/diagram";
import { LegendaOdontogram } from "@/components/odontogram/legenda";
import { PanelRingkasGigi } from "@/components/odontogram/detail-gigi";
import { PanelGigi } from "@/components/odontogram/panel-gigi";
import { PemilihGigi, PetaGigi } from "@/components/odontogram/peta-gigi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Alert, EmptyState } from "@/components/ui/feedback";
import { RadioCards } from "@/components/ui/radio-group";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import {
  dentisiDisarankan,
  gigiValid,
  isSulung,
  labelPermukaan,
  LABEL_DENTISI,
  type Dentisi,
  type KodePermukaan,
  type StatusGigi,
} from "@/lib/odontogram";
import { cn } from "@/lib/cn";
import { formatTanggal, type Umur, type ZonaPraktik } from "@/lib/time";
import type { DataOdontogram, KondisiGigi, OdontogramLalu } from "@/server/pemeriksaan/odontogram";

type Props = {
  pemeriksaanId: string;
  awal: DataOdontogram;
  kamus: KondisiGigi[];
  riwayat: OdontogramLalu[];
  umur: Umur | null;
  zona: ZonaPraktik;
  readOnly: boolean;
};

const ZOOM = [0.8, 1, 1.2, 1.4, 1.6];

const WARNA_3D: Record<string, string> = {
  merah: "#d6455a",
  biru: "#3b82f6",
  hijau: "#1f9d6b",
  kuning: "#e0a106",
  netral: "#8a9799",
};
const DENTISI: Dentisi[] = ["PERMANEN", "CAMPURAN", "SULUNG"];

function petaKondisi(kamus: KondisiGigi[]) {
  return new Map<number, KondisiVisual>(kamus.map((k) => [k.id, k]));
}

function petaStatus(d: DataOdontogram) {
  return new Map<number, StatusGigi>(d.gigi.map((g) => [g.fdi, g.status]));
}

function temuanVisual(d: DataOdontogram) {
  return d.temuan.map((t) => ({
    id: t.id,
    fdi: t.fdi,
    permukaan: t.permukaan,
    kondisiId: t.kondisiId,
    dariBaseline: t.dariBaseline,
  }));
}

export function TabOdontogram({ pemeriksaanId, awal, kamus, riwayat, umur, zona, readOnly }: Props) {
  const [odo, setOdo] = React.useState(awal);
  const [terpilih, setTerpilih] = React.useState<{ fdi: number; permukaan: KodePermukaan | null } | null>(null);
  const [kontras, setKontras] = React.useState(false);
  const [zoom, setZoom] = React.useState(1);
  const [sibuk, mulai] = React.useTransition();
  const [konfirmasi, setKonfirmasi] = React.useState<OdontogramLalu | null>(null);
  const [dialogKondisi, setDialogKondisi] = React.useState(false);
  const [tampilan, setTampilan] = React.useState<"3d" | "2d">("3d");
  const [sorot, setSorot] = React.useState<number | null>(null);
  const [targetCatatan, setTargetCatatan] = React.useState<{
    id: string;
    fdi: number;
    judul: string;
    catatan: string;
  } | null>(null);
  const kondisi = React.useMemo(() => petaKondisi(kamus), [kamus]);
  const disarankan = dentisiDisarankan(umur?.tahun ?? null);
  const kosong = odo.gigi.length === 0 && odo.temuan.length === 0;
  const sumberBaseline = riwayat.find((r) => r.versiId === odo.baselineDariVersiId);
  const tawarBaseline = !readOnly && kosong && !odo.baselineDariVersiId ? riwayat[0] : undefined;

  const jalankan = (fn: () => Promise<HasilOdontogram>) =>
    new Promise<boolean>((selesai) => {
      mulai(async () => {
        const r = await fn();
        if (r.ok && r.odontogram) {
          setOdo(r.odontogram);
          selesai(true);
        } else {
          toast.error(r.error ?? "Perubahan odontogram gagal disimpan");
          selesai(false);
        }
      });
    });

  const dialogBaseline = (
    <Dialog open={!!konfirmasi} onOpenChange={(o) => !o && setKonfirmasi(null)}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Gunakan odontogram sebelumnya?</DialogTitle>
          <DialogDescription>
            Temuan dari kunjungan{" "}
            {konfirmasi ? formatTanggal(new Date(konfirmasi.waktuKunjungan), zona, "panjang") : ""} akan disalin sebagai
            titik awal. Odontogram lama tidak berubah.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-2 text-body">
          <p>
            {konfirmasi?.data.temuan.length ?? 0} temuan akan disalin dan ditandai “dari kunjungan sebelumnya”. Semua
            gigi tetap berstatus <span className="font-medium">belum diperiksa</span> sampai Anda memeriksanya kembali.
          </p>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Batal
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="primary"
            loading={sibuk}
            onClick={async () => {
              if (!konfirmasi) return;
              if (await jalankan(() => aksiSalinBaseline(pemeriksaanId, konfirmasi.versiId))) {
                toast.success("Odontogram sebelumnya dipakai sebagai titik awal");
                setKonfirmasi(null);
              }
            }}
          >
            Gunakan sebagai titik awal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (!odo.dentisi) {
    if (readOnly) {
      return (
        <div className="rounded-panel border border-border bg-surface">
          <EmptyState
            icon={Smile}
            title="Odontogram tidak diisi"
            description="Kunjungan ini tidak memiliki odontogram."
          />
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-5 rounded-panel border border-border bg-surface p-5">
          {tawarBaseline && (
            <Alert
              tone="info"
              title="Pasien memiliki odontogram dari kunjungan sebelumnya"
              action={
                <Button type="button" variant="outline" size="sm" onClick={() => setKonfirmasi(tawarBaseline)}>
                  <History /> Gunakan sebagai titik awal
                </Button>
              }
            >
              Kunjungan {formatTanggal(new Date(tawarBaseline.waktuKunjungan), zona, "panjang")} ·{" "}
              {tawarBaseline.data.temuan.length} temuan
            </Alert>
          )}
          <div className="flex flex-col gap-1">
            <h3 className="text-panel font-semibold">Pilih jenis gigi geligi</h3>
            <p className="text-body text-muted-foreground">
              {disarankan
                ? `Disarankan berdasarkan umur pasien: ${LABEL_DENTISI[disarankan]}. Anda tetap dapat memilih yang lain.`
                : "Umur pasien tidak diketahui. Pilih sesuai kondisi klinis."}
            </p>
          </div>
          <RadioCards
            label="Jenis gigi geligi"
            value=""
            onValueChange={(v) => void jalankan(() => aksiPilihDentisi(pemeriksaanId, v))}
            options={DENTISI.map((d) => ({
              value: d,
              label: d === disarankan ? `${LABEL_DENTISI[d]} (disarankan)` : LABEL_DENTISI[d],
              description:
                d === "PERMANEN" ? "Gigi 11–48" : d === "SULUNG" ? "Gigi 51–85" : "Gigi permanen dan sulung bersamaan",
            }))}
          />
        </div>
        {dialogBaseline}
      </div>
    );
  }

  const dentisi = odo.dentisi;
  const status = petaStatus(odo);
  const temuanGigi = terpilih ? odo.temuan.filter((t) => t.fdi === terpilih.fdi) : [];
  const temuanDiLuar = odo.temuan.some((t) => !gigiValid(t.fdi, dentisi));
  const bisa3d = dentisi !== "SULUNG";
  const jumlahTemuan = new Map<number, number>();
  for (const t of odo.temuan) jumlahTemuan.set(t.fdi, (jumlahTemuan.get(t.fdi) ?? 0) + 1);
  const kamusTampil = kamus.filter((k) => k.aktif || odo.temuan.some((t) => t.kondisiId === k.id));
  const mode2d = !bisa3d || tampilan === "2d";
  const tandai: Record<number, string> = {};
  for (const t of odo.temuan) {
    const warna = kondisi.get(t.kondisiId)?.warna;
    if (warna && tandai[t.fdi] === undefined) tandai[t.fdi] = WARNA_3D[warna] ?? WARNA_3D.netral;
  }

  return (
    <div className="bertahap @container flex flex-col gap-5">
      <div className="overflow-hidden rounded-panel border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          {!readOnly && (
            <Button
              type="button"
              variant="primary"
              onClick={() => setDialogKondisi(true)}
              disabled={!kamus.some((k) => k.aktif)}
            >
              <Plus /> Input kondisi gigi
            </Button>
          )}
          {readOnly || !kosong ? (
            <Badge tone="accent">{LABEL_DENTISI[dentisi]}</Badge>
          ) : (
            <div className="w-44">
              <Select
                aria-label="Jenis gigi geligi"
                value={dentisi}
                onValueChange={(v) => void jalankan(() => aksiPilihDentisi(pemeriksaanId, v))}
                options={DENTISI.map((d) => ({ value: d, label: LABEL_DENTISI[d] }))}
              />
            </div>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {mode2d && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant={kontras ? "secondary" : "ghost"}
                  size="sm"
                  aria-pressed={kontras}
                  onClick={() => setKontras((v) => !v)}
                >
                  <Contrast /> Kontras tinggi
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Perkecil diagram"
                  disabled={zoom <= ZOOM[0]}
                  onClick={() => setZoom((z) => ZOOM[Math.max(0, ZOOM.indexOf(z) - 1)])}
                >
                  <Minus />
                </Button>
                <span className="w-11 text-center text-caption tabular" aria-live="polite">
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Perbesar diagram"
                  disabled={zoom >= ZOOM[ZOOM.length - 1]}
                  onClick={() => setZoom((z) => ZOOM[Math.min(ZOOM.length - 1, ZOOM.indexOf(z) + 1)])}
                >
                  <Plus />
                </Button>
              </div>
            )}
            {bisa3d && (
              <div role="group" aria-label="Tampilan odontogram" className="flex gap-1 rounded-full border glass p-1">
                {(
                  [
                    ["3d", "Model 3D"],
                    ["2d", "Diagram 2D"],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={tampilan === m}
                    onClick={() => setTampilan(m)}
                    className={cn(
                      "h-9 rounded-full px-4 text-body transition-colors",
                      tampilan === m
                        ? "bg-primary-fill font-semibold text-primary-on"
                        : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-col empty:hidden">
          {tawarBaseline && (
            <CatatanRingkas
              tone="info"
              judul="Pasien memiliki odontogram dari kunjungan sebelumnya"
              aksi={
                <Button type="button" variant="outline" size="sm" onClick={() => setKonfirmasi(tawarBaseline)}>
                  <History /> Gunakan sebagai titik awal
                </Button>
              }
            >
              Kunjungan {formatTanggal(new Date(tawarBaseline.waktuKunjungan), zona, "panjang")} ·{" "}
              {tawarBaseline.data.temuan.length} temuan
            </CatatanRingkas>
          )}
          {odo.baselineDariVersiId && (
            <CatatanRingkas tone="info" judul="Titik awal dari kunjungan sebelumnya">
              {sumberBaseline
                ? `Disalin dari kunjungan ${formatTanggal(new Date(sumberBaseline.waktuKunjungan), zona, "panjang")}. `
                : ""}
              Periksa ulang temuan bertanda “dari kunjungan sebelumnya”.
            </CatatanRingkas>
          )}
          {!kamus.some((k) => k.aktif) && !readOnly && (
            <CatatanRingkas tone="warning" judul="Kamus kondisi gigi belum tersedia">
              Status gigi tetap dapat dicatat; isi kamus di Master data untuk menambah temuan.
            </CatatanRingkas>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-5 @min-[960px]:grid-cols-[minmax(0,1fr)_360px]">
        <section
          aria-label={mode2d ? "Diagram odontogram" : "Model 3D odontogram"}
          className="flex min-h-[560px] min-w-0 flex-col gap-4 rounded-panel border border-border bg-surface p-5"
        >
          {mode2d ? (
            <div className="flex flex-1 overflow-auto [&>*]:m-auto" data-diagram-odontogram>
              <DiagramOdontogram
                dentisi={dentisi}
                status={status}
                temuan={temuanVisual(odo)}
                kondisi={kondisi}
                terpilih={terpilih}
                onPilih={(fdi, permukaan) => setTerpilih({ fdi, permukaan })}
                kontrasTinggi={kontras}
                zoom={zoom}
                label={`Odontogram ${LABEL_DENTISI[dentisi].toLowerCase()}, kunjungan ini`}
              />
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 flex-col" data-odontogram-3d>
              <KartuModelGigi
                pilih={terpilih && !isSulung(terpilih.fdi) ? terpilih.fdi : null}
                onPilih={(fdi) => setTerpilih(fdi === null ? null : { fdi, permukaan: null })}
                tandai={tandai}
                jarak={3.9}
                gambarSudut
                onSorot={setSorot}
                onTidakTersedia={() => setTampilan("2d")}
              />
            </div>
          )}
          {temuanDiLuar && (
            <p className="flex items-center gap-2 text-caption text-warning">
              <TriangleAlert aria-hidden className="size-4" /> Ada temuan di luar jenis gigi geligi ini; tetap tercantum
              di ringkasan.
            </p>
          )}
          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <PemilihGigi
              dentisi={dentisi}
              terpilih={terpilih?.fdi ?? null}
              onPilih={(fdi) => setTerpilih({ fdi, permukaan: null })}
            />
            {mode2d && <LegendaOdontogram kamus={kamusTampil} />}
          </div>
        </section>

        <div className="flex flex-col [&>*]:flex-1">
          {terpilih ? (
            <PanelGigi
              key={terpilih.fdi}
              fdi={terpilih.fdi}
              permukaan={terpilih.permukaan}
              status={status.get(terpilih.fdi) ?? "BELUM_DIPERIKSA"}
              temuan={temuanGigi}
              kamus={kamus}
              readOnly={readOnly}
              sibuk={sibuk}
              onPermukaan={(p) => setTerpilih({ fdi: terpilih.fdi, permukaan: p })}
              onStatus={(s) => void jalankan(() => aksiStatusGigi(pemeriksaanId, terpilih.fdi, s))}
              onTambah={() => setDialogKondisi(true)}
              onHapus={(id) => void jalankan(() => aksiHapusTemuan(pemeriksaanId, id))}
              onUbahCatatan={(t) =>
                setTargetCatatan({ id: t.id, fdi: t.fdi, judul: t.kondisiNama, catatan: t.catatan ?? "" })
              }
            />
          ) : (
            <PanelRingkasGigi
              dentisi={dentisi}
              status={status}
              jumlahTemuan={jumlahTemuan}
              sorot={sorot}
              mode2d={mode2d}
            />
          )}
        </div>
      </div>

      {!mode2d && (
        <div className="grid grid-cols-1 items-stretch gap-5 @min-[960px]:grid-cols-[minmax(0,1fr)_360px]">
          <section
            aria-labelledby="judul-peta-gigi"
            className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 id="judul-peta-gigi" className="text-panel font-semibold">
                Peta gigi (FDI)
              </h3>
              <span className="text-caption text-muted-foreground">Kanan pasien di kiri layar</span>
            </div>
            <PetaGigi
              dentisi={dentisi}
              status={status}
              warna={tandai}
              terpilih={terpilih?.fdi ?? null}
              onPilih={(fdi) => setTerpilih({ fdi, permukaan: null })}
            />
          </section>
          <section
            aria-labelledby="judul-keterangan-warna"
            className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
          >
            <h3 id="judul-keterangan-warna" className="text-panel font-semibold">
              Keterangan warna
            </h3>
            <ul className="flex flex-col gap-3 text-body">
              <li className="flex items-center gap-2.5">
                <span aria-hidden className="size-3.5 rounded-full bg-primary-fill" /> Gigi dipilih
              </li>
              <li className="flex items-center gap-2.5">
                <span aria-hidden className="size-3.5 rounded-full border border-control-border/60 bg-[#f4efe4]" />
                Tanpa temuan
              </li>
              {kamusTampil.map((k) => (
                <li key={k.id} className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden
                    className="size-3.5 shrink-0 rounded-full"
                    style={{ background: WARNA_3D[k.warna] ?? WARNA_3D.netral }}
                  />
                  <span className="min-w-0">{k.nama}</span>
                </li>
              ))}
            </ul>
            {kamusTampil.length === 0 && (
              <p className="text-caption text-muted-foreground">Warna kondisi muncul setelah kamus kondisi diisi.</p>
            )}
          </section>
        </div>
      )}

      <section
        aria-labelledby="judul-ringkasan-odontogram"
        className="overflow-hidden rounded-panel border border-border bg-surface"
      >
        <h3 id="judul-ringkasan-odontogram" className="border-b border-border px-5 py-4 text-panel font-semibold">
          Ringkasan temuan ({odo.temuan.length})
        </h3>
        {odo.temuan.length === 0 ? (
          <p className="px-5 py-4 text-body text-muted-foreground">Belum ada temuan pada kunjungan ini.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Gigi</TableHead>
                <TableHead className="w-40">Permukaan</TableHead>
                <TableHead>Kondisi</TableHead>
                <TableHead>Catatan</TableHead>
                <TableHead className="w-48">Asal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...odo.temuan]
                .sort((a, b) => a.fdi - b.fdi)
                .map((t) => (
                  <TableRow
                    key={t.id}
                    className="cursor-pointer"
                    onClick={() => setTerpilih({ fdi: t.fdi, permukaan: t.permukaan === "UTUH" ? null : t.permukaan })}
                  >
                    <TableCell className="tabular font-medium">{t.fdi}</TableCell>
                    <TableCell>{labelPermukaan(t.fdi, t.permukaan)}</TableCell>
                    <TableCell>
                      <span className="font-medium">{kondisi.get(t.kondisiId)?.singkatan}</span> {t.kondisiNama}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{t.catatan ?? "—"}</TableCell>
                    <TableCell>{t.dariBaseline ? "Kunjungan sebelumnya" : "Kunjungan ini"}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        )}
      </section>

      <DialogKondisiGigi
        open={dialogKondisi}
        onOpenChange={setDialogKondisi}
        dentisi={dentisi}
        awal={terpilih}
        kamus={kamus}
        sibuk={sibuk}
        onSimpan={async (input) => {
          const ok = await jalankan(() => aksiTambahTemuan(pemeriksaanId, input));
          if (ok) {
            setDialogKondisi(false);
            setTerpilih({ fdi: input.fdi, permukaan: input.permukaan === "UTUH" ? null : input.permukaan });
            toast.success(`Kondisi gigi ${input.fdi} disimpan`);
          }
          return ok;
        }}
      />
      <DialogCatatanTemuan
        target={targetCatatan}
        onOpenChange={(o) => !o && setTargetCatatan(null)}
        sibuk={sibuk}
        onSimpan={async (id, catatan) => {
          const ok = await jalankan(() => aksiUbahCatatanTemuan(pemeriksaanId, id, catatan));
          if (ok) setTargetCatatan(null);
          return ok;
        }}
      />
      {dialogBaseline}
    </div>
  );
}

function CatatanRingkas({
  tone,
  judul,
  aksi,
  children,
}: {
  tone: "info" | "warning";
  judul: string;
  aksi?: React.ReactNode;
  children: React.ReactNode;
}) {
  const Ikon = tone === "warning" ? TriangleAlert : Info;
  return (
    <div
      role={tone === "warning" ? "alert" : "status"}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border px-4 py-2.5"
    >
      <Ikon aria-hidden className={cn("size-4 shrink-0", tone === "warning" ? "text-warning" : "text-primary-text")} />
      <p className="min-w-0 flex-1 text-body">
        <span className="font-semibold">{judul}</span>
        <span className="text-muted-foreground"> — {children}</span>
      </p>
      {aksi}
    </div>
  );
}
