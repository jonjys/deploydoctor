import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { SafetyReport } from "../src/lib/app-safety-copy";
import { sealBadge, sealCurrent, sealFromReport, sealHost, sealSnippet, SEAL_DAYS } from "../src/lib/site-seal";

const NOW = new Date("2026-12-07T12:00:00Z");

function report(overrides: Partial<SafetyReport> = {}): SafetyReport {
  return {
    url: "https://my-app.lovable.app/", host: "my-app.lovable.app", verdict: "no-issues",
    owner: { verified: true, token: "dd-verify-x", file: "/.well-known/deploydoctor.txt", meta: "" },
    supabase: "abcdefghijklmnopqrst.supabase.co", exposedTables: [], lockdown: null,
    findings: [
      { id: "keys-clean", area: "keys", status: "pass", title: "", detail: "" },
      { id: "db-clean", area: "database", status: "pass", title: "", detail: "" },
    ],
    summary: { fail: 0, warn: 0, pass: 6 }, partial: false, ...overrides,
  };
}

test("only a verified owner's complete, clean check grants a seal", () => {
  assert.deepEqual(sealFromReport(report(), NOW), { host: "my-app.lovable.app", status: "checked", checkedAt: NOW.toISOString(), passed: 6, database: true });
  assert.equal(sealFromReport(report({ owner: { verified: false, token: "", file: "", meta: "" }, verdict: "public-checks-passed" }), NOW), null, "unverified never touches the seal");
  assert.equal(sealFromReport(report({ partial: true }), NOW), null, "a partial pass neither grants nor removes");
  assert.equal(sealFromReport(report({ findings: [] }), NOW)?.database, false, "no database tested is said, not implied");
});

test("a verified failing check takes the seal away without saying why", () => {
  const seal = sealFromReport(report({ verdict: "not-safe", summary: { fail: 2, warn: 0, pass: 3 }, partial: true }), NOW);
  assert.deepEqual(seal, { host: "my-app.lovable.app", status: "recheck", checkedAt: NOW.toISOString(), passed: 0, database: false });
  assert.deepEqual(sealBadge(seal, NOW), { right: "no current check", color: "neutral" });
  assert.equal(JSON.stringify(seal).includes("fail"), false);
});

test("the badge is green for 30 days, then grey", () => {
  const seal = sealFromReport(report(), NOW)!;
  assert.deepEqual(sealBadge(seal, NOW), { right: "checked Dec 7, 2026", color: "green" });
  const later = new Date(NOW.getTime() + (SEAL_DAYS * 86_400_000) + 1);
  assert.equal(sealCurrent(seal, later), false);
  assert.deepEqual(sealBadge(seal, later), { right: "no current check", color: "neutral" });
  assert.equal(sealCurrent({ ...seal, checkedAt: "not a date" }, NOW), false);
  assert.equal(sealCurrent({ ...seal, checkedAt: new Date(NOW.getTime() + 86_400_000).toISOString() }, NOW), false, "a date in the future is not trusted");
  assert.deepEqual(sealBadge(null, NOW), { right: "no current check", color: "neutral" });
});

test("site hosts in URLs are plain public names only", () => {
  assert.equal(sealHost("My-App.Lovable.App"), "my-app.lovable.app");
  assert.equal(sealHost("example.com."), "example.com");
  for (const bad of ["localhost", "127.0.0.1", "exa mple.com", "example.com/x", "-bad.com", "a..com", "%E0%A4%A", "example.com:443", "x".repeat(64) + ".com"]) assert.equal(sealHost(bad), null, bad);
});

test("the footer snippet links to the public page and loads the badge", () => {
  const html = sealSnippet("my-app.lovable.app", "https://deploydoctor.nyttolabs.com");
  assert.match(html, /href="https:\/\/deploydoctor\.nyttolabs\.com\/safe\/my-app\.lovable\.app"/);
  assert.match(html, /src="https:\/\/deploydoctor\.nyttolabs\.com\/badge\/site\/my-app\.lovable\.app\.svg"/);
  assert.match(html, /rel="noopener"/);
});

test("the API writes the seal only through sealFromReport, and public views never show findings", () => {
  const api = readFileSync("src/app/api/safe/route.ts", "utf8");
  assert.match(api, /const seal = sealFromReport\(report\);\s*if \(seal\) await storeSiteSeal\(seal\);/);
  const page = readFileSync("src/app/safe/[host]/page.tsx", "utf8");
  const badge = readFileSync("src/app/badge/site/[host]/route.ts", "utf8");
  for (const source of [page, badge]) {
    assert.doesNotMatch(source, /findings|exposedTables|checkAppSafety|storeSiteSeal/);
    assert.match(source, /cachedSiteSeal/);
  }
  assert.match(page, /robots: current \? undefined : \{ index: false/);
});

test("badge stores fail soft: no database or signing secret means \"no check\", not a 500", () => {
  for (const file of ["src/lib/site-seal-store.ts", "src/lib/repo-safety-store.ts"]) {
    const source = readFileSync(file, "utf8");
    assert.equal((source.match(/await Promise\.resolve\(\)\.then\(\(\) => db/g) ?? []).length, 2, file);
  }
});
