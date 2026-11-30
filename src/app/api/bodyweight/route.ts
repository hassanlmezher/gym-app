import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { bad, requireSession } from "@/lib/api";
import { isISODate } from "@/lib/dates";

const { bodyweightLogs } = schema;

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  if (!isISODate(b.date)) return bad("Bad date.");
  if (typeof b.weightKg !== "number" || b.weightKg < 30 || b.weightKg > 250) return bad("Weight must be 30–250 kg.");
  const kg = Math.round(b.weightKg * 10) / 10;
  const [row] = await db
    .insert(bodyweightLogs)
    .values({ date: b.date, weightKg: kg })
    .onConflictDoUpdate({ target: bodyweightLogs.date, set: { weightKg: sql`excluded.weight_kg`, createdAt: sql`now()` } })
    .returning({ date: bodyweightLogs.date, weightKg: bodyweightLogs.weightKg });
  return NextResponse.json({ ok: true, entry: row });
}

export async function DELETE(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  if (!isISODate(b.date)) return bad("Bad date.");
  await db.delete(bodyweightLogs).where(eq(bodyweightLogs.date, b.date));
  return NextResponse.json({ ok: true });
}
