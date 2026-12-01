"use client";

import Link from "next/link";
import { DateInput } from "@/components/ui/date-input";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { formatTanggal, formatTanggalIso, type ZonaPraktik } from "@/lib/time";
import type { IsiWorkspace, TindakLanjutLalu } from "./tipe";

type Props = {
  isi: IsiWorkspace;
  ubah: (patch: Partial<IsiWorkspace>) => void;
  sebelumnya: TindakLanjutLalu[];
  zona: ZonaPraktik;
  readOnly: boolean;
  error?: Record<string, string>;
};

export function TabTindakLanjut({ isi, ubah, sebelumnya, zona, readOnly, error }: Props) {
  const tl = isi.tindakLanjut;
  const set = (patch: Partial<IsiWorkspace["tindakLanjut"]>) => ubah({ tindakLanjut: { ...tl, ...patch } });

  return (
    <div className="bertahap grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <section
        aria-label="Tindak lanjut kunjungan ini"
        className="flex flex-col gap-5 rounded-panel border border-border bg-surface p-6"
      >
        <label className="flex items-start gap-2.5 text-body">
          <input
            type="checkbox"
            checked={tl.tidakAda}
            disabled={readOnly}
            onChange={(e) =>
              set(e.target.checked ? { tidakAda: true, instruksi: "", tanggalKontrol: "" } : { tidakAda: false })
            }
            className="mt-1 size-4 accent-[var(--primary-fill)]"
          />
          <span>
            <span className="font-medium">Tidak ada tindak lanjut</span>
            <span className="block text-caption text-muted-foreground">
              Pilih hanya jika dokter memutuskan tidak diperlukan tindak lanjut.
            </span>
          </span>
        </label>
        {!tl.tidakAda && (
          <>
            <Field id="instruksi" label="Instruksi dan rekomendasi" error={error?.["tindakLanjut.instruksi"]}>
              {(a) => (
                <Textarea
                  {...a}
                  rows={5}
                  readOnly={readOnly}
                  value={tl.instruksi}
                  onChange={(e) => set({ instruksi: e.target.value })}
                />
              )}
            </Field>
            <Field
              id="tanggalKontrol"
              label="Tanggal kontrol"
              optional
              hint={
                tl.tanggalKontrol
                  ? formatTanggalIso(tl.tanggalKontrol)
                  : "Kosongkan jika belum ditentukan. Tanggal kosong tidak berarti kontrol hari ini."
              }
              error={error?.["tindakLanjut.tanggalKontrol"]}
              className="max-w-xs"
            >
              {(a) => (
                <DateInput
                  {...a}
                  value={tl.tanggalKontrol || null}
                  disabled={readOnly}
                  fromYear={new Date().getFullYear() - 1}
                  toYear={new Date().getFullYear() + 3}
                  onValueChange={(v) => set({ tanggalKontrol: v ?? "" })}
                />
              )}
            </Field>
          </>
        )}
        <p className="mt-auto border-t border-border pt-4 text-caption text-muted-foreground">
          Tidak membuat reservasi, pengingat, atau pesan otomatis.
        </p>
      </section>
      <aside
        aria-labelledby="judul-tl-lalu"
        className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-6"
      >
        <h3 id="judul-tl-lalu" className="text-panel font-semibold">
          Tindak lanjut sebelumnya
        </h3>
        {sebelumnya.length === 0 ? (
          <p className="text-body text-muted-foreground">Belum ada tindak lanjut dari kunjungan sebelumnya.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {sebelumnya.map((s) => (
              <li key={s.pemeriksaanId} className="rounded-field border border-border bg-surface-subtle p-3 text-body">
                <p className="text-caption text-muted-foreground">
                  <Link href={`/rekam-medis/${s.pemeriksaanId}`} className="hover:underline">
                    Kunjungan {formatTanggal(new Date(s.waktuKunjungan), zona, "pendek")}
                  </Link>
                  {s.status === "DRAF" && " · draf"}
                </p>
                {s.tidakAda ? (
                  <p className="mt-1 text-muted-foreground">Tidak ada tindak lanjut.</p>
                ) : (
                  <>
                    {s.instruksi && <p className="mt-1 whitespace-pre-line">{s.instruksi}</p>}
                    {s.tanggalKontrol && (
                      <p className="mt-1 font-medium">Kontrol: {formatTanggalIso(s.tanggalKontrol)}</p>
                    )}
                    {!s.instruksi && !s.tanggalKontrol && <p className="mt-1 text-muted-foreground">Belum diisi.</p>}
                  </>
                )}
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}
