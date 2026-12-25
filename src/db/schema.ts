import { relations, sql } from "drizzle-orm";
import {
  customType,
  date,
  real,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { BlockColor } from "@/domain";

/** Everyone is a "user"; an "admin" also gets the content screen. */
export const USER_ROLES = ["user", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  // Defaulted in the database, because better-auth writes this row on sign-up
  // and knows nothing about the column.
  role: text("role").$type<UserRole>().notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    issuer: text("issuer"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("account_user_id_idx").on(table.userId),
    uniqueIndex("account_provider_account_idx").on(table.providerId, table.accountId),
  ],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const blocks = pgTable(
  "blocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    typeId: text("type_id").notNull(),
    category: text("category").notNull(),
    color: jsonb("color").$type<BlockColor>().notNull(),
    secondaryColor: jsonb("secondary_color").$type<BlockColor>(),
    fit: text("fit"),
    variant: text("variant"),
    material: text("material"),
    pattern: text("pattern").default("solid").notNull(),
    patternColor: jsonb("pattern_color").$type<BlockColor>(),
    weight: text("weight"),
    effectiveWeight: text("effective_weight").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    nickname: text("nickname"),
    notes: text("notes"),
    warmth: integer("warmth").notNull(),
    formality: integer("formality").notNull(),
    seasons: text("seasons").array().notNull(),
    label: text("label").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    index("blocks_user_archived_idx").on(table.userId, table.archivedAt),
    index("blocks_user_category_idx").on(table.userId, table.category),
  ],
);

/**
 * One row per `Idempotency-Key` a client sent with `POST /api/v1/blocks`, so a
 * retried save (lost response, app killed mid-request) returns the first
 * result instead of storing the pieces twice. Written in the same transaction
 * as the blocks it describes.
 */
export const apiIdempotency = pgTable(
  "api_idempotency",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    /** Hash of the request body, to refuse a key reused for different input. */
    requestHash: text("request_hash").notNull(),
    /** The `{ created, failed }` answer, replayed verbatim. */
    response: jsonb("response"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.key] })],
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  blocks: many(blocks),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));

export const blocksRelations = relations(blocks, ({ one }) => ({
  user: one(user, { fields: [blocks.userId], references: [user.id] }),
}));

/* ------------------------------------------------------------------ */
/* Phase 2: styles, generations, looks, feedback                        */
/* ------------------------------------------------------------------ */

