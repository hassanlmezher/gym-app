import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { bad, requireSession } from "@/lib/api";
import { isISODate } from "@/lib/dates";
import { toggleAb } from "@/lib/ab";

const { abCycleState } = schema;

async function current() {
  const [row] = await db.select().from(abCycleState).where(eq(abCycleState.id, 1));
  if (row) return row;
  const [made] = await db.insert(abCycleState).values({ id: 1, pointer: "A" }).returning();
  return made;
}

async function write(req: Request, done: boolean) {
  const denied = await requireSession();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  if (!isISODate(b.date)) return bad("Bad date.");
  const row = await current();
  const next = toggleAb(row, b.date, done, b.sets);
  if (next !== row) {
    const { pointer, history, setCounts, lastCompletedDate, lastCompletedKey } = next;
    await db.update(abCycleState).set({ pointer, history, setCounts, lastCompletedDate, lastCompletedKey }).where(eq(abCycleState.id, 1));
  }
  return NextResponse.json({ ok: true, pointer: next.pointer });
}

/** Mark a day's circuit done → pointer advances A → B → C → A. Idempotent per date. */
export const POST = (req: Request) => write(req, true);

/** Undo a day's completion. */
export const DELETE = (req: Request) => write(req, false);
