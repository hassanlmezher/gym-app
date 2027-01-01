/**
 * Seeds exercises + program_days from src/lib/program-data.ts (the Beast Powerlifting Program doc),
 * and creates the single-row ab_cycle_state / app_settings rows if missing.
 * Safe to re-run: upserts by slug / day_of_week and never touches logs.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import * as schema from "./schema";
import { EXERCISES, PROGRAM_DAYS } from "../lib/program-data";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: true } });
  const db = drizzle(pool, { schema });

  for (const e of EXERCISES) {
    await db
      .insert(schema.exercises)
      .values({
        slug: e.slug,
        name: e.name,
        bodyPart: e.bodyPart,
        category: e.category,
        pattern: e.pattern,
        notes: e.notes ?? null,
        isMainLift: !!e.isMainLift,
        addedWeight: !!e.addedWeight,
        perHand: !!e.perHand,
      })
      .onConflictDoUpdate({
        target: schema.exercises.slug,
        set: {
          name: sql`excluded.name`,
          bodyPart: sql`excluded.body_part`,
          category: sql`excluded.category`,
          pattern: sql`excluded.pattern`,
          notes: sql`excluded.notes`,
          isMainLift: sql`excluded.is_main_lift`,
          addedWeight: sql`excluded.added_weight`,
          perHand: sql`excluded.per_hand`,
        },
      });
  }

  for (const d of PROGRAM_DAYS) {
    await db
      .insert(schema.programDays)
      .values({ program: "powerbuilding", dayOfWeek: d.dayOfWeek, name: d.name, split: d.split, focus: d.focus, note: d.note ?? null, slots: d.slots })
      .onConflictDoUpdate({
        target: [schema.programDays.program, schema.programDays.dayOfWeek],
        set: {
          name: sql`excluded.name`,
          split: sql`excluded.split`,
          focus: sql`excluded.focus`,
          note: sql`excluded.note`,
          slots: sql`excluded.slots`,
        },
      });
  }

  await db.insert(schema.abCycleState).values({ id: 1, pointer: "A" }).onConflictDoNothing();

  // Program starts on the Monday of the week the app is first seeded.
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const start = monday.toISOString().slice(0, 10);
  await db.insert(schema.appSettings).values({ id: 1, programStart: start }).onConflictDoNothing();

  const [{ count: ex }] = await db.select({ count: sql<number>`count(*)::int` }).from(schema.exercises);
  const [{ count: days }] = await db.select({ count: sql<number>`count(*)::int` }).from(schema.programDays);
  console.log(`Seeded ${ex} exercises, ${days} program days.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
