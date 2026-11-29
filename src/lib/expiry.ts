import { addMonths, monthsBetween } from "./dates";

export interface ExpiryInfo {
  /** Date de dernière activité (dernière transaction, sinon création). */
  lastActivity: Date;
  /** Date à laquelle la carte expirera sans nouvelle transaction. */
  expiresAt: Date;
  monthsInactive: number;
  /** Mois restants avant expiration (arrondi inférieur, ≥ 0). */
  monthsLeft: number;
  /** Mois restants arrondis au supérieur, pour l'affichage (« expire dans 2 mois »), ≥ 1. */
  monthsLeftRounded: number;
  /** Alerte « expire bientôt » : dernière transaction + durée − alerte ≤ maintenant. */
  soon: boolean;
}

/** Calcule l'échéance de péremption d'une carte active (paramètres lus dans `settings`). */
export function computeExpiry(
  lastActivity: Date,
  settings: { expiry_months: number; expiry_alert_months: number },
  now: Date = new Date(),
): ExpiryInfo {
  const expiresAt = addMonths(lastActivity, settings.expiry_months);
  const alertFrom = addMonths(expiresAt, -settings.expiry_alert_months);
  return {
    lastActivity,
    expiresAt,
    monthsInactive: monthsBetween(lastActivity, now),
    monthsLeft: monthsBetween(now, expiresAt),
    monthsLeftRounded: Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / (30.44 * 86_400_000))),
    soon: settings.expiry_alert_months > 0 && now >= alertFrom && now < expiresAt,
  };
}
