"use client";

import { FileSignature, MonitorSmartphone, Plus, Save, Trash2, Undo2 } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  aksiBuatConsent,
  aksiBuatPenarikan,
  aksiCatatKeputusan,
  aksiHapusConsent,
  aksiMulaiLayarPasien,
  aksiSimpanConsent,
  type HasilConsent,
} from "@/app/(app)/rekam-medis/consent-actions";
import { IsiPenjelasan } from "@/components/consent/isi-consent";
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
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioCards } from "@/components/ui/radio-group";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  keputusanDiizinkan,
  LABEL_JALUR,
  LABEL_KEPUTUSAN,
  LABEL_METODE,
  LABEL_PEMBERI,
  susunRantai,
  type IsiConsent,
  type KeputusanConsent,
  type MetodeBukti,
  type PemberiConsent,
} from "@/lib/consent";
import { formatJam, formatTanggal, type ZonaPraktik } from "@/lib/time";
import type { DataConsent } from "@/server/consent/service";

type Props = {
  pemeriksaanId: string;
  awal: DataConsent[];
  statusPemeriksaan: string;
  namaPasien: string;
  zona: ZonaPraktik;
  onKotor: (kotor: boolean) => void;
  tindakanUsulan?: string[];
};

const NADA: Record<KeputusanConsent, "success" | "danger" | "warning" | "neutral"> = {
  SETUJU: "success",
  MENOLAK: "danger",
  DITARIK: "warning",
  TIDAK_DIPERLUKAN: "neutral",
};

type Form = {
  tindakan: string[];
  indikasi: string;
  manfaat: string;
  risiko: string;
  alternatif: string;
  pemberiHubungan: PemberiConsent | "";
  pemberiNama: string;
  waliKeterangan: string;
  metodeBukti: MetodeBukti | "";
  buktiKeterangan: string;
};

function keForm(isi: IsiConsent): Form {
  return {
    tindakan: isi.tindakan,
    indikasi: isi.indikasi ?? "",
    manfaat: isi.manfaat ?? "",
    risiko: isi.risiko ?? "",
    alternatif: isi.alternatif ?? "",
    pemberiHubungan: isi.pemberiHubungan ?? "",
    pemberiNama: isi.pemberiNama ?? "",
    waliKeterangan: isi.waliKeterangan ?? "",
    metodeBukti: isi.metodeBukti ?? "",
    buktiKeterangan: isi.buktiKeterangan ?? "",
  };
}

function keInput(f: Form) {
  return {
    ...f,
    pemberiHubungan: f.pemberiHubungan || null,
    metodeBukti: f.metodeBukti || null,
  };
}

function waktu(iso: string, zona: ZonaPraktik) {
  const d = new Date(iso);
  return `${formatTanggal(d, zona, "panjang")} ${formatJam(d, zona)}`;
}

export function TabConsent({
  pemeriksaanId,
  awal,
  statusPemeriksaan,
  namaPasien,
  zona,
  onKotor,
  tindakanUsulan = [],
}: Props) {
  const [daftar, setDaftar] = React.useState(awal);
  const [sibuk, mulai] = React.useTransition();
  const rantai = susunRantai(daftar);
  const bisaBaru = statusPemeriksaan === "DRAF";

  const jalankan = (fn: () => Promise<HasilConsent>, sukses?: string) =>
    new Promise<HasilConsent>((selesai) => {
      mulai(async () => {
        const r = await fn();
        if (r.ok && r.daftar) {
          setDaftar(r.daftar);
          if (sukses) toast.success(sukses);
        } else if (!r.fieldErrors) toast.error(r.error ?? "Consent gagal disimpan");
        selesai(r);
      });
    });

  return (
    <div className="flex flex-col gap-5">
      <Alert tone="warning" title="Template dan metode bukti menunggu validasi SOP">
        Susunan isi consent dan metode bukti belum disahkan sesuai SOP praktik. Tanda tangan di layar adalah salah satu
        cara merekam bukti, bukan tanda tangan elektronik tersertifikasi.
      </Alert>

      {bisaBaru && (
        <div>
          <Button
            type="button"
            variant="primary"
            loading={sibuk}
            onClick={() => void jalankan(() => aksiBuatConsent(pemeriksaanId))}
          >
            <Plus /> Consent baru
          </Button>
        </div>
      )}

      {rantai.length === 0 ? (
        <div className="rounded-panel border border-border bg-surface">
          <EmptyState
            icon={FileSignature}
            title="Belum ada consent"
            description={
              bisaBaru
                ? "Buat consent untuk tindakan yang memerlukan persetujuan pasien atau wali."
                : "Kunjungan ini tidak memiliki catatan consent."
            }
          />
        </div>
      ) : (
        rantai.map((r) => (
          <KartuConsent
            key={r.akar.id}
            urutan={r.urutan}
            efektif={r.efektif}
            pemeriksaanId={pemeriksaanId}
            statusPemeriksaan={statusPemeriksaan}
            namaPasien={namaPasien}
            zona={zona}
            sibuk={sibuk}
            jalankan={jalankan}
            onKotor={onKotor}
            tindakanUsulan={tindakanUsulan}
          />
        ))
      )}
    </div>
  );
}

