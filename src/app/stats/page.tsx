import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { SiteNav } from "@/components/site-nav";
import { getLang } from "@/lib/lang";
import { scanInsights } from "@/lib/scan-insights-store";
import { FindingStats } from "@/components/finding-stats";
export const metadata = pageMeta({ title: "DeployDoctor stats — common deployment findings", description: "Anonymous statistics from recent public repository scans. See common findings, review warnings and how the numbers are calculated.", path: "/stats" });
export const dynamic = "force-dynamic";
export default async function StatsPage() {
  const [data, lang] = await Promise.all([scanInsights(), getLang()]);
  const sv = lang === "sv";
  return <main className="site-shell"><SiteNav current="stats" /><header className="pricing-header"><p className="section-kicker">{sv ? "Öppen statistik" : "Open statistics"}</p><h1>{sv ? "Vad hittar skanningarna?" : "What do the scans find?"}</h1><p>{sv ? "Riktiga fynd från offentliga repo-skanningar. Inga privata repon, kodrader eller användarnamn visas." : "Real findings from public repository scans. No private repos, source code or usernames are shown."}</p></header>
    {!data ? <p role="status">{sv ? "Statistiken kan inte hämtas just nu. Försök igen om en stund." : "Statistics are unavailable right now. Please try again shortly."}</p> : <>
      <div className="stats-metrics"><article><strong>{data.scans.toLocaleString(lang)}</strong><span>{sv ? "kompletta offentliga skanningar" : "complete public scans"}</span></article><article><strong>{data.repositories.toLocaleString(lang)}</strong><span>{sv ? "olika offentliga repon" : "distinct public repos"}</span></article><article><strong>{data.windowDays}</strong><span>{sv ? "dagars underlag" : "days of data"}</span></article></div>
      <section className="stats-section"><h2>{sv ? "Vanligaste fynden" : "Most common findings"}</h2><p>{sv ? "Ett fynd betyder att en kontroll hittade en risk. Det är inte statistik över faktiskt misslyckade deployer." : "A finding means a check identified a risk. These are not counts of deployments that actually failed."}</p>
        <FindingStats data={data} lang={lang} />
      </section>
      <section className="stats-section"><h2>{sv ? "Skanningar per dag" : "Scans per day"}</h2><p>{sv ? "Kompletta offentliga skanningar, inklusive omskanningar. Dagar räknas i UTC." : "Complete public scans, including rescans. Days use UTC."}</p><details className="stats-method"><summary>{sv ? "Visa daglig skanningsvolym" : "Show daily scan volume"}</summary><div className="scan-days">{data.days.length > 0 ? data.days.map(day => <div key={day.day}><time dateTime={day.day}>{day.day}</time><meter min={0} max={Math.max(1, ...data.days.map(d => d.count))} value={day.count} aria-label={`${day.day}: ${day.count}`} /><strong>{day.count}</strong></div>) : <p>{sv ? "Inga skanningar att visa ännu." : "No scans to show yet."}</p>}</div></details></section>
      <details className="stats-method"><summary>{sv ? "Så räknar vi" : "How we count"}</summary><p>{sv ? "Vi räknar upp till de 5 000 senaste kompletta offentliga skanningarna från de senaste 30 dagarna. Exempelrapporter och ofullständiga skanningar är borttagna. Rangordningen använder senaste kompletta skanningen per repo, så upprepade skanningar inte väger tyngre. Varje procent har antalet repon där just kontrollen kördes som nämnare. Ignorerade kontroller räknas inte. Underlaget är användarvalt och representerar inte alla GitHub-repon." : "We use up to the 5,000 latest complete public scans from the past 30 days, excluding example reports and partial scans. Rankings use the latest complete scan per repo so rescans do not carry extra weight. Each percentage uses the repos where that check ran as its denominator. Ignored checks are excluded. This is a self-selected sample, not representative of all GitHub repos."}</p><p>{sv ? "Uppdaterat" : "Updated"}: <time dateTime={data.generatedAt}>{new Date(data.generatedAt).toLocaleString(sv ? "sv-SE" : "en-GB", { timeZone: "UTC" })} UTC</time>{" · "}{sv ? "Data cachelagras i cirka en minut." : "Data is cached for about one minute."}</p></details>

    </>}
    <section className="guide-cta"><h2>{sv ? "Från fynd till fix" : "From finding to fix"}</h2><p>{sv ? "Lär dig varför byggen fallerar, eller kontrollera ditt eget repo." : "Learn why builds fail, or check your own repository."}</p><div className="guide-cta-links"><Link className="cta-button" href="/">{sv ? "Skanna ditt repo" : "Scan your repo"} →</Link><Link href="/guides">{sv ? "Läs guiderna" : "Read the guides"} →</Link></div></section>
  </main>;
}
