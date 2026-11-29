"use client";

import { AlertCircle, Check, FileCheck2, Loader2, RotateCcw, Save, Trash2, XCircle } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { UnsavedGuard } from "@/components/shell/unsaved-guard";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { JENIS_KELAMIN } from "@/lib/schemas/pasien";
import { formatJam, formatTanggal, formatUmur, hitungUmur } from "@/lib/time";
import { BannerVersi, DialogAlasan, DialogBuangKoreksi, DialogPengesahan } from "./pengesahan";
import { StatusPemeriksaanBadge } from "./status-badge";
import { TabAnamnesis } from "./tab-anamnesis";
import { TabConsent } from "./tab-consent";
import { TabIdentitas } from "./tab-identitas";
import { TabOdontogram } from "./tab-odontogram";
import { TabTindakLanjut } from "./tab-tindak-lanjut";
import { PanelPembayaran, TabTindakan } from "./tab-tindakan";
import type { DataWorkspace, IsiWorkspace, PasienWorkspace } from "./tipe";
import { useAutosave, type StatusSimpan } from "./use-autosave";

const TAB = [
  { id: "identitas", label: "Identitas" },
  { id: "anamnesis", label: "Anamnesis" },
  { id: "odontogram", label: "Odontogram" },
  { id: "consent", label: "Informed Consent" },
  { id: "tindak-lanjut", label: "Tindak Lanjut" },
  { id: "tindakan", label: "Tindakan" },
] as const;

