import { timingSafeEqual } from "node:crypto";
import { digest, verifySession } from "@/lib/session-token";

/**
 * The app used to live only at deploydoctor.nyttolabs.com. Once NEXT_PUBLIC_SITE_URL
 * names another host, pages on the old host move there for good (308).
 *
 * What stays on the old host, because something outside this repo calls it there and
 * does not follow redirects, or holds a cookie for it:
 * - /api/*: Stripe's webhook, the cron job, the CLI, the GitHub Action, the MCP server.
 * - badges and social images embedded in other people's READMEs and posts.
 * - /growth: the owner's dashboard, whose GitHub login is registered on the old host.
 *
 * A signed-in customer's cookie belongs to the old host, so the move carries it over:
 * the old host hands the new one a short-lived signed copy, which sets the same cookie
 * there. Nobody who paid is logged out by the rename.
 */
export const LEGACY_HOSTS = ["deploydoctor.nyttolabs.com"];
/** The customer cookie (SESSION_COOKIE in access.ts), named here so the proxy does not load the database client. */
export const SESSION_COOKIE_NAME = "dd_customer";
export const MOVE_PATH = "/api/session/move";
const MOVE_SECONDS = 120;
const STAYS = /^\/(?:api\/|badge(?:\.svg|\/)|r\/[^/]+\/badge|social\/|growth(?:\/|$)|_next\/)/;

export type MoveTicket = { session: string; lang?: string; next: string; expiresAt: number };

/** Where a request on an old host should go, or null to serve it where it is. */
export function movedLocation(input: { host: string | null; path: string; search: string; siteUrl: string; production: boolean; session?: string; lang?: string; now?: number }): string | null {
  if (!input.production || !input.host) return null;
  const host = input.host.toLowerCase().replace(/:\d+$/, "");
  const target = new URL(input.siteUrl);
  if (!LEGACY_HOSTS.includes(host) || target.hostname === host || STAYS.test(input.path)) return null;
  const next = `${input.path}${input.search}`;
  if (input.session && verifySession(input.session)) {
    const ticket = signTicket({ session: input.session, lang: input.lang, next, expiresAt: (input.now ?? Date.now()) + MOVE_SECONDS * 1000 });
    return `${target.origin}${MOVE_PATH}?t=${encodeURIComponent(ticket)}`;
  }
  return `${target.origin}${next}`;
}

export function signTicket(ticket: MoveTicket): string {
  const payload = Buffer.from(JSON.stringify(ticket)).toString("base64url");
  return `${payload}.${digest(`move:${payload}`)}`;
}

/** A ticket is only good for two minutes and only for a path on this site. */
export function openTicket(token: string | null, now: number = Date.now()): MoveTicket | null {
  if (!token || token.length > 4000) return null;
  try {
    const [payload, signature, extra] = token.split(".");
    if (extra || !/^[a-f0-9]{64}$/.test(signature || "")) return null;
    if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(digest(`move:${payload}`), "hex"))) return null;
    const ticket = JSON.parse(Buffer.from(payload, "base64url").toString()) as MoveTicket;
    if (typeof ticket.session !== "string" || typeof ticket.next !== "string" || !Number.isFinite(ticket.expiresAt)) return null;
    if (ticket.expiresAt <= now || ticket.expiresAt > now + MOVE_SECONDS * 1000) return null;
    if (!ticket.next.startsWith("/") || ticket.next.startsWith("//") || ticket.next.includes("\\")) return null;
    if (ticket.lang !== undefined && ticket.lang !== "en" && ticket.lang !== "sv") return null;
    return ticket;
  } catch { return null; }
}
