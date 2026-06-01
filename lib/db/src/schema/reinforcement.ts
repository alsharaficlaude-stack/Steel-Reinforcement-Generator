import { pgTable, text, serial, timestamp, integer, real, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const reinforcementTable = pgTable("reinforcement", {
  id: serial("id").primaryKey(),
  elementId: integer("element_id").notNull(),
  barMark: text("bar_mark").notNull(),
  barType: text("bar_type").notNull().default("main"),
  diameter: integer("diameter").notNull(),
  quantity: integer("quantity").notNull().default(1),
  shapeCode: text("shape_code").notNull().default("00"),
  zone: text("zone"),
  spacing: real("spacing"),
  dimensionA: real("dimension_a"),
  dimensionB: real("dimension_b"),
  dimensionC: real("dimension_c"),
  dimensionD: real("dimension_d"),
  cutLength: real("cut_length"),
  totalLength: real("total_length"),
  unitWeight: real("unit_weight"),
  totalWeight: real("total_weight"),
  notes: text("notes"),
  isAuto: boolean("is_auto").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertReinforcementSchema = createInsertSchema(reinforcementTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertReinforcement = z.infer<typeof insertReinforcementSchema>;
export type Reinforcement = typeof reinforcementTable.$inferSelect;
