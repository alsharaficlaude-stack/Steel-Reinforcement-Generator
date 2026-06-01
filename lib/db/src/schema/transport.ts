import { pgTable, text, serial, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const transportPlansTable = pgTable("transport_plans", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  projectId: integer("project_id"),
  trailerConfig: jsonb("trailer_config").notNull().default({}),
  placements: jsonb("placements").notNull().default([]),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertTransportPlanSchema = createInsertSchema(transportPlansTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertTransportPlan = z.infer<typeof insertTransportPlanSchema>;
export type TransportPlan = typeof transportPlansTable.$inferSelect;
