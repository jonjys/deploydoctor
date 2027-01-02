import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { billGuides } from "../src/lib/bill-guides";
import { guideBySlug, guides, relatedGuides } from "../src/lib/guides";

test("bill guides are in the catalog with unique slugs and lead to the live Bill Leak Check", () => {
  assert.equal(billGuides.length, 3);
  const slugs = guides.map((guide) => guide.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const guide of billGuides) {
    assert.equal(guideBySlug(guide.slug)?.title, guide.title);
    assert.match(guide.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(guide.check, "Bill leak");
    assert.equal(guide.liveCheck?.href, "/bill-check");
    assert.ok(guide.sections.length >= 4 && guide.sections.every((section) => section.body.length > 0));
    assert.ok(guide.docs && guide.docs.length > 0 && guide.docs.every((doc) => doc.url.startsWith("https://")));
    assert.ok(guide.description.length >= 60 && guide.title.length >= 35);
  }
});

test("bill guides link each other first", () => {
  for (const guide of billGuides) {
    const related = relatedGuides(guide).slice(0, 2);
    assert.ok(related.every((other) => other.check === "Bill leak"), guide.slug);
  }
});

test("the copy matches what Bill Leak Check actually does and sells", () => {
  const text = JSON.stringify(billGuides);
  const check = readFileSync(join(__dirname, "..", "src/lib/bill-check.ts"), "utf8");
  assert.match(check, /1x1 PNG/);
  assert.match(text, /1x1 pixel/);
  assert.match(check, /HTTP 402/);
  assert.match(text, /24-hour pass/);
  assert.doesNotMatch(text, /guarantee|100%|customers|thousands of sites/i);
});

test("the guide page renders the live-check box when a guide has one", () => {
  const page = readFileSync(join(__dirname, "..", "src/app/guides/[slug]/page.tsx"), "utf8");
  assert.match(page, /guide\.liveCheck \?/);
  assert.match(page, /href=\{guide\.liveCheck\.href\}/);
});
