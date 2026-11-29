import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { devToolsEnabled } from "@/lib/env";
import { Katalog } from "./katalog";

export default function KomponenPage() {
  if (!devToolsEnabled()) notFound();
  return (
    <>
      <PageHeader
        title="Katalog komponen"
        description="Hanya tersedia di build development. Semua data di halaman ini adalah contoh sintetis."
      />
      <Katalog />
    </>
  );
}
