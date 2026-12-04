"use client";

import { CircleCheck, Link2, Nfc } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { confirmCardLinkAction, getCardLinkAction } from "@/app/(app)/cards/actions";
import { useWebNfcSupport } from "@/hooks/use-card-scanner";
import {
  NFC_WRITE_ERROR_MESSAGES,
  NfcWriteError,
  nfcWriteErrorCode,
  type NfcWriteStep,
  writeCardLink,
} from "@/lib/nfc-write";
import { cn } from "@/lib/utils";

const STEP_LABELS: Record<NfcWriteStep, string> = {
  "waiting-card": "Approchez la carte du dos du téléphone…",
  writing: "Écriture en cours : ne bougez pas la carte…",
  verify: "Lien écrit. Retirez la carte puis reposez-la pour vérifier.",
};

/**
 * Lien public de la carte (plan 20) : badge « Lien non programmé » et programmation.
 * Android (Web NFC) : bouton « Programmer le lien ». Ordinateur : la passerelle appairée programme la carte posée.
 */
export function CardLinkPanel({
  cardId,
  written,
  className,
}: {
  cardId: string;
  written: boolean;
  className?: string;
}) {
  const router = useRouter();
  const webNfc = useWebNfcSupport();
  const [step, setStep] = useState<NfcWriteStep | null>(null);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(written);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  async function program() {
    setError(undefined);
    const link = await getCardLinkAction(cardId);
    if (!link) return setError("Cette carte n'a pas de lien public (carte en stock).");
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    try {
      await writeCardLink({ url: link.url, uid: link.uid, signal: controller.signal, onStep: setStep });
      const ok = await confirmCardLinkAction(cardId, link.token);
      if (!ok) throw new Error("Le lien de la carte a changé entre-temps : reprogrammez-la.");
      setDone(true);
      toast.success("Lien programmé sur la carte");
      router.refresh();
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err instanceof NfcWriteError || !(err instanceof Error)
            ? NFC_WRITE_ERROR_MESSAGES[nfcWriteErrorCode(err)]
            : err.message,
        );
      }
    } finally {
      setStep(null);
      controller.abort();
    }
  }

  if (done && !step) {
    return (
      <p className={cn("flex items-center gap-2 text-sm text-muted-foreground", className)} data-testid="card-link-ok">
        <CircleCheck className="size-4 text-success" aria-hidden />
        Lien de consultation du solde inscrit sur la carte
      </p>
    );
  }
  return (
    <section
      className={cn(
        "flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-[#F0C878] bg-warning-soft p-3.5 text-sm text-[#6B4100]",
        className,
      )}
      data-testid="card-link-panel"
    >
      <b className="flex items-center gap-2 text-[15px]">
        <Link2 className="size-[18px]" aria-hidden />
        Lien non programmé
      </b>
      <span>Le lien inscrit sur la carte permet à la famille de consulter le solde avec son téléphone.</span>
      {webNfc ? (
        step ? (
          <div className="flex items-center gap-2 font-semibold" role="status" aria-live="polite">
            <Nfc className="size-5 animate-pulse" aria-hidden />
            {STEP_LABELS[step]}
            <button
              type="button"
              onClick={() => abort.current?.abort()}
              className="ml-auto h-11 px-2 font-semibold text-primary"
            >
              Annuler
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void program()}
            className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-bold text-white"
          >
            <Nfc className="size-5" aria-hidden />
            Programmer le lien
          </button>
        )
      ) : (
        <span className="font-semibold">
          Posez la carte sur le lecteur de la passerelle appairée : le lien s&apos;inscrit automatiquement.
        </span>
      )}
      {error && (
        <p role="alert" className="font-semibold text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
