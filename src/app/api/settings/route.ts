import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { bad, requireSession } from "@/lib/api";
import { isISODate } from "@/lib/dates";

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  const patch: { programStart?: string; meetDate?: string | null } = {};
  if (b.programStart !== undefined) {
    if (!isISODate(b.programStart)) return bad("Bad program start date.");
    patch.programStart = b.programStart;
  }
  if (b.meetDate !== undefined) {
    if (b.meetDate !== null && !isISODate(b.meetDate)) return bad("Bad meet date.");
    patch.meetDate = b.meetDate;
  }
  if (!Object.keys(patch).length) return bad("Nothing to save.");
  await db.update(schema.appSettings).set(patch).where(eq(schema.appSettings.id, 1));
  return NextResponse.json({ ok: true });
}
