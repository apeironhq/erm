"use client";

import { Check, KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { aksiKeputusanPasien, aksiKembaliKeDokter } from "@/app/(layar)/layar-pasien/actions";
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
import { keputusanDiizinkan, LABEL_KEPUTUSAN, LABEL_PEMBERI, type KeputusanConsent } from "@/lib/consent";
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
  const [hasil, setHasil] = React.useState<KeputusanConsent | null>(consent.keputusan);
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
          <h1 className="text-display font-semibold tracking-[-0.02em]">
            {penarikan ? "Penarikan persetujuan tindakan" : "Persetujuan tindakan kedokteran gigi"}
          </h1>
          <dl className="mt-2 grid gap-x-8 gap-y-1 text-[18px] leading-[28px] sm:grid-cols-[auto_auto] sm:justify-start">
            <div className="flex gap-2">
              <dt className="text-muted-foreground">Pasien</dt>
              <dd className="font-medium">{namaPasien}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-muted-foreground">Dijelaskan oleh</dt>
              <dd className="font-medium">{namaDokter}</dd>
            </div>
          </dl>
        </header>

        <div className="rounded-panel border border-border bg-surface p-6 sm:p-8">
          <IsiPenjelasan isi={consent.isi} besar />
        </div>

        {selesai ? (
          <div
            role="status"
            className="flex items-start gap-4 rounded-panel border border-border bg-surface p-6 sm:p-8"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success-bg text-success">
              <Check aria-hidden className="size-5" strokeWidth={2} />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-section font-semibold">Keputusan telah dicatat</p>
              <p className="text-[18px] leading-[28px]">
                {hasil ? <span className="font-medium">{LABEL_KEPUTUSAN[hasil]}</span> : null}
                {hasil ? " · " : ""}
                {formatTanggal(new Date(selesai), zona, "panjang")} pukul {formatJam(new Date(selesai), zona)}
              </p>
              <p className="mt-2 text-body text-muted-foreground">Kembalikan perangkat ini kepada dokter</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6 rounded-panel border border-border bg-surface p-6 sm:p-8">
            <div className="flex flex-col gap-1">
              <h2 className="text-section font-semibold">Keputusan</h2>
              <p className="text-[18px] leading-[28px]">
                <span className="text-muted-foreground">Pemberi keputusan </span>
                <span className="font-medium">{consent.isi.pemberiNama}</span>
                {consent.isi.pemberiHubungan && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {LABEL_PEMBERI[consent.isi.pemberiHubungan]}
                    {consent.isi.pemberiHubungan === "WALI" && consent.isi.waliKeterangan
                      ? `, ${consent.isi.waliKeterangan}`
                      : ""}
                  </span>
                )}
              </p>
            </div>
            <RadioCards
              label="Keputusan Anda"
              value={pilihan}
              onValueChange={setPilihan}
              options={opsi.map((k) => ({ value: k, label: PERNYATAAN[k] }))}
            />
            {perluTtd && (
              <div className="flex flex-col gap-3 border-t border-border pt-6">
                <div className="flex flex-col gap-0.5">
                  <h2 className="text-panel font-semibold">Tanda tangan</h2>
                  <p className="text-body text-muted-foreground">
                    Ditandatangani oleh {consent.isi.pemberiNama ?? "pemberi keputusan"}
                  </p>
                </div>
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

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-caption text-muted-foreground">Format persetujuan masih menunggu validasi SOP praktik</p>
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
                    setHasil(pilihan as KeputusanConsent);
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