function Indikator({
  status,
  zona,
  onUlang,
}: {
  status: StatusSimpan;
  zona: DataWorkspace["zona"];
  onUlang: () => void;
}) {
  if (status.jenis === "menyimpan") {
    return (
      <span className="flex items-center gap-2 text-muted-foreground">
        <Loader2 aria-hidden className="size-4 animate-spin" /> Menyimpan…
      </span>
    );
  }
  if (status.jenis === "belum") return <span className="text-muted-foreground">Belum disimpan</span>;
  if (status.jenis === "tersimpan") {
    return (
      <span className="flex items-center gap-2 text-muted-foreground">
        <Check aria-hidden className="size-4 text-success" /> Tersimpan pukul {formatJam(new Date(status.waktu), zona)}
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2 font-medium text-danger">
      <AlertCircle aria-hidden className="size-4" />{" "}
      {status.jenis === "konflik" ? status.pesan : `Gagal menyimpan: ${status.pesan}`}
      {status.jenis === "gagal" ? (
        <Button type="button" variant="outline" size="sm" onClick={onUlang}>
          <RotateCcw /> Coba lagi
        </Button>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RotateCcw /> Muat ulang
        </Button>
      )}
    </span>
  );
}

export function Workspace({ data }: { data: DataWorkspace }) {
  const readOnly = data.versi.status !== "DRAF" || !!data.batal;
  const koreksi = !readOnly && data.versi.jenis === "KOREKSI";
  const [isi, setIsi] = React.useState<IsiWorkspace>(data.isi);
  const [pasien, setPasien] = React.useState<PasienWorkspace>(data.pasien);
  const [tab, setTab] = React.useState<string>(data.tabAwal);
  const [consentKotor, setConsentKotor] = React.useState(false);
  const [bayarKotor, setBayarKotor] = React.useState(false);
  const [dialog, setDialog] = React.useState<"sahkan" | "koreksi" | "batal" | "buang" | null>(null);
  const autosave = useAutosave(data.id, data.revisi, data.disimpanAt, !readOnly);
  const { daftarkan, simpan, ubah: kirim, flush, revisiKini } = autosave;

  React.useEffect(() => {
    daftarkan(data.isi);
  }, [daftarkan, data.isi]);

  const ubah = React.useCallback(
    (patch: Partial<IsiWorkspace>) => {
      setIsi((lama) => {
        const baru = { ...lama, ...patch };
        kirim(baru);
        return baru;
      });
    },
    [kirim],
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void simpan();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [simpan]);

  const umur = hitungUmur(pasien.tanggalLahir, new Date(isi.waktuKunjungan), data.zona);
  const belumAman = autosave.status.jenis !== "tersimpan";
  const err = autosave.status.jenis === "gagal" ? autosave.status.field : undefined;

  return (
    <div className="flex min-h-full flex-col">
      <UnsavedGuard aktif={(!readOnly && belumAman) || consentKotor || bayarKotor} />
      <nav aria-label="Lokasi" className="mb-2 text-caption text-muted-foreground">
        <Link href="/rekam-medis" className="hover:text-foreground hover:underline">
          Rekam Medis
        </Link>{" "}
        / Pemeriksaan
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-4 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-page font-semibold">{pasien.nama}</h1>
            <StatusPemeriksaanBadge status={data.status} koreksi={koreksi} />
          </div>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-body text-muted-foreground">
            <span className="font-mono text-foreground">{pasien.nomorRm}</span>
            <span>{formatUmur(umur)}</span>
            {pasien.jenisKelamin && <span>{JENIS_KELAMIN[pasien.jenisKelamin as keyof typeof JENIS_KELAMIN]}</span>}
            <span>
              Kunjungan ke-{data.nomorKunjungan} · {formatTanggal(new Date(isi.waktuKunjungan), data.zona, "panjang")}{" "}
              {formatJam(new Date(isi.waktuKunjungan), data.zona)}
            </span>
          </p>
          <p className="mt-0.5 text-caption text-muted-foreground">Dokter pelaksana: {data.dokter.nama}</p>
        </div>
      </header>

      {pasien.alergiStatus === "ADA" && (
        <Alert tone="danger" title="Alergi" className="mb-4">
          <span className="whitespace-pre-line">{pasien.alergi}</span>
        </Alert>
      )}
      {pasien.alergiStatus === "BELUM_DIKETAHUI" && (
        <Alert tone="warning" title="Status alergi belum diketahui" className="mb-4">
          Tanyakan dan perbarui riwayat alergi di tab Identitas sebelum tindakan.
        </Alert>
      )}
      <BannerVersi data={data} onBuatKoreksi={() => setDialog("koreksi")} />

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v);
          void simpan();
        }}
        className="flex-1"
      >
        <TabsList aria-label="Bagian pemeriksaan">
          {TAB.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="pb-6">
          <TabsContent value="identitas">
            <TabIdentitas
              data={data}
              isi={isi}
              ubah={ubah}
              pasien={pasien}
              setPasien={setPasien}
              readOnly={readOnly}
              waktuTerkunci={koreksi}
              error={err}
            />
          </TabsContent>
          <TabsContent value="anamnesis">
            <TabAnamnesis isi={isi} ubah={ubah} sumberIcd={data.sumberIcd} readOnly={readOnly} error={err} />
          </TabsContent>
          <TabsContent value="odontogram">
            <TabOdontogram
              pemeriksaanId={data.id}
              awal={data.odontogram}
              kamus={data.kamusKondisi}
              riwayat={data.odontogramLalu}
              umur={umur}
              zona={data.zona}
              readOnly={readOnly}
            />
          </TabsContent>
          <TabsContent value="consent">
            <TabConsent
              pemeriksaanId={data.id}
              awal={data.consent}
              statusPemeriksaan={data.status}
              namaPasien={pasien.nama}
              zona={data.zona}
              onKotor={setConsentKotor}
              tindakanUsulan={isi.tindakan.map((t) => t.nama).filter(Boolean)}
            />
          </TabsContent>
          <TabsContent value="tindak-lanjut">
            <TabTindakLanjut
              isi={isi}
              ubah={ubah}
              sebelumnya={data.tindakLanjutSebelumnya}
              zona={data.zona}
              readOnly={readOnly}
              error={err}
            />
          </TabsContent>
          <TabsContent value="tindakan">
            <div className="flex flex-col gap-5">
              <TabTindakan isi={isi} ubah={ubah} master={data.masterTindakan} readOnly={readOnly} error={err} />
              <PanelPembayaran
                pemeriksaanId={data.id}
                awal={data.pembayaran}
                riwayatAwal={data.riwayatPembayaran}
                statusPemeriksaan={data.status}
                zona={data.zona}
                onKotor={setBayarKotor}
              />
            </div>
          </TabsContent>
        </div>
      </Tabs>

      {!readOnly && (
        <footer
          className={cn(
            "sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background px-4 py-3 lg:-mx-6 lg:px-6",
          )}
        >
          <div role="status" aria-live="polite" className="text-body">
            <Indikator status={autosave.status} zona={data.zona} onUlang={() => void simpan()} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {koreksi ? (
              <Button type="button" variant="ghost" onClick={() => setDialog("buang")}>
                <Trash2 /> Buang koreksi
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => setDialog("batal")}>
                <XCircle /> Batalkan pemeriksaan
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => void simpan()}
              disabled={autosave.status.jenis === "konflik"}
              loading={autosave.status.jenis === "menyimpan"}
            >
              <Save /> Simpan draf
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={autosave.status.jenis === "konflik"}
              onClick={() => setDialog("sahkan")}
            >
              <FileCheck2 /> {koreksi ? "Sahkan koreksi" : "Finalisasi"}
            </Button>
          </div>
        </footer>
      )}
      <DialogPengesahan
        open={dialog === "sahkan"}
        onOpenChange={(o) => setDialog(o ? "sahkan" : null)}
        data={{ ...data, isi, pasien }}
        mode={koreksi ? "koreksi" : "finalisasi"}
        flush={flush}
        revisiKini={revisiKini}
        onBukaTab={setTab}
      />
      <DialogAlasan
        open={dialog === "koreksi" || dialog === "batal"}
        onOpenChange={(o) => !o && setDialog(null)}
        jenis={dialog === "batal" ? "batal" : "koreksi"}
        pemeriksaanId={data.id}
      />
      <DialogBuangKoreksi
        open={dialog === "buang"}
        onOpenChange={(o) => setDialog(o ? "buang" : null)}
        pemeriksaanId={data.id}
      />
    </div>
  );
}
