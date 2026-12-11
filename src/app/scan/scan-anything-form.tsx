"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CopyTextButton } from "@/components/copy-text-button";
import { classifyInput, LOG_HANDOFF_KEY, scanPastedText, triageLog, type ScanTarget, type TextFinding } from "@/lib/scan-anything";
import type { SafetyReport } from "@/lib/app-safety-copy";

type Tone = "fail" | "warn" | "pass" | "info";
type Card = { key: string; title: string; tone: Tone; verdict: string; lines: string[]; href?: string; cta?: string; findings?: TextFinding[] };
type RepoSafety = { verdict: "red-flags" | "check" | "no-red-flags"; headline: string; counts: Record<string, number>; filesRead: number };
type BillSummary = { verdict: "open" | "warnings" | "clean"; host: string; summary: { fail: number; warn: number; pass: number }; findings: Array<{ status: string; title: string }> };

const DETECTED: Record<ScanTarget["kind"], string> = {
  empty: "Paste a repo, a live app, a build log, or code / config / .env",
  repo: "GitHub repo → malware check + deploy scan",
  site: "Live app → leaked keys, open database, public files, bill leaks",
  log: "Build log → what broke and how to fix it",
  text: "Code / config / SQL / .env → scanned in your browser, never uploaded",
};
const EXAMPLES = [
  { label: "a repo", value: "vercel/next.js" },
  { label: "a live app", value: "deploydoctor.nyttolabs.com" },
  { label: "a .env", value: "NEXT_PUBLIC_SUPABASE_URL=https://abc.supabase.co\nNEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=eyJ...\nSTRIPE_SECRET_KEY=sk_live_..." },
  { label: "a next.config", value: "const nextConfig = {\n  images: {\n    remotePatterns: [{ protocol: \"https\", hostname: \"**\" }],\n  },\n};\nexport default nextConfig;" },
];

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "The check could not finish. Try again shortly.");
  return data;
}

function failed(key: string, title: string, error: unknown, href: string): Card {
  return { key, title, tone: "info", verdict: "Could not finish", lines: [error instanceof Error ? error.message : "Try again shortly."], href, cta: "Open the full check" };
}

async function repoCards(repo: string): Promise<Card[]> {
  const safety = await post<RepoSafety>("/api/repo-safety", { repo }).then((report): Card => ({
    key: "repo-safety", title: "Safe to download and run?",
    tone: report.verdict === "red-flags" ? "fail" : report.verdict === "check" ? "warn" : "pass",
    verdict: report.verdict === "red-flags" ? "Red flags" : report.verdict === "check" ? "Worth a look" : "No red flags",
    lines: [report.headline, `${report.filesRead.toLocaleString("en-US")} files read. Nothing was run.`],
    href: `/is-this-repo-safe/${repo}`, cta: "See every finding",
  })).catch(error => failed("repo-safety", "Safe to download and run?", error, `/is-this-repo-safe/${repo}`));
  return [safety, {
    key: "deploy", title: "Will it deploy on Vercel?", tone: "info", verdict: "One click away",
    lines: ["Missing modules, environment variables, build settings and the Node version, read from the code without running it."],
    href: `/?repo=${encodeURIComponent(repo)}#scan-repository`, cta: "Run the deploy scan",
  }];
}

