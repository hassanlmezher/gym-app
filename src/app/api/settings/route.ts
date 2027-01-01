import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { bad, requireSession } from "@/lib/api";
import { isISODate } from "@/lib/dates";
import { parseDeloads, type DeloadRange } from "@/lib/deload";
import { parsePowerlifting, type PowerliftingSettings, type Program } from "@/lib/powerlifting";

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  if (!b || typeof b !== "object" || Array.isArray(b)) return bad("Bad settings.");
  const patch: { programStart?: string; meetDate?: string | null; deloads?: DeloadRange[]; activeProgram?: Program; powerlifting?: PowerliftingSettings } = {};
  if (b.activeProgram !== undefined) {
    if (b.activeProgram !== "powerbuilding" && b.activeProgram !== "powerlifting") return bad("Bad program.");
    patch.activeProgram = b.activeProgram;
  }
  if (b.powerlifting !== undefined) {
    const plan = parsePowerlifting(b.powerlifting);
    if (!plan) return bad("Choose a Monday start, valid reference maxes and a meet day.");
    patch.powerlifting = plan;
  }
  if (b.programStart !== undefined) {
    if (!isISODate(b.programStart)) return bad("Bad program start date.");
    patch.programStart = b.programStart;
  }
  if (b.meetDate !== undefined) {
    if (b.meetDate !== null && !isISODate(b.meetDate)) return bad("Bad meet date.");
    patch.meetDate = b.meetDate;
  }
  if (b.deloads !== undefined) {
    const deloads = parseDeloads(b.deloads);
    if (!deloads) return bad("Bad deload dates.");
    patch.deloads = deloads;
  }
  if (!Object.keys(patch).length) return bad("Nothing to save.");
  await db.update(schema.appSettings).set(patch).where(eq(schema.appSettings.id, 1));
  return NextResponse.json({ ok: true });
}
