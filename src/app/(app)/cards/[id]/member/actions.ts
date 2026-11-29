"use server";

import { revalidatePath } from "next/cache";
import type { NewMemberInput } from "@/lib/member";
import { adminAction } from "@/server/action-result";
import { updateMember } from "@/server/services/members";

export async function updateMemberAction(cardId: string, memberId: string, input: NewMemberInput) {
  return adminAction(async () => {
    await updateMember(memberId, input);
    revalidatePath(`/cards/${cardId}`);
  });
}
