"use client";

import { Contrast, History, Minus, Plus, Smile } from "lucide-react";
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
import { PanelGigi } from "@/components/odontogram/panel-gigi";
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
  labelPermukaan,
  LABEL_DENTISI,
  type Dentisi,
  type KodePermukaan,
  type StatusGigi,
} from "@/lib/odontogram";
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
  const [lalu, setLalu] = React.useState<string | undefined>(riwayat[0]?.versiId);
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

  const dataLalu = riwayat.find((r) => r.versiId === lalu);
  const bagianLalu = riwayat.length > 0 && (
    <section
      aria-labelledby="judul-odontogram-lalu"
      className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h3 id="judul-odontogram-lalu" className="text-panel font-semibold">
          Odontogram kunjungan sebelumnya
        </h3>
        <div className="w-72">
          <Select
            aria-label="Pilih kunjungan sebelumnya"
            value={lalu}
            onValueChange={setLalu}
            options={riwayat.map((r) => ({
              value: r.versiId,
              label: `${formatTanggal(new Date(r.waktuKunjungan), zona, "panjang")} · ${r.data.temuan.length} temuan`,
            }))}
          />
        </div>
        <Badge tone="neutral" className="ml-auto">
          Hanya baca
        </Badge>
      </div>
      {dataLalu?.data.dentisi && (
        <div className="overflow-auto" data-odontogram-lalu>
          <DiagramOdontogram
            dentisi={dataLalu.data.dentisi}
            status={petaStatus(dataLalu.data)}
            temuan={temuanVisual(dataLalu.data)}
            kondisi={kondisi}
            terpilih={null}
            kontrasTinggi={kontras}
            zoom={0.8}
            label={`Odontogram kunjungan ${formatTanggal(new Date(dataLalu.waktuKunjungan), zona, "panjang")}, hanya baca`}
          />
        </div>
      )}
    </section>
  );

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
        {bagianLalu}
        {dialogBaseline}
      </div>
    );
  }

  const dentisi = odo.dentisi;
  const status = petaStatus(odo);
  const temuanGigi = terpilih ? odo.temuan.filter((t) => t.fdi === terpilih.fdi) : [];
  const temuanDiLuar = odo.temuan.some((t) => !gigiValid(t.fdi, dentisi));

  return (
    <div className="@container flex flex-col gap-5">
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
      {odo.baselineDariVersiId && (
        <Alert tone="info" title="Titik awal dari kunjungan sebelumnya">
          {sumberBaseline
            ? `Disalin dari kunjungan ${formatTanggal(new Date(sumberBaseline.waktuKunjungan), zona, "panjang")}. `
            : ""}
          Temuan bertanda “dari kunjungan sebelumnya” perlu diperiksa ulang. Gigi bergaris putus-putus belum diperiksa
          pada kunjungan ini.
        </Alert>
      )}
      {!kamus.some((k) => k.aktif) && !readOnly && (
        <Alert tone="warning" title="Kamus kondisi gigi belum tersedia">
          Status gigi tetap dapat dicatat. Temuan dapat ditambahkan setelah kamus kondisi diisi di Master data.
        </Alert>
      )}

      <div className="grid grid-cols-1 items-start gap-5 @min-[960px]:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4 rounded-panel border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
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
            <div className="ml-auto flex items-center gap-1">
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
          </div>
          <div className="overflow-auto" data-diagram-odontogram>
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
          {temuanDiLuar && (
            <Alert tone="warning" title="Ada temuan di luar jenis gigi geligi ini">
              Temuan tersebut tetap tersimpan dan tercantum di ringkasan di bawah.
            </Alert>
          )}
          <LegendaOdontogram kamus={kamus.filter((k) => k.aktif || odo.temuan.some((t) => t.kondisiId === k.id))} />
        </div>

        <div className="flex flex-col gap-4 @min-[960px]:sticky @min-[960px]:top-4">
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
              onTambah={(input) => jalankan(() => aksiTambahTemuan(pemeriksaanId, { fdi: terpilih.fdi, ...input }))}
              onHapus={(id) => void jalankan(() => aksiHapusTemuan(pemeriksaanId, id))}
              onUbahCatatan={(id, c) => jalankan(() => aksiUbahCatatanTemuan(pemeriksaanId, id, c))}
            />
          ) : (
            <div className="rounded-panel border border-dashed border-border p-5 text-body text-muted-foreground">
              Pilih gigi pada diagram, atau fokus ke diagram lalu gunakan tombol panah, untuk mencatat status dan
              temuan.
            </div>
          )}
        </div>
      </div>

      <section aria-labelledby="judul-ringkasan-odontogram" className="rounded-panel border border-border bg-surface">
        <h3 id="judul-ringkasan-odontogram" className="border-b border-border px-4 py-3 text-panel font-semibold">
          Ringkasan temuan ({odo.temuan.length})
        </h3>
        {odo.temuan.length === 0 ? (
          <p className="px-4 py-4 text-body text-muted-foreground">Belum ada temuan pada kunjungan ini.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-20">Gigi</TableHead>
                <TableHead>Permukaan</TableHead>
                <TableHead>Kondisi</TableHead>
                <TableHead>Catatan</TableHead>
                <TableHead>Asal</TableHead>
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

      {bagianLalu}
      {dialogBaseline}
    </div>
  );
}
