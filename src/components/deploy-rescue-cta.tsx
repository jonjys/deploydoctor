"use client";

import { useLang } from "@/components/lang";
import { DEPLOY_RESCUE_CHECKOUT_URL, DEPLOY_RESCUE_PRICE } from "@/lib/deploy-rescue";

export type DeployRescueContext = "report" | "diagnosis" | "fix" | "error";

const COPY = {
  en: {
    kicker: "FIXED IN 24 HOURS",
    title: { report: "Found problems and no time to fix them?", diagnosis: "Build still failing?", fix: "Want a person to fix it?", error: "Still stuck on this error?" },
    body: "Deploy Rescue: a human finds the cause and sends the fix as a pull request or patch, within 24 hours or you get a full refund.",
    gets: [
      "A person investigates the failed deploy and finds the cause",
      "The fix arrives as a pull request or a patch you can apply",
      "Fixed within 24 hours, or a full refund",
    ],
    cta: `Get my build fixed · ${DEPLOY_RESCUE_PRICE}`,
    note: `One-time payment of ${DEPLOY_RESCUE_PRICE}. Checkout is handled by Stripe.`,
  },
  sv: {
    kicker: "FIXAT PÅ 24 TIMMAR",
    title: { report: "Hittade problem men ingen tid att fixa dem?", diagnosis: "Failar builden fortfarande?", fix: "Vill du att en människa fixar det?", error: "Fastnat på det här felet?" },
    body: "Deploy Rescue: en människa hittar orsaken och skickar fixen som pull request eller patch, inom 24 timmar eller så får du pengarna tillbaka.",
    gets: [
      "En person undersöker den failade deployn och hittar orsaken",
      "Fixen kommer som pull request eller som en patch du kan använda",
      "Fixat inom 24 timmar, annars full återbetalning",
    ],
    cta: `Fixa min build · ${DEPLOY_RESCUE_PRICE}`,
    note: `Engångsbetalning på ${DEPLOY_RESCUE_PRICE}. Betalningen sker hos Stripe.`,
  },
} as const;

/**
 * Deploy Rescue (EUR 49) offered where a scan, diagnosis or error page shows a problem.
 * Links to the existing Stripe Payment Link used on the home page.
 */
export function DeployRescueCta({ context = "report" }: { context?: DeployRescueContext }) {
  const lang = useLang();
  const c = COPY[lang];
  const id = `deploy-rescue-${context}`;
  return (
    <aside className="deploy-rescue-cta" aria-labelledby={id} data-context={context}>
      <p className="section-kicker">{c.kicker} · {DEPLOY_RESCUE_PRICE}</p>
      <h2 id={id}>{c.title[context]}</h2>
      <p>{c.body}</p>
      <ul>{c.gets.map((item) => <li key={item}>{item}</li>)}</ul>
      <a className="cta-button" href={DEPLOY_RESCUE_CHECKOUT_URL} target="_blank" rel="noopener noreferrer">{c.cta} <span aria-hidden="true">↗</span></a>
      <small>{c.note}</small>
    </aside>
  );
}
