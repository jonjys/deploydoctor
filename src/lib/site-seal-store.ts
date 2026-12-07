import "server-only";
import { db, query } from "@/lib/db";
import { digest } from "@/lib/session-token";
import type { SiteSeal } from "@/lib/site-seal";

/**
 * The public seal per site host, in the same cache table as the repository checks. Badge and page views only read;
 * only a verified owner's check writes (see sealFromReport). Kept a little past SEAL_DAYS so the page can say it expired.
 */
const TTL_MS = 60 * 86_400_000;
const keyFor = (host: string) => digest(`site-seal-v1:${host.toLowerCase()}`);

export async function cachedSiteSeal(host: string): Promise<SiteSeal | null> {
  // A missing or unreachable database throws before a promise exists: a badge then shows "no check", never a 500.
  const rows = await Promise.resolve().then(() => db<Array<{ results: SiteSeal }>>(query("public_scan_cache", {
    key: `eq.${keyFor(host)}`, expires_at: `gt.${new Date().toISOString()}`, select: "results", limit: "1",
  }))).catch(() => []);
  const seal = rows[0]?.results;
  return seal && seal.host === host.toLowerCase() ? seal : null;
}

export async function storeSiteSeal(seal: SiteSeal): Promise<void> {
  await Promise.resolve().then(() => db(query("public_scan_cache", { on_conflict: "key" }), { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ key: keyFor(seal.host), results: seal, expires_at: new Date(Date.now() + TTL_MS).toISOString() }),
  })).catch(() => console.error("Site seal write failed"));
}
