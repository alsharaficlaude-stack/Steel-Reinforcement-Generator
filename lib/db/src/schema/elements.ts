import { pgTable, text, serial, timestamp, integer, real, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const elementsTable = pgTable("elements", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  elementType: text("element_type").notNull(),
  drawingNumber: text("drawing_number"),
  revision: text("revision").notNull().default("00"),
  concreteGrade: text("concrete_grade").notNull().default("C35/45"),
  cover: real("cover").notNull().default(40),
  dimensions: jsonb("dimensions").notNull().default({}),
  notes: text("notes"),
  steelWeight: real("steel_weight"),
  concreteVolume: real("concrete_volume"),
  totalWeight: real("total_weight"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertElementSchema = createInsertSchema(elementsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertElement = z.infer<typeof insertElementSchema>;
export type Element = typeof elementsTable.$inferSelect;
