import { z } from "zod";

export const dataSourceSchema = z.enum(["sample_demo", "pilot_test"]);

export const shiftTypeSchema = z.enum([
  "morning",
  "lunch",
  "evening",
  "full_day",
]);

export const bundleModeSchema = z.enum(["discount_70", "donation"]);

export const bundleStatusSchema = z.enum(["available", "claimed", "expired"]);

export const dataSourceQuerySchema = z.object({
  dataSource: dataSourceSchema.default("pilot_test"),
});

export const createMenuItemSchema = z.object({
  dataSource: dataSourceSchema.default("pilot_test"),
  name: z.string().trim().min(1, "Menu item name is required").max(80),
  category: z.string().trim().min(1, "Category is required").max(60),
  defaultUnitWeightKg: z.number().finite().positive().max(50),
  unitCostUsd: z.number().finite().min(0).max(500),
  unitPriceUsd: z.number().finite().min(0).max(1000),
});

export const createShiftLogSchema = z
  .object({
    dataSource: dataSourceSchema.default("pilot_test"),
    menuItemId: z.string().uuid("Valid menuItemId UUID is required"),
    shiftDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "shiftDate must be YYYY-MM-DD"),
    dayOfWeek: z.number().int().min(0).max(6),
    shiftType: shiftTypeSchema,
    preppedQty: z.number().int().positive().max(10000),
    soldQty: z.number().int().min(0).max(10000),
    recommendedQtyAtStart: z.number().int().min(0).max(10000).nullable().optional(),
    notes: z.string().trim().max(300).nullable().optional(),
  })
  .refine((data) => data.soldQty <= data.preppedQty, {
    message: "soldQty cannot exceed preppedQty",
    path: ["soldQty"],
  });

export const createRescueBundleSchema = z.object({
  dataSource: dataSourceSchema.default("pilot_test"),
  menuItemId: z.string().uuid().nullable().optional(),
  aiPredictedCategory: z.string().trim().min(1).max(80).nullable().optional(),
  aiConfidenceScore: z.number().finite().min(0).max(1).nullable().optional(),
  usedManualFallback: z.boolean().default(false),
  wasOverridden: z.boolean().default(false),
  confirmedCategory: z.string().trim().min(1, "Confirmed category is required").max(80),
  estimatedWeightKg: z.number().finite().positive().max(500),
  originalValueUsd: z.number().finite().min(0).max(10000),
  bundleMode: bundleModeSchema,
});

export const claimRescueBundleSchema = z.object({
  action: z.literal("claim"),
});

export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type CreateShiftLogInput = z.infer<typeof createShiftLogSchema>;
export type CreateRescueBundleInput = z.infer<typeof createRescueBundleSchema>;
