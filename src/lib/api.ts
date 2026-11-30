import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, isValidSession } from "./auth";
import { DEFAULT_TZ, localISODate } from "./dates";

/** Route handlers re-check the session (the proxy is the first line, not the only one). */
export async function requireSession() {
  const jar = await cookies();
  if (!(await isValidSession(jar.get(SESSION_COOKIE)?.value))) {
    return NextResponse.json({ error: "Locked. Enter your passcode." }, { status: 401 });
  }
  return null;
}

export async function userTz() {
  const jar = await cookies();
  return jar.get("tz")?.value || DEFAULT_TZ;
}

export async function todayISO() {
  return localISODate(await userTz());
}

export const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
