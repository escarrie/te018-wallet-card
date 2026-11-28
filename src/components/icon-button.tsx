import Link from "next/link";
import { cn } from "@/lib/utils";

const base =
  "flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-foreground transition-colors hover:bg-muted";

/** Bouton/lien carré 44 px (retour, paramètres) des en-têtes. */
export function IconLink({
  href,
  label,
  children,
  className,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link href={href} aria-label={label} className={cn(base, className)}>
      {children}
    </Link>
  );
}

export function IconButton({
  label,
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} className={cn(base, className)} {...props}>
      {children}
    </button>
  );
}
