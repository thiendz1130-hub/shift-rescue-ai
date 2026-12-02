import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const dataSourceEnum = pgEnum("data_source_enum", [
  "sample_demo",
  "pilot_test",
]);

export const shiftTypeEnum = pgEnum("shift_type_enum", [
  "morning",
  "lunch",
  "evening",
  "full_day",
]);

export const bundleModeEnum = pgEnum("bundle_mode_enum", [
  "discount_70",
  "donation",
]);

export const bundleStatusEnum = pgEnum("bundle_status_enum", [
  "available",
  "claimed",
  "expired",
]);

export const menuItems = pgTable(
  "menu_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dataSource: dataSourceEnum("data_source").notNull().default("pilot_test"),
    name: text("name").notNull(),
    category: text("category").notNull(),
    defaultUnitWeightKg: numeric("default_unit_weight_kg", {
      precision: 6,
      scale: 3,
    }).notNull(),
    unitCostUsd: numeric("unit_cost_usd", {
      precision: 8,
      scale: 2,
    }).notNull(),
    unitPriceUsd: numeric("unit_price_usd", {
      precision: 8,
      scale: 2,
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_menu_items_source").on(table.dataSource, table.createdAt),
    check("chk_menu_unit_weight_pos", sql`${table.defaultUnitWeightKg} > 0`),
    check("chk_menu_unit_cost_nonneg", sql`${table.unitCostUsd} >= 0`),
    check("chk_menu_unit_price_nonneg", sql`${table.unitPriceUsd} >= 0`),
  ]
);

export const shiftLogs = pgTable(
  "shift_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dataSource: dataSourceEnum("data_source").notNull().default("pilot_test"),
    menuItemId: uuid("menu_item_id")
      .notNull()
      .references(() => menuItems.id, { onDelete: "cascade" }),
    shiftDate: date("shift_date").notNull(),
    dayOfWeek: smallint("day_of_week").notNull(),
    shiftType: shiftTypeEnum("shift_type").notNull(),
    preppedQty: integer("prepped_qty").notNull(),
    soldQty: integer("sold_qty").notNull(),
    surplusQty: integer("surplus_qty")
      .notNull()
      .generatedAlwaysAs(sql`prepped_qty - sold_qty`),
    recommendedQtyAtStart: integer("recommended_qty_at_start"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_shift_logs_forecast").on(
      table.dataSource,
      table.menuItemId,
      table.dayOfWeek,
      table.shiftDate
    ),
    check("chk_shift_day_of_week", sql`${table.dayOfWeek} BETWEEN 0 AND 6`),
    check("chk_shift_prepped_pos", sql`${table.preppedQty} > 0`),
    check(
      "chk_shift_sold_bounds",
      sql`${table.soldQty} >= 0 AND ${table.soldQty} <= ${table.preppedQty}`
    ),
    check(
      "chk_shift_recommended_nonneg",
      sql`${table.recommendedQtyAtStart} IS NULL OR ${table.recommendedQtyAtStart} >= 0`
    ),
  ]
);

export const rescueBundles = pgTable(
  "rescue_bundles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dataSource: dataSourceEnum("data_source").notNull().default("pilot_test"),
    bundleCode: varchar("bundle_code", { length: 16 }).notNull().unique(),
    menuItemId: uuid("menu_item_id").references(() => menuItems.id, {
      onDelete: "set null",
    }),
    aiPredictedCategory: text("ai_predicted_category"),
    aiConfidenceScore: numeric("ai_confidence_score", {
      precision: 4,
      scale: 3,
    }),
    usedManualFallback: boolean("used_manual_fallback")
      .notNull()
      .default(false),
    wasOverridden: boolean("was_overridden").notNull().default(false),
    confirmedCategory: text("confirmed_category").notNull(),
    estimatedWeightKg: numeric("estimated_weight_kg", {
      precision: 6,
      scale: 3,
    }).notNull(),
    co2PreventedKg: numeric("co2_prevented_kg", {
      precision: 8,
      scale: 3,
    }).notNull(),
    originalValueUsd: numeric("original_value_usd", {
      precision: 8,
      scale: 2,
    }).notNull(),
    rescuePriceUsd: numeric("rescue_price_usd", {
      precision: 8,
      scale: 2,
    }).notNull(),
    bundleMode: bundleModeEnum("bundle_mode").notNull(),
    status: bundleStatusEnum("status").notNull().default("available"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_rescue_bundles_source").on(table.dataSource, table.createdAt),
    check(
      "chk_bundle_confidence_bounds",
      sql`${table.aiConfidenceScore} IS NULL OR (${table.aiConfidenceScore} >= 0 AND ${table.aiConfidenceScore} <= 1)`
    ),
    check("chk_bundle_weight_pos", sql`${table.estimatedWeightKg} > 0`),
    check("chk_bundle_co2_nonneg", sql`${table.co2PreventedKg} >= 0`),
    check("chk_bundle_orig_val_nonneg", sql`${table.originalValueUsd} >= 0`),
    check("chk_bundle_rescue_price_nonneg", sql`${table.rescuePriceUsd} >= 0`),
  ]
);

export type DataSource = (typeof dataSourceEnum.enumValues)[number];
export type ShiftType = (typeof shiftTypeEnum.enumValues)[number];
export type BundleMode = (typeof bundleModeEnum.enumValues)[number];
export type BundleStatus = (typeof bundleStatusEnum.enumValues)[number];

export type MenuItem = typeof menuItems.$inferSelect;
export type NewMenuItem = typeof menuItems.$inferInsert;

export type ShiftLog = typeof shiftLogs.$inferSelect;
export type NewShiftLog = typeof shiftLogs.$inferInsert;

export type RescueBundle = typeof rescueBundles.$inferSelect;
export type NewRescueBundle = typeof rescueBundles.$inferInsert;
