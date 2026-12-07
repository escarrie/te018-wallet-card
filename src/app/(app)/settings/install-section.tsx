"use client";

import { CheckCircle2, Download, Share, SquarePlus } from "lucide-react";
import { useState } from "react";
import { useInstallPrompt } from "@/components/install-prompt";

/** Bloc « Application » de Paramètres (plan 23) : installer la web app sur l'appareil. */
export function InstallSection() {
  const { state, install } = useInstallPrompt();
  const [pending, setPending] = useState(false);

  return (
    <section className="flex flex-col gap-2" aria-labelledby="install-title" data-testid="install-section">
      <h2 id="install-title" className="text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">
        Application
      </h2>
      <div className="flex flex-col gap-3 rounded-[18px] border border-border bg-surface p-4">
        {state === "installed" && (
          <p className="flex items-center gap-2 text-[15px] font-semibold text-success" data-state="installed">
            <CheckCircle2 className="size-5" aria-hidden />
            Application installée sur cet appareil
          </p>
        )}
        {state === "available" && (
          <>
            <p className="text-sm text-muted-foreground">
              Ajoute la caisse à l&apos;écran d&apos;accueil : elle s&apos;ouvre en plein écran, comme une application.
            </p>
            <button
              type="button"
              disabled={pending}
              data-state="available"
              onClick={async () => {
                setPending(true);
                try {
                  await install();
                } finally {
                  setPending(false);
                }
              }}
              className="flex h-[52px] items-center justify-center gap-2 rounded-md bg-primary text-base font-bold text-white hover:bg-primary-strong disabled:opacity-60"
            >
              <Download className="size-5" aria-hidden />
              Installer l&apos;application
            </button>
          </>
        )}
        {state === "ios" && (
          <div className="flex flex-col gap-2" data-state="ios">
            <p className="text-sm text-muted-foreground">
              Sur iPhone et iPad, l&apos;installation se fait depuis Safari :
            </p>
            <ol className="flex flex-col gap-2 text-[15px]">
              <li className="flex items-center gap-2">
                <span className="font-bold">1.</span> Touche{" "}
                <Share className="size-5 text-primary" aria-label="Partager" />{" "}
                <span className="font-semibold">Partager</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="font-bold">2.</span> Choisis <SquarePlus className="size-5 text-primary" aria-hidden />{" "}
                <span className="font-semibold">Sur l&apos;écran d&apos;accueil</span>
              </li>
            </ol>
            <p className="text-xs text-muted-foreground">
              La web app installée garde sa propre session : il faudra s&apos;y connecter une fois. Pour vendre depuis
              le lien d&apos;une carte scannée avec l&apos;iPhone (il s&apos;ouvre dans Safari), reste aussi connecté
              dans Safari.
            </p>
          </div>
        )}
        {state === "unsupported" && (
          <p className="text-sm text-muted-foreground" data-state="unsupported">
            Ce navigateur ne propose pas l&apos;installation. Ouvre la caisse dans Chrome (Android, ordinateur) ou
            Safari (iPhone, iPad) pour l&apos;ajouter à l&apos;écran d&apos;accueil.
          </p>
        )}
      </div>
    </section>
  );
}
