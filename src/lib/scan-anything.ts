/**
 * "Scan anything": one box that takes whatever the visitor has (a GitHub repo, a live app, a failed build log, or a
 * piece of code, config or .env) and routes it to every check that fits. Pure and dependency-free so the pasted-text
 * checks run in the visitor's own browser: code and keys pasted here are never uploaded.
 */
import { diagnoseBuildLog } from "@/lib/build-log";
import { LEAK_COPY } from "@/lib/bundle-leaks-copy";
import { scanText } from "@/lib/text-leaks";

export type ScanTarget =
  | { kind: "empty" }
  | { kind: "repo"; repo: string }
  | { kind: "site"; url: string; host: string }
  | { kind: "log"; text: string }
  | { kind: "text"; text: string };

/** Where a build log waits for /diagnose, in this browser tab only. Read once there and removed. */
export const LOG_HANDOFF_KEY = "dd-scan-log";

export type TextFinding = { id: string; status: "fail" | "warn" | "pass"; title: string; detail: string; fix?: string; href?: string };

const GITHUB_HOSTS = new Set(["github.com", "www.github.com"]);
const NAME = /^[A-Za-z0-9_.-]{1,100}$/;
const HOST = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
/** Lines that only a build or a package manager prints. Two different ones make a paste a log, not code. */
const LOG_MARKERS = [
  /npm (?:ERR!|error)/i, /\bELIFECYCLE\b/, /Failed to compile/i, /Build (?:failed|error)/i, /Command "[^"]+" exited with \d+/i,
  /Module not found/i, /Cannot find module/i, /error TS\d{3,5}/, /Type error:/i, /\bERR_PNPM_/, /Running build in/i,
  /Error: Command failed/i, /exited with code \d+/i, /\[(?:vite|webpack)\]/i, /Traceback \(most recent call last\)/, /npm warn/i,
  /Error occurred prerendering page/i, /Collecting page data/i, /Creating an optimized production build/i,
];

/** What the visitor pasted, by its shape. A single line is a repo or an address; several lines are a log or code. */
export function classifyInput(raw: string): ScanTarget {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  if (!text) return { kind: "empty" };
  const lines = text.split("\n");
  if (lines.length === 1 && text.length <= 300 && !/\s/.test(text)) {
    const repo = repoFrom(text);
    if (repo) return { kind: "repo", repo };
    const site = siteFrom(text);
    if (site) return { kind: "site", ...site };
  }
  const markers = LOG_MARKERS.filter(marker => marker.test(text)).length;
  const code = lines.filter(line => /^\s*(?:import |export |const |let |function |create table|alter table|[A-Z][A-Z0-9_]{2,}=)|[{};]\s*$/i.test(line)).length;
  return markers >= 2 || (markers === 1 && code * 2 < lines.length) ? { kind: "log", text } : { kind: "text", text };
}

function repoFrom(value: string): string | null {
  const bare = /^([A-Za-z0-9-]{1,39})\/([A-Za-z0-9_.-]{1,100})$/.exec(value);
  // owner/name with no dot in the owner: a domain's first segment has one, a GitHub owner never does.
  if (bare) return `${bare[1]}/${bare[2].replace(/\.git$/, "")}`;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (!GITHUB_HOSTS.has(url.hostname.toLowerCase())) return null;
    const [owner, name] = url.pathname.split("/").filter(Boolean);
    const repo = name?.replace(/\.git$/, "");
    return owner && repo && NAME.test(owner) && NAME.test(repo) ? `${owner}/${repo}` : null;
  } catch { return null; }
}

function siteFrom(value: string): { url: string; host: string } | null {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (!HOST.test(host) || url.username || url.password) return null;
    return { url: `https://${host}${url.pathname === "/" ? "" : url.pathname}`, host };
  } catch { return null; }
}

/** Names the browser builds ship to every visitor. A secret behind one of these prefixes is public. */
const PUBLIC_PREFIX = /^(?:NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_|REACT_APP_|PUBLIC_|NUXT_PUBLIC_|GATSBY_)/;
const SECRET_NAME = /(?:SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|PASSWD|_PAT\b|ACCESS_TOKEN|API_TOKEN|AUTH_TOKEN|WEBHOOK)/;
const PUBLIC_OK = /(?:PUBLISHABLE|ANON|PUBLIC_KEY|SITE_KEY|_URL$|_ID$)/;

/**
 * Everything "Scan anything" can say about pasted code, config, SQL or an .env file without sending it anywhere:
 * live keys, secrets behind browser-public names, an image optimizer anyone can bill, the service_role key in
 * browser code, tables created without Row Level Security, and a Stripe webhook that never checks its signature.
 */
