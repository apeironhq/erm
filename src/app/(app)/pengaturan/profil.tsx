"use client";

import { ImagePlus, X } from "lucide-react";
import * as React from "react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast, useNotifGalat } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";
import { ZONA_PRAKTIK, type ZonaPraktik } from "@/lib/time";
import { aksiUbahProfil } from "../actions";

type Awal = {
  namaDokter: string;
  str: string;
  sip: string;
  namaPraktik: string;
  alamatPraktik: string;
  teleponPraktik: string;
  zonaWaktu: ZonaPraktik;
};

const ZONA_OPSI = (Object.keys(ZONA_PRAKTIK) as ZonaPraktik[]).map((z) => ({
  value: z,
  label: `${ZONA_PRAKTIK[z]} — ${z.replace("Asia/", "")}`,
}));

export function FormProfil({ awal, logoVersi }: { awal: Awal; logoVersi: number | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await aksiUbahProfil(prev, fd);
    if (r.ok) toast.success("Profil tersimpan");
    return r;
  }, {});
  const [zona, setZona] = React.useState<ZonaPraktik>(awal.zonaWaktu);
  const [logoBaru, setLogoBaru] = React.useState<string | null>(null);
  const [hapusLogo, setHapusLogo] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  useNotifGalat(state);
  const fe = state.fieldErrors ?? {};
  const pratinjau = logoBaru ?? (!hapusLogo && logoVersi ? `/api/logo?v=${logoVersi}` : null);

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="flex h-full flex-col gap-5">
          <div className="sub-kartu gap-5">
            <h3 className="text-panel font-semibold">Dokter</h3>
            <Field id="namaDokter" label="Nama lengkap dan gelar" required error={fe.namaDokter}>
              {(a) => <Input {...a} name="namaDokter" defaultValue={awal.namaDokter} />}
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="str" label="Nomor STR" optional error={fe.str}>
                {(a) => <Input {...a} name="str" defaultValue={awal.str} />}
              </Field>
              <Field id="sip" label="Nomor SIP" optional error={fe.sip}>
                {(a) => <Input {...a} name="sip" defaultValue={awal.sip} />}
              </Field>
            </div>
          </div>
          <div className="sub-kartu flex-1 gap-5">
            <h3 className="text-panel font-semibold">Logo</h3>
            <Field id="logo" label="Logo praktik" optional hint="PNG, JPG, atau WEBP, maksimal 512 KB." error={fe.logo}>
              {(a) => (
                <div className="flex items-center gap-3">
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-panel border border-border bg-surface-subtle">
                    {pratinjau ? (
                      <img src={pratinjau} alt="Logo praktik" className="size-full object-contain" />
                    ) : (
                      <ImagePlus aria-hidden className="size-5 text-muted-foreground" />
                    )}
                  </div>
                  <label className="cursor-pointer">
                    <input
                      {...a}
                      ref={fileRef}
                      name="logo"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setHapusLogo(false);
                        setLogoBaru(URL.createObjectURL(f));
                      }}
                    />
                    <span className="inline-flex h-11 items-center rounded-full border border-border bg-surface px-5 text-body font-medium hover:bg-surface-subtle">
                      {pratinjau ? "Ganti logo" : "Pilih berkas"}
                    </span>
                  </label>
                  {pratinjau && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (fileRef.current) fileRef.current.value = "";
                        setLogoBaru(null);
                        setHapusLogo(!!logoVersi);
                      }}
                    >
                      <X /> Hapus
                    </Button>
                  )}
                </div>
              )}
            </Field>
          </div>
        </div>
        <div className="sub-kartu h-full gap-5">
          <h3 className="text-panel font-semibold">Praktik</h3>
          <Field id="namaPraktik" label="Nama tempat praktik" required error={fe.namaPraktik}>
            {(a) => <Input {...a} name="namaPraktik" defaultValue={awal.namaPraktik} />}
          </Field>
          <Field id="alamatPraktik" label="Alamat praktik" required error={fe.alamatPraktik}>
            {(a) => (
              <Textarea {...a} name="alamatPraktik" rows={2} className="min-h-16" defaultValue={awal.alamatPraktik} />
            )}
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="teleponPraktik" label="Telepon praktik" optional error={fe.teleponPraktik}>
              {(a) => <Input {...a} name="teleponPraktik" inputMode="tel" defaultValue={awal.teleponPraktik} />}
            </Field>
            <Field id="zonaWaktu" label="Zona waktu praktik" required error={fe.zonaWaktu}>
              {(a) => (
                <Select {...a} value={zona} onValueChange={(v) => setZona(v as ZonaPraktik)} options={ZONA_OPSI} />
              )}
            </Field>
          </div>
          <input type="hidden" name="zonaWaktu" value={zona} />
          <input type="hidden" name="hapusLogo" value={hapusLogo ? "1" : "0"} />
        </div>
      </div>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Simpan profil
        </Button>
      </div>
    </form>
  );
}
