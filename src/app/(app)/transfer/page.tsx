import { z } from "zod";
import { requireAdminPage } from "@/server/auth";
import { getCardHeader } from "@/server/queries/card-header";
import { TransferScreen } from "./transfer-screen";

export const metadata = { title: "Transfert entre cartes" };

const uuid = z.string().uuid();

/** `/transfer?from=&to=` : transfert entre deux cartes (source pré-remplie depuis la fiche). */
export default async function TransferPage({ searchParams }: PageProps<"/transfer">) {
  await requireAdminPage();
  const { from, to } = await searchParams;
  const load = (v: string | string[] | undefined) =>
    typeof v === "string" && uuid.safeParse(v).success ? getCardHeader(v) : Promise.resolve(null);
  const [src, dst] = await Promise.all([load(from), load(to)]);
  const validSrc = src && (src.status === "active" || src.status === "blocked") && src.balanceCents > 0 ? src : null;
  return <TransferScreen key={`${validSrc?.id ?? ""}-${dst?.id ?? ""}`} initialFrom={validSrc} initialTo={dst} />;
}
