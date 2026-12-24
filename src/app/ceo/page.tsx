import type { Metadata } from "next";
import { SiteNav } from "@/components/site-nav";
import { getLang } from "@/lib/lang";
import { ogImage } from "@/lib/og";
import { CeoBriefForm } from "./ceo-brief-form";

const TITLE = "Is our website safe? The one-page CEO brief";
const SUB = "A grade, what could hurt the business, what it can cost, and a ready-written message for your developer. 30 seconds, no account.";

export const metadata: Metadata = {
  title: `${TITLE} | DeployDoctor`,
  description: "For CEOs and owners who did not build their own website. Enter the address and get a plain-language brief: leaked keys, open customer data, hosting bill risks, missing legal pages and search visibility, what each can cost, and a message your developer can act on.",
  alternates: { canonical: "/ceo" },
  openGraph: { title: TITLE, description: SUB, url: "/ceo", type: "website", images: ogImage(TITLE, SUB).openGraph },
  twitter: { card: "summary_large_image", title: TITLE, images: ogImage(TITLE, SUB).twitter },
};

const COPY = {
  en: {
    kicker: "FOR CEOS AND OWNERS",
    h1: "Is our website safe?",
    em: "One page, plain language.",
    lead: "Enter your company's website. In about 30 seconds you get a grade, what could hurt the business, what it can cost, and a ready-written message for your developer. No account, nothing to install.",
    checksTitle: "What it looks for",
    checks: [
      ["Customer data", "Database tables anyone on the internet can read without logging in."],
      ["Money", "Secret keys to paid services in the site's code, and settings that let strangers run up your hosting bill."],
      ["Legal", "Privacy policy, terms, returns and contact details, and whether your VAT number checks out in the EU register."],
      ["Sales", "Whether Google and AI assistants are allowed to read the site and can tell what you offer."],
      ["Trust", "Developer files left public and basic browser protection for your visitors."],
    ],
    whenTitle: "When to run it",
    when: [
      "After an agency, a freelancer or an AI tool built or changed the site.",
      "Before a board meeting, an investor's due diligence or a large customer's security questionnaire.",
      "Before a campaign that will send a lot of people to the site.",
    ],
    honestTitle: "What it is, and what it is not",
    honest: "It reads only what anyone on the internet can already see. It does not log in, guess passwords or try to break anything, and nothing from the check is saved. A good grade means the common, costly mistakes are not there. It is not a full security audit.",
  },
  sv: {
    kicker: "FÖR VD:AR OCH ÄGARE",
    h1: "Är vår webbplats säker?",
    em: "En sida, på vanlig svenska.",
    lead: "Skriv in ert företags webbplats. På cirka 30 sekunder får du ett betyg, vad som kan skada verksamheten, vad det kan kosta och ett färdigskrivet meddelande till er utvecklare. Inget konto, inget att installera.",
    checksTitle: "Det här letar den efter",
    checks: [
      ["Kunddata", "Databastabeller som vem som helst på internet kan läsa utan att logga in."],
      ["Pengar", "Hemliga nycklar till betaltjänster i sajtens kod, och inställningar som låter främlingar driva upp er hostingfaktura."],
      ["Juridik", "Integritetspolicy, villkor, ångerrätt och kontaktuppgifter, och om ert momsnummer stämmer i EU:s register."],
      ["Försäljning", "Om Google och AI-assistenter får läsa sajten och kan avgöra vad ni erbjuder."],
      ["Förtroende", "Utvecklarfiler som ligger öppna och grundläggande webbläsarskydd för era besökare."],
    ],
    whenTitle: "När du ska köra den",
    when: [
      "När en byrå, en frilansare eller ett AI-verktyg har byggt eller ändrat sajten.",
      "Före ett styrelsemöte, en investerares due diligence eller en stor kunds säkerhetsfrågor.",
      "Före en kampanj som ska skicka många till sajten.",
    ],
    honestTitle: "Vad det är, och vad det inte är",
    honest: "Den läser bara det som alla på internet redan kan se. Den loggar inte in, gissar inga lösenord och försöker inte bryta sig in, och inget från kontrollen sparas. Ett bra betyg betyder att de vanliga, dyra misstagen inte finns där. Det är ingen fullständig säkerhetsrevision.",
  },
};

export default async function CeoBriefPage({ searchParams }: { searchParams: Promise<{ site?: string | string[] }> }) {
  const lang = await getLang();
  const copy = COPY[lang];
  const raw = (await searchParams).site;
  const site = (Array.isArray(raw) ? raw[0] : raw ?? "").slice(0, 200);
  return (
    <main className="site-shell">
      <SiteNav current="ceo" />
      <article className="guide ceo-page">
        <p className="section-kicker">{copy.kicker}</p>
        <h1>{copy.h1} <em className="ob-em">{copy.em}</em></h1>
        <p className="guide-lead">{copy.lead}</p>
        <CeoBriefForm lang={lang} initialSite={site} />
        <div className="no-print">
          <h2>{copy.checksTitle}</h2>
          <ul>{copy.checks.map(([name, text]) => <li key={name}><strong>{name}</strong>: {text}</li>)}</ul>
          <h2>{copy.whenTitle}</h2>
          <ul>{copy.when.map((line) => <li key={line}>{line}</li>)}</ul>
          <h2>{copy.honestTitle}</h2>
          <p>{copy.honest}</p>
        </div>
      </article>
    </main>
  );
}
