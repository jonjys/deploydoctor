import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { movedLocation, openTicket, signTicket, SESSION_COOKIE_NAME, MOVE_PATH } from "../src/lib/host-move";
import { signSession } from "../src/lib/session-token";

process.env.SESSION_SECRET ||= "test-secret-test-secret-test-secret-0123";



const NEW = "https://guardnote.nyttolabs.com";
const OLD = "deploydoctor.nyttolabs.com";
const base = { host: OLD, search: "", siteUrl: NEW, production: true };

test("pages on the old host move to the new one with path and query", () => {
  assert.equal(movedLocation({ ...base, path: "/ceo", search: "?site=acme.se" }), `${NEW}/ceo?site=acme.se`);
  assert.equal(movedLocation({ ...base, path: "/" }), `${NEW}/`);
});

test("what outside callers reach on the old host stays there", () => {
  for (const path of ["/api/stripe/webhook", "/api/mcp", "/api/cron/watch", "/badge/acme/app", "/badge.svg", "/badge/safe/acme/app", "/badge/site/acme.se", "/r/abc/badge", "/social/x", "/growth", "/growth/github/callback", "/_next/static/x.js"]) {
    assert.equal(movedLocation({ ...base, path }), null, path);
  }
});

test("nothing moves outside production, on the new host, or before the site URL changes", () => {
  assert.equal(movedLocation({ ...base, path: "/ceo", production: false }), null);
  assert.equal(movedLocation({ ...base, path: "/ceo", host: "guardnote.nyttolabs.com" }), null);
  assert.equal(movedLocation({ ...base, path: "/ceo", siteUrl: `https://${OLD}` }), null);
  assert.equal(movedLocation({ ...base, path: "/ceo", host: "x.vercel.app" }), null);
  assert.equal(movedLocation({ ...base, path: "/ceo", host: `${OLD}:443` }), `${NEW}/ceo`);
});

test("a signed-in customer is carried over with a two-minute ticket, not logged out", () => {
  const session = signSession({ email: "a@b.se", customerId: "cus_123", expiresAt: Date.now() + 86_400_000 });
  const location = movedLocation({ ...base, path: "/account", search: "?x=1", session, lang: "sv" })!;
  assert.ok(location.startsWith(`${NEW}${MOVE_PATH}?t=`));
  const ticket = openTicket(new URL(location).searchParams.get("t"))!;
  assert.equal(ticket.session, session);
  assert.equal(ticket.next, "/account?x=1");
  assert.equal(ticket.lang, "sv");
  assert.equal(openTicket(new URL(location).searchParams.get("t"), Date.now() + 121_000), null, "expires");
});

test("a forged, foreign-path or unsigned cookie gets no ticket", () => {
  assert.equal(movedLocation({ ...base, path: "/account", session: "forged.0000" }), `${NEW}/account`);
  const now = Date.now();
  assert.equal(openTicket(signTicket({ session: "s", next: "//evil.example", expiresAt: now + 60_000 }), now), null);
  assert.equal(openTicket(signTicket({ session: "s", next: "https://evil.example", expiresAt: now + 60_000 }), now), null);
  assert.equal(openTicket(signTicket({ session: "s", next: "/ok", expiresAt: now + 3_600_000 }), now), null, "no long-lived tickets");
  const good = signTicket({ session: "s", next: "/ok", expiresAt: now + 60_000 });
  assert.equal(openTicket(good.replace(/.$/, good.endsWith("0") ? "1" : "0"), now), null, "signature checked");
  assert.ok(openTicket(good, now));
});

test("the proxy reads the same customer cookie the app sets, and leaves the API alone", () => {
  const access = readFileSync(new URL("../src/lib/access.ts", import.meta.url), "utf8");
  assert.match(access, new RegExp(`SESSION_COOKIE = "${SESSION_COOKIE_NAME}"`));
  const proxy = readFileSync(new URL("../src/proxy.ts", import.meta.url), "utf8");
  assert.match(proxy, /\(\?!api\//);
  assert.doesNotMatch(proxy, /@\/lib\/access/, "the proxy must not load the database client");
});