async function siteCards(target: Extract<ScanTarget, { kind: "site" }>, mine: boolean): Promise<Card[]> {
  const safe = post<SafetyReport>("/api/safe", { url: target.url }).then((report): Card => {
    const red = report.findings.filter(f => f.status === "fail");
    return {
      key: "safe", title: "Leaked keys, open database, public files",
      tone: red.length ? "fail" : report.summary.warn ? "warn" : "pass",
      verdict: red.length ? `${red.length} critical` : report.owner.verified ? "No issues found" : "Public checks passed",
      lines: red.length ? red.slice(0, 3).map(f => f.title) : [`${report.summary.pass} checks passed${report.summary.warn ? `, ${report.summary.warn} to improve` : ""}.`, ...(report.owner.verified ? [] : ["Prove you own the site to test the database and .env files too."])],
      href: `/safe?url=${encodeURIComponent(report.host)}`, cta: red.length ? "See how to fix it" : "See the full report",
    };
  }).catch(error => failed("safe", "Leaked keys, open database, public files", error, `/safe?url=${encodeURIComponent(target.host)}`));
  const bill = mine
    ? post<BillSummary>("/api/bill-check", { url: target.url, consent: true }).then((report): Card => ({
      key: "bill", title: "Can strangers run up your bill?",
      tone: report.verdict === "open" ? "fail" : report.verdict === "warnings" ? "warn" : "pass",
      verdict: report.verdict === "open" ? "Yes: open to anyone" : report.verdict === "warnings" ? "Nothing open, some waste" : "No bill leaks",
      lines: report.findings.filter(f => f.status === "fail" || f.status === "warn").slice(0, 3).map(f => f.title).concat(report.verdict === "clean" ? ["Your image optimizer refuses outsiders."] : []),
      href: `/bill-check?url=${encodeURIComponent(target.host)}`, cta: report.verdict === "clean" ? "See the full report" : "Close it",
    })).catch(error => failed("bill", "Can strangers run up your bill?", error, `/bill-check?url=${encodeURIComponent(target.host)}`))
    : Promise.resolve<Card>({ key: "bill", title: "Can strangers run up your bill?", tone: "info", verdict: "Not run",
      lines: ["Tick “This is my site” to test whether anyone can make your image optimizer work, and bill you, for them."], href: `/bill-check?url=${encodeURIComponent(target.host)}`, cta: "Open the bill check" });
  return Promise.all([safe, bill]);
}

function logCards(text: string): Card[] {
  const triage = triageLog(text);
  return [{
    key: "log", title: "Why the build failed", tone: triage.matched ? "fail" : "info",
    verdict: triage.matched ? triage.titles[0] : "Needs a closer look",
    lines: triage.matched ? [`First match on line ${triage.firstLine}.${triage.titles.length > 1 ? ` Also: ${triage.titles.slice(1).join(", ")}.` : ""}`, "The AI diagnosis reads the whole log and names the file, the cause and the fix. Free."]
      : ["No known pattern matched. The AI diagnosis reads the whole log and names the file, the cause and the fix. Free."],
    href: "/diagnose", cta: "Get the exact fix",
  }];
}

function textCards(text: string): Card[] {
  const findings = scanPastedText(text);
  const fails = findings.filter(f => f.status === "fail").length, warns = findings.filter(f => f.status === "warn").length;
  return [{ key: "text", title: "Your code, config or .env", tone: fails ? "fail" : warns ? "warn" : "pass",
    verdict: fails ? `${fails} critical` : warns ? `${warns} to check` : "Nothing red", lines: ["Scanned in your browser. Nothing you pasted left this page."], findings }];
}

