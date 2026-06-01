import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const settingsTable = pgTable("settings", {
  id: serial("id").primaryKey(),
  companyName: text("company_name"),
  companyLogo: text("company_logo"),
  defaultStandard: text("default_standard").notNull().default("BS8666"),
  defaultConcreteGrade: text("default_concrete_grade").notNull().default("C40/50"),
  defaultCover: integer("default_cover").notNull().default(40),
  defaultSteelGrade: text("default_steel_grade").notNull().default("B500B"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertSettingsSchema = createInsertSchema(settingsTable).omit({ id: true, updatedAt: true });
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settingsTable.$inferSelect;
