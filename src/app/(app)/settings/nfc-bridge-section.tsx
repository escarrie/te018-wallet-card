import { Download } from "lucide-react";
import { type BridgeDeviceRow, BridgeDevices } from "./bridge-devices";

const INSTALLERS = [
  {
    href: "/downloads/passerelle-nfc-macos.pkg",
    label: "macOS",
    detail: "macOS 13 ou plus récent",
    help: "Si macOS bloque l'ouverture : Réglages › Confidentialité et sécurité › Ouvrir quand même. Autorisez ensuite « Passerelle NFC TE018 » dans Accessibilité.",
  },
  {
    href: "/downloads/passerelle-nfc-windows.exe",
    label: "Windows",
    detail: "Windows 10 ou 11, 64 bits",
    help: "Si Windows affiche un avertissement : Informations complémentaires › Exécuter quand même.",
  },
] as const;

/** Installateurs de la passerelle NFC (sans maquette, plan 19) : lecteur ACR122U sur ordinateur. */
export function NfcBridgeSection({ devices }: { devices: BridgeDeviceRow[] }) {
  return (
    <section className="flex flex-col gap-2" aria-labelledby="nfc-bridge-title">
      <h2 id="nfc-bridge-title" className="text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">
        Lecteur de cartes USB
      </h2>
      <div className="flex flex-col gap-4 rounded-[18px] border border-border bg-surface p-4">
        <p className="text-sm leading-normal text-muted-foreground">
          Pour lire les cartes avec un lecteur ACR122U, installez la passerelle sur cet ordinateur. Gardez ensuite la
          caisse au premier plan et posez la carte sur le lecteur.
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {INSTALLERS.map((i) => (
            <li key={i.href} className="flex flex-col gap-2">
              <a
                href={i.href}
                download
                className="flex min-h-14 items-center gap-3 rounded-md border-[1.5px] border-[#CDD2DB] px-3.5 py-2 hover:border-primary"
              >
                <Download className="size-5 shrink-0 text-primary" aria-hidden />
                <span className="flex flex-col">
                  <span className="text-[15px] font-bold">Installer sur {i.label}</span>
                  <span className="text-xs text-muted-foreground">{i.detail}</span>
                </span>
              </a>
              <p className="text-xs leading-normal text-muted-foreground">{i.help}</p>
            </li>
          ))}
        </ul>
        <BridgeDevices devices={devices} />
      </div>
    </section>
  );
}
