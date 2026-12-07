"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ToggleSwitch } from "@/components/toggle-switch";
import { DEVELOPER_OPTIONS } from "@/lib/developer-mode";
import { saveSettingsAction } from "./actions";

/** Bloc « Avancé » de Paramètres (plan 27) : interrupteur du mode développeur et options qu'il ouvre. */
export function AdvancedSection({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();

  function toggle(next: boolean) {
    setOn(next);
    start(async () => {
      const res = await saveSettingsAction({ developer_mode: next });
      if (!res.ok) {
        setOn(!next);
        toast.error(res.error);
        return;
      }
      toast.success(next ? "Mode développeur activé" : "Mode développeur désactivé");
      router.refresh();
    });
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="advanced-title" data-testid="advanced-section">
      <h2 id="advanced-title" className="text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">
        Avancé
      </h2>
      <div className="flex flex-col gap-3 rounded-[18px] border border-border bg-surface p-4">
        <div className="flex items-center gap-3">
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-bold">Mode développeur</span>
            <span className="text-[13px] text-muted-foreground">
              Options destinées à la maintenance. Certaines actions sont irréversibles.
            </span>
          </span>
          <ToggleSwitch checked={on} onChange={toggle} label="Mode développeur" disabled={pending} />
        </div>
        {on && (
          <div className="flex flex-col gap-2 rounded-lg bg-warning-soft p-3 text-sm" data-testid="developer-options">
            <span className="flex items-center gap-2 font-bold text-warning">
              <TriangleAlert className="size-4" aria-hidden />
              Options disponibles
            </span>
            <ul className="flex flex-col gap-1.5">
              {DEVELOPER_OPTIONS.map((o) => (
                <li key={o.id}>
                  <b>{o.label}</b> — {o.where}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
