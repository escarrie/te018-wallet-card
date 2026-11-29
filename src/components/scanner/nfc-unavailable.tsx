"use client";

import { ArrowLeft, NfcIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ScannerError } from "@/hooks/use-card-scanner";

const MESSAGES: Record<ScannerError, { title: string; text: string }> = {
  "unsupported-browser": {
    title: "NFC indisponible",
    text: "Ce navigateur ne gère pas la lecture NFC (Web NFC ne fonctionne que dans Chrome sur Android). Vous pouvez continuer avec le numéro gravé sur la carte ou un lecteur USB.",
  },
  "nfc-disabled": {
    title: "NFC indisponible",
    text: "Le NFC est désactivé ou ce téléphone ne le gère pas. Vous pouvez continuer avec le numéro gravé sur la carte.",
  },
  "permission-denied": {
    title: "Autorisation NFC refusée",
    text: "L'accès au NFC a été refusé pour ce site. Autorisez-le dans les paramètres du site (icône à gauche de l'adresse), puis réessayez.",
  },
  "read-error": {
    title: "Lecture impossible",
    text: "La carte n'a pas pu être lue. Maintenez-la immobile au dos du téléphone, ou utilisez le numéro gravé.",
  },
};

/** État « NFC indisponible » (maquette ErreurNFC) : explication selon la cause + saisie du numéro. */
export function NfcUnavailable({
  error,
  onRetry,
  onSearch,
  searchError,
}: {
  error: ScannerError;
  onRetry: () => void;
  onSearch: (number: number) => void;
  searchError?: string;
}) {
  const [value, setValue] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const m = MESSAGES[error];
  return (
    <div className="flex flex-1 flex-col gap-4" data-testid="nfc-unavailable" data-error={error}>
      <header className="flex items-center gap-3">
        <Link
          href="/"
          aria-label="Retour"
          className="flex size-11 items-center justify-center rounded-md border border-border bg-surface"
        >
          <ArrowLeft className="size-[22px]" aria-hidden />
        </Link>
        <h1 className="text-xl font-bold">Lecture NFC</h1>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-3.5 px-2 text-center">
        <div className="flex size-28 items-center justify-center rounded-full bg-warning-soft text-warning">
          <NfcIcon className="size-12" aria-hidden />
        </div>
        <h2 className="text-[26px] font-extrabold">{m.title}</h2>
        <p className="text-base leading-normal text-muted-foreground">{m.text}</p>
      </div>
      <form
        className="flex flex-col gap-2 rounded-[20px] border border-border bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(value.replace(/^#/, "").trim());
          if (Number.isInteger(n) && n > 0) onSearch(n);
        }}
      >
        <label htmlFor="nfc-number" className="text-[15px] font-bold">
          Numéro de la carte
        </label>
        <div className="flex gap-2">
          <div className="flex h-[60px] min-w-0 flex-1 items-center gap-1.5 rounded-lg border-2 border-primary px-3.5">
            <span className="text-2xl font-extrabold text-muted-foreground">#</span>
            <input
              id="nfc-number"
              inputMode="numeric"
              autoComplete="off"
              placeholder="042"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="min-w-0 flex-1 border-0 bg-transparent text-2xl font-extrabold outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-[60px] shrink-0 rounded-lg bg-primary px-[18px] text-base font-bold text-white"
          >
            Ouvrir
          </button>
        </div>
        {searchError && (
          <p role="alert" className="text-sm font-medium text-danger">
            {searchError}
          </p>
        )}
      </form>
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          aria-expanded={showHelp}
          className="h-[52px] rounded-lg border border-border bg-surface text-[15px] font-semibold"
        >
          Réglages NFC
        </button>
        <button
          type="button"
          onClick={onRetry}
          className="h-[52px] rounded-lg border border-border bg-surface text-[15px] font-semibold"
        >
          Réessayer
        </button>
      </div>
      {showHelp && (
        <p className="rounded-lg bg-primary-soft p-3.5 text-sm leading-normal text-primary-strong">
          Android : Paramètres › Appareils connectés › Préférences de connexion › NFC, puis activez « Utiliser le NFC ».
          Le site doit être ouvert dans Chrome, en HTTPS. Sur iPad ou PC, branchez un lecteur USB (il « tape » le numéro
          de la carte).
        </p>
      )}
    </div>
  );
}
