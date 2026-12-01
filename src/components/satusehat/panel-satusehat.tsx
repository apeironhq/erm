"use client";

import { PlugZap, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { aksiKirimSatusehat, aksiSimpanSatusehat, aksiTesSatusehat } from "@/app/(app)/pengaturan/satusehat-actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { formatAngka } from "@/lib/format";
import { formatJam, formatTanggal, type ZonaPraktik } from "@/lib/time";

export type DataSatusehat = {
  konfigurasi: {
    organizationId: string;
    lokasiId: string;
    practitionerIhs: string;
    clientId: string;
    adaSecret: boolean;
    diujiAt: string | null;
    hasilUji: string | null;
  } | null;
  jumlah: Record<string, number>;
  bermasalah: {
    pemeriksaanId: string;
    status: string;
    error: string | null;
    nama: string;
    nomorRm: string;
    waktuKunjungan: string;
  }[];
};

const KOSONG = { organizationId: "", lokasiId: "", practitionerIhs: "", clientId: "", clientSecret: "" };

export function PanelSatusehat({ data, zona }: { data: DataSatusehat; zona: ZonaPraktik }) {
  const router = useRouter();
  const k = data.konfigurasi;
  const awal = k
    ? {
        organizationId: k.organizationId,
        lokasiId: k.lokasiId,
        practitionerIhs: k.practitionerIhs,
        clientId: k.clientId,
        clientSecret: "",
      }
    : KOSONG;
  const [form, setForm] = React.useState(awal);
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [sibuk, mulai] = React.useTransition();
  const [menguji, mulaiUji] = React.useTransition();
  const [mengirim, mulaiKirim] = React.useTransition();
  const [hasilUji, setHasilUji] = React.useState<{ ok: boolean; pesan: string } | null>(null);
  const kotor = JSON.stringify(form) !== JSON.stringify(awal);
  const waktu = (iso: string) => `${formatTanggal(new Date(iso), zona, "pendek")} ${formatJam(new Date(iso), zona)}`;
  const ubah = (kunci: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [kunci]: e.target.value }));

  const kolom = (kunci: keyof typeof form, label: string, hint?: string, sandi?: boolean) => (
    <Field id={`ss-${kunci}`} label={label} hint={hint} error={err[kunci]} required={!sandi || !k?.adaSecret}>
      {(a) => (
        <Input
          {...a}
          type={sandi ? "password" : "text"}
          autoComplete="off"
          spellCheck={false}
          value={form[kunci]}
          onChange={ubah(kunci)}
          placeholder={sandi && k?.adaSecret ? "Tersimpan — isi hanya untuk mengganti" : undefined}
        />
      )}
    </Field>
  );

  return (
    <div
      className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
      data-panel-satusehat={k ? "terkonfigurasi" : "belum"}
    >
      <Alert tone="info" title="Lingkungan sandbox" className="xl:col-span-2">
        Integrasi ini masih memakai sandbox SATUSEHAT untuk pengujian. Akses produksi baru dibuka setelah registrasi
        praktik dan verifikasi bersama pihak berwenang. Pencatatan lokal tetap berjalan walau internet atau layanan
        SATUSEHAT tidak tersedia.
      </Alert>

      <form
        className="sub-kartu h-full"
        onSubmit={(e) => {
          e.preventDefault();
          mulai(async () => {
            const r = await aksiSimpanSatusehat(form);
            setErr(r.fieldErrors ?? {});
            if (r.ok) {
              toast.success("Konfigurasi SATUSEHAT disimpan.");
              setForm((f) => ({ ...f, clientSecret: "" }));
              setHasilUji(null);
              router.refresh();
            } else toast.error(r.error ?? "Konfigurasi belum tersimpan.");
          });
        }}
      >
        <h3 className="text-panel font-semibold">Kredensial sandbox</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {kolom("organizationId", "Organization ID")}
          {kolom("lokasiId", "Location ID", "ID lokasi ruang praktik")}
          {kolom("practitionerIhs", "IHS number dokter")}
          {kolom("clientId", "Client ID")}
          {kolom("clientSecret", "Client secret", "Disimpan terenkripsi di komputer ini", true)}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={sibuk || !kotor}>
            {sibuk ? "Menyimpan…" : "Simpan konfigurasi"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!k || kotor || menguji}
            onClick={() =>
              mulaiUji(async () => {
                const r = await aksiTesSatusehat();
                setHasilUji({ ok: !!r.ok, pesan: r.ok ? (r.pesan ?? "") : (r.error ?? "Tes koneksi gagal.") });
                router.refresh();
              })
            }
          >
            <PlugZap aria-hidden className="size-4" />
            {menguji ? "Menguji…" : "Tes koneksi"}
          </Button>
        </div>
        {hasilUji ? (
          <Alert tone={hasilUji.ok ? "success" : "danger"} title={hasilUji.ok ? "Koneksi berhasil" : "Koneksi gagal"}>
            <span data-hasil-uji-satusehat={hasilUji.ok ? "ok" : "gagal"}>{hasilUji.pesan}</span>
          </Alert>
        ) : (
          k?.diujiAt && (
            <p className="text-body text-muted-foreground">
              Tes terakhir {waktu(k.diujiAt)}: {k.hasilUji}
            </p>
          )
        )}
      </form>

      <div className="sub-kartu h-full">
        <h3 className="text-panel font-semibold">Antrean pengiriman</h3>
        <p className="text-body" data-antrean-satusehat>
          {formatAngka(data.jumlah.MENUNGGU ?? 0)} menunggu · {formatAngka(data.jumlah.TERKIRIM ?? 0)} terkirim ·{" "}
          {formatAngka(data.jumlah.GAGAL ?? 0)} gagal · {formatAngka(data.jumlah.PERLU_TINJAUAN ?? 0)} perlu tinjauan
        </p>
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!k || mengirim}
            onClick={() =>
              mulaiKirim(async () => {
                const r = await aksiKirimSatusehat();
                if (r.ok) toast.success("Antrean SATUSEHAT diproses.");
                else toast.error(r.error ?? "Antrean belum dapat diproses.");
                router.refresh();
              })
            }
          >
            <Send aria-hidden className="size-4" />
            {mengirim ? "Mengirim…" : "Kirim sekarang"}
          </Button>
        </div>
        {data.bermasalah.length > 0 && (
          <ul className="flex flex-col divide-y divide-border rounded-panel border border-border">
            {data.bermasalah.map((b) => (
              <li key={b.pemeriksaanId} className="flex flex-col gap-1 px-4 py-3 text-body">
                <Link href={`/riwayat/${b.pemeriksaanId}`} className="font-medium hover:underline">
                  {b.nama} <span className="font-mono text-muted-foreground">{b.nomorRm}</span>
                </Link>
                <span className="text-muted-foreground">
                  {waktu(b.waktuKunjungan)} · {b.status === "GAGAL" ? "Gagal" : "Perlu tinjauan"}
                  {b.error ? ` · ${b.error}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