function KartuConsent({
  urutan,
  efektif,
  pemeriksaanId,
  statusPemeriksaan,
  namaPasien,
  zona,
  sibuk,
  jalankan,
  onKotor,
  tindakanUsulan,
}: {
  urutan: DataConsent[];
  efektif: DataConsent | null;
  pemeriksaanId: string;
  statusPemeriksaan: string;
  namaPasien: string;
  zona: ZonaPraktik;
  sibuk: boolean;
  jalankan: (fn: () => Promise<HasilConsent>, sukses?: string) => Promise<HasilConsent>;
  onKotor: (kotor: boolean) => void;
  tindakanUsulan: string[];
}) {
  const terakhir = urutan[urutan.length - 1];
  const draf = terakhir.keputusan ? null : terakhir;
  const judul = (efektif ?? terakhir).isi.tindakan.join(", ") || "Consent baru";
  const bisaTarik =
    !draf && efektif?.keputusan === "SETUJU" && efektif.id === terakhir.id && statusPemeriksaan !== "BATAL";

  return (
    <section
      aria-label={`Consent: ${judul}`}
      data-consent={urutan[0].id}
      className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-panel font-semibold">{judul}</h3>
        {efektif?.keputusan ? (
          <Badge tone={NADA[efektif.keputusan]}>{LABEL_KEPUTUSAN[efektif.keputusan]}</Badge>
        ) : (
          <Badge tone="neutral">Draf, belum ada keputusan</Badge>
        )}
        {bisaTarik && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto"
            disabled={sibuk}
            onClick={() => void jalankan(() => aksiBuatPenarikan(pemeriksaanId, efektif.id))}
          >
            <Undo2 /> Catat penarikan
          </Button>
        )}
      </div>

      {urutan.some((c) => c.keputusan) && (
        <ol aria-label="Riwayat keputusan" className="flex flex-col gap-3">
          {urutan
            .filter((c) => c.keputusan)
            .map((c) => (
              <ItemKeputusan key={c.id} c={c} zona={zona} />
            ))}
        </ol>
      )}

      {draf && (
        <FormConsent
          key={draf.id}
          c={draf}
          pemeriksaanId={pemeriksaanId}
          namaPasien={namaPasien}
          sibuk={sibuk}
          jalankan={jalankan}
          onKotor={onKotor}
          tindakanUsulan={tindakanUsulan}
        />
      )}
    </section>
  );
}

