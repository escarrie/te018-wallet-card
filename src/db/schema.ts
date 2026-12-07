/**
 * Schéma Postgres (Drizzle).
 * Tables d'authentification : format attendu par Better Auth (adaptateur Drizzle, `usePlural`).
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import {
  BLOCK_REASONS,
  CARD_STATUSES,
  PAYMENT_METHODS,
  SECTIONS,
  STOCK_MOVEMENT_REASONS,
  TRANSACTION_TYPES,
} from "../lib/domain";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ─── Authentification (compte admin unique, pas de rôles) ───────────────────

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Email requis par Better Auth : tant qu'il n'est pas configuré, il vaut `…@scout-wallet.invalid`. */
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  username: text("username").unique(),
  displayUsername: text("display_username"),
  mustChangeCredentials: boolean("must_change_credentials").notNull().default(false),
  ...timestamps,
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (t) => [index("accounts_user_id_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

// ─── Enums ──────────────────────────────────────────────────────────────────

export const cardStatusEnum = pgEnum("card_status", CARD_STATUSES);
export const blockReasonEnum = pgEnum("block_reason", BLOCK_REASONS);
export const sectionEnum = pgEnum("section", SECTIONS);
export const transactionTypeEnum = pgEnum("transaction_type", TRANSACTION_TYPES);
export const paymentMethodEnum = pgEnum("payment_method", PAYMENT_METHODS);
export const stockMovementReasonEnum = pgEnum("stock_movement_reason", STOCK_MOVEMENT_REASONS);
export const assignmentEndReasonEnum = pgEnum("assignment_end_reason", ["returned", "left", "lost", "expired"]);

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// ─── Membres (les « jeunes ») ───────────────────────────────────────────────

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Prénom et nom vont ensemble (les deux ou aucun) ; sinon le totem identifie le jeune (plan 21). */
    firstName: text("first_name"),
    lastName: text("last_name"),
    totem: text("totem"),
    /** Sections du membre (une carte peut être liée à plusieurs sections : fratrie, animateur…). */
    sections: sectionEnum("sections")
      .array()
      .notNull()
      .default(sql`'{}'::section[]`),
    parentName: text("parent_name"),
    parentPhone: text("parent_phone"),
    parentEmail: text("parent_email"),
    active: boolean("active").notNull().default(true),
    leftAt: timestamp("left_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [
    index("members_name_idx").on(t.lastName, t.firstName),
    check(
      "members_identity_chk",
      sql`(${t.firstName} IS NOT NULL AND ${t.lastName} IS NOT NULL) OR ${t.totem} IS NOT NULL`,
    ),
    check("members_name_pair_chk", sql`(${t.firstName} IS NULL) = (${t.lastName} IS NULL)`),
  ],
);

// ─── Cartes ─────────────────────────────────────────────────────────────────

export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** UID normalisé (hex minuscules sans séparateur). */
    uid: text("uid").notNull().unique(),
    /** Numéro gravé (#042 → 42). */
    number: integer("number").notNull().unique(),
    status: cardStatusEnum("status").notNull().default("in_stock"),
    engraved: boolean("engraved").notNull().default(false),
    engravingText: varchar("engraving_text", { length: 20 }),
    memberId: uuid("member_id").references(() => members.id),
    /** Cache du solde (source de vérité : le journal `transactions`, cf. verifyBalances). */
    balanceCents: integer("balance_cents").notNull().default(0),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    blockedAt: timestamp("blocked_at", { withTimezone: true }),
    blockedBy: text("blocked_by").references(() => users.id),
    blockReason: blockReasonEnum("block_reason"),
    blockNote: text("block_note"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    /** Jeton opaque du lien public `/s/<jeton>` inscrit sur la carte (plan 20). Jamais l'UID ni le numéro. */
    publicToken: text("public_token")
      .notNull()
      .unique()
      .default(sql`replace(gen_random_uuid()::text, '-', '')`),
    /** Lien en vigueur inscrit et relu sur la carte ; nul tant qu'il reste à programmer. */
    linkWrittenAt: timestamp("link_written_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [
    check("cards_balance_non_negative", sql`${t.balanceCents} >= 0`),
    check("cards_number_positive", sql`${t.number} > 0`),
    index("cards_status_idx").on(t.status),
    index("cards_last_used_at_idx").on(t.lastUsedAt),
    index("cards_member_id_idx").on(t.memberId),
  ],
);

/** Historique des détenteurs (une carte en stock peut être réattribuée). */
export const cardAssignments = pgTable(
  "card_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endReason: assignmentEndReasonEnum("end_reason"),
  },
  (t) => [
    index("card_assignments_card_idx").on(t.cardId),
    // Une seule attribution en cours par carte.
    uniqueIndex("card_assignments_open_uq")
      .on(t.cardId)
      .where(sql`${t.endedAt} IS NULL`),
  ],
);

