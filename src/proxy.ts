import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

/** Passcode gate: everything except the lock screen, the session endpoint and public assets. */
export async function proxy(req: NextRequest) {
  const ok = await isValidSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Locked. Enter your passcode." }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/lock";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!lock|api/session|_next/static|_next/image|sw.js|manifest.webmanifest|icons/|favicon.ico|apple-icon|icon|robots.txt).*)",
  ],
};
