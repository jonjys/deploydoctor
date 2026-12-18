"use client";

import { useState } from "react";
import { CopyTextButton } from "@/components/copy-text-button";
import { ScanCheckoutButton } from "@/components/scan-checkout-button";
import { buildBrief, type Brief, type BriefLang, type Consequence, type RiskLevel } from "@/lib/ceo-brief";
import type { SafetyReport } from "@/lib/app-safety-copy";
import type { BillReport } from "@/lib/bill-check";
import type { SiteCheckReport } from "@/lib/site-check-copy";

const UI = {
  en: {
    label: "Your company's website",
    placeholder: "yourcompany.com",
    mine: "This is our website, or I have permission to check it. (Lets us test whether strangers can run up your hosting bill.)",
    go: "Get the brief",
    running: "Checking security, legal pages and hosting costs… about 30 seconds",
    grade: "Grade",
    risks: "What needs attention",
    noRisks: "Nothing that needs attention right now.",
    cost: "What it can cost",
    forDev: "For your developer",
    good: "What is already in order",
    questions: "Questions to ask your developer or agency",
    message: "Message to your developer",
    messageHint: "Copy it into an email or chat. It has the technical details, so you do not need to explain anything.",
    copy: "Copy the message",
    copied: "Copied",
    email: "Open in email",
    print: "Print or save as PDF",
    gaps: "Not fully checked",
    unlock: "Want the exact fixes too? The lock-down SQL for your database and the corrected configuration go straight into the message. One-time payment, no subscription.",
    unlockCta: "Get the exact fixes · $2 →",
    privacy: "Nothing from this check is saved or published. Only you see this brief.",
    error: "Enter your website address, for example yourcompany.com.",
    consequence: { data: "Customer data", money: "Money", legal: "Legal", sales: "Sales", trust: "Trust" } as Record<Consequence, string>,
    level: { critical: "Critical", high: "High", medium: "Medium", low: "Low" } as Record<RiskLevel, string>,
    subject: (host: string) => `Website check of ${host}: please fix`,
  },
  sv: {
    label: "Ert företags webbplats",
    placeholder: "dittforetag.se",
    mine: "Det här är vår webbplats, eller så har jag lov att kontrollera den. (Då kan vi testa om främlingar kan driva upp er hostingfaktura.)",
    go: "Ta fram rapporten",
    running: "Kontrollerar säkerhet, juridiska sidor och hostingkostnader… cirka 30 sekunder",
    grade: "Betyg",
    risks: "Det här behöver åtgärdas",
    noRisks: "Inget som behöver åtgärdas just nu.",
    cost: "Vad det kan kosta",
    forDev: "Till er utvecklare",
    good: "Det här är redan i ordning",
    questions: "Frågor att ställa till er utvecklare eller byrå",
    message: "Meddelande till er utvecklare",
    messageHint: "Kopiera in det i ett mejl eller en chatt. Det har de tekniska detaljerna, så du behöver inte förklara något.",
    copy: "Kopiera meddelandet",
    copied: "Kopierat",
    email: "Öppna i mejl",
    print: "Skriv ut eller spara som PDF",
    gaps: "Inte helt kontrollerat",
    unlock: "Vill du ha de exakta åtgärderna också? SQL:en som låser er databas och den rättade konfigurationen hamnar direkt i meddelandet. Engångsbetalning, ingen prenumeration.",
    unlockCta: "Få de exakta åtgärderna · $2 →",
    privacy: "Inget från kontrollen sparas eller publiceras. Bara du ser rapporten.",
    error: "Skriv er webbplats adress, till exempel dittforetag.se.",
    consequence: { data: "Kunddata", money: "Pengar", legal: "Juridik", sales: "Försäljning", trust: "Förtroende" } as Record<Consequence, string>,
    level: { critical: "Kritiskt", high: "Högt", medium: "Medel", low: "Lågt" } as Record<RiskLevel, string>,
    subject: (host: string) => `Kontroll av ${host}: att åtgärda`,
  },
};

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "failed");
  return data;
}

