"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SECTION_LABELS, SECTIONS, type Section, toggleSection } from "@/lib/domain";
import { formatBelgianPhone, IDENTITY_HINT, identityIssue } from "@/lib/member";
import { cn } from "@/lib/utils";
import { updateMemberAction } from "./actions";

const input =
  "h-12 w-full min-w-0 rounded-[14px] border-[1.5px] border-[#CDD2DB] bg-surface px-3.5 text-base outline-none focus:border-2 focus:border-primary aria-[invalid=true]:border-danger";

interface MemberValues {
  firstName: string | null;
  lastName: string | null;
  totem: string | null;
  sections: Section[];
  parentName: string | null;
  parentPhone: string | null;
  parentEmail: string | null;
}

/** Modification du jeune et du contact parent (même champs que l'étape 3 de la vente). */
export function MemberForm({ cardId, memberId, initial }: { cardId: string; memberId: string; initial: MemberValues }) {
  const router = useRouter();
  const [v, setV] = useState({
    firstName: initial.firstName ?? "",
    lastName: initial.lastName ?? "",
    totem: initial.totem ?? "",
    sections: initial.sections ?? [],
    parentName: initial.parentName ?? "",
    parentPhone: initial.parentPhone ? formatBelgianPhone(initial.parentPhone) : "",
    parentEmail: initial.parentEmail ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }));

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const issue = identityIssue(v);
        if (issue) {
          setErrors({ [issue.field]: issue.message });
          return;
        }
        setErrors({});
        start(async () => {
          const res = await updateMemberAction(cardId, memberId, v);
          if (!res.ok) {
            setErrors(res.fieldErrors ?? { form: res.error });
            return;
          }
          toast.success("Informations mises à jour");
          router.push(`/cards/${cardId}`);
          router.refresh();
        });
      }}
    >
      <section className="flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[17px] font-bold">Le jeune</h2>
          <p className="text-[13px] text-muted-foreground">{IDENTITY_HINT}</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              Prénom
              <input
                value={v.firstName}
                onChange={(e) => set({ firstName: e.target.value })}
                aria-invalid={Boolean(errors.firstName)}
                className={input}
              />
            </label>
            {errors.firstName && <span className="text-xs font-medium text-danger">{errors.firstName}</span>}
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              Nom
              <input
                value={v.lastName}
                onChange={(e) => set({ lastName: e.target.value })}
                aria-invalid={Boolean(errors.lastName)}
                className={input}
              />
            </label>
            {errors.lastName && <span className="text-xs font-medium text-danger">{errors.lastName}</span>}
          </div>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Totem
          <input
            value={v.totem}
            onChange={(e) => set({ totem: e.target.value })}
            aria-invalid={Boolean(errors.identity)}
            className={input}
          />
        </label>
        {errors.identity && (
          <p role="alert" className="text-sm font-medium text-danger">
            {errors.identity}
          </p>
        )}
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Section</legend>
          <div className="flex flex-wrap gap-2">
            {SECTIONS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={v.sections.includes(s)}
                onClick={() => set({ sections: toggleSection(v.sections, s) })}
                className={cn(
                  "h-11 rounded-full border-[1.5px] px-4 text-sm font-semibold",
                  v.sections.includes(s) ? "border-primary bg-primary text-white" : "border-[#CDD2DB] bg-surface",
                )}
              >
                {SECTION_LABELS[s]}
              </button>
            ))}
          </div>
        </fieldset>
      </section>
      <section className="flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-4">
        <h2 className="text-[17px] font-bold">Contact d&apos;un parent</h2>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Nom du parent
          <input value={v.parentName} onChange={(e) => set({ parentName: e.target.value })} className={input} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Téléphone
          <input
            type="tel"
            value={v.parentPhone}
            onChange={(e) => set({ parentPhone: e.target.value })}
            aria-invalid={Boolean(errors.parentPhone)}
            className={input}
          />
          {errors.parentPhone && <span className="text-xs font-medium text-danger">{errors.parentPhone}</span>}
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Email
          <input
            type="email"
            value={v.parentEmail}
            onChange={(e) => set({ parentEmail: e.target.value })}
            aria-invalid={Boolean(errors.parentEmail)}
            className={input}
          />
          {errors.parentEmail && <span className="text-xs font-medium text-danger">{errors.parentEmail}</span>}
        </label>
      </section>
      {errors.form && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {errors.form}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-auto h-[58px] rounded-xl bg-primary text-[17px] font-bold text-white disabled:opacity-60"
      >
        Enregistrer
      </button>
    </form>
  );
}
