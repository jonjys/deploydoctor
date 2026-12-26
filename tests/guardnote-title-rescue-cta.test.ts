import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DeployRescueCta } from "../src/components/deploy-rescue-cta";
import { LangProvider } from "../src/components/lang";
import { DEPLOY_RESCUE_CHECKOUT_URL } from "../src/lib/deploy-rescue";
import { LANGS } from "../src/lib/i18n";

const root = new URL("../", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

/** Lines that define page metadata: titles, Open Graph site names, app names and preview alt text. */
const METADATA_LINE = /title|siteName|applicationName|export const alt|ogImage\(/;

// Guardnote is the intentional brand (PR #125). Metadata titles keep it; the old
// name only survives in the footer's "Formerly DeployDoctor" note.
test("page titles and metadata fields keep the Guardnote brand", () => {
  const leaks: string[] = [];
  for (const file of sourceFiles(join(root, "src"))) {
    readFileSync(file, "utf8").split("\n").forEach((line, index) => {
      if (/deploydoctor/i.test(line) && METADATA_LINE.test(line)
        && !/formerly deploydoctor|hette tidigare deploydoctor/i.test(line)
        // Legal pages kept the old name before PR #125; not part of this change.
        && !/src\/app\/(privacy|refunds|terms)\/page\.tsx$/.test(file)
        // Third-party badge link whose URL slug contains the old product name.
        && !/launchbuff\.com/.test(line)) {
        leaks.push(file.slice(root.length) + ":" + (index + 1) + " " + line.trim().slice(0, 120));
      }
    });
  }
  assert.deepEqual(leaks, []);
});

test("the home page search title keeps its query wording and ends in Guardnote", () => {
  const i18n = read("src/lib/i18n.ts");
  assert.match(i18n, /"meta\.title": "Vercel deploy failed\? Free GitHub repo scan \| Guardnote"/);
  assert.match(i18n, /"meta\.title": "Vercel-deploy misslyckas\? Gratis GitHub-skanning \| Guardnote"/);
  assert.match(read("src/app/layout.tsx"), /applicationName: "Guardnote"/);
  assert.match(read("src/lib/seo.ts"), /siteName: "Guardnote"/);
});

test("the Deploy Rescue CTA links to the same Stripe Payment Link the home page already uses", () => {
  const home = read("src/app/page.tsx");
  assert.ok(home.includes(DEPLOY_RESCUE_CHECKOUT_URL), "home page uses this link");
  for (const lang of LANGS) {
    const html = renderToStaticMarkup(createElement(LangProvider, { lang } as ComponentProps<typeof LangProvider>,
      createElement(DeployRescueCta, { context: "report" })));
    assert.ok(html.includes('href="' + DEPLOY_RESCUE_CHECKOUT_URL + '"'), lang + " links to Rescue checkout");
    assert.ok(html.includes("€49"), lang + " shows the price");
    assert.match(html, /24 (hours|timmar)/, lang + " states the 24 hour promise");
    assert.match(html, /pull request/i, lang + " says what the buyer gets");
    assert.match(html, /refund|återbetalning|pengarna tillbaka/i, lang + " states the refund");
    assert.doesNotMatch(html, /guardnote/i);
    // No invented proof: no testimonials, ratings or customer counts.
    assert.doesNotMatch(html, /testimonial|★|\d+ (people|users|customers|kunder)|rated/i);
  }
});

test("the Rescue CTA renders on report issue states, diagnosed build logs, fix results and error pages", () => {
  const report = read("src/app/r/[id]/page.tsx");
  assert.match(report, /\{actionable\.length > 0 && <DeployRescueCta context="report" \/>\}/);
  assert.ok(report.indexOf("<DeployRescueCta") > report.indexOf('id="checks"'), "sits under the findings");
  assert.match(read("src/components/diagnose-form.tsx"), /\{result\.verdict === "diagnosed" && <DeployRescueCta context="diagnosis" \/>\}/);
  assert.match(read("src/components/fix-form.tsx"), /\{\(offer\.items \?\? \[\]\)\.length > 0 && <DeployRescueCta context="fix" \/>\}/);
  assert.match(read("src/app/errors/[slug]/page.tsx"), /<DeployRescueCta context="error" \/>/);
});

test("no new Stripe product, price or payment link was added for the Rescue CTA", () => {
  const cta = read("src/components/deploy-rescue-cta.tsx") + read("src/lib/deploy-rescue.ts");
  assert.doesNotMatch(cta, /stripe\.(products|prices|paymentLinks)\.create|api\/stripe/);
  const links = new Set([...cta.matchAll(/https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+/g)].map((m) => m[0]));
  assert.deepEqual([...links], [DEPLOY_RESCUE_CHECKOUT_URL]);
});
