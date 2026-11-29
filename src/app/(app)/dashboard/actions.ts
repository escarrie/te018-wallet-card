"use server";

import { adminAction } from "@/server/action-result";
import { verifyBalances } from "@/server/services/verify";

/** « Vérifier les soldes » : recalcule chaque solde depuis le journal et liste les écarts. */
export async function verifyBalancesAction() {
  return adminAction(async () => verifyBalances());
}
