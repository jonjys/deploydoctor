// The CEO brief: the three live-site checks (safety, site trust, bill) read
// for someone who owns a website but does not build it. Every risk says what
// it means for the business, what it can cost, and the exact line a developer
// needs. Pure: it only reshapes reports the checks already returned, so it
// never claims anything the checks did not find.

import type { SafetyReport } from "@/lib/app-safety-copy";
import type { BillReport } from "@/lib/bill-check";
import type { SiteCheckReport } from "@/lib/site-check-copy";
import { SITE_URL } from "@/lib/site";

export type BriefLang = "en" | "sv";
export type RiskLevel = "critical" | "high" | "medium" | "low";
export type Consequence = "data" | "money" | "legal" | "sales" | "trust";
export type Grade = "A" | "B" | "C" | "D" | "F";

export type BriefRisk = {
  id: string;
  level: RiskLevel;
  consequence: Consequence;
  title: string;
  why: string;
  cost: string;
  /** For the developer: the check's own title, detail and fix, verbatim. */
  dev: string[];
};

export type Brief = {
  host: string;
  /** null when the security or trust check did not finish: a grade without them would be a guess. */
  grade: Grade | null;
  score: number;
  headline: string;
  risks: BriefRisk[];
  good: string[];
  questions: string[];
  devMessage: string;
  /** Checks that did not run or did not finish, in plain words. */
  gaps: string[];
};

type Finding = { id: string; status: string; title: string; detail: string; fix?: string | null; snippet?: string | null };
type Copy = { title: string; why: string; cost: string; consequence: Consequence };

export const LEVEL_POINTS: Record<RiskLevel, number> = { critical: 35, high: 15, medium: 7, low: 3 };
const LEVEL_ORDER: Record<RiskLevel, number> = { critical: 0, high: 1, medium: 2, low: 3 };

const GDPR = {
  en: "A personal data breach has to be reported to the data protection authority within 72 hours (GDPR art. 33). Fines can reach €20 million or 4% of annual turnover (art. 83).",
  sv: "En personuppgiftsincident ska anmälas till IMY inom 72 timmar (GDPR art. 33). Sanktionsavgiften kan bli upp till 20 miljoner euro eller 4 % av årsomsättningen (art. 83).",
};

