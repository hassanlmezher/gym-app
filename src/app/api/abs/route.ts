import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { bad, requireSession } from "@/lib/api";
import { isISODate } from "@/lib/dates";
import { AB_ORDER, type AbKey } from "@/lib/program-data";

const { abCycleState } = schema;

async function current() {
  const [row] = await db.select().from(abCycleState).where(eq(abCycleState.id, 1));
  if (row) return row;
  const [made] = await db.insert(abCycleState).values({ id: 1, pointer: "A" }).returning();
  return made;
}

/** Mark today's circuit done → pointer advances A → B → C → A. Idempotent per date. */
export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  if (!isISODate(b.date)) return bad("Bad date.");
  const row = await current();
  if (row.lastCompletedDate === b.date) return NextResponse.json({ ok: true, pointer: row.pointer, done: row.lastCompletedKey });
  const key = (AB_ORDER.includes(row.pointer as AbKey) ? row.pointer : "A") as AbKey;
  const next = AB_ORDER[(AB_ORDER.indexOf(key) + 1) % AB_ORDER.length];
  await db.update(abCycleState).set({ pointer: next, lastCompletedDate: b.date, lastCompletedKey: key }).where(eq(abCycleState.id, 1));
  return NextResponse.json({ ok: true, pointer: next, done: key });
}

/** Undo today's completion → pointer steps back. */
export async function DELETE(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  if (!isISODate(b.date)) return bad("Bad date.");
  const row = await current();
  if (row.lastCompletedDate !== b.date || !row.lastCompletedKey) return NextResponse.json({ ok: true, pointer: row.pointer });
  await db
    .update(abCycleState)
    .set({ pointer: row.lastCompletedKey, lastCompletedDate: null, lastCompletedKey: null })
    .where(eq(abCycleState.id, 1));
  return NextResponse.json({ ok: true, pointer: row.lastCompletedKey });
}