// ─── Catalogue ──────────────────────────────────────────────────────────────

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  color: text("color"),
  icon: text("icon"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt,
});

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id),
    name: text("name").notNull(),
    costCents: integer("cost_cents").notNull().default(0),
    priceCents: integer("price_cents").notNull(),
    imageUrl: text("image_url"),
    /** Sections du produit (plan 22) : aucune = produit « Unité », commun à toutes. Ne restreint pas la vente. */
    sections: sectionEnum("sections")
      .array()
      .notNull()
      .default(sql`'{}'::section[]`),
    /** Stock en quantité (plan 25) : null = non suivi (vente illimitée). Cache de `stock_movements`. */
    stockQuantity: integer("stock_quantity"),
    /**
     * Fusion (plan 27) : produit absorbé par un autre. Le journal n'est jamais réécrit ; les rapports résolvent
     * `coalesce(merged_into_id, id)`. Toujours à un seul niveau (les chaînes sont aplaties à la fusion).
     */
    mergedIntoId: uuid("merged_into_id").references((): AnyPgColumn => products.id),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt,
  },
  (t) => [
    check("products_cost_non_negative", sql`${t.costCents} >= 0`),
    check("products_price_non_negative", sql`${t.priceCents} >= 0`),
    check("products_stock_non_negative", sql`${t.stockQuantity} >= 0`),
    check("products_not_merged_into_self", sql`${t.mergedIntoId} <> ${t.id}`),
    index("products_category_idx").on(t.categoryId),
  ],
);

// ─── Activités (points de vente) ────────────────────────────────────────────

export const activities = pgTable("activities", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  startsOn: date("starts_on"),
  endsOn: date("ends_on"),
  isOpen: boolean("is_open").notNull().default(false),
  createdAt,
});

export const activityProducts = pgTable(
  "activity_products",
  {
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
  },
  (t) => [primaryKey({ columns: [t.activityId, t.productId] })],
);

/**
 * Sections d'une activité et leur part de l'argent (plan 26), en points de base (10 000 = 100 %).
 * Somme ≤ 10 000 (vérifiée par le service) ; le reste revient à l'Unité. Aucune ligne = activité de l'Unité.
 */
export const activitySections = pgTable(
  "activity_sections",
  {
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    section: sectionEnum("section").notNull(),
    shareBp: integer("share_bp").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.activityId, t.section] }),
    check("activity_sections_share_range", sql`${t.shareBp} BETWEEN 0 AND 10000`),
  ],
);

// ─── Journal des opérations (append-only) ───────────────────────────────────

/**
 * Registre d'idempotence : une ligne par opération métier, `id` = UUID généré par le client.
 * Un rejeu (double clic, retry réseau) retrouve l'opération et renvoie son résultat sans rien réécrire.
 */
export const operations = pgTable("operations", {
  id: uuid("id").primaryKey(),
  kind: text("kind").notNull(),
  result: jsonb("result"),
  userId: text("user_id").references(() => users.id),
  createdAt,
});

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id").references(() => cards.id),
    type: transactionTypeEnum("type").notNull(),
    /** Effet signé sur le solde de la carte (ou sur la caisse pour les types hors solde). */
    amountCents: integer("amount_cents").notNull(),
    /** Coût pour l'unité au moment de l'opération (`card_sale` : coût d'achat de la carte ; null = sans objet). */
    costCents: integer("cost_cents"),
    /** Solde de la carte après l'opération (null pour les mouvements hors solde). */
    balanceAfterCents: integer("balance_after_cents"),
    /** null = job automatique (péremption). */
    userId: text("user_id").references(() => users.id),
    relatedCardId: uuid("related_card_id").references(() => cards.id),
    activityId: uuid("activity_id").references(() => activities.id),
    paymentMethod: paymentMethodEnum("payment_method"),
    note: text("note"),
    suspicious: boolean("suspicious").notNull().default(false),
    /** Opération d'origine (regroupe les lignes d'une même opération). */
    groupId: uuid("group_id").references(() => operations.id),
    createdAt,
  },
  (t) => [
    index("transactions_card_created_idx").on(t.cardId, t.createdAt),
    index("transactions_created_idx").on(t.createdAt),
    index("transactions_type_idx").on(t.type),
    index("transactions_group_idx").on(t.groupId),
    index("transactions_activity_idx").on(t.activityId),
  ],
);

export const transactionItems = pgTable(
  "transaction_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    /** Snapshot du nom au moment de la vente. */
    productName: text("product_name").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    unitCostCents: integer("unit_cost_cents").notNull(),
  },
  (t) => [
    check("transaction_items_quantity_positive", sql`${t.quantity} > 0`),
    index("transaction_items_tx_idx").on(t.transactionId),
    index("transaction_items_product_idx").on(t.productId),
  ],
);

/**
 * Journal des mouvements de stock (plan 25), en ajout seul comme `transactions` : jamais d'UPDATE ni de DELETE.
 * `products.stock_quantity` = somme des `delta` du produit.
 */
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    delta: integer("delta").notNull(),
    reason: stockMovementReasonEnum("reason").notNull(),
    quantityAfter: integer("quantity_after").notNull(),
    transactionId: uuid("transaction_id").references(() => transactions.id),
    userId: text("user_id").references(() => users.id),
    note: text("note"),
    createdAt,
  },
  (t) => [
    check("stock_movements_delta_non_zero", sql`${t.delta} <> 0`),
    check("stock_movements_after_non_negative", sql`${t.quantityAfter} >= 0`),
    index("stock_movements_product_created_idx").on(t.productId, t.createdAt),
  ],
);

// ─── Paramètres ─────────────────────────────────────────────────────────────

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text("updated_by").references(() => users.id),
});

// ─── Passerelles NFC appairées (plan 20) ────────────────────────────────────

/** Ordinateur équipé de la passerelle ACR122U : authentifié par un jeton d'appareil (seul son hash est stocké). */
export const bridgeDevices = pgTable("bridge_devices", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt,
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});
