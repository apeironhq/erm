"use client";

import * as React from "react";
import { useActionState } from "react";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast, useNotifGalat } from "@/components/ui/toast";
import type { ActionState } from "@/lib/action-state";
import { BUTIR_PENJELASAN, LABEL_METODE, type StatusTemplateConsent } from "@/lib/consent";
import { formatTanggalIso } from "@/lib/time";
import { aksiCabutTemplateConsent, aksiSahkanTemplateConsent } from "./consent-actions";

function DaftarIsi() {
  return (
    <div className="sub-kartu gap-3">
      <h3 className="text-panel font-semibold">Yang disahkan</h3>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-body">
        <li>
          Kalimat pernyataan persetujuan, penolakan, dan penarikan persetujuan pada formulir cetak informed consent
        </li>
        <li>Butir penjelasan: {BUTIR_PENJELASAN.map((b) => b.judul.toLowerCase()).join(", ")}</li>
        <li>Metode bukti keputusan: {Object.values(LABEL_METODE).join(", ").toLowerCase()}</li>
      </ul>
      <p className="text-body text-muted-foreground">
        Tinjau formulir lewat tombol Cetak pada consent dari pemeriksaan uji. Tanda tangan di layar adalah bukti
        persetujuan, bukan tanda tangan elektronik bersertifikat.
      </p>
    </div>
  );
}

function FormSahkan({ namaDokter }: { namaDokter: string }) {
  const [oleh, setOleh] = React.useState(namaDokter);
  const [tinjau, setTinjau] = React.useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await aksiSahkanTemplateConsent(prev, fd);
    if (r.ok) toast.success("Formulir consent disahkan");
    return r;
  }, {});
  useNotifGalat(state);
  const fe = state.fieldErrors ?? {};
  return (
    <form
      className="sub-kartu"
      noValidate
      data-form-sahkan-consent
      onSubmit={(e) => {
        // Dikirim manual: aksi lewat prop action membuat React mengosongkan isian, termasuk centang, setelah galat.
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        React.startTransition(() => action(fd));
      }}
    >
      <h3 className="text-panel font-semibold">Sahkan formulir</h3>
      <Field id="oleh" label="Disahkan oleh" hint="Nama dan gelar dokter penanggung jawab klinik" error={fe.oleh}>
        {(a) => (
          <Input
            {...a}
            name="oleh"
            value={oleh}
            onChange={(e) => setOleh(e.target.value)}
            maxLength={120}
            autoComplete="off"
          />
        )}
      </Field>
      <div className="flex flex-col gap-1.5">
        <label className="flex items-start gap-2.5 text-body">
          <input
            type="checkbox"
            name="tinjau"
            checked={tinjau}
            onChange={(e) => setTinjau(e.target.checked)}
            aria-invalid={fe.tinjau ? true : undefined}
            className="mt-1 size-4 accent-[var(--primary-fill)]"
          />
          Saya telah meninjau isi formulir di atas dan menyetujuinya sebagai SOP informed consent klinik.
        </label>
        {fe.tinjau && <p className="text-caption font-medium text-danger">{fe.tinjau}</p>}
      </div>
      <Field id="passwordSahkan" label="Kata sandi login" error={fe.password}>
        {(a) => <PasswordInput {...a} name="password" autoComplete="current-password" />}
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Sahkan formulir
        </Button>
      </div>
    </form>
  );
}

function FormCabut() {
  const [buka, setBuka] = React.useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await aksiCabutTemplateConsent(prev, fd);
    if (r.ok) {
      toast.success("Pengesahan dicabut");
      setBuka(false);
    }
    return r;
  }, {});
  useNotifGalat(state);
  if (!buka)
    return (
      <div>
        <Button type="button" variant="outline" onClick={() => setBuka(true)}>
          Cabut pengesahan
        </Button>
      </div>
    );
  return (
    <form action={action} className="sub-kartu" noValidate>
      <h3 className="text-panel font-semibold">Cabut pengesahan</h3>
      <p className="text-body text-muted-foreground">
        Gunakan bila SOP klinik berubah. Consent yang sudah dicatat tidak berubah, dan riwayat pengesahan tetap ada di
        catatan audit.
      </p>
      <Field id="passwordCabut" label="Kata sandi login" error={state.fieldErrors?.password}>
        {(a) => <PasswordInput {...a} name="password" autoComplete="current-password" />}
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={() => setBuka(false)}>
          Batal
        </Button>
        <Button type="submit" variant="destructive" loading={pending}>
          Cabut pengesahan
        </Button>
      </div>
    </form>
  );
}

export function TemplateConsent({ status, namaDokter }: { status: StatusTemplateConsent; namaDokter: string }) {
  return (
    <div className="flex flex-col gap-5" data-template-consent={status.status}>
      {status.status === "SAH" ? (
        <Alert tone="success" title="Formulir consent sudah disahkan">
          Disahkan oleh {status.oleh} pada {formatTanggalIso(status.at)}.
        </Alert>
      ) : status.status === "BERUBAH" ? (
        <Alert tone="warning" title="Isi formulir consent berubah sejak disahkan">
          Pembaruan aplikasi membawa isi formulir baru. Pengesahan oleh {status.oleh} pada {formatTanggalIso(status.at)}{" "}
          berlaku untuk isi sebelumnya. Tinjau dan sahkan ulang.
        </Alert>
      ) : (
        <Alert tone="warning" title="Formulir consent belum disahkan">
          Selama belum disahkan, tab Informed Consent menampilkan peringatan bahwa isi formulir belum disahkan klinik.
        </Alert>
      )}
      <DaftarIsi />
      {status.status === "SAH" ? <FormCabut /> : <FormSahkan namaDokter={namaDokter} />}
    </div>
  );
}