const COPY: Record<BriefLang, Record<string, Copy>> = {
  en: {
    database: { consequence: "data", title: "Customer data can be read by anyone", why: "A table in your database answers anyone on the internet, without logging in.", cost: GDPR.en },
    "database-unclear": { consequence: "data", title: "Your database could not be fully checked", why: "The check found your database but could not confirm that it is locked.", cost: "Until someone confirms it, you do not know whether customer data is exposed." },
    keys: { consequence: "money", title: "A secret key is published on your website", why: "A password-like key to one of your paid services is in the code every visitor downloads.", cost: "Anyone who finds it can use that service on your account: charges, data and messages sent in your name." },
    files: { consequence: "trust", title: "Your website's source code can be downloaded", why: "Files meant for the developers are public on the live site.", cost: "Attackers and competitors can read exactly how the site works and look for weak spots." },
    headers: { consequence: "trust", title: "Basic browser protection is missing", why: "Standard safety settings that tell browsers how to protect your visitors are not switched on.", cost: "Small on its own, but it makes some attacks on your visitors easier and shows up in security reviews and procurement checks." },
    "bill-open": { consequence: "money", title: "Strangers can run up your hosting bill", why: "Your site resizes images from any address on the internet, at your expense.", cost: "Anyone can make your hosting bill grow by sending requests in a loop. On small plans your own images can stop loading when the allowance runs out." },
    "bill-quota": { consequence: "money", title: "Your image allowance is already used up", why: "Your hosting refused to resize more images this month.", cost: "Images on your own pages can fail to load until next month or until you pay for more." },
    "bill-uncached": { consequence: "money", title: "Your homepage is rebuilt on every visit", why: "Each visit, including from bots, runs server code instead of serving a stored copy.", cost: "Higher hosting costs and a slower site when traffic grows." },
    "legal-privacy": { consequence: "legal", title: "No privacy policy found", why: "Visitors cannot see what you do with their personal data.", cost: "Informing people is a legal duty when you collect personal data (GDPR art. 13), and its absence is a common reason customers and partners hesitate." },
    "legal-terms": { consequence: "legal", title: "No terms of service found", why: "There is no agreement that says what customers can expect and what you are liable for.", cost: "Disputes are decided without your terms, which usually favours the customer." },
    "legal-returns": { consequence: "legal", title: "No returns or cancellation policy found", why: "You appear to sell online, but the site does not say how customers cancel or return.", cost: "In the EU, missing information about the right of withdrawal can extend the customer's cancellation period by up to 12 months." },
    "legal-contact": { consequence: "trust", title: "No clear way to contact you", why: "Visitors cannot easily find who runs the site or how to reach you.", cost: "Buyers trust the site less, and online businesses in the EU are required to show contact details." },
    vat: { consequence: "legal", title: "The VAT number on the site does not check out", why: "The VAT number shown on your website did not validate against the EU's VIES register.", cost: "Business customers may not be able to deduct VAT on your invoices, and it looks careless in due diligence." },
    "ai-robots": { consequence: "sales", title: "Search engines or AI assistants are kept out", why: "Your site tells Google or AI assistants not to read it.", cost: "People searching for what you sell, or asking an AI assistant, may never be shown your site." },
    "ai-schema": { consequence: "sales", title: "Search engines cannot tell what you offer", why: "The site lacks the structured information search engines and AI assistants use to describe a business.", cost: "Plainer search results and fewer mentions in AI answers than competitors who have it." },
  },
  sv: {
    database: { consequence: "data", title: "Kunddata kan läsas av vem som helst", why: "En tabell i er databas svarar alla på internet, utan inloggning.", cost: GDPR.sv },
    "database-unclear": { consequence: "data", title: "Databasen gick inte att kontrollera helt", why: "Kontrollen hittade er databas men kunde inte bekräfta att den är låst.", cost: "Tills någon bekräftar det vet ni inte om kunddata ligger öppet." },
    keys: { consequence: "money", title: "En hemlig nyckel ligger öppet på er webbplats", why: "En lösenordsliknande nyckel till en av era betaltjänster finns i koden som varje besökare laddar ner.", cost: "Den som hittar den kan använda tjänsten på ert konto: kostnader, data och meddelanden i ert namn." },
    files: { consequence: "trust", title: "Webbplatsens källkod går att ladda ner", why: "Filer som är tänkta för utvecklarna ligger öppna på den skarpa sajten.", cost: "Angripare och konkurrenter kan läsa exakt hur sajten fungerar och leta svagheter." },
    headers: { consequence: "trust", title: "Grundläggande webbläsarskydd saknas", why: "Standardinställningar som talar om för webbläsare hur era besökare ska skyddas är inte påslagna.", cost: "Litet i sig, men det gör vissa attacker mot besökare lättare och syns i säkerhetsgranskningar och upphandlingar." },
    "bill-open": { consequence: "money", title: "Främlingar kan driva upp er hostingfaktura", why: "Sajten skalar om bilder från vilken adress som helst på internet, på er bekostnad.", cost: "Vem som helst kan få fakturan att växa genom att skicka anrop i en loop. På små planer kan era egna bilder sluta laddas när kvoten tar slut." },
    "bill-quota": { consequence: "money", title: "Er bildkvot är redan slut", why: "Hostingen vägrade skala om fler bilder den här månaden.", cost: "Bilder på era egna sidor kan sluta visas tills nästa månad eller tills ni betalar för mer." },
    "bill-uncached": { consequence: "money", title: "Startsidan byggs om vid varje besök", why: "Varje besök, även från botar, kör serverkod i stället för att visa en sparad kopia.", cost: "Högre hostingkostnad och långsammare sajt när trafiken växer." },
    "legal-privacy": { consequence: "legal", title: "Ingen integritetspolicy hittades", why: "Besökare kan inte se vad ni gör med deras personuppgifter.", cost: "Att informera är en skyldighet när ni samlar in personuppgifter (GDPR art. 13), och när den saknas tvekar kunder och partner ofta." },
    "legal-terms": { consequence: "legal", title: "Inga användarvillkor hittades", why: "Det finns inget avtal som säger vad kunder kan förvänta sig och vad ni ansvarar för.", cost: "Tvister avgörs utan era villkor, vilket oftast gynnar kunden." },
    "legal-returns": { consequence: "legal", title: "Ingen ånger- eller returpolicy hittades", why: "Ni verkar sälja på nätet, men sajten säger inte hur kunder ångrar eller returnerar.", cost: "Saknas information om ångerrätten kan kundens ångerfrist förlängas med upp till 12 månader." },
    "legal-contact": { consequence: "trust", title: "Inget tydligt sätt att kontakta er", why: "Besökare hittar inte lätt vem som driver sajten eller hur man når er.", cost: "Köpare litar mindre på sajten, och e-handlare i EU ska visa kontaktuppgifter." },
    vat: { consequence: "legal", title: "Momsnumret på sajten stämmer inte", why: "Momsregistreringsnumret på er webbplats gick inte att validera mot EU:s register VIES.", cost: "Företagskunder kan få problem att dra av momsen på era fakturor, och det ser slarvigt ut vid en granskning." },
    "ai-robots": { consequence: "sales", title: "Sökmotorer eller AI-assistenter stängs ute", why: "Sajten säger åt Google eller AI-assistenter att inte läsa den.", cost: "Den som söker efter det ni säljer, eller frågar en AI-assistent, kanske aldrig får se er sajt." },
    "ai-schema": { consequence: "sales", title: "Sökmotorer kan inte avgöra vad ni erbjuder", why: "Sajten saknar den strukturerade information sökmotorer och AI-assistenter använder för att beskriva ett företag.", cost: "Torftigare sökträffar och färre omnämnanden i AI-svar än konkurrenter som har den." },
  },
};

