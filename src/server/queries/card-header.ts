import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cards, members, users } from "@/db/schema";
import { SECTION_LABELS } from "@/lib/domain";

/** En-tête léger d'une carte pour les écrans d'opération (« Léo · Éclaireurs »). */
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
  const holder = m
    ? [m.firstName, m.section ? SECTION_LABELS[m.section] : null].filter(Boolean).join(" · ")
    : "Aucun détenteur";
  const fullName = m ? `${m.firstName} ${m.lastName}` : "Aucun détenteur";
  return {
    id: row.id,
    uid: row.uid,
    number: row.number,
    status: row.status,
    balanceCents: row.balanceCents,
    holder,
    fullName,
    firstName: m?.firstName ?? null,
    section: m?.section ?? null,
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
