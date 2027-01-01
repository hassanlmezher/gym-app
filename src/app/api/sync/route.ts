import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireSession } from "@/lib/api";
import type { Snapshot } from "@/lib/views";

const { exercises, programDays, setLogs, bodyweightLogs, abCycleState, appSettings } = schema;

export const dynamic = "force-dynamic";

/** The whole database, which the phone keeps as its local copy. One user, so it stays small. */
export async function GET() {
  const denied = await requireSession();
  if (denied) return denied;
  const [ex, days, sets, bodyweight, [ab], [settings]] = await Promise.all([
    db.select().from(exercises),
    db.select().from(programDays),
    db
      .select({
        programDayId: setLogs.programDayId,
        exerciseId: setLogs.exerciseId,
        date: setLogs.date,
        setNumber: setLogs.setNumber,
        weightKg: setLogs.weightKg,
        reps: setLogs.reps,
        isTopSet: setLogs.isTopSet,
        trainingTarget: setLogs.trainingTarget,
      })
      .from(setLogs),
    db.select({ date: bodyweightLogs.date, weightKg: bodyweightLogs.weightKg }).from(bodyweightLogs),
    db.select().from(abCycleState).where(eq(abCycleState.id, 1)),
    db.select().from(appSettings).where(eq(appSettings.id, 1)),
  ]);
  const snapshot: Snapshot = {
    exercises: ex,
    programDays: days,
    setLogs: sets,
    bodyweight,
    ab: ab ?? { pointer: "A", lastCompletedDate: null, lastCompletedKey: null },
    settings: settings ? {
      programStart: settings.programStart, meetDate: settings.meetDate, deloads: settings.deloads,
      activeProgram: settings.activeProgram, powerlifting: settings.powerlifting,
    } : null,
  };
  return NextResponse.json({ ok: true, snapshot }, { headers: { "cache-control": "no-store" } });
}
