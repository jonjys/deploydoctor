import { cookies } from "next/headers";
import { openTicket } from "@/lib/host-move";
import { SESSION_COOKIE, cookieOptions } from "@/lib/access";
import { LANG_COOKIE } from "@/lib/i18n";
import { verifySession } from "@/lib/session-token";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

/** Lands a signed-in customer from the old domain on this one with the same session. */
export async function GET(request: Request) {
  const ticket = openTicket(new URL(request.url).searchParams.get("t"));
  if (!ticket) return new Response(null, { status: 303, headers: { ...headers, Location: "/" } });
  const session = verifySession(ticket.session);
  const jar = await cookies();
  if (session) jar.set(SESSION_COOKIE, ticket.session, { ...cookieOptions, maxAge: Math.max(0, Math.floor((session.expiresAt - Date.now()) / 1000)) });
  if (ticket.lang) jar.set(LANG_COOKIE, ticket.lang, { path: "/", maxAge: 31536000, sameSite: "lax" });
  return new Response(null, { status: 303, headers: { ...headers, Location: ticket.next } });
}
