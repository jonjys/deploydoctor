import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildBrief, classify, gradeOf } from "../src/lib/ceo-brief";
import type { SafetyReport } from "../src/lib/app-safety-copy";
import type { BillReport } from "../src/lib/bill-check";
import type { SiteCheckReport } from "../src/lib/site-check-copy";

const NOW = new Date("2026-12-18T09:00:00Z");

function safe(findings: SafetyReport["findings"], extra: Partial<SafetyReport> = {}): SafetyReport {
  return {
    url: "https://acme.se/", host: "acme.se", verdict: "issues" as SafetyReport["verdict"],
    owner: { verified: false, token: "", file: "", meta: "" }, supabase: "abc.supabase.co", exposedTables: [], lockdown: null,
    findings, summary: { fail: 0, warn: 0, pass: 0 }, partial: false, ...extra,
  };
}
function site(findings: SiteCheckReport["findings"]): SiteCheckReport {
  return { findings, legalSearch: "complete" } as unknown as SiteCheckReport;
}
function bill(findings: BillReport["findings"]): BillReport {
  return { url: "https://acme.se/", host: "acme.se", vercel: true, next: true, verdict: "open", findings, summary: { fail: 0, warn: 0, pass: 0 }, imageHosts: [], locked: false, partial: false };
}

test("an open database is critical, names the GDPR duty and caps the grade", () => {
  const brief = buildBrief({ host: "acme.se", safe: safe([{ id: "db-customers", area: "database", status: "fail", title: "Table customers is readable", detail: "412 rows.", fix: "Enable RLS." }]), site: site([]), bill: bill([]) }, "en", NOW);
  assert.equal(brief.risks[0].level, "critical");
  assert.equal(brief.risks[0].consequence, "data");
  assert.match(brief.risks[0].cost, /72 hours/);
  assert.match(brief.headline, /^Act today: customer data can be read by anyone\.$/);
  assert.ok(["D", "F"].includes(brief.grade ?? ""));
  assert.match(brief.devMessage, /\[CRITICAL\] Customer data can be read by anyone/);
  assert.match(brief.devMessage, /Table customers is readable: 412 rows\./);
  assert.match(brief.devMessage, /Fix: Enable RLS\./);
});

test("the same leaked key found by two checks counts once", () => {
  const leak = { id: "leak-stripe-secret-sk_live_…abcd", area: "keys" as const, status: "fail" as const, title: "Stripe live secret key", detail: "In main.js" };
  const brief = buildBrief({ host: "acme.se", safe: safe([leak]), site: site([leak]), bill: bill([]) }, "en", NOW);
  assert.equal(brief.risks.filter(risk => risk.id === "keys").length, 1);
  assert.equal(brief.risks[0].dev.length, 1);
});

test("several findings of one kind become one risk with every developer line", () => {
  const brief = buildBrief({ host: "acme.se", safe: safe([
    { id: "hsts", area: "headers", status: "warn", title: "No HSTS", detail: "a" },
    { id: "csp", area: "headers", status: "warn", title: "No CSP", detail: "b" },
  ]), site: site([]), bill: bill([]) }, "en", NOW);
  assert.equal(brief.risks.length, 1);
  assert.equal(brief.risks[0].level, "low");
  assert.equal(brief.risks[0].dev.length, 2);
  assert.equal(brief.grade, "A");
});

test("bill, legal and visibility findings map to money, legal and sales", () => {
  const brief = buildBrief({ host: "acme.se", safe: safe([]),
    site: site([
      { id: "legal-privacy", area: "trust", status: "fail", title: "No privacy policy", detail: "x" },
      { id: "ai-robots", area: "ai", status: "warn", title: "GPTBot blocked", detail: "y" },
    ]),
    bill: bill([{ id: "images-open", status: "fail", title: "Strangers can use your image optimizer", detail: "z", fix: "Pin hosts.", snippet: "images: { remotePatterns: [] }" }]),
  }, "en", NOW);
  const by = Object.fromEntries(brief.risks.map(risk => [risk.id, risk]));
  assert.equal(by["bill-open"].consequence, "money");
  assert.equal(by["bill-open"].level, "critical");
  assert.ok(by["bill-open"].dev.includes("images: { remotePatterns: [] }"), "the config snippet goes to the developer");
  assert.equal(by["legal-privacy"].consequence, "legal");
  assert.equal(by["ai-robots"].consequence, "sales");
  assert.ok(brief.questions.length <= 4);
  assert.ok(brief.questions.some(q => /spending cap/.test(q)));
});

