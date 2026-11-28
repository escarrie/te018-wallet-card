/** `make verify-balances` : recalcule les soldes depuis le journal et affiche les écarts. */
import { verifyBalances } from "@/server/services/verify";
import { formatCents } from "@/lib/money";

verifyBalances()
  .then(({ checked, discrepancies }) => {
    console.log(`${checked} carte(s) vérifiée(s)`);
    if (!discrepancies.length) console.log("✅ Aucun écart");
    for (const d of discrepancies) {
      console.log(`⚠️  #${d.number} : cache ${formatCents(d.cachedCents)} ≠ journal ${formatCents(d.journalCents)}`);
    }
    process.exit(discrepancies.length ? 1 : 0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(2);
  });
