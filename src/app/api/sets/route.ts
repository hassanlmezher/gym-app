import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { bad, requireSession } from "@/lib/api";
import { isISODate } from "@/lib/dates";
import { parseTrainingTarget, type TrainingTarget } from "@/lib/powerlifting-progress";

const { setLogs } = schema;

interface SetBody {
  programDayId: number;
  exerciseId: number;
  date: string;
  setNumber: number;
  weightKg?: number;
  reps?: number;
  isTopSet?: boolean;
  trainingTarget?: TrainingTarget | null;
}

function parse(b: Partial<SetBody>, needValues: boolean): SetBody | string {
  if (!b || typeof b !== "object" || Array.isArray(b)) return "Bad set.";
  if (!Number.isInteger(b.programDayId) || !Number.isInteger(b.exerciseId)) return "Missing exercise.";
  if (!isISODate(b.date)) return "Bad date.";
  if (!Number.isInteger(b.setNumber) || b.setNumber! < 1 || b.setNumber! > 20) return "Bad set number.";
  if (needValues) {
    if (typeof b.weightKg !== "number" || !Number.isFinite(b.weightKg) || b.weightKg < 0 || b.weightKg > 600) return "Weight must be 0–600 kg.";
    if (!Number.isInteger(b.reps) || b.reps! < 0 || b.reps! > 100) return "Reps must be 0–100.";
    if (b.trainingTarget != null) {
      const trainingTarget = parseTrainingTarget(b.trainingTarget);
      if (!trainingTarget || b.setNumber! > trainingTarget.setCount) return "Bad training target.";
      return { ...b, trainingTarget } as SetBody;
    }
  }
  return b as SetBody;
}

/** Log (or re-log) one set. Upserts on date + day + exercise + set number. */
export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const body = parse(await req.json().catch(() => ({})), true);
  if (typeof body === "string") return bad(body);

  const [row] = await db
    .insert(setLogs)
    .values({
      programDayId: body.programDayId,
      exerciseId: body.exerciseId,
      date: body.date,
      setNumber: body.setNumber,
      weightKg: body.weightKg!,
      reps: body.reps!,
      isTopSet: !!body.isTopSet,
      trainingTarget: body.trainingTarget,
    })
    .onConflictDoUpdate({
      target: [setLogs.date, setLogs.programDayId, setLogs.exerciseId, setLogs.setNumber],
      set: {
        weightKg: sql`excluded.weight_kg`, reps: sql`excluded.reps`, isTopSet: sql`excluded.is_top_set`,
        trainingTarget: sql`coalesce(excluded.training_target, ${setLogs.trainingTarget})`, createdAt: sql`now()`,
      },
    })
    .returning();
  return NextResponse.json({ ok: true, set: row });
}

/** Undo a logged set. */
export async function DELETE(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const body = parse(await req.json().catch(() => ({})), false);
  if (typeof body === "string") return bad(body);
  await db
    .delete(setLogs)
    .where(
      and(
        eq(setLogs.date, body.date),
        eq(setLogs.programDayId, body.programDayId),
        eq(setLogs.exerciseId, body.exerciseId),
        eq(setLogs.setNumber, body.setNumber),
      ),
    );
  return NextResponse.json({ ok: true });
}