const TEXT = {
  en: {
    act: (title: string) => `Act today: ${title.toLowerCase()}.`,
    month: (n: number) => `No emergencies, but ${n === 1 ? "one thing" : `${n} things`} to fix this month.`,
    basics: "Your website passes the basics.",
    incomplete: "Not everything could be checked, so there is no verdict yet. Run it again in a few minutes.",
    good: {
      database: "Your database does not answer strangers.",
      keys: "No secret keys were found in the code visitors download.",
      files: "No developer files are left public.",
      bill: "Strangers cannot run up your hosting bill through images.",
      legal: "Privacy, terms and contact details were found.",
      visible: "Search engines and AI assistants are allowed to read the site.",
    },
    gaps: {
      safe: "The security check (keys, database, files) did not finish.",
      site: "The trust check (legal pages, VAT, search visibility) did not finish.",
      bill: "The hosting bill check did not run. Tick that this is your site to include it.",
      billFailed: "The hosting bill check did not finish.",
      partial: "Some parts were only partly checked; run it again in a few minutes.",
    },
    questions: {
      data: "Which tables in our database can be read without logging in, and who checks that whenever a new table is added?",
      keys: "Which secret keys are in the website's code, and have they been replaced since they were published?",
      money: "Is there a spending cap or alert on our hosting account, and who receives it?",
      legal: "Who owns our privacy policy and terms, and when were they last reviewed?",
      always: "If the site leaked data or went down tonight, who would be alerted, and how fast?",
      sales: "What do we tell Google and AI assistants about our site, and is that on purpose?",
    },
    dev: (host: string, date: string, items: string) =>
      `Hi,\n\nI ran a check of ${host} with Guardnote (${date}). Could you look at the points below and tell me when they are fixed? Please start from the top.\n\n${items}\n\nThe full technical report: ${SITE_URL}/ceo?site=${encodeURIComponent(host)}\n\nThanks!`,
    devIncomplete: (host: string, date: string) => `Hi,\n\nI tried to check ${host} with Guardnote (${date}), but part of the check did not finish, so I do not have a verdict yet. I will run it again; nothing to do for now.\n\nThanks!`,
    devNone: (host: string, date: string) => `Hi,\n\nI ran a check of ${host} with Guardnote (${date}) and it found nothing to fix. Could you keep it that way when you deploy?\n\nThanks!`,
    fix: "Fix",
    levels: { critical: "CRITICAL", high: "HIGH", medium: "MEDIUM", low: "LOW" } as Record<RiskLevel, string>,
  },
  sv: {
    act: (title: string) => `Agera i dag: ${title.charAt(0).toLowerCase()}${title.slice(1)}.`,
    month: (n: number) => `Inget akut, men ${n === 1 ? "en sak" : `${n} saker`} att åtgärda den här månaden.`,
    basics: "Er webbplats klarar grunderna.",
    incomplete: "Allt gick inte att kontrollera, så det finns inget omdöme än. Kör igen om några minuter.",
    good: {
      database: "Er databas svarar inte främlingar.",
      keys: "Inga hemliga nycklar hittades i koden som besökare laddar ner.",
      files: "Inga utvecklarfiler ligger öppna.",
      bill: "Främlingar kan inte driva upp er hostingfaktura via bilder.",
      legal: "Integritetspolicy, villkor och kontaktuppgifter hittades.",
      visible: "Sökmotorer och AI-assistenter får läsa sajten.",
    },
    gaps: {
      safe: "Säkerhetskontrollen (nycklar, databas, filer) blev inte klar.",
      site: "Förtroendekontrollen (juridiska sidor, moms, synlighet i sök) blev inte klar.",
      bill: "Kontrollen av hostingfakturan kördes inte. Kryssa i att det är er sajt för att ta med den.",
      billFailed: "Kontrollen av hostingfakturan blev inte klar.",
      partial: "Vissa delar kontrollerades bara delvis; kör igen om några minuter.",
    },
    questions: {
      data: "Vilka tabeller i vår databas går att läsa utan inloggning, och vem kontrollerar det när en ny tabell läggs till?",
      keys: "Vilka hemliga nycklar finns i webbplatsens kod, och har de bytts sedan de publicerades?",
      money: "Finns det ett kostnadstak eller en larmgräns på vårt hostingkonto, och vem får larmet?",
      legal: "Vem äger vår integritetspolicy och våra villkor, och när sågs de över senast?",
      always: "Om sajten läckte data eller gick ner i natt, vem skulle larmas, och hur snabbt?",
      sales: "Vad säger vi till Google och AI-assistenter om vår sajt, och är det med flit?",
    },
    dev: (host: string, date: string, items: string) =>
      `Hej,\n\nJag har kört en kontroll av ${host} med Guardnote (${date}). Kan du titta på punkterna nedan och säga till när de är åtgärdade? Börja gärna uppifrån.\n\n${items}\n\nHela den tekniska rapporten: ${SITE_URL}/ceo?site=${encodeURIComponent(host)}\n\nTack!`,
    devIncomplete: (host: string, date: string) => `Hej,\n\nJag försökte kontrollera ${host} med Guardnote (${date}), men en del av kontrollen blev inte klar, så jag har inget omdöme än. Jag kör den igen; inget att göra just nu.\n\nTack!`,
    devNone: (host: string, date: string) => `Hej,\n\nJag har kört en kontroll av ${host} med Guardnote (${date}) och den hittade inget att åtgärda. Kan du se till att det förblir så när ni publicerar?\n\nTack!`,
    fix: "Åtgärd",
    levels: { critical: "KRITISKT", high: "HÖGT", medium: "MEDEL", low: "LÅGT" } as Record<RiskLevel, string>,
  },
};

