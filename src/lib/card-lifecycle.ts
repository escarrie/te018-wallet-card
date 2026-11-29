/** Étapes du parcours « carte perdue » (panneau de contexte tablette / PC). */
export const LOST_STEPS = [
  "Bloquer l'ancienne carte",
  "Vendre une nouvelle carte",
  "Scanner la nouvelle carte",
  "Transférer le solde",
];

/** Montants de la clôture d'une carte (maquette Restitution). */
export function closeTotals(input: {
  motive: "returned" | "left";
  destination: "refund" | "unit";
  balanceCents: number;
  returnRefundCents: number;
}) {
  const reprise = input.motive === "returned" ? input.returnRefundCents : 0;
  const refund = input.destination === "refund" ? input.balanceCents : 0;
  const toUnit = input.destination === "unit" ? input.balanceCents : 0;
  return { reprise, refund, toUnit, total: reprise + refund };
}
