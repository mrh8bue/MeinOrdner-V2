import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(r: NextRequest) {
  const p = r.nextUrl.pathname;

  if (
    p.startsWith("/login") ||
    p.startsWith("/api/auth") ||
    p.startsWith("/_next") ||
    p.startsWith("/invite") ||
    p === "/verify-email" ||
    p === "/logo_2026_neu.png"
  ) {
    return NextResponse.next();
  }

  if (!r.cookies.get("meinordner_session")) {
    return NextResponse.redirect(new URL("/login", r.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!favicon.ico).*)"],
};