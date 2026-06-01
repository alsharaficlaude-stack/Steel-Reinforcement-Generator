import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, settingsTable } from "@workspace/db";
import { UpdateSettingsBody } from "@workspace/api-zod";

const router: IRouter = Router();

const DEFAULTS = {
  companyName: null as string | null,
  companyLogo: null as string | null,
  defaultStandard: "BS8666",
  defaultConcreteGrade: "C40/50",
  defaultCover: 40,
  defaultSteelGrade: "B500B",
};

function formatSettings(s: typeof settingsTable.$inferSelect) {
  return {
    companyName: s.companyName,
    companyLogo: s.companyLogo,
    defaultStandard: s.defaultStandard,
    defaultConcreteGrade: s.defaultConcreteGrade,
    defaultCover: s.defaultCover,
    defaultSteelGrade: s.defaultSteelGrade,
    updatedAt: s.updatedAt.toISOString(),
  };
}

async function ensureSettings() {
  // Atomic singleton creation — safe under concurrent first-time requests.
  await db
    .insert(settingsTable)
    .values({ id: 1, ...DEFAULTS })
    .onConflictDoNothing({ target: settingsTable.id });
  const [settings] = await db.select().from(settingsTable).where(eq(settingsTable.id, 1));
  return settings;
}

router.get("/settings", async (_req, res): Promise<void> => {
  const settings = await ensureSettings();
  res.json(formatSettings(settings));
});

router.put("/settings", async (req, res): Promise<void> => {
  const parsed = UpdateSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  await ensureSettings();
  const [updated] = await db
    .update(settingsTable)
    .set(parsed.data)
    .where(eq(settingsTable.id, 1))
    .returning();
  res.json(formatSettings(updated));
});

export default router;