/** Which business story a check's finding belongs to, and how serious it is. Null for passes and notes. */
export function classify(source: "safe" | "site" | "bill", finding: Finding): { key: string; level: RiskLevel } | null {
  const failed = finding.status === "fail";
  if (!failed && finding.status !== "warn") return null;
  const id = finding.id;
  if (source === "bill") {
    if (id === "images-open") return { key: "bill-open", level: "critical" };
    if (id === "images-quota") return { key: "bill-quota", level: "high" };
    if (id === "images-maybe-open") return { key: "bill-open", level: "medium" };
    if (id === "page-uncached") return { key: "bill-uncached", level: "low" };
    return null;
  }
  if (id.startsWith("leak-")) return { key: "keys", level: failed ? "critical" : "high" };
  if (source === "safe") {
    if (id === "db-unverified") return { key: "database-unclear", level: "medium" };
    if (id.startsWith("db-")) return { key: "database", level: failed ? "critical" : "high" };
    if (id.startsWith("file-") || id === "sourcemaps") return { key: "files", level: failed ? "high" : "medium" };
    if (["hsts", "csp", "framing", "nosniff"].includes(id)) return { key: "headers", level: "low" };
    return null;
  }
  if (id.startsWith("legal-")) {
    const key = id as `legal-${string}`;
    const level: RiskLevel = id === "legal-privacy" || id === "legal-returns" ? (failed ? "high" : "medium") : failed ? "medium" : "low";
    return COPY.en[key] ? { key, level } : null;
  }
  if (id === "vat") return { key: "vat", level: failed ? "high" : "medium" };
  if (id === "ai-robots") return { key: "ai-robots", level: failed ? "high" : "medium" };
  if (id === "ai-schema") return { key: "ai-schema", level: "low" };
  return null;
}

export function gradeOf(score: number, critical: boolean): Grade {
  const grade: Grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 55 ? "C" : score >= 35 ? "D" : "F";
  // Anything critical is never better than a D, however clean the rest is.
  return critical && (grade === "A" || grade === "B" || grade === "C") ? "D" : grade;
}

function devLines(finding: Finding, lang: BriefLang): string[] {
  const lines = [`${finding.title}: ${finding.detail}`.trim()];
  if (finding.fix) lines.push(`${TEXT[lang].fix}: ${finding.fix}`);
  if (finding.snippet) lines.push(finding.snippet);
  return lines;
}

