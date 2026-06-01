import { pgTable, text, serial, timestamp, integer, real, boolean, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const liftingDesignsTable = pgTable("lifting_designs", {
  id: serial("id").primaryKey(),
  elementId: integer("element_id").notNull().unique(),
  liftingMethod: text("lifting_method").notNull().default("vertical"),
  numberOfLiftPoints: integer("number_of_lift_points").notNull().default(4),
  anchorType: text("anchor_type").notNull().default("Cast-in Lifting Anchor"),
  slingAngle: real("sling_angle").notNull().default(60),
  safetyFactor: real("safety_factor").notNull().default(2.0),
  elementWeight: real("element_weight").notNull().default(0),
  steelWeight: real("steel_weight").notNull().default(0),
  totalWeight: real("total_weight").notNull().default(0),
  dynamicFactor: real("dynamic_factor").notNull().default(1.3),
  designLoad: real("design_load").notNull().default(0),
  loadPerAnchor: real("load_per_anchor").notNull().default(0),
  slingForce: real("sling_force").notNull().default(0),
  anchorCapacity: real("anchor_capacity").notNull().default(0),
  safetyCheck: boolean("safety_check").notNull().default(false),
  liftPoints: jsonb("lift_points").notNull().default([]),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertLiftingDesignSchema = createInsertSchema(liftingDesignsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertLiftingDesign = z.infer<typeof insertLiftingDesignSchema>;
export type LiftingDesign = typeof liftingDesignsTable.$inferSelect;
