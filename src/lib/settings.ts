/** Paramètres réglables (table `settings`) : clés, valeurs par défaut, validation. Jamais codés en dur ailleurs. */
import { z } from "zod";

export const settingsSchema = z.object({
  card_price_cents: z.number().int().min(0).max(100_00),
  engraving_price_cents: z.number().int().min(0).max(100_00),
  /** Coût d'achat d'une carte vierge (bois + puce) : marge sur la vente des cartes. */
  card_cost_cents: z.number().int().min(0).max(100_00),
  return_refund_cents: z.number().int().min(0).max(100_00),
  expiry_months: z.number().int().min(1).max(120),
  expiry_alert_months: z.number().int().min(0).max(24),
  dormant_months: z.number().int().min(1).max(120),
  suspicious_window_seconds: z.number().int().min(0).max(3600),
  /** Alerte « stock bas » (plan 25) : quantité à partir de laquelle un produit suivi est signalé ; 0 = désactivée. */
  low_stock_threshold: z.number().int().min(0).max(10_000),
  /** Mode développeur (plan 27) : ouvre des options de maintenance (fusion de produits…). Global, côté serveur. */
  developer_mode: z.boolean(),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;

export const SETTINGS_DEFAULTS: Settings = {
  card_price_cents: 300,
  engraving_price_cents: 200,
  card_cost_cents: 0,
  return_refund_cents: 100,
  expiry_months: 24,
  expiry_alert_months: 2,
  dormant_months: 12,
  suspicious_window_seconds: 10,
  low_stock_threshold: 5,
  developer_mode: false,
};
