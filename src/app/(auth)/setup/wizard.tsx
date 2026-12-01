"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
  CircleCheck,
  ClipboardCheck,
  Hash,
  ImagePlus,
  Info,
  KeyRound,
  LifeBuoy,
  Stethoscope,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { useActionState } from "react";
import type { ZodType } from "zod";
import { KerangkaOnboarding } from "@/components/auth/onboarding";
import { KodePemulihanTampil } from "@/components/auth/kode-pemulihan";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useNotifGalat } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { ActionState } from "@/lib/action-state";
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

const LANGKAH = ["Dokter dan praktik", "Nomor rekam medis", "Akun dan keamanan", "Kode pemulihan", "Tinjau"] as const;
const INFO_LANGKAH = [
  { ikon: Stethoscope, deskripsi: "Identitas yang tercatat di setiap pemeriksaan" },
  { ikon: Hash, deskripsi: "Bentuk nomor untuk pasien baru" },
  { ikon: KeyRound, deskripsi: "Kata sandi untuk masuk dan untuk membuka backup" },
  { ikon: LifeBuoy, deskripsi: "Hanya tampil sekali, simpan terpisah dari komputer ini" },
  { ikon: ClipboardCheck, deskripsi: "Periksa data sebelum setup diselesaikan" },
] as const;

function langkahDari(keys: string[]) {
  const ada = (...p: string[]) => keys.some((k) => p.some((x) => k === x || k.startsWith(`${x}.`)));
  if (ada("profil", "praktik", "logo")) return 0;
  if (ada("formatRm")) return 1;
  if (ada("akun", "backup")) return 2;
  if (ada("kodePemulihan")) return 3;
  return -1;
}

const ZONA_OPSI = (Object.keys(ZONA_PRAKTIK) as ZonaPraktik[]).map((z) => ({
  value: z,
  label: `${ZONA_PRAKTIK[z]} — ${z.replace("Asia/", "")}`,
}));

const PANJANG_OPSI = [4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `${n} digit` }));

type Errors = Record<string, string>;

function Syarat({ item }: { item: { label: string; ok: boolean }[] }) {
  return (
    <ul aria-label="Syarat kata sandi" className="-mt-1 flex flex-wrap gap-x-5 gap-y-1">
      {item.map((i) => (
        <li
          key={i.label}
          className={cn(
            "flex items-center gap-1.5 text-caption transition-colors duration-200",
            i.ok ? "text-success" : "text-muted-foreground",
          )}
        >
          {i.ok ? (
            <CircleCheck aria-hidden className="size-4" strokeWidth={1.8} />
          ) : (
            <Circle aria-hidden className="size-4" strokeWidth={1.8} />
          )}
          {i.label}
          <span className="sr-only">{i.ok ? " (terpenuhi)" : " (belum)"}</span>
        </li>
      ))}
    </ul>
  );
}

