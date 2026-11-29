import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cards, members } from "@/db/schema";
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
