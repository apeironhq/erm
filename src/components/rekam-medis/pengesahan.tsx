"use client";

import { CircleAlert, CircleCheck, History } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  aksiBatalkan,
  aksiBuangKoreksi,
  aksiBuatKoreksi,
  aksiFinalisasi,
  aksiSahkanKoreksi,
  aksiTinjauPengesahan,
} from "@/app/(app)/rekam-medis/pengesahan-actions";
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
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/feedback";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { ItemKelengkapan } from "@/lib/kelengkapan";
import { formatJam, formatTanggal, type ZonaPraktik } from "@/lib/time";
import type { PerubahanBagian } from "@/server/pemeriksaan/pengesahan";
import type { DataWorkspace, VersiInfo } from "./tipe";

const LABEL_STATUS_VERSI: Record<VersiInfo["status"], string> = {
  DRAF: "draf",
  DISAHKAN: "berlaku",
  DIGANTIKAN: "digantikan",
  DIBUANG: "dibuang",
};

function waktu(iso: string, zona: ZonaPraktik) {
  const d = new Date(iso);
  return `${formatTanggal(d, zona, "panjang")} ${formatJam(d, zona)}`;
}

export function BannerVersi({ data, onBuatKoreksi }: { data: DataWorkspace; onBuatKoreksi: () => void }) {
  const v = data.versi;
  const riwayat = data.daftarVersi
    .map((x) => `versi ${x.nomor} (${x.jenis === "KOREKSI" ? "koreksi, " : ""}${LABEL_STATUS_VERSI[x.status]})`)
    .join(" · ");
  if (data.batal) {
    return (
      <Alert tone="danger" title="Pemeriksaan dibatalkan" className="mb-4">
        {data.batal.at ? `${waktu(data.batal.at, data.zona)}. ` : ""}Alasan: {data.batal.alasan}. Isi tetap tersimpan
        dan hanya dapat dibaca.
      </Alert>
    );
  }
  if (v.status === "DRAF" && v.jenis === "KOREKSI") {
    const asal = data.daftarVersi.find((x) => x.status === "DISAHKAN");
    return (
      <Alert tone="warning" title={`Koreksi versi ${v.nomor} belum disahkan`} className="mb-4">
        Alasan: {v.koreksiAlasan}. Versi yang berlaku tetap versi {asal?.nomor ?? v.nomor - 1} sampai koreksi ini
        disahkan.
        <span className="mt-1 block text-caption">Riwayat: {riwayat}</span>
      </Alert>
    );
  }
  if (v.status === "DISAHKAN") {
    return (
      <Alert
        tone="success"
        title={`Disahkan ${v.disahkanAt ? waktu(v.disahkanAt, data.zona) : ""}`}
        className="mb-4"
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href={`/riwayat/${data.id}`}>
                <History /> Riwayat versi
              </Link>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onBuatKoreksi}>
              Buat koreksi
            </Button>
          </div>
        }
      >
        Catatan final hanya dapat dibaca. Perubahan isi dilakukan melalui koreksi yang tercatat. Dokumen versi yang
        berlaku tersedia di menu Dokumen.
        {data.daftarVersi.length > 1 && <span className="mt-1 block text-caption">Riwayat: {riwayat}</span>}
      </Alert>
    );
  }
  return null;
}