export function scanPastedText(text: string): TextFinding[] {
  const findings: TextFinding[] = [];
  const { leaks, publicKeys } = scanText(text, "pasted text");
  for (const leak of leaks) {
    const copy = LEAK_COPY[leak.kind];
    findings.push({ id: `key-${leak.kind}-${leak.masked}`, status: leak.severity === "critical" ? "fail" : "warn", title: `${copy.name} in plain text (${leak.masked})`,
      detail: "Anyone who sees this file, commit or screenshot can use it.", fix: copy.fix });
  }

  const exposed = new Set<string>();
  for (const match of text.matchAll(/(?:^|[\s"'`{(,.])((?:NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_|REACT_APP_|PUBLIC_|NUXT_PUBLIC_|GATSBY_)[A-Z0-9_]{2,80})\b/g)) {
    const name = match[1];
    if (PUBLIC_PREFIX.test(name) && SECRET_NAME.test(name) && !PUBLIC_OK.test(name)) exposed.add(name);
  }
  for (const name of exposed) findings.push({ id: `public-${name}`, status: "fail", title: `${name} is shipped to every browser`,
    detail: `The ${name.split("_")[0]}_ prefix tells the build to write this value into the JavaScript every visitor downloads. A name with "${(SECRET_NAME.exec(name) ?? [""])[0].replace(/_/g, "")}" in it should never be public.`,
    fix: "Rename it without the public prefix, read it only in server code (API routes, server actions, edge functions), and rotate the old value: it is already public in every build that used it." });

  if (/remotePatterns[\s\S]{0,400}?hostname\s*:\s*["'`]\*{1,2}["'`]/.test(text) || /\bdomains\s*:\s*\[[^\]]*["'`]\*["'`]/.test(text)) {
    findings.push({ id: "bill-wildcard", status: "fail", title: "Strangers can run up your image bill",
      detail: "images.remotePatterns allows every host, so anyone can make your /_next/image resize their images on your account. Vercel bills each new one, and a Hobby project stops serving images once the allowance is gone.",
      fix: "List only the hosts you really load images from, e.g. { protocol: \"https\", hostname: \"images.example.com\" }.", href: "/bill-check" });
  }

  const browserCode = /["']use client["']/.test(text) || /\bimport\.meta\.env\b/.test(text) || /\bNEXT_PUBLIC_|\bVITE_/.test(text);
  if (browserCode && /service[_-]?role/i.test(text) && /createClient\s*\(/.test(text)) {
    findings.push({ id: "service-role-client", status: "fail", title: "The Supabase service_role key is used in browser code",
      detail: "service_role skips every Row Level Security rule. In a client component or a public env var it gives every visitor full read and write access to your database.",
      fix: "Use the anon or publishable key in the browser. Keep service_role in server-only code, and rotate it in Supabase (Settings, API) if it ever shipped." });
  }

  const created = [...text.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:"?public"?\.)?"?([A-Za-z_][A-Za-z0-9_]{0,62})"?/gi)].map(match => match[1]);
  if (created.length) {
    const locked = new Set([...text.matchAll(/alter\s+table\s+(?:only\s+)?(?:"?public"?\.)?"?([A-Za-z_][A-Za-z0-9_]{0,62})"?\s+enable\s+row\s+level\s+security/gi)].map(match => match[1].toLowerCase()));
    const open = [...new Set(created)].filter(table => !locked.has(table.toLowerCase()));
    if (open.length) findings.push({ id: "rls-missing", status: "fail", title: `${open.length === 1 ? `Table ${open[0]} is` : `${open.length} tables are`} created without Row Level Security`,
      detail: `In Supabase, anyone with your public key can read and change ${open.length === 1 ? "it" : open.join(", ")} until Row Level Security is on. It is the most common way AI-built apps leak user data.`,
      fix: open.map(table => `alter table public."${table}" enable row level security;`).join("\n"), href: "/safe" });
    else findings.push({ id: "rls-on", status: "pass", title: `Row Level Security is on for all ${created.length} table${created.length === 1 ? "" : "s"} created here`, detail: "Now check the policies: RLS with a policy like using (true) is open again." });
  }

  if (/stripe/i.test(text) && /webhook/i.test(text) && /\b(?:checkout\.session\.completed|payment_intent\.succeeded|invoice\.paid|event\.type)\b/.test(text) && !/constructEvent(?:Async)?\s*\(/.test(text)) {
    findings.push({ id: "stripe-unsigned", status: "warn", title: "This Stripe webhook does not seem to check its signature",
      detail: "Without stripe.webhooks.constructEvent anyone can post a fake \"payment succeeded\" to your endpoint and get the product for free.",
      fix: "Read the raw body and call stripe.webhooks.constructEvent(body, request.headers.get(\"stripe-signature\"), process.env.STRIPE_WEBHOOK_SECRET) before trusting the event." });
  }

  if (!leaks.length && publicKeys.length) findings.push({ id: "public-keys", status: "pass", title: "Only public keys found", detail: "Publishable and anon keys are made to be public. Your database rules decide what they can reach." });
  if (!findings.some(finding => finding.status !== "pass")) findings.push({ id: "clean", status: "pass", title: "No leaked keys, public secrets or open tables found", detail: "Checked for live API keys, secrets behind NEXT_PUBLIC_/VITE_ names, wildcard image hosts, service_role in browser code, tables without Row Level Security and unsigned Stripe webhooks." });
  const order = { fail: 0, warn: 1, pass: 2 } as const;
  return findings.sort((a, b) => order[a.status] - order[b.status]);
}

/** The local first look at a build log: which known failure it matches. The AI diagnosis lives on /diagnose. */
export function triageLog(text: string): { matched: boolean; titles: string[]; firstLine: number | null } {
  try {
    const result = diagnoseBuildLog(text.slice(-12000));
    return { matched: result.status === "matched", titles: result.diagnoses.map(d => d.title), firstLine: result.diagnoses[0]?.evidenceLineNumbers[0] ?? null };
  } catch { return { matched: false, titles: [], firstLine: null }; }
}
