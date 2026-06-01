import { pgTable, text, serial, timestamp, integer, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const embeddedItemsTable = pgTable("embedded_items", {
  id: serial("id").primaryKey(),
  elementId: integer("element_id").notNull(),
  itemType: text("item_type").notNull().default("custom"),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  positionX: real("position_x"),
  positionY: real("position_y"),
  positionZ: real("position_z"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertEmbeddedItemSchema = createInsertSchema(embeddedItemsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertEmbeddedItem = z.infer<typeof insertEmbeddedItemSchema>;
export type EmbeddedItem = typeof embeddedItemsTable.$inferSelect;
