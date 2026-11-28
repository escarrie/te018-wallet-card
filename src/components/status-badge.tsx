import type { CardStatus } from "@/lib/domain";
import { cn } from "@/lib/utils";

export type BadgeStatus = CardStatus | "expiring";

const STATUS: Record<BadgeStatus, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-success-soft text-success" },
  expiring: { label: "Active · expire bientôt", className: "bg-warning-soft text-warning" },
  blocked: { label: "Bloquée", className: "bg-danger-soft text-danger" },
  in_stock: { label: "En stock", className: "bg-primary-soft text-primary-strong" },
  returned: { label: "Rendue · archivée", className: "bg-muted text-label" },
  expired: { label: "Expirée", className: "bg-muted text-label" },
};

/** Badge de statut de carte (pastille + libellé). */
export function StatusBadge({ status, className }: { status: BadgeStatus; className?: string }) {
  const s = STATUS[status];
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[13px] font-bold",
        s.className,
        className,
      )}
    >
      <span className="size-2 rounded-full bg-current" aria-hidden />
      {s.label}
    </span>
  );
}

/** Badge « Gravée · « texte » ». */
export function EngravedBadge({ text, className }: { text?: string | null; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full bg-engraved px-2.5 py-1.5 text-[13px] font-bold text-engraved-ink",
        className,
      )}
    >
      Gravée{text ? ` · « ${text} »` : ""}
    </span>
  );
}

export function statusLabel(status: BadgeStatus) {
  return STATUS[status].label;
}
