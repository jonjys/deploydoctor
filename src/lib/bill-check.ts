import { assertPublicHost, fetchPublic, LeakCheckError, normalizeSiteUrl, type Fetcher, type Resolver } from "@/lib/bundle-leaks";
import { SITE_URL } from "@/lib/site";

/**
 * "Can strangers run up my bill?": a live check of a Next.js site's image optimizer and page caching.
 *
 * A wildcard in images.remotePatterns turns /_next/image into a public image service: anyone can make the site fetch,
 * resize and cache images from any address, and the owner pays for every new one (Vercel bills one transformation per
 * cache miss; a Hobby team gets HTTP 402 for every new image once the allowance is gone, its own images included).
 *
 * The check sends GET requests only: the homepage twice, and one /_next/image request for a 1x1 PNG that DeployDoctor
 * serves itself. No image of anyone else is fetched, nothing is written and nothing is stored.
 */

export type BillStatus = "fail" | "warn" | "info" | "pass";
export type BillFinding = { id: string; status: BillStatus; title: string; detail: string; fix: string | null; snippet: string | null };
export type BillReport = {
  url: string; host: string; vercel: boolean; next: boolean;
  verdict: "open" | "warnings" | "clean";
  findings: BillFinding[];
  summary: { fail: number; warn: number; pass: number };
  imageHosts: string[];
  locked: boolean;
  partial: boolean;
};
export type BillDeps = { fetcher?: Fetcher; resolve?: Resolver; probeImage?: string };

/** A 1x1 PNG on DeployDoctor's own domain: no site has a reason to allow this host, so only a wildcard lets it through. */
export const PROBE_IMAGE = `${SITE_URL}/dd-probe.png`;
// Widths from Next.js' default imageSizes and deviceSizes; a site with custom sizes refuses some, so a few are tried.
const PROBE_WIDTHS = [640, 16, 1080] as const;
const TIMEOUT = 8000;
const UA = "DeployDoctor-BillCheck/1.0 (+https://deploydoctor.nyttolabs.com/bill-check)";

type Probe = { kind: "open" | "quota" | "locked" | "absent" | "upstream" | "unknown"; status: number | null; cache: string | null };

async function get(fetcher: Fetcher, url: string): Promise<{ status: number; type: string; text: string; cache: string | null } | null> {
  try {
    const response = await fetcher(url, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT), headers: { "user-agent": UA, accept: "image/png,image/*;q=0.8,*/*;q=0.5" } });
    const type = response.headers.get("content-type") ?? "";
    const cache = response.headers.get("x-vercel-cache") ?? response.headers.get("x-nextjs-cache");
    // An image body is never read: the status and type answer the question. Error bodies are short text.
    const text = type.startsWith("image/") ? (await response.body?.cancel().catch(() => undefined), "") : (await response.text().catch(() => "")).slice(0, 400);
    return { status: response.status, type, text, cache };
  } catch { return null; }
}

/** Classifies one /_next/image answer. Vercel answers every refusal with the same 400, so a 400 is "refused". Exported for tests. */
export function classifyProbe(answer: { status: number; type: string; text: string } | null): Probe["kind"] | "retry-width" {
  if (!answer) return "unknown";
  const text = answer.text.toLowerCase();
  if (answer.status === 200 && answer.type.startsWith("image/")) return "open";
  if (answer.status === 402) return "quota";
  // Self-hosted Next.js names the parameter it refused; a width or quality the site does not use is worth one more try.
  if (answer.status === 400 && /"(?:w|q)" parameter/.test(text)) return "retry-width";
  if (answer.status === 400) return "locked";
  if (answer.status === 404 || answer.status === 405 || (answer.status >= 300 && answer.status < 400)) return "absent";
  if (/upstream/.test(text) || answer.status === 508) return "upstream";
  return "unknown";
}

