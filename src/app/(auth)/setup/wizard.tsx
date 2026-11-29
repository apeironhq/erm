"use client";

import { ArrowLeft, ArrowRight, ImagePlus, X } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { useActionState } from "react";
import type { ZodType } from "zod";
import { AuthPanel } from "@/components/auth/auth-panel";
import { KodePemulihanTampil } from "@/components/auth/kode-pemulihan";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/cn";
import { buatKodePemulihan, tampilkanKodePemulihan } from "@/lib/recovery-code";
import {
  akunSchema,
  backupSchema,
  contohNomorRm,
  formatRmSchema,
  PASSWORD_MIN,
  praktikSchema,
  profilDokterSchema,
} from "@/lib/schemas/auth";
import { ZONA_PRAKTIK, type ZonaPraktik } from "@/lib/time";
import { kesalahanField } from "@/lib/validation";
import { aksiSetup } from "../actions";

type State = {
  profil: { namaDokter: string; str: string; sip: string };
  praktik: { namaPraktik: string; alamatPraktik: string; teleponPraktik: string; zonaWaktu: ZonaPraktik };
  formatRm: { prefix: string; panjangAngka: string; nomorAwal: string };
  akun: { username: string; password: string; konfirmasi: string };
  backup: { password: string; konfirmasi: string };
  kodePemulihan: string;
};

const AWAL: State = {
  profil: { namaDokter: "", str: "", sip: "" },
  praktik: { namaPraktik: "", alamatPraktik: "", teleponPraktik: "", zonaWaktu: "Asia/Jakarta" },
  formatRm: { prefix: "RM-", panjangAngka: "6", nomorAwal: "1" },
  akun: { username: "", password: "", konfirmasi: "" },
  backup: { password: "", konfirmasi: "" },
  kodePemulihan: "",
};

const LANGKAH = [
  "Profil dokter",
  "Identitas praktik",
  "Format nomor RM",
  "Akun lokal",
  "Kata sandi backup",
  "Kode pemulihan",
  "Tinjau",
] as const;
const KUNCI = ["profil", "praktik", "formatRm", "akun", "backup", "kodePemulihan"] as const;

const ZONA_OPSI = (Object.keys(ZONA_PRAKTIK) as ZonaPraktik[]).map((z) => ({
  value: z,
  label: `${ZONA_PRAKTIK[z]} — ${z.replace("Asia/", "")}`,
}));

const PANJANG_OPSI = [4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `${n} digit` }));

type Errors = Record<string, string>;

function validasi<T>(schema: ZodType<T>, value: unknown, prefix: string): Errors {
  const r = schema.safeParse(value);
  if (r.success) return {};
  return Object.fromEntries(Object.entries(kesalahanField(r.error)).map(([k, v]) => [`${prefix}.${k}`, v]));
}

