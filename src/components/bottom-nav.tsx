"use client";

import { LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "@/app/(auth)/actions";
import { BOTTOM_NAV_MORE, BOTTOM_NAV_TABS, isNavActive } from "@/components/nav-links";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { shouldShowBottomNav } from "@/lib/navigation";
import { cn } from "@/lib/utils";

function Badge({ count }: { count?: number }) {
  if (!count) return null;
  return (
    <span
      aria-label={`${count} alerte${count > 1 ? "s" : ""}`}
      className="absolute -top-1 left-1/2 ml-2 min-w-[18px] rounded-full bg-brand-red px-1 py-px text-center text-[11px] leading-4 font-bold text-white"
    >
      {count}
    </span>
  );
}

const tab =
  "relative flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 text-[11px] leading-none font-semibold transition-colors";

/**
 * Barre de navigation du bas (mobile < 768 px, plan 23) : 4 onglets directs + « Plus » (feuille).
 * Masquée sur les écrans de tâche (`shouldShowBottomNav`). Un espaceur réserve sa hauteur en fin de contenu.
 */
export function BottomNav({ badges }: { badges?: Partial<Record<string, number>> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  // Changement de page : on referme la feuille « Plus ».
  if (open && openedAt !== pathname) setOpen(false);
  if (!shouldShowBottomNav(pathname)) return null;

  const moreActive = BOTTOM_NAV_MORE.some((l) => isNavActive(pathname, l.href, l.exact));
  return (
    <>
      <div aria-hidden className="h-(--bottom-nav-h) shrink-0 md:hidden" />
      <nav
        aria-label="Navigation principale"
        data-testid="bottom-nav"
        className="fixed inset-x-0 bottom-0 z-40 bg-primary-strong pr-(--safe-right) pb-(--bottom-nav-pad) pl-(--safe-left) text-white shadow-[0_-4px_16px_rgba(15,34,89,0.18)] md:hidden"
      >
        <ul className="flex h-16 items-stretch gap-1.5 px-3 pt-2 pb-1.5">
          {BOTTOM_NAV_TABS.map(({ href, short, label, icon: Icon, exact }) => {
            const active = isNavActive(pathname, href, exact);
            return (
              <li key={href} className="flex flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  aria-label={label}
                  className={cn(
                    tab,
                    active ? "bg-white text-primary-strong" : "text-on-primary-muted hover:text-white",
                  )}
                >
                  <span className="relative">
                    <Icon className="size-[22px]" aria-hidden />
                  </span>
                  <span aria-hidden>{short}</span>
                  <Badge count={badges?.[href]} />
                </Link>
              </li>
            );
          })}
          <li className="flex flex-1">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-current={moreActive ? "page" : undefined}
              onClick={() => {
                setOpenedAt(pathname);
                setOpen(true);
              }}
              className={cn(
                tab,
                moreActive ? "bg-white text-primary-strong" : "text-on-primary-muted hover:text-white",
              )}
            >
              <Menu className="size-[22px]" aria-hidden />
              <span>Plus</span>
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="rounded-t-3xl px-4 pt-3 pb-[calc(16px+var(--safe-bottom))] md:hidden"
        >
          <div aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-border" />
          <SheetTitle className="px-2 text-[13px] font-bold tracking-[1px] text-muted-foreground uppercase">
            Plus
          </SheetTitle>
          <SheetDescription className="sr-only">Autres rubriques de l&apos;application</SheetDescription>
          <ul className="flex flex-col gap-1">
            {BOTTOM_NAV_MORE.map(({ href, label, icon: Icon, exact }) => {
              const active = isNavActive(pathname, href, exact);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex h-12 items-center gap-3 rounded-md px-3 text-base font-semibold",
                      active ? "bg-primary-soft text-primary-strong" : "hover:bg-muted",
                    )}
                  >
                    <Icon className="size-5" aria-hidden />
                    {label}
                  </Link>
                </li>
              );
            })}
            <li className="mt-1 border-t border-border pt-1">
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="flex h-12 w-full items-center gap-3 rounded-md px-3 text-base font-semibold text-danger hover:bg-muted"
                >
                  <LogOut className="size-5" aria-hidden />
                  Se déconnecter
                </button>
              </form>
            </li>
          </ul>
        </SheetContent>
      </Sheet>
    </>
  );
}