/** The first image the site itself sends through /_next/image: its width and quality are ones the site accepts. */
export function ownOptimizedImage(html: string): { url: string; w: string; q: string } | null {
  const match = /\/_next\/image\?url=([^&"'\s]{1,2000})(?:&amp;|&)w=(\d{1,4})(?:(?:&amp;|&)q=(\d{1,3}))?/.exec(html);
  if (!match) return null;
  try { return { url: decodeURIComponent(match[1]), w: match[2], q: match[3] ?? "75" }; } catch { return null; }
}

function optimizerUrl(origin: URL, image: string, w: string, q: string): string {
  const target = new URL("/_next/image", origin);
  target.searchParams.set("url", image);
  target.searchParams.set("w", w);
  target.searchParams.set("q", q);
  return target.toString();
}

export async function probeImageOptimizer(origin: URL, html: string, fetcher: Fetcher, resolve: Resolver, probeImage = PROBE_IMAGE): Promise<Probe & { confirmed: boolean }> {
  await resolve(origin.hostname);
  const own = ownOptimizedImage(html);
  if (own) {
    // One of the site's own images first, with the site's own width and quality: if that works, a refusal of the
    // outside image is a real "no", not a width the site happens not to use.
    const control = await get(fetcher, optimizerUrl(origin, own.url, own.w, own.q));
    const confirmed = classifyProbe(control) === "open";
    const answer = await get(fetcher, optimizerUrl(origin, probeImage, own.w, own.q));
    const kind = classifyProbe(answer);
    return { kind: kind === "retry-width" ? "unknown" : kind, status: answer?.status ?? null, cache: answer?.cache ?? null, confirmed };
  }
  for (const width of PROBE_WIDTHS) {
    const answer = await get(fetcher, optimizerUrl(origin, probeImage, String(width), "75"));
    const kind = classifyProbe(answer);
    if (kind !== "retry-width") return { kind, status: answer?.status ?? null, cache: answer?.cache ?? null, confirmed: false };
  }
  return { kind: "unknown", status: 400, cache: null, confirmed: false };
}

/** Remote hosts the site's own images come through /_next/image from: the hosts its remotePatterns should list. */
export function imageHostsFromHtml(html: string, siteHost: string): string[] {
  const hosts = new Set<string>();
  for (const match of html.matchAll(/\/_next\/image\?url=([^&"'\s]{1,2000})/g)) {
    try {
      const raw = decodeURIComponent(match[1].replace(/&amp;/g, "&"));
      if (!/^https?:\/\//i.test(raw)) continue;
      const host = new URL(raw).hostname.toLowerCase();
      if (host && host !== siteHost && /^[a-z0-9.-]{1,253}$/.test(host)) hosts.add(host);
    } catch { /* not a URL */ }
    if (hosts.size >= 10) break;
  }
  return [...hosts].sort();
}

/** The next.config images block that allows exactly these hosts, ready to paste. */
export function pinnedImagesConfig(hosts: string[]): string {
  const list = hosts.length ? hosts : ["your-image-host.example.com"];
  const lines = list.map(host => {
    const supabase = /^[a-z0-9]{20}\.supabase\.co$/.test(host);
    return `      { protocol: "https", hostname: "${host}", pathname: "${supabase ? "/storage/v1/object/public/**" : "/**"}", search: "" },`;
  });
  return [
    "// next.config.ts",
    "const nextConfig = {",
    "  images: {",
    "    // Only these hosts. No \"*\" or \"**\": a wildcard lets anyone use your optimizer.",
    "    remotePatterns: [",
    ...lines,
    "    ],",
    "    minimumCacheTTL: 2678400, // 31 days: fewer paid re-optimizations of the same image",
    "  },",
    "};",
    "export default nextConfig;",
    ...(hosts.length ? [] : ["// Replace the example host with the hosts your images really come from."]),
  ].join("\n");
}

function uncached(headers: Headers): boolean {
  const cacheControl = (headers.get("cache-control") ?? "").toLowerCase();
  return /no-store|private|max-age=0\b/.test(cacheControl) && !/s-maxage=[1-9]/.test(cacheControl);
}

export async function checkBill(input: string, deps: BillDeps = {}): Promise<BillReport> {
  const fetcher = deps.fetcher ?? fetch, resolve = deps.resolve ?? assertPublicHost;
  const start = normalizeSiteUrl(input);
  const page = await fetchPublic(new URL("/", start), 2_000_000, fetcher, resolve).catch(error => { if (error instanceof LeakCheckError) throw error; return null; });
  if (!page) throw new LeakCheckError("The site did not answer with a page. Check the address and that it is public.", 422);
  const origin = new URL(`https://${page.url.hostname}/`);
  const host = origin.hostname;
  const vercel = /vercel/i.test(page.headers.get("server") ?? "") || page.headers.has("x-vercel-id");
  const next = /next\.js/i.test(page.headers.get("x-powered-by") ?? "") || /\/_next\/(?:static|image)/.test(page.body);
  const imageHosts = imageHostsFromHtml(page.body, host);
  const findings: BillFinding[] = [];
  let partial = false;
  const payer = vercel ? "you pay Vercel for every new one" : "your server spends CPU and disk on every one";

  // 1. The image optimizer.
  if (!next) {
    findings.push({ id: "images-not-next", status: "info", title: "Not a Next.js site", detail: "The image optimizer check is for Next.js. Nothing was sent to /_next/image.", fix: null, snippet: null });
  } else {
    const probe = await probeImageOptimizer(origin, page.body, fetcher, resolve, deps.probeImage);
    if (probe.kind === "open") findings.push({ id: "images-open", status: "fail", title: "Strangers can use your image optimizer",
      detail: `Your site resized an image from ${new URL(PROBE_IMAGE).hostname}, a site you never allowed. Anyone can send it any image address in a loop, and ${payer}.${vercel ? " On the Hobby plan, once the free allowance is gone your own images stop loading too (HTTP 402)." : ""}`,
      fix: "Replace the wildcard in images.remotePatterns with the exact hosts your images come from, then redeploy and run this check again.",
      snippet: pinnedImagesConfig(imageHosts) });
    else if (probe.kind === "quota") findings.push({ id: "images-quota", status: "fail", title: "Your image allowance is used up",
      detail: "The optimizer answered HTTP 402 for an outside image. That means it accepts outside addresses and the image allowance for this month is gone, so new images on your own pages fail too.",
      fix: "Lock images.remotePatterns to your own hosts first, so the allowance is not spent again, then check usage in Vercel under Observability, Image Optimization.",
      snippet: pinnedImagesConfig(imageHosts) });
    else if (probe.kind === "upstream") findings.push({ id: "images-maybe-open", status: "warn", title: "Your image optimizer accepted an outside address",
      detail: `It tried to fetch an image from ${new URL(PROBE_IMAGE).hostname} instead of refusing it, but the fetch did not finish. That usually means a wildcard in images.remotePatterns.`,
      fix: "Check images.remotePatterns in next.config for \"*\" or \"**\" and replace it with your exact hosts.",
      snippet: pinnedImagesConfig(imageHosts) });
    else if (probe.kind === "locked") findings.push({ id: "images-locked", status: "pass", title: "Your image optimizer only takes your own hosts", detail: probe.confirmed ? "It resized one of your own images and refused one from an address you did not allow." : "It refused an image from an address you did not allow. No image of yours went through /_next/image on the homepage, so this was not cross-checked.", fix: null, snippet: null });
    else if (probe.kind === "absent") findings.push({ id: "images-absent", status: "pass", title: "No public image optimizer", detail: "/_next/image does not answer here, so nobody can use it.", fix: null, snippet: null });
    else { partial = true; findings.push({ id: "images-unknown", status: "info", title: "The image optimizer gave no clear answer", detail: `It answered ${probe.status ?? "nothing"} instead of an image or a refusal. Run the check again in a minute.`, fix: null, snippet: null }); }
  }

  // 2. The homepage: rendered on every visit, or served from the cache.
  const second = await fetchPublic(origin, 200_000, fetcher, resolve).catch(() => null);
  const cacheStates = [page.headers.get("x-vercel-cache"), second?.headers.get("x-vercel-cache") ?? null].map(value => (value ?? "").toUpperCase());
  const neverCached = uncached(page.headers) && (!vercel || cacheStates.every(state => state !== "HIT" && state !== "STALE" && state !== "PRERENDER"));
  if (neverCached) findings.push({ id: "page-uncached", status: "warn", title: "Every visit to your homepage runs a server function",
    detail: `Two visits in a row were both built fresh${vercel ? ` (x-vercel-cache: ${cacheStates.filter(Boolean).join(", ") || "none"})` : ""} and the page says ${JSON.stringify(page.headers.get("cache-control") ?? "")}. A bot hitting your homepage costs ${vercel ? "function time on your bill" : "server time"}, not a free cached copy.`,
    fix: "If the homepage looks the same for everyone, let it be static: remove cookies(), headers() or a no-store fetch from it, or add export const revalidate = 3600 to the page.",
    snippet: "// app/page.tsx\n// Rebuild this page at most once an hour instead of on every visit.\nexport const revalidate = 3600;\n\n// And move anything per-user (cookies(), headers(), the signed-in name) into a\n// client component or a separate route, so the page itself can be cached." });
  else findings.push({ id: "page-cached", status: "pass", title: "Your homepage is served from the cache", detail: "Repeat visits do not run a server function.", fix: null, snippet: null });

  const order = { fail: 0, warn: 1, info: 2, pass: 3 } as const;
  findings.sort((a, b) => order[a.status] - order[b.status]);
  const summary = { fail: findings.filter(f => f.status === "fail").length, warn: findings.filter(f => f.status === "warn").length, pass: findings.filter(f => f.status === "pass").length };
  return { url: origin.toString(), host, vercel, next, verdict: summary.fail ? "open" : summary.warn ? "warnings" : "clean", findings, summary, imageHosts, locked: false, partial };
}

/** The free view: what is wrong and how bad, without the fix steps and config, which come with a pass. */
export function lockReport(report: BillReport): BillReport {
  return { ...report, locked: report.findings.some(f => f.fix || f.snippet), findings: report.findings.map(f => ({ ...f, fix: null, snippet: null })) };
}
