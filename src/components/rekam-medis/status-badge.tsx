import { CircleCheck, CircleSlash, FilePen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { STATUS_PEMERIKSAAN, type StatusPemeriksaan } from "@/lib/schemas/pemeriksaan";

export function StatusPemeriksaanBadge({ status }: { status: StatusPemeriksaan }) {
  const tone = status === "FINAL" ? "success" : status === "BATAL" ? "neutral" : "accent";
  const Icon = status === "FINAL" ? CircleCheck : status === "BATAL" ? CircleSlash : FilePen;
  return (
    <Badge tone={tone}>
      <Icon aria-hidden />
      {STATUS_PEMERIKSAAN[status]}
    </Badge>
  );
}
