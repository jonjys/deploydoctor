import { badgeSvg, BADGE_COLORS } from "@/lib/report-badge";
import { sealBadge, sealHost } from "@/lib/site-seal";
import { cachedSiteSeal } from "@/lib/site-seal-store";

/** Footer badge for a site whose owner passed "Is my app safe?". Reads the stored seal only: a view never checks the site. */
export async function GET(_request: Request, { params }: { params: Promise<{ host: string }> }) {
  const { host: segment } = await params;
  const host = segment.endsWith(".svg") ? sealHost(segment.slice(0, -4)) : null;
  const headers = { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=1800, stale-while-revalidate=86400", "X-Content-Type-Options": "nosniff" };
  if (!host) return new Response(badgeSvg({ left: "DeployDoctor security", right: "invalid site", color: BADGE_COLORS.neutral }), { status: 404, headers });
  const { right, color } = sealBadge(await cachedSiteSeal(host));
  return new Response(badgeSvg({ left: "DeployDoctor security", right, color: BADGE_COLORS[color] }), { headers });
}