function Catatan({ butir, diBawah }: { butir: string[]; diBawah?: boolean }) {
  return (
    <ul className={cn("flex flex-col gap-2", diBawah && "mt-auto border-t border-border pt-4")}>
      {butir.map((b) => (
        <li key={b} className="flex items-start gap-2.5 text-caption text-muted-foreground">
          <Info aria-hidden className="mt-px size-4 shrink-0" strokeWidth={1.8} />
          {b}
        </li>
      ))}
    </ul>
  );
}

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
    const idx = langkahDari(Object.keys(r.fieldErrors ?? {}));
    if (idx >= 0) setStep(idx);
    return r;
  }, {});
  useNotifGalat(state);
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
    if (i === 0)
      return {
        ...validasi(profilDokterSchema, data.profil, "profil"),
        ...validasi(praktikSchema, data.praktik, "praktik"),
      };
    if (i === 1) {
      const e = validasi(formatRmSchema, data.formatRm, "formatRm");
      if (!e["formatRm.nomorAwal"] && Number(data.formatRm.nomorAwal) >= 10 ** Number(data.formatRm.panjangAngka)) {
        e["formatRm.nomorAwal"] = "Nomor awal melebihi panjang angka";
      }
      return e;
    }
    if (i === 2) {
      const e = { ...validasi(akunSchema, data.akun, "akun"), ...validasi(backupSchema, data.backup, "backup") };
      if (!e["backup.password"] && data.backup.password === data.akun.password) {
        e["backup.password"] = "Kata sandi backup harus berbeda dari kata sandi login";
      }
      return e;
    }
    if (i === 3 && !kodeDisimpan) return { kodePemulihan: "Konfirmasi bahwa kode sudah disimpan" };
    return {};
  };

  const lanjut = () => {
    const e = cekLangkah(step);
    setErrors(e);
    if (Object.keys(e).length) return;
    if (step === 2 && !data.kodePemulihan) set("kodePemulihan", buatKodePemulihan());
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
    <KerangkaOnboarding
      langkah={step}
      daftar={LANGKAH}
      judul={LANGKAH[step]}
      deskripsi={INFO_LANGKAH[step].deskripsi}
      ikon={INFO_LANGKAH[step].ikon}
      pratinjau={{
        namaDokter: data.profil.namaDokter,
        namaPraktik: data.praktik.namaPraktik,
        alamat: data.praktik.alamatPraktik,
        nomorRm: contoh,
      }}
      aksi={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setErrors({});
              setStep((s) => Math.max(0, s - 1));
            }}
            disabled={step === 0 || pending}
          >
            <ArrowLeft /> Kembali
          </Button>
          {step < LANGKAH.length - 1 ? (
            <Button type="button" variant="primary" className="min-w-36" onClick={lanjut}>
              Lanjut <ArrowRight />
            </Button>
          ) : (
            <Button type="button" variant="primary" className="min-w-36" loading={pending} onClick={kirim}>
              <Check /> Selesaikan setup
            </Button>
          )}
        </>
      }
      footer={
        step === 0 ? (
          <Link href="/setup/pulihkan" className="font-medium text-primary-text hover:underline">
            Sudah punya backup? Pulihkan data dari backup
          </Link>
        ) : null
      }
    >
      <div ref={headingRef} tabIndex={-1} className="flex flex-1 flex-col gap-4 outline-none">
        {step === 0 && (
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            <Field id="namaDokter" label="Nama lengkap dan gelar" required error={err("profil.namaDokter")}>
              {(a) => (
                <Input
                  {...a}
                  value={data.profil.namaDokter}
                  onChange={(e) => set("profil", { namaDokter: e.target.value })}
                  placeholder="drg. Nama Lengkap, Sp.KG"
                  autoFocus
                />
              )}
            </Field>
            <Field id="namaPraktik" label="Nama tempat praktik" required error={err("praktik.namaPraktik")}>
              {(a) => (
                <Input
                  {...a}
                  value={data.praktik.namaPraktik}
                  onChange={(e) => set("praktik", { namaPraktik: e.target.value })}
                />
              )}
            </Field>
            <Field id="str" label="Nomor STR" optional error={err("profil.str")}>
              {(a) => <Input {...a} value={data.profil.str} onChange={(e) => set("profil", { str: e.target.value })} />}
            </Field>
            <Field id="sip" label="Nomor SIP" optional error={err("profil.sip")}>
              {(a) => <Input {...a} value={data.profil.sip} onChange={(e) => set("profil", { sip: e.target.value })} />}
            </Field>
            <Field id="alamatPraktik" label="Alamat praktik" required error={err("praktik.alamatPraktik")}>
              {(a) => (
                <Input
                  {...a}
                  value={data.praktik.alamatPraktik}
                  onChange={(e) => set("praktik", { alamatPraktik: e.target.value })}
                />
              )}
            </Field>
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
            <Field id="zonaWaktu" label="Zona waktu praktik" required error={err("praktik.zonaWaktu")}>
              {(a) => (
                <Select
                  {...a}
                  value={data.praktik.zonaWaktu}
                  onValueChange={(v) => set("praktik", { zonaWaktu: v as ZonaPraktik })}
                  options={ZONA_OPSI}
                />
              )}
            </Field>
            <Field id="logo" label="Logo praktik" optional error={err("logo")}>
              {(a) => (
                <div className="flex items-center gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-field border border-field-line bg-field">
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
                    <span className="inline-flex h-11 items-center gap-2 rounded-full whitespace-nowrap border border-field-line bg-field px-4 text-body font-medium transition-colors hover:bg-field-hover">
                      <Upload aria-hidden className="size-4" />
                      {logo ? "Ganti" : "Pilih berkas"}
                    </span>
                  </label>
                  {logo ? (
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
                  ) : null}
                </div>
              )}
            </Field>
          </div>
        )}

        {step === 1 && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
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
            <section aria-label="Pratinjau nomor RM" className="sub-kartu gap-3 p-4">
              <h2 className="text-body font-medium text-muted-foreground">Urutan nomor untuk pasien baru</h2>
              <ol className="grid gap-2 sm:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <li
                    key={i}
                    className={cn(
                      "flex flex-col gap-1 rounded-[12px] border px-4 py-3",
                      i === 0 ? "border-primary-text/25 bg-surface-selected" : "border-border bg-surface",
                    )}
                  >
                    <span className="text-caption text-muted-foreground">Pasien ke-{i + 1}</span>
                    <span
                      className={cn(
                        "truncate font-mono text-panel font-semibold",
                        i === 0 ? "text-primary-text" : "text-foreground",
                      )}
                    >
                      {contohNomorRm(
                        data.formatRm.prefix,
                        Number(data.formatRm.panjangAngka) || 6,
                        (Number(data.formatRm.nomorAwal) || 1) + i,
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
            <Catatan
              diBawah
              butir={[
                "Melanjutkan nomor lama? Isi nomor awal dengan nomor terakhir ditambah satu",
                "Format tidak dapat diubah dari Pengaturan setelah setup selesai",
              ]}
            />
          </>
        )}

        {step === 2 && (
          <>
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
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="passwordAkun" label="Kata sandi" required error={err("akun.password")}>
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
            </div>
            <Syarat
              item={[
                { label: `${PASSWORD_MIN}+ karakter`, ok: data.akun.password.length >= PASSWORD_MIN },
                {
                  label: "Sama",
                  ok: data.akun.konfirmasi.length > 0 && data.akun.password === data.akun.konfirmasi,
                },
              ]}
            />
            <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
              <Field id="passwordBackup" label="Kata sandi backup" required error={err("backup.password")}>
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
            </div>
            <Syarat
              item={[
                { label: `${PASSWORD_MIN}+ karakter`, ok: data.backup.password.length >= PASSWORD_MIN },
                {
                  label: "Beda dari sandi login",
                  ok: data.backup.password.length > 0 && data.backup.password !== data.akun.password,
                },
                {
                  label: "Sama",
                  ok: data.backup.konfirmasi.length > 0 && data.backup.password === data.backup.konfirmasi,
                },
              ]}
            />
          </>
        )}

        {step === 3 && (
          <>
            <KodePemulihanTampil kode={data.kodePemulihan} />
            <Catatan
              diBawah
              butir={[
                "Dipakai untuk mengatur ulang kata sandi bila lupa",
                "Setelah dipakai, kode ini tidak berlaku dan kode baru diberikan",
                "Kode baru juga dapat dibuat di Pengaturan, bagian Keamanan",
              ]}
            />
            <div className="sub-kartu gap-1.5 py-3.5">
              <label className="flex cursor-pointer items-start gap-2.5 text-body font-medium">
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
                Saya sudah menyimpan kode pemulihan ini di tempat aman
              </label>
              {err("kodePemulihan") && <p className="text-caption font-medium text-danger">{err("kodePemulihan")}</p>}
            </div>
          </>
        )}

        {step === 4 && (
          <div className="grid gap-3">
            {(
              [
                [
                  "Dokter dan praktik",
                  Stethoscope,
                  [
                    ["Dokter", data.profil.namaDokter],
                    ["STR / SIP", [data.profil.str || "—", data.profil.sip || "—"].join(" / ")],
                    ["Praktik", data.praktik.namaPraktik],
                    ["Alamat", data.praktik.alamatPraktik],
                    ["Telepon", data.praktik.teleponPraktik || "—"],
                    ["Zona waktu", ZONA_PRAKTIK[data.praktik.zonaWaktu]],
                  ],
                ],
                [
                  "Akun dan data",
                  KeyRound,
                  [
                    ["Username", data.akun.username],
                    ["Nomor RM pertama", contoh],
                    ["Logo", logo ? logo.name : "Tidak ada"],
                    ["Kode pemulihan", `${tampilkanKodePemulihan(data.kodePemulihan).slice(0, 4)}-•••• (tersimpan)`],
                  ],
                ],
              ] as const
            ).map(([judul, Ikon, baris]) => (
              <section key={judul} className="sub-kartu gap-2 px-4 py-3">
                <h2 className="flex items-center gap-2 text-body font-semibold">
                  <Ikon aria-hidden className="size-4 text-primary-text" /> {judul}
                </h2>
                <dl className="flex flex-col gap-0.5 text-table">
                  {baris.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4">
                      <dt className="shrink-0 text-muted-foreground">{k}</dt>
                      <dd className="min-w-0 text-right break-words whitespace-pre-line">{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}
      </div>
    </KerangkaOnboarding>
  );
}
