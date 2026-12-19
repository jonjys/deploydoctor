import Link from "next/link";
import { LegalLinks } from "@/components/legal-links";
import { PulseMark } from "@/components/site-nav";
import { getT } from "@/lib/lang";
import { OPERATOR_LINE } from "@/lib/operator";

/** One footer for every page: product links, legal links, the operator line and the Nytto Labs family link. */
export async function SiteFooter() {
  const { lang, t } = await getT();
  const sv = lang === "sv";
  const product = [
    { href: "/", label: t("nav.scan") },
    { href: "/ceo", label: sv ? "Rapport för vd:n" : "CEO brief" },
    { href: "/scan", label: sv ? "Skanna vad som helst" : "Scan anything" },
    { href: "/bill-check", label: sv ? "Fakturakollen" : "Bill check" },
    { href: "/safe", label: sv ? "Kolla min app" : "Check my app" },
    { href: "/fix", label: sv ? "Fixa en build" : "Fix a build" },
    { href: "/diagnose", label: t("nav.diagnose") },
    { href: "/pricing", label: t("nav.pricing") },
  ];
  const resources = [
    { href: "/guides", label: t("nav.guides") },
    { href: "/errors", label: sv ? "Vercel-fel" : "Vercel errors" },
    { href: "/webhook-replay-lab", label: "Webhook Replay Lab" },
    { href: "/ci", label: "GitHub Action" },
    { href: "/ai-plugin", label: "AI / MCP" },
    { href: "/stats", label: t("nav.stats") },
  ];
  return <footer className="ob-footer">
    <div className="site-shell">
      <div className="ob-footer-grid">
        <div className="ob-footer-about">
          <Link className="ob-footer-brand" href="/"><PulseMark /><span>Guardnote</span></Link>
          <p>{sv ? "Hette tidigare DeployDoctor. Av NyttoLabs · Läs mer om begränsningarna i varje rapport." : "Formerly DeployDoctor. By NyttoLabs · Each report explains its limitations."}</p>
        </div>
        <nav aria-label={sv ? "Produkt" : "Product"}>
          <h2>Guardnote</h2>
          <ul>{product.map(item => <li key={item.href}><Link href={item.href}>{item.label}</Link></li>)}</ul>
        </nav>
        <nav aria-label={sv ? "Resurser" : "Resources"}>
          <h2>{sv ? "Resurser" : "Resources"}</h2>
          <ul>{resources.map(item => <li key={item.href}><Link href={item.href}>{item.label}</Link></li>)}</ul>
        </nav>
        <div>
          <h2>{sv ? "Del av Nytto Labs" : "Part of Nytto Labs"}</h2>
          <ul><li><a href="https://www.nyttolabs.com/">nyttolabs.com</a></li></ul>
        </div>
      </div>
      <div className="ob-footer-last">
        <LegalLinks />
        <span>{OPERATOR_LINE}</span>
        <span>{sv ? "Del av" : "Part of"} <a href="https://www.nyttolabs.com/">Nytto Labs</a></span>
      </div>
    </div>
  </footer>;
}
