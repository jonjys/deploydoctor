import { NextResponse, type NextRequest } from "next/server";
import { movedLocation, SESSION_COOKIE_NAME } from "@/lib/host-move";
import { LANG_COOKIE } from "@/lib/i18n";
import { SITE_URL } from "@/lib/site";

/** Pages on the old domain move to the one in NEXT_PUBLIC_SITE_URL; see src/lib/host-move.ts. */
export function proxy(request: NextRequest) {
  const location = movedLocation({
    host: request.headers.get("host"),
    path: request.nextUrl.pathname,
    search: request.nextUrl.search,
    siteUrl: SITE_URL,
    production: process.env.VERCEL_ENV === "production",
    session: request.cookies.get(SESSION_COOKIE_NAME)?.value,
    lang: request.cookies.get(LANG_COOKIE)?.value,
  });
  if (!location) return NextResponse.next();
  const response = NextResponse.redirect(location, 308);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

// API routes and static build files never move; the rest is decided in movedLocation.
export const config = { matcher: ["/((?!api/|_next/static|_next/image).*)"] };
