"use client";

import { AlertCircle, Check, Loader2, Receipt, RotateCcw, Save, Smile } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { UnsavedGuard } from "@/components/shell/unsaved-guard";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { JENIS_KELAMIN } from "@/lib/schemas/pasien";
import { formatJam, formatTanggal, formatUmur, hitungUmur } from "@/lib/time";
import { StatusPemeriksaanBadge } from "./status-badge";
import { TabAnamnesis } from "./tab-anamnesis";
import { TabConsent } from "./tab-consent";
import { TabIdentitas } from "./tab-identitas";
import { TabOdontogram } from "./tab-odontogram";
import { TabTindakLanjut } from "./tab-tindak-lanjut";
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

function Menyusul({ judul, tahap, icon }: { judul: string; tahap: string; icon: typeof Smile }) {
  return (
    <div className="rounded-panel border border-border bg-surface">
      <EmptyState
        icon={icon}
        title={`${judul} belum tersedia`}
        description={`Bagian ini dibangun pada tahap ${tahap}. Belum ada data yang disimpan dari tab ini.`}
      />
    </div>
  );
}

export function Workspace({ data }: { data: DataWorkspace }) {
  const readOnly = data.status !== "DRAF";
  const [isi, setIsi] = React.useState<IsiWorkspace>(data.isi);
  const [pasien, setPasien] = React.useState<PasienWorkspace>(data.pasien);
  const [tab, setTab] = React.useState<string>(data.tabAwal);
  const [consentKotor, setConsentKotor] = React.useState(false);
  const autosave = useAutosave(data.id, data.revisi, data.disimpanAt, !readOnly);
  const { daftarkan, simpan, ubah: kirim } = autosave;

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
      <UnsavedGuard aktif={(!readOnly && belumAman) || consentKotor} />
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
            <StatusPemeriksaanBadge status={data.status} />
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
      {readOnly && (
        <Alert tone="info" title="Pemeriksaan ini tidak lagi berstatus draf" className="mb-4">
          Isi ditampilkan hanya-baca.
        </Alert>
      )}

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
            <Menyusul judul="Tindakan dan pembayaran" tahap="T7" icon={Receipt} />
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
          <Button
            type="button"
            variant="primary"
            onClick={() => void simpan()}
            disabled={autosave.status.jenis === "konflik"}
            loading={autosave.status.jenis === "menyimpan"}
          >
            <Save /> Simpan draf
          </Button>
        </footer>
      )}
    </div>
  );
}