function ItemKeputusan({ c, zona }: { c: DataConsent; zona: ZonaPraktik }) {
  const k = c.keputusan!;
  return (
    <li
      data-keputusan={k}
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 rounded-field border border-border bg-surface-subtle p-4"
    >
      <div className="flex min-w-0 flex-col gap-1 text-body">
        <p className="font-medium">
          {LABEL_KEPUTUSAN[k]} · {waktu(c.diputuskanAt!, zona)}
        </p>
        {k !== "TIDAK_DIPERLUKAN" && (
          <p>
            Pemberi keputusan: {c.isi.pemberiNama} ({LABEL_PEMBERI[c.isi.pemberiHubungan!]}
            {c.isi.pemberiHubungan === "WALI" && c.isi.waliKeterangan ? `, ${c.isi.waliKeterangan}` : ""})
          </p>
        )}
        {c.isi.metodeBukti && k !== "TIDAK_DIPERLUKAN" && (
          <p>
            Metode bukti: {LABEL_METODE[c.isi.metodeBukti]}
            {c.isi.buktiKeterangan ? ` — ${c.isi.buktiKeterangan}` : ""}
          </p>
        )}
        {c.alasan && <p>Alasan: {c.alasan}</p>}
        <p className="text-caption text-muted-foreground">
          {LABEL_JALUR[c.dicatatMelalui!]} · Dokter penjelas: {c.dokterPenjelas?.nama}
        </p>
        <p className="text-caption text-muted-foreground">
          Sidik isi <span className="font-mono">{c.hashIsi?.slice(0, 16)}</span>
        </p>
        {(k === "SETUJU" || k === "MENOLAK") && (
          <details className="mt-1">
            <summary className="cursor-pointer text-caption font-medium text-primary-text">
              Lihat isi penjelasan
            </summary>
            <div className="mt-2">
              <IsiPenjelasan isi={c.isi} />
            </div>
          </details>
        )}
      </div>
      {c.adaTandaTangan && (
        <figure className="flex flex-col items-end gap-1">
          <Image
            unoptimized
            src={`/api/consent/${c.id}/ttd`}
            alt={`Tanda tangan ${c.isi.pemberiNama ?? ""}`}
            width={224}
            height={80}
            className="rounded-field border border-border bg-white"
          />
          <figcaption className="text-caption text-muted-foreground">Rekaman tanda tangan di layar</figcaption>
        </figure>
      )}
    </li>
  );
}

