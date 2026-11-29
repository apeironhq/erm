"use client";

import { CircleCheck, KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { aksiKeputusanPasien, aksiKembaliKeDokter } from "@/app/(layar)/layar-pasien/actions";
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
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-group";
import { keputusanDiizinkan, LABEL_PEMBERI, type KeputusanConsent } from "@/lib/consent";
import { formatJam, formatTanggal, type ZonaPraktik } from "@/lib/time";
import type { DataConsent } from "@/server/consent/service";
import { IsiPenjelasan } from "./isi-consent";
import { SignaturePad, type HasilTandaTangan } from "./signature-pad";

const PERNYATAAN: Record<KeputusanConsent, string> = {
  SETUJU: "Saya setuju dengan tindakan di atas",
  MENOLAK: "Saya menolak tindakan di atas",
  DITARIK: "Saya menarik persetujuan yang pernah saya berikan",
  TIDAK_DIPERLUKAN: "",
};

type Props = {
  consent: DataConsent;
  namaPasien: string;
  namaDokter: string;
  namaPraktik: string;
  zona: ZonaPraktik;
};

export function LayarPasien({ consent, namaPasien, namaDokter, namaPraktik, zona }: Props) {
  const router = useRouter();
  const penarikan = !!consent.consentSebelumnyaId;
  const perluTtd = consent.isi.metodeBukti === "TANDA_TANGAN_LAYAR";
  const [pilihan, setPilihan] = React.useState("");
  const [ttd, setTtd] = React.useState<HasilTandaTangan | null>(null);
  const [konfirmasi, setKonfirmasi] = React.useState(false);
  const [selesai, setSelesai] = React.useState<string | null>(consent.diputuskanAt);
  const [galat, setGalat] = React.useState<string | null>(null);
  const [kembali, setKembali] = React.useState(false);
  const [sandi, setSandi] = React.useState("");
  const [galatSandi, setGalatSandi] = React.useState<string | null>(null);
  const [sibuk, mulai] = React.useTransition();
  const opsi = keputusanDiizinkan(penarikan, "LAYAR_PASIEN");
  const siap = !!pilihan && (!perluTtd || !!ttd);

  return (
    <div className="h-dvh overflow-y-auto bg-background" data-layar-pasien>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-10">
        <header className="flex flex-col gap-2">
          <p className="text-body text-muted-foreground">{namaPraktik}</p>
          <h1 className="text-display font-semibold">
            {penarikan ? "Penarikan persetujuan tindakan" : "Persetujuan tindakan kedokteran gigi"}
          </h1>
          <p className="text-[18px] leading-[28px]">
            Pasien: <span className="font-medium">{namaPasien}</span> · Dijelaskan oleh: {namaDokter}
          </p>
          <div>
            <Badge tone="warning">Format menunggu validasi SOP praktik</Badge>
          </div>
        </header>

        <div className="rounded-panel border border-border bg-surface p-6">
          <IsiPenjelasan isi={consent.isi} besar />
        </div>

        {selesai ? (
          <div
            role="status"
            className="flex flex-col items-center gap-3 rounded-panel bg-success-bg p-8 text-center text-success"
          >
            <CircleCheck className="size-10" aria-hidden />
            <p className="text-section font-semibold">Keputusan telah dicatat</p>
            <p className="text-[18px] leading-[28px] text-foreground">
              {formatTanggal(new Date(selesai), zona, "panjang")} pukul {formatJam(new Date(selesai), zona)}. Silakan
              kembalikan perangkat kepada dokter.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6 rounded-panel border border-border bg-surface p-6">
            <p className="text-[18px] leading-[28px]">
              Pemberi keputusan: <span className="font-medium">{consent.isi.pemberiNama}</span> (
              {consent.isi.pemberiHubungan ? LABEL_PEMBERI[consent.isi.pemberiHubungan] : ""}
              {consent.isi.pemberiHubungan === "WALI" && consent.isi.waliKeterangan
                ? `, ${consent.isi.waliKeterangan}`
                : ""}
              )
            </p>
            <RadioCards
              label="Keputusan Anda"
              value={pilihan}
              onValueChange={setPilihan}
              options={opsi.map((k) => ({ value: k, label: PERNYATAAN[k] }))}
            />
            {perluTtd && (
              <div className="flex flex-col gap-2">
                <p className="text-[18px] leading-[28px] font-medium">Tanda tangan</p>
                <SignaturePad onChange={setTtd} label="Area tanda tangan pemberi keputusan" />
              </div>
            )}
            {galat && (
              <p role="alert" className="text-body text-danger">
                {galat}
              </p>
            )}
            <div>
              <Button type="button" variant="primary" size="lg" disabled={!siap} onClick={() => setKonfirmasi(true)}>
                Konfirmasi keputusan
              </Button>
            </div>
          </div>
        )}

        <footer className="flex justify-end border-t border-border pt-4">
          <Button type="button" variant="ghost" size="sm" onClick={() => setKembali(true)}>
            <KeyRound /> Kembalikan ke dokter
          </Button>
        </footer>
      </main>

      <Dialog open={konfirmasi} onOpenChange={setKonfirmasi}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Periksa kembali keputusan Anda</DialogTitle>
            <DialogDescription>Setelah dikonfirmasi, keputusan ini tidak dapat diubah.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-[18px] leading-[28px] font-medium">
              {pilihan ? PERNYATAAN[pilihan as KeputusanConsent] : ""}
            </p>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" autoFocus>
                Kembali
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="primary"
              loading={sibuk}
              onClick={() =>
                mulai(async () => {
                  const r = await aksiKeputusanPasien(
                    consent.id,
                    consent.revisi,
                    { keputusan: pilihan },
                    perluTtd ? ttd : null,
                  );
                  setKonfirmasi(false);
                  if (r.ok) {
                    setSelesai(r.diputuskanAt ?? new Date().toISOString());
                    setGalat(null);
                  } else setGalat(r.error ?? "Keputusan gagal dicatat. Mohon panggil dokter.");
                })
              }
            >
              Ya, konfirmasi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={kembali}
        onOpenChange={(o) => {
          setKembali(o);
          if (!o) {
            setSandi("");
            setGalatSandi(null);
          }
        }}
      >
        <DialogContent size="sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mulai(async () => {
                const r = await aksiKembaliKeDokter(consent.id, sandi);
                if (r.ok) {
                  router.replace(`/rekam-medis/${r.pemeriksaanId ?? consent.pemeriksaanId}?tab=consent`);
                } else {
                  setSandi("");
                  setGalatSandi(r.fieldErrors?.password ?? r.error ?? "Kata sandi tidak sesuai");
                }
              });
            }}
          >
            <DialogHeader>
              <DialogTitle>Kembalikan ke dokter</DialogTitle>
              <DialogDescription>Masukkan kata sandi dokter untuk keluar dari layar pasien.</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Field id="sandi-dokter" label="Kata sandi dokter" error={galatSandi ?? undefined}>
                {(a) => (
                  <Input
                    {...a}
                    type="password"
                    autoComplete="off"
                    autoFocus
                    value={sandi}
                    onChange={(e) => setSandi(e.target.value)}
                  />
                )}
              </Field>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Batal
                </Button>
              </DialogClose>
              <Button type="submit" variant="primary" loading={sibuk} disabled={!sandi}>
                Keluar dari layar pasien
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