export function buildBrief(
  input: { host: string; safe?: SafetyReport | null; site?: SiteCheckReport | null; bill?: BillReport | null; billSkipped?: boolean },
  lang: BriefLang,
  now: Date = new Date(),
): Brief {
  const text = TEXT[lang];
  const grouped = new Map<string, BriefRisk>();
  const seenFindings = new Set<string>();
  const sources: Array<["safe" | "site" | "bill", Finding[]]> = [
    ["safe", input.safe?.findings ?? []],
    ["site", input.site?.findings ?? []],
    ["bill", input.bill?.findings ?? []],
  ];
  for (const [source, findings] of sources) {
    for (const finding of findings) {
      const hit = classify(source, finding);
      if (!hit) continue;
      // The safety and trust checks both scan for leaked keys; a key counts once.
      if (seenFindings.has(finding.id)) continue;
      seenFindings.add(finding.id);
      const copy = COPY[lang][hit.key];
      const existing = grouped.get(hit.key);
      if (existing) {
        existing.dev.push(...devLines(finding, lang));
        if (LEVEL_ORDER[hit.level] < LEVEL_ORDER[existing.level]) existing.level = hit.level;
        continue;
      }
      grouped.set(hit.key, { id: hit.key, level: hit.level, consequence: copy.consequence, title: copy.title, why: copy.why, cost: copy.cost, dev: devLines(finding, lang) });
    }
  }
  // With a pass, the safety check returns SQL that locks every readable table.
  const lockdown = input.safe?.lockdown?.sql;
  if (lockdown) grouped.get("database")?.dev.push(lockdown);
  const risks = [...grouped.values()].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const score = Math.max(0, 100 - risks.reduce((sum, risk) => sum + LEVEL_POINTS[risk.level], 0));
  const critical = risks.some(risk => risk.level === "critical");
  // Neither check finishing must never read as a clean bill of health.
  const missingCore = !input.safe || !input.site;
  const grade = missingCore ? null : gradeOf(score, critical);
  const urgent = risks.filter(risk => risk.level === "critical" || risk.level === "high");
  const headline = urgent.length ? text.act(urgent[0].title) : risks.filter(risk => risk.level !== "low").length ? text.month(risks.filter(risk => risk.level !== "low").length) : missingCore ? text.incomplete : text.basics;

  const has = (key: string) => grouped.has(key);
  const good: string[] = [];
  if (input.safe) {
    if (!has("database") && !has("database-unclear") && input.safe.supabase) good.push(text.good.database);
    if (!has("keys")) good.push(text.good.keys);
    if (!has("files")) good.push(text.good.files);
  }
  if (input.bill && input.bill.next && !has("bill-open") && !has("bill-quota")) good.push(text.good.bill);
  if (input.site) {
    if (![...grouped.keys()].some(key => key.startsWith("legal-"))) good.push(text.good.legal);
    if (!has("ai-robots")) good.push(text.good.visible);
  }

  const questions: string[] = [];
  if (has("database") || has("database-unclear")) questions.push(text.questions.data);
  if (has("keys")) questions.push(text.questions.keys);
  if (has("bill-open") || has("bill-quota") || has("bill-uncached")) questions.push(text.questions.money);
  if ([...grouped.keys()].some(key => key.startsWith("legal-") || key === "vat")) questions.push(text.questions.legal);
  if (has("ai-robots")) questions.push(text.questions.sales);
  questions.push(text.questions.always);

  const gaps: string[] = [];
  if (!input.safe) gaps.push(text.gaps.safe);
  if (!input.site) gaps.push(text.gaps.site);
  if (!input.bill) gaps.push(input.billSkipped ? text.gaps.bill : text.gaps.billFailed);
  if (input.safe?.partial || input.bill?.partial || input.site?.legalSearch === "timed-out") gaps.push(text.gaps.partial);

  const date = now.toISOString().slice(0, 10);
  const items = risks
    .map((risk, index) => `${index + 1}. [${text.levels[risk.level]}] ${risk.title}\n${risk.dev.map(line => `   ${line}`).join("\n")}`)
    .join("\n\n");
  const devMessage = risks.length ? text.dev(input.host, date, items) : missingCore ? text.devIncomplete(input.host, date) : text.devNone(input.host, date);

  return { host: input.host, grade, score, headline, risks, good, questions: questions.slice(0, 4), devMessage, gaps };
}