export function ScanAnythingForm() {
  const [input, setInput] = useState("");
  const [mine, setMine] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cards, setCards] = useState<Card[] | null>(null);
  const target = useMemo(() => classifyInput(input), [input]);

  async function run(event?: React.FormEvent) {
    event?.preventDefault();
    if (target.kind === "empty") return;
    setBusy(true); setCards(null);
    try {
      if (target.kind === "repo") setCards(await repoCards(target.repo));
      else if (target.kind === "site") setCards(await siteCards(target, mine));
      else if (target.kind === "log") {
        // The log waits in this tab for /diagnose; nothing is sent until the visitor asks for the AI diagnosis there.
        try { sessionStorage.setItem(LOG_HANDOFF_KEY, target.text.slice(-20000)); } catch { /* private mode: they paste again */ }
        setCards(logCards(target.text));
      } else setCards(textCards(target.text));
    } finally { setBusy(false); }
  }

  const red = cards?.filter(card => card.tone === "fail").length ?? 0;
  const issues = cards?.reduce((sum, card) => sum + (card.findings ? card.findings.filter(f => f.status === "fail").length : card.tone === "fail" ? 1 : 0), 0) ?? 0;
  const share = cards ? `https://x.com/intent/tweet?text=${encodeURIComponent(issues ? `Pasted my app into one box and it found ${issues} thing${issues === 1 ? "" : "s"} I really did not want public. Took 20 seconds.\n\nScan yours:` : "Pasted my app into one box: leaked keys, open database, bill leaks. Nothing red.\n\nScan yours:")}&url=${encodeURIComponent("https://deploydoctor.nyttolabs.com/scan")}` : null;

  return (
    <div className="scan-anything">
      <form onSubmit={run}>
        <label className="sr-only" htmlFor="scan-input">Paste anything</label>
        <textarea id="scan-input" className="scan-input" value={input} onChange={event => { setInput(event.target.value.slice(0, 60000)); setCards(null); }}
          rows={input.includes("\n") ? 10 : 3} spellCheck={false} autoCapitalize="none" placeholder={"github.com/you/your-app\nyour-app.lovable.app\n…or paste a failed build log, your next.config, a SQL migration or an .env"}
          onKeyDown={event => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void run(); }} />
        <div className="scan-bar">
          <span className={`scan-pill is-${target.kind}`} aria-live="polite">{DETECTED[target.kind]}</span>
          <button className="scan-button" type="submit" disabled={busy || target.kind === "empty"}>{busy ? "Scanning…" : "Scan it"} <span aria-hidden="true">→</span></button>
        </div>
        {target.kind === "site" && <label className="scan-consent"><input type="checkbox" checked={mine} onChange={event => setMine(event.target.checked)} /> This is my site (or I may test it): also check whether strangers can run up its bill. That test asks the site to resize one 1×1 image.</label>}
        {target.kind === "empty" && <p className="scan-examples">Try {EXAMPLES.map((example, index) => <span key={example.label}>{index ? (index === EXAMPLES.length - 1 ? " or " : ", ") : ""}<button type="button" className="link-button" onClick={() => setInput(example.value)}>{example.label}</button></span>)}.</p>}
      </form>

      {cards && (
        <section className="scan-results" aria-live="polite">
          <p className="section-kicker">{target.kind === "site" ? target.host : target.kind === "repo" ? target.repo : target.kind === "log" ? "BUILD LOG" : "PASTED TEXT"}</p>
          <h2>{red ? `${issues} thing${issues === 1 ? "" : "s"} to fix` : "Nothing red"}</h2>
          <div className="scan-cards">
            {cards.map(card => (
              <article key={card.key} className={`scan-card is-${card.tone}`}>
                <p className="safe-area">{card.title}</p>
                <strong>{card.verdict}</strong>
                {card.lines.map(line => <p key={line}>{line}</p>)}
                {card.findings && (
                  <ol className="safe-findings">
                    {card.findings.map(finding => (
                      <li key={finding.id} className={`is-${finding.status}`}>
                        <strong>{finding.title}</strong>
                        <p>{finding.detail}</p>
                        {finding.fix && (finding.fix.includes("\n") || finding.fix.startsWith("alter table")
                          ? <><pre className="safe-sql"><code>{finding.fix}</code></pre><CopyTextButton text={finding.fix} label="Copy the SQL" copiedLabel="Copied" /></>
                          : <p className="safe-fix">{finding.fix}</p>)}
                        {finding.href && <p><Link href={finding.href}>{finding.href === "/bill-check" ? "Test the live site →" : "Check the live database →"}</Link></p>}
                      </li>
                    ))}
                  </ol>
                )}
                {card.href && <Link className="cta-button" href={card.href}>{card.cta} →</Link>}
              </article>
            ))}
          </div>
          {share && <p><a className="cta-button" href={share} target="_blank" rel="noopener noreferrer">Share on X</a></p>}
        </section>
      )}
    </div>
  );
}