export function WizardSetup() {
  const [step, setStep] = React.useState(0);
  const [data, setData] = React.useState<State>(AWAL);
  const [errors, setErrors] = React.useState<Errors>({});
  const [logo, setLogo] = React.useState<File | null>(null);
  const [logoUrl, setLogoUrl] = React.useState<string | null>(null);
  const [kodeDisimpan, setKodeDisimpan] = React.useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await aksiSetup(prev, fd);
    const keys = Object.keys(r.fieldErrors ?? {});
    const idx = keys.includes("logo") ? 1 : KUNCI.findIndex((k) => keys.some((x) => x === k || x.startsWith(`${k}.`)));
    if (idx >= 0) setStep(idx);
    return r;
  }, {});
  const headingRef = React.useRef<HTMLDivElement>(null);

  const serverErrors = state.fieldErrors ?? {};
  const err = (k: string) => errors[k] ?? serverErrors[k];

  React.useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  React.useEffect(
    () => () => {
      if (logoUrl) URL.revokeObjectURL(logoUrl);
    },
    [logoUrl],
  );

  const set = <K extends keyof State>(key: K, patch: Partial<State[K]> | State[K]) =>
    setData((d) => ({ ...d, [key]: typeof patch === "object" ? { ...(d[key] as object), ...patch } : patch }));

  const cekLangkah = (i: number): Errors => {
    if (i === 0) return validasi(profilDokterSchema, data.profil, "profil");
    if (i === 1) return validasi(praktikSchema, data.praktik, "praktik");
    if (i === 2) {
      const e = validasi(formatRmSchema, data.formatRm, "formatRm");
      if (!e["formatRm.nomorAwal"] && Number(data.formatRm.nomorAwal) >= 10 ** Number(data.formatRm.panjangAngka)) {
        e["formatRm.nomorAwal"] = "Nomor awal melebihi panjang angka";
      }
      return e;
    }
    if (i === 3) return validasi(akunSchema, data.akun, "akun");
    if (i === 4) {
      const e = validasi(backupSchema, data.backup, "backup");
      if (!e["backup.password"] && data.backup.password === data.akun.password) {
        e["backup.password"] = "Kata sandi backup harus berbeda dari kata sandi login";
      }
      return e;
    }
    if (i === 5 && !kodeDisimpan) return { kodePemulihan: "Konfirmasi bahwa kode sudah disimpan" };
    return {};
  };

  const lanjut = () => {
    const e = cekLangkah(step);
    setErrors(e);
    if (Object.keys(e).length) return;
    if (step === 4 && !data.kodePemulihan) set("kodePemulihan", buatKodePemulihan());
    setStep((s) => Math.min(s + 1, LANGKAH.length - 1));
  };

  const kirim = () => {
    const fd = new FormData();
    const { formatRm, ...rest } = data;
    fd.set(
      "data",
      JSON.stringify({
        ...rest,
        formatRm: {
          prefix: formatRm.prefix,
          panjangAngka: Number(formatRm.panjangAngka),
          nomorAwal: Number(formatRm.nomorAwal),
        },
      }),
    );
    if (logo) fd.set("logo", logo);
    React.startTransition(() => action(fd));
  };

  const contoh = contohNomorRm(
    data.formatRm.prefix,
    Number(data.formatRm.panjangAngka) || 6,
    Number(data.formatRm.nomorAwal) || 1,
  );

  return (
    <AuthPanel
      width="md"
      title={LANGKAH[step]}
      description={
        <span className="tabular">
          Langkah {step + 1} dari {LANGKAH.length}
        </span>
      }
      footer={
        <div className="flex flex-col items-center gap-1">
          {step === 0 && (
            <Link href="/setup/pulihkan" className="font-medium text-primary-text hover:underline">
              Sudah punya backup? Pulihkan data dari backup
            </Link>
          )}
          <p>Dental Records, Simplified.</p>
        </div>
      }
    >
      <div className="-mt-2 mb-6 flex gap-1" aria-hidden>
        {LANGKAH.map((l, i) => (
          <span key={l} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-primary-fill" : "bg-surface-hover")} />
        ))}
      </div>
      <div ref={headingRef} tabIndex={-1} className="flex flex-col gap-5 outline-none">
        {state.error && step === 6 && <Alert tone="danger" title={state.error} />}

        {step === 0 && (
          <>
            <p className="text-body text-muted-foreground">
              Nama ini dicatat sebagai dokter pelaksana pada setiap pemeriksaan baru. Perubahan profil di kemudian hari
              tidak mengubah catatan yang sudah disahkan.
            </p>
            <Field id="namaDokter" label="Nama lengkap dan gelar" required error={err("profil.namaDokter")}>
              {(a) => (
                <Input
                  {...a}
                  value={data.profil.namaDokter}
                  onChange={(e) => set("profil", { namaDokter: e.target.value })}
                  placeholder="drg. Nama Lengkap"
                  autoFocus
                />
              )}
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="str" label="Nomor STR" optional hint="Isi sesuai ketentuan praktik." error={err("profil.str")}>
                {(a) => (
                  <Input {...a} value={data.profil.str} onChange={(e) => set("profil", { str: e.target.value })} />
                )}
              </Field>
              <Field id="sip" label="Nomor SIP" optional hint="Isi sesuai ketentuan praktik." error={err("profil.sip")}>
                {(a) => (
                  <Input {...a} value={data.profil.sip} onChange={(e) => set("profil", { sip: e.target.value })} />
                )}
              </Field>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <Field id="namaPraktik" label="Nama tempat praktik" required error={err("praktik.namaPraktik")}>
              {(a) => (
                <Input
                  {...a}
                  value={data.praktik.namaPraktik}
                  onChange={(e) => set("praktik", { namaPraktik: e.target.value })}
                  autoFocus
                />
              )}
            </Field>
            <Field id="alamatPraktik" label="Alamat praktik" required error={err("praktik.alamatPraktik")}>
              {(a) => (
                <Textarea
                  {...a}
                  rows={2}
                  className="min-h-16"
                  value={data.praktik.alamatPraktik}
                  onChange={(e) => set("praktik", { alamatPraktik: e.target.value })}
                />
              )}
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="teleponPraktik" label="Telepon praktik" optional error={err("praktik.teleponPraktik")}>
                {(a) => (
                  <Input
                    {...a}
                    inputMode="tel"
                    value={data.praktik.teleponPraktik}
                    onChange={(e) => set("praktik", { teleponPraktik: e.target.value })}
                  />
                )}
              </Field>
              <Field
                id="zonaWaktu"
                label="Zona waktu praktik"
                required
                hint="Dipakai untuk tanggal kunjungan dan umur pasien."
                error={err("praktik.zonaWaktu")}
              >
                {(a) => (
                  <Select
                    {...a}
                    value={data.praktik.zonaWaktu}
                    onValueChange={(v) => set("praktik", { zonaWaktu: v as ZonaPraktik })}
                    options={ZONA_OPSI}
                  />
                )}
              </Field>
            </div>
            <Field
              id="logo"
              label="Logo praktik"
              optional
              hint="PNG, JPG, atau WEBP, maksimal 512 KB. Identitas praktik, bukan logo aplikasi."
              error={err("logo")}
            >
              {(a) => (
                <div className="flex items-center gap-3">
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-panel border border-border bg-surface-subtle">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Pratinjau logo praktik" className="size-full object-contain" />
                    ) : (
                      <ImagePlus aria-hidden className="size-5 text-muted-foreground" />
                    )}
                  </div>
                  <label className="cursor-pointer">
                    <input
                      {...a}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        e.target.value = "";
                        if (!f) return;
                        if (f.size > 512 * 1024) {
                          setErrors((x) => ({ ...x, logo: "Ukuran maksimal 512 KB" }));
                          return;
                        }
                        setErrors((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== "logo")));
                        setLogo(f);
                        setLogoUrl(URL.createObjectURL(f));
                      }}
                    />
                    <span className="inline-flex h-8 items-center rounded-field border border-border px-3 text-table font-medium hover:bg-surface-hover">
                      {logo ? "Ganti logo" : "Pilih berkas"}
                    </span>
                  </label>
                  {logo && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setLogo(null);
                        setLogoUrl(null);
                      }}
                    >
                      <X /> Hapus
                    </Button>
                  )}
                </div>
              )}
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <p className="text-body text-muted-foreground">
              Nomor RM dibuat otomatis dan unik untuk setiap pasien. Jika praktik sudah memakai nomor RM, atur nomor
              awal agar melanjutkan urutan lama.
            </p>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field id="prefix" label="Prefix" optional error={err("formatRm.prefix")}>
                {(a) => (
                  <Input
                    {...a}
                    value={data.formatRm.prefix}
                    onChange={(e) => set("formatRm", { prefix: e.target.value.toUpperCase() })}
                    className="font-mono uppercase"
                    maxLength={10}
                  />
                )}
              </Field>
              <Field id="panjangAngka" label="Panjang angka" error={err("formatRm.panjangAngka")}>
                {(a) => (
                  <Select
                    {...a}
                    value={data.formatRm.panjangAngka}
                    onValueChange={(v) => set("formatRm", { panjangAngka: v })}
                    options={PANJANG_OPSI}
                  />
                )}
              </Field>
              <Field id="nomorAwal" label="Nomor awal" error={err("formatRm.nomorAwal")}>
                {(a) => (
                  <Input
                    {...a}
                    inputMode="numeric"
                    value={data.formatRm.nomorAwal}
                    onChange={(e) => set("formatRm", { nomorAwal: e.target.value.replace(/\D/g, "") })}
                    className="tabular"
                  />
                )}
              </Field>
            </div>
            <div className="rounded-panel bg-surface-subtle px-4 py-3 text-body">
              Nomor RM pasien pertama: <span className="font-mono font-medium">{contoh}</span>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <p className="text-body text-muted-foreground">
              Satu akun dokter untuk instalasi ini. Login tidak memerlukan internet atau email.
            </p>
            <Field id="username" label="Username" required error={err("akun.username")}>
              {(a) => (
                <Input
                  {...a}
                  value={data.akun.username}
                  onChange={(e) => set("akun", { username: e.target.value.toLowerCase() })}
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                />
              )}
            </Field>
            <Field
              id="passwordAkun"
              label="Kata sandi"
              required
              hint={`Minimal ${PASSWORD_MIN} karakter.`}
              error={err("akun.password")}
            >
              {(a) => (
                <PasswordInput
                  {...a}
                  value={data.akun.password}
                  onChange={(e) => set("akun", { password: e.target.value })}
                  autoComplete="new-password"
                />
              )}
            </Field>
            <Field id="konfirmasiAkun" label="Ulangi kata sandi" required error={err("akun.konfirmasi")}>
              {(a) => (
                <PasswordInput
                  {...a}
                  value={data.akun.konfirmasi}
                  onChange={(e) => set("akun", { konfirmasi: e.target.value })}
                  autoComplete="new-password"
                />
              )}
            </Field>
          </>
        )}

        {step === 4 && (
          <>
            <Alert tone="info" title="Kata sandi ini membuka file backup terenkripsi">
              Diperlukan untuk memulihkan data di komputer lain. Simpan terpisah dari kata sandi login. Tanpa kata sandi
              ini, backup tidak dapat dibuka di perangkat lain.
            </Alert>
            <Field
              id="passwordBackup"
              label="Kata sandi backup"
              required
              hint={`Minimal ${PASSWORD_MIN} karakter, berbeda dari kata sandi login.`}
              error={err("backup.password")}
            >
              {(a) => (
                <PasswordInput
                  {...a}
                  value={data.backup.password}
                  onChange={(e) => set("backup", { password: e.target.value })}
                  autoComplete="new-password"
                />
              )}
            </Field>
            <Field id="konfirmasiBackup" label="Ulangi kata sandi backup" required error={err("backup.konfirmasi")}>
              {(a) => (
                <PasswordInput
                  {...a}
                  value={data.backup.konfirmasi}
                  onChange={(e) => set("backup", { konfirmasi: e.target.value })}
                  autoComplete="new-password"
                />
              )}
            </Field>
          </>
        )}

        {step === 5 && (
          <>
            <p className="text-body text-muted-foreground">
              Kode ini satu-satunya cara memulihkan akses jika kata sandi login terlupa. Kode hanya ditampilkan sekali.
              Cetak atau catat, lalu simpan di tempat aman yang terpisah dari komputer ini.
            </p>
            <KodePemulihanTampil kode={data.kodePemulihan} />
            <div className="flex flex-col gap-1.5">
              <label className="flex items-start gap-2.5 text-body">
                <input
                  type="checkbox"
                  checked={kodeDisimpan}
                  onChange={(e) => {
                    setKodeDisimpan(e.target.checked);
                    setErrors({});
                  }}
                  aria-invalid={err("kodePemulihan") ? true : undefined}
                  className="mt-1 size-4 accent-[var(--primary-fill)]"
                />
                Saya sudah menyimpan kode pemulihan ini di tempat aman.
              </label>
              {err("kodePemulihan") && <p className="text-caption font-medium text-danger">{err("kodePemulihan")}</p>}
            </div>
          </>
        )}

        {step === 6 && (
          <dl className="grid grid-cols-[minmax(120px,max-content)_1fr] gap-x-6 gap-y-2.5 text-body">
            <dt className="text-muted-foreground">Dokter</dt>
            <dd>{data.profil.namaDokter}</dd>
            <dt className="text-muted-foreground">STR / SIP</dt>
            <dd>{[data.profil.str || "—", data.profil.sip || "—"].join(" / ")}</dd>
            <dt className="text-muted-foreground">Praktik</dt>
            <dd>{data.praktik.namaPraktik}</dd>
            <dt className="text-muted-foreground">Alamat</dt>
            <dd className="whitespace-pre-line">{data.praktik.alamatPraktik}</dd>
            <dt className="text-muted-foreground">Telepon</dt>
            <dd>{data.praktik.teleponPraktik || "—"}</dd>
            <dt className="text-muted-foreground">Zona waktu</dt>
            <dd>{ZONA_PRAKTIK[data.praktik.zonaWaktu]}</dd>
            <dt className="text-muted-foreground">Logo</dt>
            <dd>{logo ? logo.name : "Tidak ada"}</dd>
            <dt className="text-muted-foreground">Nomor RM pertama</dt>
            <dd className="font-mono">{contoh}</dd>
            <dt className="text-muted-foreground">Username</dt>
            <dd className="font-mono">{data.akun.username}</dd>
            <dt className="text-muted-foreground">Kode pemulihan</dt>
            <dd className="font-mono">
              {tampilkanKodePemulihan(data.kodePemulihan).slice(0, 4)}-••••-••••-••••-••••-••••
            </dd>
          </dl>
        )}
      </div>

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-5">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setErrors({});
            setStep((s) => Math.max(0, s - 1));
          }}
          disabled={step === 0 || pending}
        >
          <ArrowLeft /> Kembali
        </Button>
        {step < LANGKAH.length - 1 ? (
          <Button type="button" variant="primary" onClick={lanjut}>
            Lanjut <ArrowRight />
          </Button>
        ) : (
          <Button type="button" variant="primary" loading={pending} onClick={kirim}>
            Selesaikan setup
          </Button>
        )}
      </div>
    </AuthPanel>
  );
}
