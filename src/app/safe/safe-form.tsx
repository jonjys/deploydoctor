"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CopyTextButton } from "@/components/copy-text-button";
import { ScanCheckoutButton } from "@/components/scan-checkout-button";
import { AREA_NAMES, type SafetyReport } from "@/lib/app-safety-copy";
import { sealFromReport, sealSnippet } from "@/lib/site-seal";

const SITE = "https://deploydoctor.nyttolabs.com";

const VERDICT = {
  "not-safe": { label: "NOT SAFE", className: "is-bad", line: "Fix the red items first. They are open to anyone right now." },
  "no-issues": { label: "NO ISSUES FOUND", className: "is-good", line: "Every check ran, including your database and source files." },
  "public-checks-passed": { label: "PUBLIC CHECKS PASSED", className: "is-mid", line: "Your database and source files were not tested yet. Prove you own the site to run them." },
} as const;

export function SafeForm({ initialUrl = "" }: { initialUrl?: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SafetyReport | null>(null);
  const [ranAt, setRanAt] = useState(0);

  async function run(event?: React.FormEvent) {
    event?.preventDefault();
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/safe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { setError(body.error ?? "The check could not finish."); setReport(null); }
      else { setReport(body as SafetyReport); setRanAt(Date.now()); }
    } catch { setError("The check could not finish. Check your connection."); }
    finally { setBusy(false); }
  }

  // Back from a checkout or a shared link: run once for the address in the link.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !initialUrl) return;
    started.current = true;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, for the address the page opened with
  }, [initialUrl]);

  const verdict = report ? VERDICT[report.verdict] : null;
  // The server stored the same seal: a verified owner who passed every check gets a badge for their footer.
  const sealed = report ? sealFromReport(report)?.status === "checked" : false;
  const share = report && report.verdict !== "not-safe"
    ? `https://x.com/intent/tweet?text=${encodeURIComponent(sealed ? `${report.host} passed every DeployDoctor security check: no leaked keys, no open database tables, no public .env.\n\nCheck yours:` : `Ran "Is my app safe?" on my live app: ${report.summary.pass} checks passed, 0 critical issues.\n\nCheck yours:`)}&url=${encodeURIComponent(sealed ? `${SITE}/safe/${report.host}` : `${SITE}/safe`)}`
    : null;

  return (
    <div className="safe-check">
      <form className="repo-form" onSubmit={run}>
        <div className="input-shell">
          <span aria-hidden="true" className="leak-icon">🛡️</span>
          <label className="sr-only" htmlFor="safe-url">Live app address</label>
          <input className="repo-input" id="safe-url" type="text" inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="my-app.lovable.app" value={url} onChange={event => setUrl(event.target.value)} required />
          <button className="scan-button" type="submit" disabled={busy}>{busy ? "Checking…" : "Is it safe?"} <span aria-hidden="true">→</span></button>
        </div>
        <p className="plugin-line">Free. Public checks run on any site. Database and file checks run only for the verified owner. Nothing is saved.</p>
      </form>

      {error && <p className="leak-error" role="alert">{error}</p>}

      {report && verdict && (
        <section className="safe-result" aria-live="polite">
          <div className={`safe-verdict ${verdict.className}`}>
            <p className="section-kicker">{report.host}{report.partial ? " · partial" : ""}</p>
            <h2>{verdict.label}</h2>
            <p>{verdict.line}</p>
            <p className="safe-counts"><span>{report.summary.fail} critical</span><span>{report.summary.warn} to improve</span><span>{report.summary.pass} passed</span></p>
          </div>

          <ol className="safe-findings">
            {report.findings.map(finding => (
              <li key={finding.id} className={`is-${finding.status}`}>
                <span className="safe-area">{AREA_NAMES[finding.area]}</span>
                <strong>{finding.title}</strong>
                <p>{finding.detail}</p>
                {finding.fix && <p className="safe-fix">{finding.fix}</p>}
              </li>
            ))}
          </ol>

          {report.lockdown && (
            <div className="safe-lockdown">
              <p className="section-kicker">LOCK IT DOWN</p>
              {report.lockdown.sql ? (
                <>
                  <strong>Paste this into Supabase, SQL Editor, and press Run</strong>
                  <p>It turns on Row Level Security for {report.lockdown.tables === 1 ? "the table" : `all ${report.lockdown.tables} tables`} above. Where a column ties a row to its user, each user keeps access to their own rows. Then run this check again: the red items should be gone.</p>
                  <pre className="safe-sql"><code>{report.lockdown.sql}</code></pre>
                  <div className="action-buttons">
                    <CopyTextButton text={report.lockdown.sql} label="Copy the SQL" copiedLabel="Copied" />
                    <button type="button" className="cta-button" onClick={() => run()} disabled={busy}>{busy ? "Checking…" : "I ran it, check again"}</button>
                  </div>
                </>
              ) : (
                <div className="plan-unlock">
                  <div>
                    <strong>Close {report.lockdown.tables === 1 ? "this table" : `these ${report.lockdown.tables} tables`} in one paste</strong>
                    <p>Ready-to-run SQL written for your tables&apos; own columns: Row Level Security on, and each user keeps access to their own rows. No guessing which column, no reading the Postgres docs. Included in the 24-hour pass with unlimited scans.</p>
                  </div>
                  <ScanCheckoutButton plan="day" context={`safe:${report.host}`}>Get the fix SQL · $2 →</ScanCheckoutButton>
                </div>
              )}
            </div>
          )}

          {sealed && (
            <div className="safe-seal">
              <p className="section-kicker">YOUR BADGE</p>
              <strong>Show visitors {report.host} is checked</strong>
              <p>Put this in your footer. It links to your public result page and turns grey on its own if 30 days pass without a new check, so it never claims more than was checked.</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- an external-style SVG badge, shown exactly as the owner will embed it */}
              <img src={`/badge/site/${report.host}.svg?v=${ranAt}`} alt="Security checked by DeployDoctor" height={20} />
              <div className="action-buttons">
                <CopyTextButton text={sealSnippet(report.host, SITE)} label="Copy the badge HTML" copiedLabel="Copied" />
                <Link className="cta-button" href={`/safe/${report.host}`}>See your public page</Link>
              </div>
              <p className="plugin-line">In Lovable or Bolt, ask: &quot;add this HTML to the footer on every page&quot; and paste it.</p>
            </div>
          )}

          {report.owner.verified && report.verdict === "not-safe" && <p className="plugin-line">Fix the red items and run the check again to get a public &quot;Security checked&quot; badge for your footer.</p>}

          {!report.owner.verified && (
            <div className="safe-verify">
              <strong>Test your database and source files</strong>
              <p>Pass every check as the verified owner and you get a public &quot;Security checked&quot; badge for your footer. {report.supabase ? `Your site uses the Supabase project ${report.supabase}. ` : ""}Prove you own {report.host}: publish this file, or add the meta tag to your homepage, redeploy, then run the check again.</p>
              <p className="safe-code"><code>{report.owner.file}</code> containing <code>{report.owner.token}</code></p>
              <div className="action-buttons">
                <CopyTextButton text={report.owner.token} label="Copy the file content" copiedLabel="Copied" />
                <CopyTextButton text={report.owner.meta} label="Copy the meta tag" copiedLabel="Copied" />
                <button type="button" className="cta-button" onClick={() => run()} disabled={busy}>{busy ? "Checking…" : "I added it, check again"}</button>
              </div>
              <p className="plugin-line">In Next.js put the file in public/.well-known/. In Lovable or Bolt, ask: &quot;add a file at public/.well-known/deploydoctor.txt with this content&quot;.</p>
            </div>
          )}

          {report.verdict === "not-safe" && <p>Want the code side fixed? <Link href="/#scan-repository">Scan the repo</Link> for the file and line, or follow <Link href="/launch-manual">the launch manual</Link>.</p>}
          {share && <p><a className="cta-button" href={share} target="_blank" rel="noopener noreferrer">Share the result on X</a></p>}
        </section>
      )}
    </div>
  );
}
