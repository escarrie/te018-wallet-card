import { DOMAIN_ERROR_MESSAGES, type DomainErrorCode } from "@/lib/errors";

/** Erreur métier typée : `code` est traduit en message FR côté UI. */
export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    public readonly details: Record<string, unknown> = {},
    message?: string,
  ) {
    super(message ?? DOMAIN_ERROR_MESSAGES[code]);
    this.name = "DomainError";
  }
}

export class InsufficientBalance extends DomainError {
  constructor(details: { balanceCents: number; requiredCents: number }) {
    super("INSUFFICIENT_BALANCE", details);
    this.name = "InsufficientBalance";
  }
}
export class CardNotActive extends DomainError {
  constructor(details: { status: string }) {
    super("CARD_NOT_ACTIVE", details);
    this.name = "CardNotActive";
  }
}
export class CardNotFound extends DomainError {
  constructor(details: Record<string, unknown> = {}) {
    super("CARD_NOT_FOUND", details);
    this.name = "CardNotFound";
  }
}
export class DuplicateUid extends DomainError {
  constructor(details: Record<string, unknown> = {}) {
    super("DUPLICATE_UID", details);
    this.name = "DuplicateUid";
  }
}
export class DuplicateNumber extends DomainError {
  constructor(details: Record<string, unknown> = {}) {
    super("DUPLICATE_NUMBER", details);
    this.name = "DuplicateNumber";
  }
}

/** Erreur Postgres de violation d'unicité (23505) sur une contrainte donnée ? */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = (err as { cause?: unknown })?.cause ?? err;
  const pg = e as { code?: string; constraint_name?: string };
  return pg?.code === "23505" && (!constraint || pg.constraint_name === constraint);
}
