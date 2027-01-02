import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { guides } from "@/lib/guides";
import { activeErrorPages } from "@/lib/error-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/evidence-check.html`, lastModified: "2026-12-28", changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/site-check`, lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/privacy`, lastModified: "2026-11-06", changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/terms`, lastModified: "2026-11-06", changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/refunds`, lastModified: "2026-11-06", changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/is-this-repo-safe`, lastModified: "2026-11-16", changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/bill-check`, lastModified: "2026-12-10", changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/ceo`, lastModified: "2026-12-18", changeFrequency: "weekly", priority: 0.95 },
    { url: `${SITE_URL}/scan`, lastModified: "2026-12-11", changeFrequency: "weekly", priority: 0.95 },
    { url: `${SITE_URL}/safe`, lastModified: "2026-11-08", changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/leak-check`, lastModified: "2026-11-05", changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/launch-manual`, lastModified: "2026-11-04", changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/deploy-handoff`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/platforms`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/launch-readiness`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/webhook-replay-lab`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/stats`, changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_URL}/pricing`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/partners`, lastModified: "2026-11-05", changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/ai-plugin`, lastModified: "2026-10-04", changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/guides`, lastModified: "2026-11-15", changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/diagnose`, lastModified: "2026-10-11", changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/fix`, lastModified: "2026-11-03", changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/rescue`, lastModified: "2026-11-03", changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/ci`, lastModified: "2026-10-06", changeFrequency: "monthly", priority: 0.8 },
    ...guides.map((guide) => ({ url: `${SITE_URL}/guides/${guide.slug}`, lastModified: guide.updated, changeFrequency: "monthly" as const, priority: 0.7 })),
    { url: `${SITE_URL}/errors`, lastModified: "2026-11-15", changeFrequency: "monthly", priority: 0.8 },
    ...activeErrorPages.map((page) => ({ url: `${SITE_URL}/errors/${page.slug}`, lastModified: page.updated, changeFrequency: "monthly" as const, priority: 0.7 })),
  ];
}
