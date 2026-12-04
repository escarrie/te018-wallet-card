import { NextResponse } from "next/server";
import { formatDate, formatTime } from "@/lib/dates";
import { CSV_BOM, csvAmount, csvLine, parseHistoryFilters } from "@/lib/history";
import { transactionLabel } from "@/lib/transaction-label";
import { TRANSACTION_STYLES } from "@/lib/transaction-display";
import { CredentialsChangeRequiredError, requireAdmin, UnauthorizedError } from "@/server/auth";
import { iterateHistory } from "@/server/queries/history";
import { memberFullName } from "@/lib/member";

/** Export CSV de l'historique (mêmes filtres que l'écran) : `;`, montants `1,50`, BOM UTF-8 — Excel FR / LibreOffice. */
export async function GET(req: Request) {
  try {
    await requireAdmin();
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof CredentialsChangeRequiredError)
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    throw err;
  }
  const filters = parseHistoryFilters(Object.fromEntries(new URL(req.url).searchParams));
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(
          encoder.encode(
            CSV_BOM +
              csvLine([
                "Date",
                "Heure",
                "Type",
                "Carte",
                "Détenteur",
                "Détail",
                "Activité",
                "Utilisateur",
                "Montant (EUR)",
                "Solde après (EUR)",
                "Suspecte",
              ]),
          ),
        );
        for await (const r of iterateHistory({ ...filters, cursor: undefined })) {
          controller.enqueue(
            encoder.encode(
              csvLine([
                formatDate(r.createdAt),
                formatTime(r.createdAt, true),
                TRANSACTION_STYLES[r.type].category,
                r.cardNumber ? `#${String(r.cardNumber).padStart(3, "0")}` : "",
                memberFullName(r) ?? "",
                transactionLabel(r),
                r.activityName ?? "",
                r.username ?? "automatique",
                csvAmount(r.amountCents),
                r.balanceAfterCents === null ? "" : csvAmount(r.balanceAfterCents),
                r.suspicious ? "oui" : "",
              ]),
            ),
          );
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="historique-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
