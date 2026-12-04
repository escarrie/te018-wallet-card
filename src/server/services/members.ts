import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { members } from "@/db/schema";
import { type NewMemberInput, newMemberSchema } from "@/lib/member";
import { DomainError } from "@/server/errors";

/** Modification du jeune et du contact parent (bouton « Modifier » de la fiche). */
export async function updateMember(id: string, input: NewMemberInput) {
  const data = newMemberSchema.parse(input);
  const [row] = await db
    .update(members)
    .set({
      firstName: data.firstName ?? null,
      lastName: data.lastName ?? null,
      totem: data.totem ?? null,
      sections: data.sections,
      parentName: data.parentName ?? null,
      parentPhone: data.parentPhone ?? null,
      parentEmail: data.parentEmail ?? null,
    })
    .where(eq(members.id, id))
    .returning();
  if (!row) throw new DomainError("MEMBER_NOT_FOUND");
  return row;
}