function FormConsent({
  c,
  pemeriksaanId,
  namaPasien,
  sibuk,
  jalankan,
  onKotor,
  tindakanUsulan,
}: {
  c: DataConsent;
  pemeriksaanId: string;
  namaPasien: string;
  sibuk: boolean;
  jalankan: (fn: () => Promise<HasilConsent>, sukses?: string) => Promise<HasilConsent>;
  onKotor: (kotor: boolean) => void;
  tindakanUsulan: string[];
}) {
  const router = useRouter();
  const penarikan = !!c.consentSebelumnyaId;
  const [form, setForm] = React.useState<Form>(() => keForm(c.isi));
  const [revisi, setRevisi] = React.useState(c.revisi);
  const [kotor, setKotor] = React.useState(false);
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [tindakanBaru, setTindakanBaru] = React.useState("");
  const [dialog, setDialog] = React.useState(false);
  const [hapus, setHapus] = React.useState(false);

  React.useEffect(() => {
    onKotor(kotor);
    return () => onKotor(false);
  }, [kotor, onKotor]);

  const ubah = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setKotor(true);
  };

  const simpan = async () => {
    const r = await jalankan(() => aksiSimpanConsent(pemeriksaanId, c.id, revisi, keInput(form)));
    if (r.ok) {
      const baru = r.daftar?.find((x) => x.id === c.id);
      if (baru) setRevisi(baru.revisi);
      setKotor(false);
      setErr({});
      return baru?.revisi ?? revisi;
    }
    setErr(r.fieldErrors ?? {});
    return null;
  };

  const usulan = [...new Set(tindakanUsulan.map((t) => t.trim()))].filter(
    (t) => t && !form.tindakan.some((x) => x.toLowerCase() === t.toLowerCase()),
  );

  const tambahTindakan = () => {
    const t = tindakanBaru.trim();
    if (!t) return;
    if (form.tindakan.some((x) => x.toLowerCase() === t.toLowerCase())) {
      setErr({ ...err, tindakan: "Tindakan sudah ada" });
      return;
    }
    ubah({ tindakan: [...form.tindakan, t] });
    setTindakanBaru("");
  };

  return (
    <div className="flex flex-col gap-5 border-t border-border pt-4">
      {penarikan ? (
        <Alert tone="info" title="Penarikan persetujuan">
          Isi penjelasan disalin dari persetujuan sebelumnya. Lengkapi pemberi keputusan dan metode bukti, lalu
          tampilkan kepada pasien atau catat keputusan.
        </Alert>
      ) : (
        <>
          <Field
            id={`tindakan-${c.id}`}
            label="Tindakan terkait"
            error={err.tindakan}
            hint="Tekan Enter untuk menambah."
          >
            {(a) => (
              <div className="flex flex-col gap-2">
                {form.tindakan.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5" aria-label="Daftar tindakan terkait">
                    {form.tindakan.map((t) => (
                      <li
                        key={t}
                        className="flex items-center gap-1 rounded-full bg-surface-selected py-1 pr-1 pl-3 text-table"
                      >
                        {t}
                        <button
                          type="button"
                          aria-label={`Hapus tindakan ${t}`}
                          className="grid size-6 place-items-center rounded-full hover:bg-surface-hover"
                          onClick={() => ubah({ tindakan: form.tindakan.filter((x) => x !== t) })}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {usulan.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-caption">
                    <span className="text-muted-foreground">Dari tab Tindakan:</span>
                    {usulan.map((t) => (
                      <Button
                        key={t}
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Tambahkan tindakan ${t}`}
                        onClick={() => ubah({ tindakan: [...form.tindakan, t] })}
                      >
                        <Plus /> {t}
                      </Button>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <Input
                    {...a}
                    value={tindakanBaru}
                    maxLength={200}
                    placeholder="Nama tindakan"
                    onChange={(e) => setTindakanBaru(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        tambahTindakan();
                      }
                    }}
                  />
                  <Button type="button" variant="outline" onClick={tambahTindakan} disabled={!tindakanBaru.trim()}>
                    <Plus /> Tambah
                  </Button>
                </div>
              </div>
            )}
          </Field>
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ["indikasi", "Indikasi dan tujuan"],
                ["manfaat", "Manfaat"],
                ["risiko", "Risiko"],
                ["alternatif", "Alternatif"],
              ] as const
            ).map(([k, label]) => (
              <Field key={k} id={`${k}-${c.id}`} label={label} error={err[k]}>
                {(a) => (
                  <Textarea
                    {...a}
                    rows={4}
                    maxLength={4000}
                    value={form[k]}
                    onChange={(e) => ubah({ [k]: e.target.value })}
                  />
                )}
              </Field>
            ))}
          </div>
        </>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Field id={`pemberi-${c.id}`} label="Pemberi keputusan" error={err.pemberiHubungan}>
          {(a) => (
            <Select
              {...a}
              value={form.pemberiHubungan || undefined}
              placeholder="Pilih pemberi keputusan"
              onValueChange={(v) => {
                const h = v as PemberiConsent;
                ubah({
                  pemberiHubungan: h,
                  pemberiNama: h === "PASIEN" && !form.pemberiNama ? namaPasien : form.pemberiNama,
                });
              }}
              options={(["PASIEN", "WALI"] as const).map((v) => ({ value: v, label: LABEL_PEMBERI[v] }))}
            />
          )}
        </Field>
        <Field id={`nama-pemberi-${c.id}`} label="Nama pemberi keputusan" error={err.pemberiNama}>
          {(a) => (
            <Input
              {...a}
              value={form.pemberiNama}
              maxLength={200}
              onChange={(e) => ubah({ pemberiNama: e.target.value })}
            />
          )}
        </Field>
        {form.pemberiHubungan === "WALI" && (
          <Field id={`wali-${c.id}`} label="Hubungan dengan pasien" error={err.waliKeterangan}>
            {(a) => (
              <Input
                {...a}
                value={form.waliKeterangan}
                maxLength={200}
                placeholder="Contoh: orang tua"
                onChange={(e) => ubah({ waliKeterangan: e.target.value })}
              />
            )}
          </Field>
        )}
        <Field id={`metode-${c.id}`} label="Metode bukti" error={err.metodeBukti} hint="Menunggu validasi SOP">
          {(a) => (
            <Select
              {...a}
              value={form.metodeBukti || undefined}
              placeholder="Pilih metode bukti"
              onValueChange={(v) => ubah({ metodeBukti: v as MetodeBukti })}
              options={(["TANDA_TANGAN_LAYAR", "FORMULIR_KERTAS", "LAINNYA"] as const).map((v) => ({
                value: v,
                label: LABEL_METODE[v],
              }))}
            />
          )}
        </Field>
        {(form.metodeBukti === "FORMULIR_KERTAS" || form.metodeBukti === "LAINNYA") && (
          <Field
            id={`bukti-${c.id}`}
            label={form.metodeBukti === "LAINNYA" ? "Keterangan metode bukti" : "Keterangan formulir"}
            optional={form.metodeBukti === "FORMULIR_KERTAS"}
            error={err.buktiKeterangan}
            hint={
              form.metodeBukti === "FORMULIR_KERTAS" ? "Misalnya nomor atau lokasi penyimpanan formulir." : undefined
            }
          >
            {(a) => (
              <Input
                {...a}
                value={form.buktiKeterangan}
                maxLength={500}
                onChange={(e) => ubah({ buktiKeterangan: e.target.value })}
              />
            )}
          </Field>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" loading={sibuk} disabled={!kotor} onClick={() => void simpan()}>
          <Save /> Simpan draf consent
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={sibuk}
          onClick={async () => {
            const rev = kotor ? await simpan() : revisi;
            if (rev === null) return;
            const r = await aksiMulaiLayarPasien(c.id);
            if (!r.ok) {
              setErr(r.fieldErrors ?? {});
              toast.error(r.error ?? "Layar pasien tidak dapat dibuka");
              return;
            }
            onKotor(false);
            router.replace(`/layar-pasien/${c.id}`);
          }}
        >
          <MonitorSmartphone /> Tampilkan ke pasien
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={sibuk}
          onClick={async () => {
            if (kotor && (await simpan()) === null) return;
            setDialog(true);
          }}
        >
          <FileSignature /> Catat keputusan
        </Button>
        <Button type="button" variant="ghost" className="ml-auto" disabled={sibuk} onClick={() => setHapus(true)}>
          <Trash2 /> Hapus draf
        </Button>
      </div>

      <DialogKeputusan
        open={dialog}
        onOpenChange={setDialog}
        penarikan={penarikan}
        metode={form.metodeBukti || null}
        sibuk={sibuk}
        onCatat={async (keputusan, alasan) => {
          const r = await jalankan(
            () => aksiCatatKeputusan(pemeriksaanId, c.id, revisi, { keputusan, alasan }),
            "Keputusan consent dicatat",
          );
          if (r.ok) {
            setKotor(false);
            setDialog(false);
            return null;
          }
          setErr(r.fieldErrors ?? {});
          return r.error ?? "Keputusan gagal dicatat";
        }}
      />

      <Dialog open={hapus} onOpenChange={setHapus}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Hapus draf consent?</DialogTitle>
            <DialogDescription>
              Draf yang belum diputuskan akan dihapus. Keputusan yang sudah dicatat tidak terpengaruh.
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
              onClick={async () => {
                setKotor(false);
                const r = await jalankan(() => aksiHapusConsent(pemeriksaanId, c.id), "Draf consent dihapus");
                if (r.ok) setHapus(false);
              }}
            >
              Hapus draf
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DialogKeputusan({
  open,
  onOpenChange,
  penarikan,
  metode,
  sibuk,
  onCatat,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  penarikan: boolean;
  metode: MetodeBukti | null;
  sibuk: boolean;
  onCatat: (keputusan: KeputusanConsent, alasan: string) => Promise<string | null>;
}) {
  const [pilihan, setPilihan] = React.useState<string>("");
  const [alasan, setAlasan] = React.useState("");
  const [galat, setGalat] = React.useState<string | null>(null);
  const layar = metode === "TANDA_TANGAN_LAYAR";
  const opsi = keputusanDiizinkan(penarikan, "WORKSPACE").filter((k) => !layar || k === "TIDAK_DIPERLUKAN");

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setPilihan("");
          setAlasan("");
          setGalat(null);
        }
      }}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Catat keputusan consent</DialogTitle>
          <DialogDescription>
            Keputusan yang sudah dicatat tidak dapat diubah. Perubahan sikap pasien dicatat sebagai penarikan.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {layar && (
            <Alert tone="info" title="Metode tanda tangan di layar">
              Setuju, menolak, atau penarikan dengan metode ini direkam melalui “Tampilkan ke pasien”.
            </Alert>
          )}
          {opsi.length > 0 && (
            <RadioCards
              label="Keputusan"
              value={pilihan}
              onValueChange={setPilihan}
              options={opsi.map((k) => ({ value: k, label: LABEL_KEPUTUSAN[k] }))}
            />
          )}
          <Field
            id="alasan-keputusan"
            label="Alasan"
            optional={pilihan !== "TIDAK_DIPERLUKAN"}
            hint={pilihan === "TIDAK_DIPERLUKAN" ? "Jelaskan dasar consent tidak diperlukan sesuai SOP." : undefined}
          >
            {(a) => (
              <Textarea {...a} rows={3} maxLength={2000} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
            )}
          </Field>
          {galat && (
            <p role="alert" className="text-body text-danger">
              {galat}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Batal
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="primary"
            loading={sibuk}
            disabled={!pilihan}
            onClick={async () => setGalat(await onCatat(pilihan as KeputusanConsent, alasan))}
          >
            Catat keputusan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
