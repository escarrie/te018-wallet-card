"use client";

import { Loader2, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { NfcUnavailable } from "@/components/scanner/nfc-unavailable";
import { ScanVisual } from "@/components/scanner/scan-visual";
import { useScanNavigation } from "@/components/scanner/use-scan-navigation";
import { useCardScanner, useIsMobileDevice } from "@/hooks/use-card-scanner";

/** Écran « Scan en cours » (maquette Scan) — Web NFC ou lecteur USB, avec repli sur le numéro gravé. */
export function ScanScreen() {
  const { handleScan, handleNumber, pending, searchError } = useScanNavigation();
  const { mode, status, error, start } = useCardScanner({ onScan: handleScan });
  const isMobile = useIsMobileDevice();
  const [manual, setManual] = useState(false);

  const unavailableError =
    error && (status === "error" || status === "unavailable")
      ? error
      : mode === "keyboard" && isMobile
        ? ("unsupported-browser" as const)
        : null;

  if (manual || unavailableError) {
    return (
      <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5 pt-4 pb-6 md:max-w-[680px] md:px-8">
        <NfcUnavailable
          error={unavailableError ?? "nfc-disabled"}
          onRetry={() => {
            setManual(false);
            void start();
          }}
          onSearch={handleNumber}
          searchError={searchError}
        />
      </main>
    );
  }

  const usb = mode === "keyboard";
  return (
    <main
      className="flex flex-1 flex-col bg-primary-strong text-white"
      data-testid="scan-screen"
      data-status-bar="primary"
      data-mode={mode}
    >
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5 pt-4 pb-[calc(28px+var(--safe-bottom))] md:max-w-[680px] md:px-8">
        <header className="flex items-center justify-between">
          <span className="text-[17px] font-bold">{usb ? "Lecteur de carte" : "Lecture NFC"}</span>
          <span className="flex items-center gap-2 text-sm text-on-primary-muted" role="status">
            <span className="size-2 rounded-full bg-[#7FD69A]" aria-hidden />
            {usb ? "Lecteur USB à l'écoute" : "NFC actif"}
          </span>
        </header>
        <div className="flex flex-1 items-center justify-center">
          {pending ? (
            <Loader2 className="size-16 animate-spin" aria-label="Recherche de la carte…" />
          ) : (
            <ScanVisual reader={usb ? "usb" : "phone"} />
          )}
        </div>
        <div className="mb-7 flex flex-col items-center gap-2 text-center">
          <h1 className="text-[28px] leading-tight font-extrabold">
            {usb ? "Passez la carte sur le lecteur" : "Approchez la carte du téléphone"}
          </h1>
          <p className="text-base leading-normal text-on-primary-muted">
            {usb ? (
              "Le lecteur USB lit la carte et ouvre sa fiche automatiquement."
            ) : (
              <>
                Placez la carte en bois au dos de l&apos;appareil,
                <br />
                près de l&apos;appareil photo.
              </>
            )}
          </p>
        </div>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => setManual(true)}
            className="flex h-14 items-center justify-center gap-2.5 rounded-xl bg-white text-[17px] font-bold text-primary-strong"
          >
            <Search className="size-5" strokeWidth={2.2} aria-hidden />
            Saisir le numéro à la main
          </button>
          <Link
            href="/"
            className="flex h-[52px] items-center justify-center rounded-xl border-[1.5px] border-[#7D93D8] text-base font-semibold text-white"
          >
            Annuler
          </Link>
        </div>
      </div>
    </main>
  );
}
