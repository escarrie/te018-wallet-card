import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cards, members, users } from "@/db/schema";
import { formatSections } from "@/lib/domain";
import { memberFullName, memberPlainName, memberShortName } from "@/lib/member";

/** En-tête léger d'une carte pour les écrans d'opération (« Léo · Éclaireurs », ou « Renard · Éclaireurs » avec un totem). */
export async function getCardHeader(id: string) {
  const [row] = await db
    .select({
      id: cards.id,
      uid: cards.uid,
      number: cards.number,
      status: cards.status,
      balanceCents: cards.balanceCents,
      member: members,
    })
    .from(cards)
    .leftJoin(members, eq(members.id, cards.memberId))
    .where(eq(cards.id, id));
  if (!row) return null;
  const m = row.member;
  const shortName = memberShortName(m);
  const holder = m ? [shortName, formatSections(m.sections)].filter(Boolean).join(" · ") : "Aucun détenteur";
  const fullName = memberFullName(m) ?? "Aucun détenteur";
  return {
    id: row.id,
    uid: row.uid,
    number: row.number,
    status: row.status,
    balanceCents: row.balanceCents,
    holder,
    fullName,
    /** Totem s'il existe, sinon prénom (règle « totem à la place du prénom »). */
    shortName,
    hasMember: Boolean(m),
    /** Texte de gravure proposé (totem, sinon « Prénom Nom »). */
    engravingName: memberPlainName(m),
    sections: m?.sections ?? [],
  };
}

/** Infos de blocage (écran « Carte bloquée ») : motif, précision, date, auteur. */
export async function getBlockInfo(id: string) {
  const [row] = await db
    .select({
      blockedAt: cards.blockedAt,
      reason: cards.blockReason,
      note: cards.blockNote,
      by: users.name,
      username: users.username,
    })
    .from(cards)
    .leftJoin(users, eq(users.id, cards.blockedBy))
    .where(eq(cards.id, id));
  return row
    ? { blockedAt: row.blockedAt, reason: row.reason, note: row.note, by: row.username ?? row.by ?? null }
    : null;
}