export function hostOf(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return /\./.test(url.hostname) ? url.hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

export function CeoBriefForm({ lang, initialSite = "" }: { lang: BriefLang; initialSite?: string }) {
  const ui = UI[lang];
  const [site, setSite] = useState(initialSite);
  const [mine, setMine] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [brief, setBrief] = useState<Brief | null>(null);
  const [locked, setLocked] = useState(false);

  async function run(event: React.FormEvent) {
    event.preventDefault();
    const host = hostOf(site);
    if (!host) {
      setError(ui.error);
      return;
    }
    setError("");
    setRunning(true);
    setBrief(null);
    const url = `https://${host}`;
    const [safe, check, bill] = await Promise.allSettled([
      post<SafetyReport>("/api/safe", { url }),
      post<SiteCheckReport>("/api/site-check", { url }),
      mine ? post<BillReport>("/api/bill-check", { url, consent: true }) : Promise.reject(new Error("skipped")),
    ]);
    const value = <T,>(result: PromiseSettledResult<T>) => (result.status === "fulfilled" ? result.value : null);
    const safeReport = value(safe);
    const billReport = value(bill);
    setBrief(buildBrief({ host, safe: safeReport, site: value(check), bill: billReport, billSkipped: !mine }, lang));
    setLocked(Boolean(safeReport?.lockdown?.locked || billReport?.locked));
    setRunning(false);
    requestAnimationFrame(() => document.getElementById("ceo-brief")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <>
      <form className="ceo-form no-print" onSubmit={run}>
        <label htmlFor="ceo-site">{ui.label}</label>
        <div className="ceo-row">
          <input id="ceo-site" className="ceo-input" value={site} onChange={(event) => setSite(event.target.value)} placeholder={ui.placeholder} autoComplete="url" inputMode="url" spellCheck={false} />
          <button className="scan-button" type="submit" disabled={running} aria-busy={running}>{ui.go}</button>
        </div>
        <label className="scan-consent"><input type="checkbox" checked={mine} onChange={(event) => setMine(event.target.checked)} /> <span>{ui.mine}</span></label>
        {error ? <p className="ceo-error" role="alert">{error}</p> : null}
        {running ? <p className="ceo-running" role="status">{ui.running}</p> : null}
        <p className="ceo-privacy">{ui.privacy}</p>
      </form>

      {brief ? (
        <section id="ceo-brief" className="ceo-brief" aria-live="polite">
          <header className={`ceo-head is-${brief.grade ?? "none"}`}>
            <div className="ceo-grade" aria-label={`${ui.grade} ${brief.grade ?? "–"}`}><span>{ui.grade}</span><strong>{brief.grade ?? "–"}</strong></div>
            <div>
              <p className="ceo-host">{brief.host}</p>
              <h2>{brief.headline}</h2>
            </div>
          </header>

          <h3>{ui.risks}</h3>
          {brief.risks.length === 0 ? <p>{ui.noRisks}</p> : (
            <ol className="ceo-risks">
              {brief.risks.map((risk) => (
                <li key={risk.id} className={`ceo-risk is-${risk.level}`}>
                  <p className="ceo-tags"><span className="ceo-level">{ui.level[risk.level]}</span><span>{ui.consequence[risk.consequence]}</span></p>
                  <strong>{risk.title}</strong>
                  <p>{risk.why}</p>
                  <p className="ceo-cost"><b>{ui.cost}:</b> {risk.cost}</p>
                  <details>
                    <summary>{ui.forDev}</summary>
                    <ul>{risk.dev.map((line, index) => <li key={index}>{line}</li>)}</ul>
                  </details>
                </li>
              ))}
            </ol>
          )}

          {brief.good.length > 0 ? (
            <>
              <h3>{ui.good}</h3>
              <ul className="ceo-good">{brief.good.map((line) => <li key={line}>{line}</li>)}</ul>
            </>
          ) : null}

          <h3>{ui.questions}</h3>
          <ol className="ceo-questions">{brief.questions.map((line) => <li key={line}>{line}</li>)}</ol>

          <h3 className="no-print">{ui.message}</h3>
          <p className="no-print ceo-hint">{ui.messageHint}</p>
          <pre className="ceo-message no-print">{brief.devMessage}</pre>
          <div className="ceo-actions no-print">
            <CopyTextButton text={brief.devMessage} label={ui.copy} copiedLabel={ui.copied} />
            <a className="cta-button" href={`mailto:?subject=${encodeURIComponent(ui.subject(brief.host))}&body=${encodeURIComponent(brief.devMessage)}`}>{ui.email}</a>
            <button type="button" className="cta-button" onClick={() => window.print()}>{ui.print}</button>
          </div>
          {locked ? (
            <div className="ceo-unlock no-print">
              <p>{ui.unlock}</p>
              <ScanCheckoutButton plan="day" context={`ceo:${brief.host}`}>{ui.unlockCta}</ScanCheckoutButton>
            </div>
          ) : null}

          {brief.gaps.length > 0 ? (
            <>
              <h3>{ui.gaps}</h3>
              <ul className="ceo-gaps">{brief.gaps.map((line) => <li key={line}>{line}</li>)}</ul>
            </>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
