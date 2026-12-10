"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CopyTextButton } from "@/components/copy-text-button";
import { ScanCheckoutButton } from "@/components/scan-checkout-button";
import type { BillReport } from "@/lib/bill-check";

const SITE = "https://deploydoctor.nyttolabs.com";

const VERDICT = {
  open: { label: "STRANGERS CAN SPEND YOUR MONEY", className: "is-bad", line: "Something on this site does paid work for anyone who asks. Close the red items first." },
  warnings: { label: "NOTHING OPEN, SOME WASTE", className: "is-mid", line: "Nobody can borrow your optimizer, but bots cost you more than they should." },
  clean: { label: "NO BILL LEAKS FOUND", className: "is-good", line: "Your image optimizer refuses outsiders and repeat visits come from the cache." },
} as const;

export function BillCheckForm({ initialUrl = "" }: { initialUrl?: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [consent, setConsent] = useState(Boolean(initialUrl));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<BillReport | null>(null);

  async function run(event?: React.FormEvent) {
    event?.preventDefault();
    if (!consent) { setError("Tick the box first: only check a site you own or may test."); return; }
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/bill-check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, consent: true }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { setError(body.error ?? "The check could not finish."); setReport(null); }
      else setReport(body as BillReport);
    } catch { setError("The check could not finish. Check your connection."); }
    finally { setBusy(false); }
  }

  // Back from a checkout: run once for the address in the link (the buyer confirmed ownership before paying).
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !initialUrl) return;
    started.current = true;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, for the address the page opened with
  }, [initialUrl]);

  const verdict = report ? VERDICT[report.verdict] : null;
  const share = report && report.verdict === "clean"
    ? `https://x.com/intent/tweet?text=${encodeURIComponent(`Checked whether strangers can run up my hosting bill. ${report.host}: no leaks.\n\nCheck yours:`)}&url=${encodeURIComponent(`${SITE}/bill-check`)}`
    : null;

  return (
    <div className="safe-check">
      <form className="repo-form" onSubmit={run}>
        <div className="input-shell">
          <span aria-hidden="true" className="leak-icon">💸</span>
          <label className="sr-only" htmlFor="bill-url">Live app address</label>
          <input className="repo-input" id="bill-url" type="text" inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="my-app.vercel.app" value={url} onChange={event => setUrl(event.target.value)} required />
          <button className="scan-button" type="submit" disabled={busy}>{busy ? "Checking…" : "Check my bill"} <span aria-hidden="true">→</span></button>
        </div>
        <label className="plugin-line" style={{ display: "flex", gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
          <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} style={{ marginTop: 3 }} />
          <span>This is my site, or I am allowed to test it. The check asks it to resize one 1x1 pixel, nothing more.</span>
        </label>
        <p className="plugin-line">Free. Read-only. Nothing is saved.</p>
      </form>

      {error && <p className="leak-error" role="alert">{error}</p>}

      {report && verdict && (
        <section className="safe-result" aria-live="polite">
          <div className={`safe-verdict ${verdict.className}`}>
            <p className="section-kicker">{report.host}{report.vercel ? " · on Vercel" : ""}{report.partial ? " · partial" : ""}</p>
            <h2>{verdict.label}</h2>
            <p>{verdict.line}</p>
            <p className="safe-counts"><span>{report.summary.fail} critical</span><span>{report.summary.warn} to improve</span><span>{report.summary.pass} passed</span></p>
          </div>

          <ol className="safe-findings">
            {report.findings.map(finding => (
              <li key={finding.id} className={`is-${finding.status}`}>
                <strong>{finding.title}</strong>
                <p>{finding.detail}</p>
                {finding.fix && <p className="safe-fix">{finding.fix}</p>}
                {finding.snippet && <>
                  <pre className="safe-sql"><code>{finding.snippet}</code></pre>
                  <div className="action-buttons"><CopyTextButton text={finding.snippet} label="Copy" copiedLabel="Copied" /></div>
                </>}
              </li>
            ))}
          </ol>

          {report.locked && (
            <div className="plan-unlock">
              <div>
                <strong>Get the exact fix for {report.host}</strong>
                <p>Step-by-step fixes and a next.config block that allows only the image hosts your site really uses{report.imageHosts.length ? ` (we found ${report.imageHosts.length})` : ""}, ready to paste. Then run the check again to see it go green. Included in the 24-hour pass with unlimited scans.</p>
              </div>
              <ScanCheckoutButton plan="day" context={`bill:${report.host}`}>Unlock the fixes · $2 →</ScanCheckoutButton>
            </div>
          )}

          {!report.locked && report.verdict !== "clean" && <button type="button" className="cta-button" onClick={() => run()} disabled={busy}>{busy ? "Checking…" : "I fixed it, check again"}</button>}
          {share && <p><a className="cta-button" href={share} target="_blank" rel="noopener noreferrer">Share the result on X</a></p>}
          <p className="plugin-line">Want the security side too? Run <Link href={`/safe?url=${encodeURIComponent(report.host)}`}>Is my app safe?</Link> on the same site.</p>
        </section>
      )}
    </div>
  );
}