export function DialogPengesahan({
  open,
  onOpenChange,
  data,
  mode,
  flush,
  revisiKini,
  onBukaTab,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  data: DataWorkspace;
  mode: "finalisasi" | "koreksi";
  flush: () => Promise<boolean>;
  revisiKini: () => number;
  onBukaTab: (tab: string) => void;
}) {
  const router = useRouter();
  const [muat, setMuat] = React.useState(false);
  const [items, setItems] = React.useState<ItemKelengkapan[] | null>(null);
  const [perubahan, setPerubahan] = React.useState<PerubahanBagian[] | null>(null);
  const [galat, setGalat] = React.useState<string | null>(null);
  const [sibuk, mulai] = React.useTransition();
  const siap = !!items && items.every((i) => i.ok);
  const koreksi = mode === "koreksi";

  React.useEffect(() => {
    if (!open) return;
    let batal = false;
    void (async () => {
      setMuat(true);
      setGalat(null);
      setItems(null);
      const tersimpan = await flush();
      if (batal) return;
      if (!tersimpan) {
        setMuat(false);
        setGalat("Draf belum tersimpan. Perbaiki isian yang ditandai lalu coba lagi.");
        return;
      }
      const r = await aksiTinjauPengesahan(data.id);
      if (batal) return;
      setMuat(false);
      if (r.ok) {
        setItems(r.kelengkapan ?? []);
        setPerubahan(r.perubahan ?? null);
      } else setGalat(r.error ?? "Kelengkapan tidak dapat diperiksa");
    })();
    return () => {
      batal = true;
    };
  }, [open, flush, data.id]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{koreksi ? `Sahkan koreksi versi ${data.versi.nomor}` : "Finalisasi pemeriksaan"}</DialogTitle>
          <DialogDescription>
            {koreksi
              ? "Setelah disahkan, versi ini menjadi versi yang berlaku. Versi sebelumnya tetap tersimpan sebagai riwayat."
              : "Catatan final akan dikunci. Perubahan berikutnya hanya dapat dilakukan melalui koreksi yang tercatat."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-body">
            <dt className="text-muted-foreground">Pasien</dt>
            <dd className="font-medium">{data.pasien.nama}</dd>
            <dt className="text-muted-foreground">Nomor RM</dt>
            <dd className="font-mono">{data.pasien.nomorRm}</dd>
            <dt className="text-muted-foreground">Kunjungan</dt>
            <dd>
              Ke-{data.nomorKunjungan} · {waktu(data.isi.waktuKunjungan, data.zona)}
            </dd>
            <dt className="text-muted-foreground">Dokter</dt>
            <dd>{data.dokter.nama}</dd>
            {koreksi && (
              <>
                <dt className="text-muted-foreground">Alasan koreksi</dt>
                <dd>{data.versi.koreksiAlasan}</dd>
              </>
            )}
          </dl>

          {muat && (
            <div className="flex flex-col gap-2" aria-busy>
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-3/5" />
            </div>
          )}
          {galat && <Alert tone="danger" title={galat} />}

          {items && (
            <section aria-labelledby="judul-kelengkapan">
              <h3 id="judul-kelengkapan" className="mb-2 text-body font-semibold">
                Kelengkapan
              </h3>
              <ul className="flex flex-col gap-1.5" data-kelengkapan>
                {items.map((i) => (
                  <li key={i.kode} data-ok={i.ok} className="flex items-start gap-2 text-body">
                    {i.ok ? (
                      <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="Terpenuhi" />
                    ) : (
                      <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-label="Belum terpenuhi" />
                    )}
                    <span className="flex-1">
                      {i.label}
                      {i.detail && <span className="block text-caption text-muted-foreground">{i.detail}</span>}
                    </span>
                    {!i.ok && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          onOpenChange(false);
                          onBukaTab(i.tab);
                        }}
                      >
                        Buka
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-caption text-muted-foreground">
                Kriteria kelengkapan merupakan usulan dan menunggu validasi dokter.
              </p>
            </section>
          )}

          {koreksi && items && (
            <section aria-labelledby="judul-perubahan">
              <h3 id="judul-perubahan" className="mb-2 text-body font-semibold">
                Perubahan dibanding versi yang berlaku
              </h3>
              {perubahan && perubahan.length ? (
                <ul className="flex flex-col gap-2 text-body" data-perubahan>
                  {perubahan.map((p) => (
                    <li key={p.bagian} className="rounded-field bg-surface-subtle p-3">
                      <p className="font-medium">{p.bagian}</p>
                      <p className="text-caption text-muted-foreground">Sebelum: {p.sebelum}</p>
                      <p className="text-caption">Sesudah: {p.sesudah}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body text-muted-foreground">Belum ada perubahan isi dibanding versi yang berlaku.</p>
              )}
            </section>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Kembali ke draf
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="primary"
            disabled={!siap}
            loading={sibuk}
            onClick={() =>
              mulai(async () => {
                const r = koreksi
                  ? await aksiSahkanKoreksi(data.id, revisiKini())
                  : await aksiFinalisasi(data.id, revisiKini());
                if (r.ok) {
                  toast.success(koreksi ? "Koreksi disahkan" : "Pemeriksaan difinalisasi");
                  onOpenChange(false);
                  router.refresh();
                } else setGalat(r.error ?? "Pengesahan gagal");
              })
            }
          >
            {koreksi ? "Sahkan koreksi" : "Finalisasi"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DialogAlasan({
  open,
  onOpenChange,
  jenis,
  pemeriksaanId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  jenis: "koreksi" | "batal";
  pemeriksaanId: string;
}) {
  const router = useRouter();
  const [alasan, setAlasan] = React.useState("");
  const [galat, setGalat] = React.useState<string | null>(null);
  const [sibuk, mulai] = React.useTransition();
  const koreksi = jenis === "koreksi";
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setAlasan("");
          setGalat(null);
        }
      }}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{koreksi ? "Buat koreksi" : "Batalkan pemeriksaan"}</DialogTitle>
          <DialogDescription>
            {koreksi
              ? "Versi baru dibuat dari versi yang berlaku. Versi yang berlaku tidak berubah sampai koreksi disahkan."
              : "Pemeriksaan akan berstatus batal. Isi yang sudah dicatat tetap tersimpan dan tidak dapat disunting."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field
            id={`alasan-${jenis}`}
            label={koreksi ? "Alasan koreksi" : "Alasan pembatalan"}
            error={galat ?? undefined}
          >
            {(a) => (
              <Textarea {...a} rows={3} maxLength={500} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
            )}
          </Field>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Batal
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant={koreksi ? "primary" : "destructive"}
            loading={sibuk}
            disabled={!alasan.trim()}
            onClick={() =>
              mulai(async () => {
                const r = koreksi
                  ? await aksiBuatKoreksi(pemeriksaanId, alasan)
                  : await aksiBatalkan(pemeriksaanId, alasan);
                if (r.ok) {
                  toast.success(koreksi ? "Koreksi dibuat" : "Pemeriksaan dibatalkan");
                  onOpenChange(false);
                  router.refresh();
                } else setGalat(r.fieldErrors?.alasan ?? r.error ?? "Gagal");
              })
            }
          >
            {koreksi ? "Buat koreksi" : "Batalkan pemeriksaan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DialogBuangKoreksi({
  open,
  onOpenChange,
  pemeriksaanId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pemeriksaanId: string;
}) {
  const router = useRouter();
  const [sibuk, mulai] = React.useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Buang koreksi?</DialogTitle>
          <DialogDescription>
            Koreksi ini tidak akan disahkan. Isinya tetap tersimpan sebagai riwayat dan versi yang berlaku tidak
            berubah.
          </DialogDescription>
        </DialogHeader>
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
                const r = await aksiBuangKoreksi(pemeriksaanId);
                if (r.ok) {
                  toast.success("Koreksi dibuang");
                  onOpenChange(false);
                  router.refresh();
                } else toast.error(r.error ?? "Koreksi gagal dibuang");
              })
            }
          >
            Buang koreksi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
