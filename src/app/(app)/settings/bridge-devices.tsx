"use client";

import { Copy, Link2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { formatDate } from "@/lib/dates";
import { createBridgeDeviceAction, revokeBridgeDeviceAction } from "./actions";

export interface BridgeDeviceRow {
  id: string;
  name: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

/**
 * Appareils appairés (plan 20) : la passerelle ne programme le lien d'une carte qu'avec un jeton d'appareil valide.
 * Le jeton n'est affiché qu'à la création, dans le lien d'appairage.
 */
export function BridgeDevices({ devices }: { devices: BridgeDeviceRow[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [pair, setPair] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function create() {
    start(async () => {
      const res = await createBridgeDeviceAction(name || "Ordinateur de la caisse");
      if (!res.ok) return void toast.error(res.error);
      setPair(res.data.pairUrl);
      setName("");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3 border-t border-[#EEF0F4] pt-4" data-testid="bridge-devices">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-[15px] font-bold">Programmation du lien des cartes</h3>
        <p className="text-sm leading-normal text-muted-foreground">
          Appairez la passerelle pour qu&apos;elle inscrive sur chaque carte le lien de consultation du solde. Ouvrez le
          lien d&apos;appairage sur l&apos;ordinateur du lecteur, ou copiez-le dans le menu de la passerelle (« Coller
          le lien d&apos;appairage »).
        </p>
      </div>
      {devices.length > 0 && (
        <ul className="flex flex-col">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center gap-3 border-b border-[#EEF0F4] py-2.5 last:border-b-0">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold">{d.name}</span>
                <span className="text-xs text-muted-foreground">
                  Appairé le {formatDate(d.createdAt)}
                  {d.lastUsedAt ? ` · utilisé le ${formatDate(d.lastUsedAt)}` : " · jamais utilisé"}
                </span>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await revokeBridgeDeviceAction(d.id);
                    if (!res.ok) return void toast.error(res.error);
                    toast.success(`« ${d.name} » révoqué`);
                    router.refresh();
                  })
                }
                className="flex h-11 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-danger"
              >
                <Trash2 className="size-4" aria-hidden />
                Révoquer
              </button>
            </li>
          ))}
        </ul>
      )}
      {pair ? (
        <div className="flex flex-col gap-2 rounded-xl bg-primary-soft p-3 text-sm text-primary-strong" role="status">
          <b>Lien d&apos;appairage (affiché une seule fois)</b>
          <code className="rounded-md bg-surface p-2 text-xs break-all" data-testid="pair-url">
            {pair}
          </code>
          <div className="flex flex-wrap gap-2">
            <a
              href={pair}
              className="flex h-11 items-center gap-1.5 rounded-md bg-primary px-3 font-semibold text-white"
            >
              <Link2 className="size-4" aria-hidden />
              Ouvrir sur cet ordinateur
            </a>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(pair).then(() => toast.success("Lien copié"))}
              className="flex h-11 items-center gap-1.5 rounded-md border border-primary px-3 font-semibold"
            >
              <Copy className="size-4" aria-hidden />
              Copier
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Nom de l'ordinateur (ex. Mac du bar)"
            aria-label="Nom de l'ordinateur"
            className="h-12 min-w-0 flex-1 rounded-md border-[1.5px] border-[#CDD2DB] bg-surface px-3 text-[15px] outline-none focus:border-2 focus:border-primary"
          />
          <button
            type="button"
            onClick={create}
            disabled={pending}
            className="h-12 rounded-md bg-primary px-4 text-[15px] font-bold text-white disabled:opacity-60"
          >
            Appairer un ordinateur
          </button>
        </div>
      )}
    </div>
  );
}
