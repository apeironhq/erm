"use client";

import { FileText, Plus, Save, SearchX, Trash2, UserPlus } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxItem } from "@/components/ui/combobox";
import { DateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Alert, EmptyState, Progress, Separator, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { formatRupiah } from "@/lib/format";
import { formatTanggalIso } from "@/lib/time";

const CONTOH_COMBO: ComboboxItem[] = [
  { value: "A01", label: "A01 — Contoh referensi pertama", detail: "Data sintetis" },
  { value: "A02", label: "A02 — Contoh referensi kedua", detail: "Data sintetis" },
  { value: "B10", label: "B10 — Contoh referensi dengan nama yang cukup panjang untuk diuji", detail: "Data sintetis" },
];

const CONTOH_BARIS = [
  { rm: "SINT-000001", nama: "Pasien Sintetis Satu", tanggal: "2026-11-02", status: "Draf" },
  { rm: "SINT-000002", nama: "Pasien Sintetis Dua", tanggal: "2026-11-15", status: "Final" },
  { rm: "SINT-000003", nama: "Pasien Sintetis Tiga", tanggal: "2026-11-21", status: "Batal" },
];

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-6 rounded-panel border border-border bg-surface p-6 lg:p-7">
      <div>
        <h2 className="text-section font-semibold tracking-[-0.01em]">{title}</h2>
        {description && <p className="mt-1 text-body text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function Subjudul({ children }: { children: React.ReactNode }) {
  return <p className="text-caption font-medium text-muted-foreground">{children}</p>;
}

export function Katalog() {
  const [combo, setCombo] = React.useState<string | null>(null);
  const [tanggal, setTanggal] = React.useState<string | null>(null);
  const [tanggalError, setTanggalError] = React.useState<string | undefined>();
  const [pilih, setPilih] = React.useState<string | undefined>();
  const [loading, setLoading] = React.useState(false);

  return (
    <div className="flex flex-col gap-6">
      <Section title="Tombol" description="Satu tombol utama per area, sisanya sekunder atau garis tepi">
        <Subjudul>Varian</Subjudul>
        <div className="-mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary">
            <Save /> Simpan draf
          </Button>
          <Button variant="secondary">Sekunder</Button>
          <Button variant="outline">Garis tepi</Button>
          <Button variant="ghost">Tanpa latar</Button>
          <Button variant="destructive">
            <Trash2 /> Hapus
          </Button>
          <Button variant="primary" disabled>
            Nonaktif
          </Button>
          <Button
            variant="primary"
            loading={loading}
            onClick={() => {
              setLoading(true);
              setTimeout(() => setLoading(false), 1500);
            }}
          >
            Uji loading
          </Button>
        </div>
        <Subjudul>Ukuran</Subjudul>
        <div className="-mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm">
            Kecil 36
          </Button>
          <Button variant="primary">Normal 44</Button>
          <Button variant="primary" size="lg">
            Besar 48
          </Button>
          <Tooltip label="Tambah pasien">
            <Button variant="outline" size="icon" aria-label="Tambah pasien">
              <UserPlus />
            </Button>
          </Tooltip>
        </div>
      </Section>

      <Section title="Field formulir" description="Status normal, wajib, opsional, error, read-only, dan nonaktif">
        <div className="grid max-w-4xl gap-x-5 gap-y-4 md:grid-cols-2">
          <Field id="k-nama" label="Nama lengkap" required hint="Sesuai identitas">
            {(a) => <Input {...a} placeholder="Nama pasien" />}
          </Field>
          <Field id="k-nik" label="NIK" optional error="NIK harus 16 digit angka">
            {(a) => <Input {...a} defaultValue="12345" inputMode="numeric" />}
          </Field>
          <Field id="k-ro" label="Nomor RM" hint="Dibuat otomatis">
            {(a) => <Input {...a} readOnly value="SINT-000001" className="font-mono tabular" />}
          </Field>
          <Field id="k-dis" label="Field nonaktif">
            {(a) => <Input {...a} disabled value="Tidak dapat diubah" />}
          </Field>
          <Field id="k-select" label="Jenis pasien">
            {(a) => (
              <Select
                {...a}
                value={pilih}
                onValueChange={setPilih}
                options={[
                  { value: "umum", label: "Umum" },
                  { value: "lain", label: "Pilihan lain (menunggu konfirmasi)", disabled: true },
                ]}
              />
            )}
          </Field>
          <Field id="k-combo" label="Combobox referensi">
            {(a) => (
              <Combobox
                {...a}
                value={combo}
                onValueChange={(v) => setCombo(v)}
                items={CONTOH_COMBO}
                placeholder="Cari kode atau nama"
                searchPlaceholder="Ketik kode atau nama…"
              />
            )}
          </Field>
          <Field
            id="k-tgl"
            label="Tanggal lahir"
            error={tanggalError}
            hint={tanggal ? formatTanggalIso(tanggal) : "Ketik dd/mm/yyyy atau pilih dari kalender"}
          >
            {(a) => (
              <DateInput
                {...a}
                value={tanggal}
                onValueChange={(v) => {
                  setTanggal(v);
                  setTanggalError(undefined);
                }}
                onInvalid={() => setTanggalError("Tanggal tidak valid. Gunakan format dd/mm/yyyy.")}
              />
            )}
          </Field>
          <Field id="k-catatan" label="Subjektif" className="md:col-span-2">
            {(a) => <Textarea {...a} placeholder="Keluhan yang disampaikan pasien" />}
          </Field>
        </div>
      </Section>

      <Section title="Tabel" description="Header, baris, status, dan aksi per baris">
        <div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>No. RM</TableHead>
                <TableHead>Nama pasien</TableHead>
                <TableHead>Tanggal</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {CONTOH_BARIS.map((r) => (
                <TableRow key={r.rm}>
                  <TableCell className="font-mono tabular">{r.rm}</TableCell>
                  <TableCell>{r.nama}</TableCell>
                  <TableCell className="tabular">{formatTanggalIso(r.tanggal, "pendek")}</TableCell>
                  <TableCell>
                    <Badge tone={r.status === "Final" ? "success" : r.status === "Batal" ? "neutral" : "accent"}>
                      {r.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm">
                      {r.status === "Draf" ? "Lanjutkan" : "Lihat"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>

      <Section title="Tab" description="Navigasi antarbagian dalam satu halaman">
        <Tabs defaultValue="identitas">
          <TabsList aria-label="Bagian pemeriksaan">
            {["Identitas", "Anamnesis", "Odontogram", "Informed Consent", "Tindak Lanjut", "Tindakan"].map((t) => (
              <TabsTrigger key={t} value={t.toLowerCase().replace(/\s+/g, "-")}>
                {t}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="identitas">
            <p className="text-body text-muted-foreground">Konten tab aktif. Isian tidak hilang saat berpindah tab.</p>
          </TabsContent>
        </Tabs>
      </Section>

      <Section title="Badge dan alert" description="Warna status hanya untuk makna, selalu disertai teks">
        <div className="flex flex-wrap gap-2">
          <Badge>Netral</Badge>
          <Badge tone="accent">Draf</Badge>
          <Badge tone="success">Final</Badge>
          <Badge tone="warning">Perlu tinjauan</Badge>
          <Badge tone="danger">Gagal</Badge>
          <Badge tone="info">Info</Badge>
        </div>
        <div className="grid max-w-4xl gap-3">
          <Alert tone="danger" title="Alergi: contoh sintetis">
            Peringatan alergi ditempatkan dekat area kerja dan tidak hilang saat berpindah tab.
          </Alert>
          <Alert
            tone="warning"
            title="Backup terakhir lebih dari 24 jam lalu"
            action={<Button size="sm">Cadangkan sekarang</Button>}
          />
          <Alert tone="success" title="Tersimpan pukul 09.30 WIB" />
          <Alert tone="info" title="Fungsi lokal tetap berjalan saat offline" />
        </div>
      </Section>

      <Section title="Dialog, drawer, dan toast" description="Lapisan di atas halaman dan notifikasi singkat">
        <div className="flex flex-wrap gap-2">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline">Buka dialog</Button>
            </DialogTrigger>
            <DialogContent size="md">
              <DialogHeader>
                <DialogTitle>Finalisasi rekam medis</DialogTitle>
                <DialogDescription>Catatan final akan dikunci dan koreksi berikutnya tercatat.</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-body">
                  <dt className="text-muted-foreground">Pasien</dt>
                  <dd>Pasien Sintetis Satu</dd>
                  <dt className="text-muted-foreground">Nomor RM</dt>
                  <dd className="font-mono">SINT-000001</dd>
                </dl>
              </DialogBody>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Batal</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button variant="primary">Finalisasi</Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Drawer>
            <DrawerTrigger asChild>
              <Button variant="outline">Buka drawer</Button>
            </DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Detail pendukung</DrawerTitle>
                <DrawerDescription>Contoh panel samping.</DrawerDescription>
              </DrawerHeader>
              <DrawerBody>
                <p className="text-body text-muted-foreground">
                  Drawer untuk detail, bukan untuk memecah pemeriksaan menjadi modal bertingkat.
                </p>
              </DrawerBody>
            </DrawerContent>
          </Drawer>
          <Button variant="outline" onClick={() => toast.success("Draf tersimpan")}>
            Toast sukses
          </Button>
          <Button variant="outline" onClick={() => toast.error("Gagal menyimpan. Data tetap di formulir.")}>
            Toast gagal
          </Button>
        </div>
      </Section>

      <Section title="Progres, skeleton, dan keadaan kosong" description="Penanda proses dan halaman tanpa data">
        <div className="grid max-w-xl gap-5">
          <Progress value={42} label="Mengunduh pembaruan…" detail="58,1 / 138,4 MB" />
          <Progress value={null} label="Memeriksa paket pembaruan…" detail="Fase verifikasi" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-9 w-full" />
          </div>
          <Separator />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-[14px] border border-border">
            <EmptyState
              icon={FileText}
              title="Belum ada pemeriksaan"
              description="Pemeriksaan yang dibuat akan muncul di sini."
              action={
                <Button variant="primary">
                  <Plus /> Pemeriksaan baru
                </Button>
              }
            />
          </div>
          <div className="rounded-[14px] border border-border">
            <EmptyState
              icon={SearchX}
              title="Tidak ada hasil"
              description="Tidak ada pasien yang cocok dengan pencarian “contoh”."
            />
          </div>
        </div>
      </Section>

      <Section
        title="Tipografi dan angka"
        description="Plus Jakarta Sans untuk antarmuka, monospace untuk kode dan nomor RM"
      >
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-3">
          {(
            [
              ["text-[32px] leading-10 font-semibold tracking-[-0.03em]", "Judul halaman", "32/40"],
              ["text-display font-semibold tracking-[-0.02em]", "Display", "28/36"],
              ["text-page font-semibold tracking-[-0.02em]", "Judul besar", "26/34"],
              ["text-section font-semibold", "Judul bagian", "18/26"],
              ["text-panel font-semibold", "Judul panel", "16/24"],
              ["text-body", "Isi — teks konten dan label medis", "14/21"],
              ["text-table", "Tabel — isi tabel ringkas", "13/20"],
              ["text-caption text-muted-foreground", "Keterangan — metadata dan bantuan", "12/18"],
            ] as const
          ).map(([kelas, contoh, ukuran]) => (
            <React.Fragment key={ukuran}>
              <dt className={kelas}>{contoh}</dt>
              <dd className="font-mono text-caption text-muted-foreground tabular">{ukuran}</dd>
            </React.Fragment>
          ))}
          <dt className="text-kpi font-semibold tabular">{formatRupiah(1250000)}</dt>
          <dd className="font-mono text-caption text-muted-foreground tabular">30/38</dd>
          <dt className="font-mono text-panel tabular">SINT-000001</dt>
          <dd className="font-mono text-caption text-muted-foreground tabular">mono</dd>
        </dl>
      </Section>
    </div>
  );
}
