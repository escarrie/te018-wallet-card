import "server-only";
import { eq } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { operations } from "@/db/schema";
import { DomainError } from "@/server/errors";

export interface OperationContext {
  /** UUID généré par le client à l'ouverture de l'écran (clé d'idempotence). */
  opId: string;
  /** Compte à l'origine de l'opération (null = job automatique). */
  userId: string | null;
}

export type Replayable<T> = T & { replayed: boolean };

/**
 * Exécute une opération métier dans UNE transaction SQL, de façon idempotente :
 * 1. `INSERT INTO operations … ON CONFLICT DO NOTHING` (un rejeu concurrent attend la fin du premier) ;
 * 2. si l'opération existe déjà → renvoie son résultat enregistré, sans rien réécrire ;
 * 3. sinon exécute `fn`, puis enregistre son résultat (JSON) sur la ligne d'opération.
 */
export async function runOperation<T extends Record<string, unknown>>(
  kind: string,
  ctx: OperationContext,
  fn: (tx: Tx, groupId: string) => Promise<T>,
): Promise<Replayable<T>> {
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(operations)
      .values({ id: ctx.opId, kind, userId: ctx.userId })
      .onConflictDoNothing()
      .returning({ id: operations.id });

    if (inserted.length === 0) {
      const [existing] = await tx.select().from(operations).where(eq(operations.id, ctx.opId));
      if (!existing || existing.kind !== kind || existing.result === null) {
        throw new DomainError("OPERATION_CONFLICT", { opId: ctx.opId, kind });
      }
      return { ...(existing.result as T), replayed: true };
    }

    const result = await fn(tx, ctx.opId);
    await tx.update(operations).set({ result }).where(eq(operations.id, ctx.opId));
    return { ...result, replayed: false };
  });
}