/** A style the user actually wears, e.g. "Clean minimal", "Streetwear". */
export const styles = pgTable(
  "styles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** How it looks, in the user's words. Sent to the model verbatim. */
    description: text("description").notNull().default(""),
    /** Optional hard rules, one per line: "never tuck tees", "no logos". */
    rules: text("rules"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [index("styles_user_idx").on(table.userId, table.archivedAt)],
);

/** One generation call: request in, outfits out. Kept for history and learning. */
export const generations = pgTable(
  "generations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** GenerationRequest from src/domain/outfit.ts */
    request: jsonb("request").notNull(),
    /** Outfit[] from src/domain/outfit.ts */
    outfits: jsonb("outfits").notNull(),
    filteredOutCount: integer("filtered_out_count").notNull().default(0),
    model: text("model").notNull(),
    usage: jsonb("usage"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("generations_user_created_idx").on(table.userId, table.createdAt)],
);

/** A saved outfit ("look"). */
export const looks = pgTable(
  "looks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** OutfitSlots from src/domain/outfit.ts */
    slots: jsonb("slots").notNull(),
    why: text("why").notNull().default(""),
    tip: text("tip"),
    styleId: uuid("style_id").references(() => styles.id, { onDelete: "set null" }),
    occasion: text("occasion"),
    /** WeatherSnapshot at save time, if any. */
    weather: jsonb("weather"),
    generationId: uuid("generation_id").references(() => generations.id, { onDelete: "set null" }),
    /** Outfit.id at save time, so saving the same card twice is one look. */
    outfitId: text("outfit_id"),
    wornCount: integer("worn_count").notNull().default(0),
    lastWornAt: timestamp("last_worn_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    index("looks_user_idx").on(table.userId, table.archivedAt),
    uniqueIndex("looks_user_outfit_idx")
      .on(table.userId, table.outfitId)
      .where(sql`${table.archivedAt} is null and ${table.outfitId} is not null`),
  ],
);

/**
 * A trip to pack for: where, when, the weather per day, and the plan (the
 * suitcase and an outfit a day). Shapes live in src/domain/trip.ts. The plan
 * is null until packed; a style deleted later leaves `options.styleId`
 * pointing nowhere, which the planner ignores.
 */
export const trips = pgTable(
  "trips",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** TripPlace */
    place: jsonb("place").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    /** TripOptions */
    options: jsonb("options").notNull(),
    /** TripDayWeather[] */
    weather: jsonb("weather").notNull().default([]),
    /** TripPlan, or null until packed */
    plan: jsonb("plan"),
    model: text("model"),
    usage: jsonb("usage"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("trips_user_start_idx").on(table.userId, table.startDate)],
);

/** Feedback signal: saved, liked, disliked (+reason), worn, swapped. Feeds taste memory in phase 3. */
export const outfitEvents = pgTable(
  "outfit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    /** Snapshot of the outfit (Outfit from src/domain/outfit.ts) at event time. */
    outfit: jsonb("outfit").notNull(),
    reason: text("reason"),
    /** For swapped: { slot, fromId, toId } */
    detail: jsonb("detail"),
    styleId: uuid("style_id").references(() => styles.id, { onDelete: "set null" }),
    occasion: text("occasion"),
    generationId: uuid("generation_id").references(() => generations.id, { onDelete: "set null" }),
    lookId: uuid("look_id").references(() => looks.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("outfit_events_user_created_idx").on(table.userId, table.createdAt),
    index("outfit_events_generation_idx").on(table.generationId),
    index("outfit_events_look_idx").on(table.lookId),
  ],
);

/* ------------------------------------------------------------------ */
/* Phase 3: taste memory                                                */
/* ------------------------------------------------------------------ */

/**
 * Learned + user-stated taste notes. One row per (user, style) plus one
 * overall row with style_id null. Lines are TasteLine[] (src/lib/taste).
 */
export const tasteNotes = pgTable(
  "taste_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    styleId: uuid("style_id").references(() => styles.id, { onDelete: "cascade" }),
    /** Things this person tends to like. TasteLine[] */
    lines: jsonb("lines").notNull().default([]),
    /** Things to avoid. TasteLine[] */
    avoid: jsonb("avoid").notNull().default([]),
    /** Learned lines the person deleted, newest first: never learned again. TasteLine[] */
    dismissed: jsonb("dismissed").notNull().default([]),
    /** Number of outfit_events that had been considered at the last refresh. */
    eventCount: integer("event_count").notNull().default(0),
    lastRefreshedAt: timestamp("last_refreshed_at", { withTimezone: true }),
    /** Claimed before a refresh calls the model, so two events never both pay. */
    refreshStartedAt: timestamp("refresh_started_at", { withTimezone: true }),
    model: text("model"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("taste_notes_user_style_idx").on(table.userId, sql`coalesce(${table.styleId}, '00000000-0000-0000-0000-000000000000'::uuid)`),
  ],
);

/* ------------------------------------------------------------------ */
/* Phase 4: inspiration pictures                                        */
/* ------------------------------------------------------------------ */

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/** A picture of an outfit, abstracted into blocks and matched to the closet. */
export const inspos = pgTable(
  "inspos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sourceUrl: text("source_url"),
    /** Resized JPEG/WebP, max ~1024px long side. */
    image: bytea("image").notNull(),
    /** sha256 of `image`, hex: the same picture added twice is one inspo. */
    imageHash: text("image_hash"),
    mime: text("mime").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    /** InspoAnalysis from src/domain/inspo.ts, null until analysed. */
    analysis: jsonb("analysis"),
    /** InspoMatch from src/domain/inspo.ts. */
    match: jsonb("match"),
    /** Why the last analysis failed, null when it worked or never ran. */
    analysisError: text("analysis_error"),
    analysisAttempts: integer("analysis_attempts").notNull().default(0),
    styleId: uuid("style_id").references(() => styles.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("inspos_user_created_idx").on(table.userId, table.createdAt),
    index("inspos_style_idx").on(table.styleId),
    index("inspos_user_hash_idx").on(table.userId, table.imageHash),
  ],
);

/* ------------------------------------------------------------------ */
/* Settings and content management                                     */
/* ------------------------------------------------------------------ */

/** Per-user settings, one row per user. Shapes live in src/lib/settings. */
export const settings = pgTable("settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** LlmSettings: provider, per-task model ids, effort. */
  llm: jsonb("llm").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * User-defined categories on top of the built-in ones. `role` is the built-in
 * Category that drives outfit slots and weather logic (a "Jewelry" category
 * has role "accessory").
 */
export const customCategories = pgTable(
  "custom_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Stable slug used as categoryId on piece types, e.g. "jewelry". */
    slug: text("slug").notNull(),
    label: text("label").notNull(),
    hint: text("hint").notNull().default(""),
    role: text("role").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("custom_categories_user_slug_idx").on(table.userId, table.slug)],
);

/** User-defined piece types. Same shape as a built-in PieceType, stored as data. */
export const customPieceTypes = pgTable(
  "custom_piece_types",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Stable slug used as typeId on blocks, e.g. "kimono". Must not collide with built-ins. */
    slug: text("slug").notNull(),
    /** Built-in category id or a custom category slug. */
    categoryId: text("category_id").notNull(),
    /** Built-in Category role for outfit logic. */
    role: text("role").notNull(),
    label: text("label").notNull(),
    plural: text("plural").notNull(),
    fitOptions: text("fit_options").array(),
    variantOptions: text("variant_options").array(),
    materialOptions: text("material_options").array().notNull(),
    patternOptions: text("pattern_options").array().notNull(),
    suggestedColors: text("suggested_colors").array().notNull(),
    defaultWeight: text("default_weight").notNull(),
    baseWarmth: real("base_warmth").notNull(),
    baseFormality: real("base_formality").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("custom_piece_types_user_slug_idx").on(table.userId, table.slug)],
);

