"use client";

import { Play } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { aksiBuatPemeriksaan } from "../actions";

export function MulaiPemeriksaan({ pasienId }: { pasienId: string }) {
  const permintaan = React.useRef<string | null>(null);
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string>();

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="danger" title={error} />}
      <div>
        <Button
          type="button"
          variant="primary"
          size="lg"
          loading={pending}
          onClick={() => {
            permintaan.current ??= crypto.randomUUID();
            const id = permintaan.current;
            start(async () => {
              const r = await aksiBuatPemeriksaan(pasienId, id);
              if (r?.error) setError(r.error);
            });
          }}
        >
          <Play /> Mulai pemeriksaan
        </Button>
      </div>
    </div>
  );
}
