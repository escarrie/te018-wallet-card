import "server-only";
import { and, asc, desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { cardAssignments, members } from "@/db/schema";

/** Recherche d'un membre actif (prénom, nom, totem) pour lui vendre une nouvelle carte. */
export async function searchMembers(q: string, limit = 8) {
  const term = q.trim();
  if (term.length < 2) return [];
  const like = `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  return db
    .select({
      id: members.id,
      firstName: members.firstName,
      lastName: members.lastName,
      totem: members.totem,
      sections: members.sections,
      parentName: members.parentName,
      activeCards: sql<number>`(select count(*)::int from cards c where c.member_id = "members"."id" and c.status = 'active')`,
    })
    .from(members)
    .where(
      and(
        eq(members.active, true),
        or(
          ilike(members.firstName, like),
          ilike(members.lastName, like),
          ilike(members.totem, like),
          ilike(sql`concat_ws(' ', ${members.firstName}, ${members.lastName})`, like),
        ),
      ),
    )
    .orderBy(sql`coalesce(${members.lastName}, ${members.totem})`, asc(members.firstName))
    .limit(limit);
}

export async function getMember(id: string) {
  const [row] = await db.select().from(members).where(eq(members.id, id));
  return row ?? null;
}

/** Dernière attribution terminée d'une carte (écran « carte en stock » : ancien détenteur, date de retour). */
export async function lastEndedAssignment(cardId: string) {
  const [row] = await db
    .select({
      endedAt: cardAssignments.endedAt,
      endReason: cardAssignments.endReason,
      firstName: members.firstName,
      lastName: members.lastName,
      totem: members.totem,
    })
    .from(cardAssignments)
    .innerJoin(members, eq(members.id, cardAssignments.memberId))
    .where(and(eq(cardAssignments.cardId, cardId), isNotNull(cardAssignments.endedAt)))
    .orderBy(desc(cardAssignments.endedAt))
    .limit(1);
  return row ?? null;
}

/**
 * Plus petit numéro de carte libre (suggestion à l'étape 2) : comble les trous
 * (ex. 1, 3, 18 utilisés → 2). Un numéro reste pris tant qu'une carte le porte,
 * quel que soit son statut (contrainte d'unicité).
 */
export async function nextFreeCardNumber(): Promise<number> {
  // postgres-js : `execute` renvoie directement le tableau des lignes.
  const [{ n }] = await db.execute<{ n: number }>(sql`
    select case
      when not exists (select 1 from cards where number = 1) then 1
      else (
        select min(c.number + 1) from cards c
        where not exists (select 1 from cards c2 where c2.number = c.number + 1)
      )
    end::int as n
  `);
  return Number(n);
}
