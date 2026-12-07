import { NextResponse } from "next/server";
import { CSV_BOM, csvLine, parseHistoryFilters } from "@/lib/history";
import { EXPORT_HEADER, exportRows } from "@/lib/history-export";
import { CredentialsChangeRequiredError, requireAdmin, UnauthorizedError } from "@/server/auth";
import { iterateHistoryExport } from "@/server/queries/history";

/** Export CSV de l'historique (mêmes filtres que l'écran, une ligne par produit vendu) : `;`, montants `1,50`, BOM UTF-8 — Excel FR / LibreOffice. */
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
        controller.enqueue(encoder.encode(CSV_BOM + csvLine([...EXPORT_HEADER])));
        for await (const t of iterateHistoryExport({ ...filters, cursor: undefined })) {
          controller.enqueue(encoder.encode(exportRows(t).map(csvLine).join("")));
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