test("passes and notes are never risks", () => {
  assert.equal(classify("safe", { id: "keys-clean", status: "pass", title: "", detail: "" }), null);
  assert.equal(classify("bill", { id: "images-not-next", status: "info", title: "", detail: "" }), null);
  assert.equal(classify("site", { id: "leak-none", status: "pass", title: "", detail: "" }), null);
});

test("the lock-down SQL from a pass goes to the developer under the database risk", () => {
  const brief = buildBrief({ host: "acme.se", safe: safe([{ id: "db-orders", area: "database", status: "fail", title: "orders", detail: "open" }], { lockdown: { tables: 1, sql: "alter table public.orders enable row level security;", locked: false } }), site: site([]), bill: bill([]) }, "en", NOW);
  assert.ok(brief.risks[0].dev.includes("alter table public.orders enable row level security;"));
  assert.match(brief.devMessage, /enable row level security/);
});

test("a clean site gets an A, says so, and lists what is in order", () => {
  const brief = buildBrief({ host: "acme.se", safe: safe([]), site: site([]), bill: bill([]) }, "en", NOW);
  assert.equal(brief.grade, "A");
  assert.equal(brief.headline, "Your website passes the basics.");
  assert.ok(brief.good.length >= 4);
  assert.match(brief.devMessage, /found nothing to fix/);
  assert.deepEqual(brief.gaps, []);
});

test("checks that did not run are named, never counted as clean", () => {
  const brief = buildBrief({ host: "acme.se", safe: null, site: null, bill: null, billSkipped: true }, "en", NOW);
  assert.equal(brief.gaps.length, 3);
  assert.match(brief.gaps[2], /Tick that this is your site/);
  assert.equal(brief.good.length, 0, "nothing is called in order that was not checked");
  assert.equal(brief.grade, null, "no grade without the security check");
  assert.doesNotMatch(brief.headline, /passes the basics/);
  assert.doesNotMatch(brief.devMessage, /found nothing to fix/);
});

test("a finished security check with a failed trust check gives no grade and no all-clear", () => {
  const brief = buildBrief({ host: "acme.se", safe: safe([]), site: null, bill: bill([]) }, "sv", NOW);
  assert.equal(brief.grade, null);
  assert.match(brief.headline, /inget omdöme än/);
  assert.match(brief.devMessage, /blev inte klar/);
});

test("Swedish brief", () => {
  const brief = buildBrief({ host: "acme.se", safe: safe([{ id: "db-x", area: "database", status: "fail", title: "x", detail: "y" }]), site: site([]), bill: bill([]) }, "sv", NOW);
  assert.match(brief.headline, /^Agera i dag: kunddata kan läsas av vem som helst\.$/);
  assert.match(brief.risks[0].cost, /IMY inom 72 timmar/);
  assert.match(brief.devMessage, /^Hej,/);
  assert.match(brief.devMessage, /\[KRITISKT\]/);
});

test("grades", () => {
  assert.equal(gradeOf(100, false), "A");
  assert.equal(gradeOf(80, false), "B");
  assert.equal(gradeOf(60, false), "C");
  assert.equal(gradeOf(90, true), "D");
  assert.equal(gradeOf(10, true), "F");
});

test("the brief form never stores or posts anything beyond the three existing checks", () => {
  const form = readFileSync(new URL("../src/app/ceo/ceo-brief-form.tsx", import.meta.url), "utf8");
  const posts = [...form.matchAll(/post<[^>]+>\("([^"]+)"/g)].map(match => match[1]).sort();
  assert.deepEqual(posts, ["/api/bill-check", "/api/safe", "/api/site-check"]);
  assert.doesNotMatch(form, /localStorage|sessionStorage|document\.cookie/);
  assert.match(form, /consent: true/);
  assert.match(form, /mine \? post<BillReport>/, "the bill probe only runs when the owner ticks the box");
});
