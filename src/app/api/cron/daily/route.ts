import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/env";
import { expiringCount } from "@/server/queries/dashboard";
import { expireCards } from "@/server/services/expiry";

function authorized(req: Request): boolean {
  const secret = env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Tâches quotidiennes (péremption) — `Authorization: Bearer $CRON_SECRET`. Idempotent : relancer ne crée aucun doublon. */
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  const { expired } = await expireCards(new Date());
  return NextResponse.json({
    expired: expired.length,
    expiredBalanceCents: expired.reduce((s, c) => s + c.balanceCents, 0),
    expiringSoon: await expiringCount(),
  });
}