/**
 * Garment art per piece type: uploaded or generated SVG (normalized to the
 * --icon-fill / --icon-fill-2 / --icon-stroke convention). Overrides the
 * built-in art when present; custom types have no art without a row here.
 */
export const pieceArt = pgTable(
  "piece_art",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    typeId: text("type_id").notNull(),
    /** Optional variant this art is for (e.g. "high-top"). */
    variant: text("variant"),
    /** Normalized inner SVG markup + viewBox. */
    viewBox: text("view_box").notNull(),
    body: text("body").notNull(),
    source: text("source").notNull(),
    /** Prompt/model used when generated. */
    meta: jsonb("meta"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("piece_art_user_type_variant_idx").on(
      table.userId,
      table.typeId,
      sql`coalesce(${table.variant}, '')`,
    ),
  ],
);

/* ------------------------------------------------------------------ */
/* Phase 5: sharing, votes, usage limits                                */
/* ------------------------------------------------------------------ */

/**
 * A fit made public at /f/[id]. It holds a snapshot, never block ids: editing
 * or archiving a piece later must not change what somebody already shared, and
 * nicknames, notes and account details never leave the closet.
 */
export const sharedFits = pgTable(
  "shared_fits",
  {
    /** Short random slug, used in the URL. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** SharedPiece[] from src/domain/share.ts, in wearing order. */
    pieces: jsonb("pieces").notNull(),
    /** Backdrop id from src/domain/backdrops.ts. */
    backdrop: text("backdrop").notNull(),
    /** FitScore.total at share time. */
    score: integer("score").notNull(),
    /** First name shown on the page, if the owner chose to show it. */
    byline: text("byline"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [index("shared_fits_user_idx").on(table.userId, table.createdAt)],
);

/** One vote per visitor per shared fit: "wear" or "change". */
export const fitVotes = pgTable(
  "fit_votes",
  {
    fitId: text("fit_id")
      .notNull()
      .references(() => sharedFits.id, { onDelete: "cascade" }),
    /** Random id from the visitor's cookie. No IP, no account. */
    voterId: text("voter_id").notNull(),
    vote: text("vote").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.fitId, table.voterId] })],
);

/**
 * Fit of the week: one entry per person per week, pointing at a shared fit. The
 * theme is not stored, it follows from the week (src/domain/challenge.ts).
 */
export const challengeEntries = pgTable(
  "challenge_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** ISO week in UTC, e.g. "2026-W52". */
    week: text("week").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    fitId: text("fit_id")
      .notNull()
      .references(() => sharedFits.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("challenge_entries_week_user_idx").on(table.week, table.userId),
    index("challenge_entries_fit_idx").on(table.fitId),
  ],
);

/** One head-to-head: this person preferred `winner` over `loser`. */
export const challengeVotes = pgTable(
  "challenge_votes",
  {
    week: text("week").notNull(),
    voterId: text("voter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    winnerId: uuid("winner_id")
      .notNull()
      .references(() => challengeEntries.id, { onDelete: "cascade" }),
    loserId: uuid("loser_id")
      .notNull()
      .references(() => challengeEntries.id, { onDelete: "cascade" }),
    /** Both entry ids in order, so a pair counts once per person whichever side won. */
    pair: text("pair").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.voterId, table.pair] }),
    index("challenge_votes_week_idx").on(table.week),
    index("challenge_votes_winner_idx").on(table.winnerId),
    index("challenge_votes_loser_idx").on(table.loserId),
  ],
);

/** "This does not belong here." Three separate reports hide an entry. */
export const challengeReports = pgTable(
  "challenge_reports",
  {
    entryId: uuid("entry_id")
      .notNull()
      .references(() => challengeEntries.id, { onDelete: "cascade" }),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.entryId, table.reporterId] })],
);

/** Calls made per scope, kind and UTC day. Scope is a user id, or "*" for everyone. */
export const usageCounters = pgTable(
  "usage_counters",
  {
    scope: text("scope").notNull(),
    kind: text("kind").notNull(),
    /** yyyy-mm-dd, UTC. */
    day: text("day").notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.scope, table.kind, table.day] })],
);
