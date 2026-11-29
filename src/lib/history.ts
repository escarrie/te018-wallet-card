/** Filtres de l'historique et du tableau de bord (dans l'URL), périodes et export CSV. Fonctions pures, testées. */
import { z } from "zod";
import { TRANSACTION_CATEGORIES } from "./transaction-display";

const TZ = "Europe/Brussels";

export const PERIODS = ["today", "7d", "month", "season", "all"] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABELS: Record<Period, string> = {
  today: "Aujourd'hui",
  "7d": "7 derniers jours",
  month: "Ce mois",
  season: "Cette saison",
  all: "Depuis le début",
};

/** Décalage (ms) de Bruxelles par rapport à UTC à un instant donné. */
function tzOffsetMs(d: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(d.getTime() / 1000) * 1000;
}

/** Minuit (heure de Bruxelles) du jour `y-m-d`, en instant UTC. */
export function brusselsMidnight(y: number, m: number, d: number): Date {
  const guess = new Date(Date.UTC(y, m - 1, d));
  return new Date(guess.getTime() - tzOffsetMs(guess));
}

function brusselsParts(now: Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(now)
    .split("-")
    .map(Number);
  return { y: p[0], m: p[1], d: p[2] };
}

/** Bornes `[from, to[` d'une période ; `from` null = sans borne. La saison scoute commence le 1er septembre. */
export function periodRange(period: Period, now: Date = new Date()): { from: Date | null; to: Date | null } {
  const { y, m, d } = brusselsParts(now);
  switch (period) {
    case "today":
      return { from: brusselsMidnight(y, m, d), to: null };
    case "7d":
      return { from: brusselsMidnight(y, m, d - 6), to: null };
    case "month":
      return { from: brusselsMidnight(y, m, 1), to: null };
    case "season":
      return { from: brusselsMidnight(m >= 9 ? y : y - 1, 9, 1), to: null };
    case "all":
      return { from: null, to: null };
  }
}

export const historyFiltersSchema = z.object({
  period: z.enum(PERIODS).catch("7d"),
  activity: z.string().uuid().optional().catch(undefined),
  type: z.enum(TRANSACTION_CATEGORIES).optional().catch(undefined),
  q: z
    .string()
    .trim()
    .max(60)
    .optional()
    .catch(undefined)
    .transform((v) => v || undefined),
  card: z.string().uuid().optional().catch(undefined),
  suspect: z
    .string()
    .optional()
    .catch(undefined)
    .transform((v) => v === "1"),
  cursor: z.string().max(100).optional().catch(undefined),
});
export type HistoryFilters = z.infer<typeof historyFiltersSchema>;

/** `searchParams` → filtres validés (valeurs inconnues ignorées). */
export function parseHistoryFilters(
  sp: Record<string, string | string[] | undefined>,
  defaults: { period?: Period } = {},
): HistoryFilters {
  const flat = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  return historyFiltersSchema.parse({ period: defaults.period, ...flat });
}

/** Filtres → query string (sans les valeurs par défaut), pour les liens et l'export. */
export function historyQuery(f: Partial<HistoryFilters>, patch: Partial<HistoryFilters> = {}): string {
  const all = { ...f, ...patch };
  const p = new URLSearchParams();
  if (all.period) p.set("period", all.period);
  if (all.activity) p.set("activity", all.activity);
  if (all.type) p.set("type", all.type);
  if (all.q) p.set("q", all.q);
  if (all.card) p.set("card", all.card);
  if (all.suspect) p.set("suspect", "1");
  if (all.cursor) p.set("cursor", all.cursor);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Curseur de pagination : `createdAt|id` de la dernière ligne (ordre décroissant). */
export function encodeCursor(createdAt: Date, id: string): string {
  return `${createdAt.toISOString()}|${id}`;
}
export function decodeCursor(cursor: string | undefined): { createdAt: Date; id: string } | null {
  if (!cursor) return null;
  const [iso, id] = cursor.split("|");
  const createdAt = new Date(iso);
  if (Number.isNaN(createdAt.getTime()) || !z.string().uuid().safeParse(id).success) return null;
  return { createdAt, id };
}

/** Montant CSV pour Excel FR : `-1,50` (pas de symbole, virgule décimale). */
export function csvAmount(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

/** Cellule CSV (séparateur `;`) : guillemets si nécessaire ; neutralise les formules (=, +, @, - non numérique). */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (typeof value === "string" && /^(?:[=+@\t\r]|-(?![\d,]+$))/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvLine(cells: (string | number | null | undefined)[]): string {
  return `${cells.map(csvCell).join(";")}\r\n`;
}

/** BOM UTF-8 : Excel détecte l'encodage. */
export const CSV_BOM = "﻿";

/** « Recharge (espèces) » → « Recharge · #042 (espèces) » : le numéro de carte reste visible même si la ligne est tronquée. */
export function withCardNumber(label: string, number: number): string {
  return label.replace(/^(.+?)(\s\(|\s·\s|$)/, `$1 · #${String(number).padStart(3, "0")}$2`);
}
