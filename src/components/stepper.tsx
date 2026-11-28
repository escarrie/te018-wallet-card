import { ArrowLeft } from "lucide-react";
import { IconButton, IconLink } from "@/components/icon-button";
import { cn } from "@/lib/utils";

/** En-tête de parcours en étapes : « Étape N sur M · libellé » + barre de progression segmentée. */
export function Stepper({
  title,
  step,
  total,
  stepLabel,
  backHref,
  onBack,
}: {
  title: React.ReactNode;
  step: number;
  total: number;
  stepLabel?: string;
  backHref?: string;
  onBack?: () => void;
}) {
  return (
    <header className="flex flex-col gap-3.5">
      <div className="flex items-center gap-3">
        {onBack ? (
          <IconButton label="Étape précédente" onClick={onBack}>
            <ArrowLeft className="size-[22px]" aria-hidden />
          </IconButton>
        ) : backHref ? (
          <IconLink href={backHref} label="Retour">
            <ArrowLeft className="size-[22px]" aria-hidden />
          </IconLink>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate text-xl font-bold">{title}</h1>
          <span className="text-[13px] text-muted-foreground" data-testid="stepper-label">
            Étape {step} sur {total}
            {stepLabel ? ` · ${stepLabel}` : ""}
          </span>
        </div>
      </div>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={step}
        aria-label={`Étape ${step} sur ${total}`}
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn("h-1.5 rounded-[3px]", i < step ? "bg-primary" : "bg-[#DCE1EA]")} />
        ))}
      </div>
    </header>
  );
}
