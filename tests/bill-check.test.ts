import test from "node:test";
import assert from "node:assert/strict";
import { checkBill, classifyProbe, imageHostsFromHtml, lockReport, ownOptimizedImage, pinnedImagesConfig, PROBE_IMAGE } from "../src/lib/bill-check";

type Options = { optimizer: "open" | "locked" | "quota" | "absent" | "self-hosted-width"; cached?: boolean; ownImage?: boolean; next?: boolean };
const REF = "abcdefghijklmnopqrst";

function site(options: Options) {
  const calls: Array<{ url: string; method: string }> = [];
  const own = `https://${REF}.supabase.co/storage/v1/object/public/avatars/a.png`;
  const html = options.next === false
    ? "<html><body><img src=\"/logo.png\"></body></html>"
    : `<html><body><script src="/_next/static/chunks/main.js"></script>${options.ownImage === false ? "" : `<img srcset="/_next/image?url=${encodeURIComponent(own)}&amp;w=828&amp;q=80 1x">`}</body></html>`;
  const pageHeaders = options.cached
    ? { "content-type": "text/html", server: "Vercel", "x-vercel-cache": "HIT", "cache-control": "public, max-age=0, must-revalidate" }
    : { "content-type": "text/html", server: "Vercel", "x-vercel-cache": "MISS", "cache-control": "private, no-cache, no-store, max-age=0, must-revalidate" };
  const fetcher = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? "GET" });
    const u = new URL(url);
    if (u.pathname === "/") return new Response(html, { status: 200, headers: pageHeaders });
    if (u.pathname === "/_next/image") {
      const image = u.searchParams.get("url");
      const mine = image === own;
      if (options.optimizer === "absent") return new Response("Not found", { status: 404 });
      if (options.optimizer === "self-hosted-width" && u.searchParams.get("w") !== "16") return new Response("\"w\" parameter (width) of 640 is not allowed", { status: 400 });
      if (mine || options.optimizer === "open" || options.optimizer === "self-hosted-width") return new Response(new Uint8Array([137, 80, 78, 71]), { status: 200, headers: { "content-type": "image/png", "x-vercel-cache": "MISS" } });
      if (options.optimizer === "quota") return new Response("Payment required", { status: 402 });
      return new Response("Bad request\n\nINVALID_IMAGE_OPTIMIZE_REQUEST", { status: 400, headers: { "content-type": "text/plain" } });
    }
    return new Response("nope", { status: 404 });
  };
  return { calls, fetcher, resolve: async () => {} };
}

test("an optimizer that resizes an outside image is reported as open, with a pinned config for the site's hosts", async () => {
  const s = site({ optimizer: "open" });
  const report = await checkBill("shop.example.com", s);
  assert.equal(report.verdict, "open");
  const finding = report.findings[0];
  assert.equal(finding.id, "images-open");
  assert.equal(finding.status, "fail");
  assert.match(finding.snippet ?? "", new RegExp(`hostname: "${REF}\\.supabase\\.co", pathname: "/storage/v1/object/public/\\*\\*"`));
  assert.doesNotMatch(finding.snippet ?? "", /hostname: "\*/);
  // The probe used the site's own width and quality, and asked only for DeployDoctor's own pixel.
  const probes = s.calls.filter(call => call.url.includes("/_next/image"));
  assert.equal(probes.length, 2);
  assert.ok(probes.every(call => call.method === "GET" && call.url.includes("w=828") && call.url.includes("q=80")));
  assert.equal(new URL(probes[1].url).searchParams.get("url"), PROBE_IMAGE);
});

test("a Vercel 400 for the outside image after the site's own image worked is a confirmed pass", async () => {
  const report = await checkBill("shop.example.com", site({ optimizer: "locked", cached: true }));
  assert.equal(report.verdict, "clean");
  const images = report.findings.find(f => f.id === "images-locked");
  assert.ok(images);
  assert.match(images.detail, /resized one of your own images/);
});

test("without an own image the refusal is still a pass, but says it was not cross-checked", async () => {
  const report = await checkBill("shop.example.com", site({ optimizer: "locked", cached: true, ownImage: false }));
  assert.match(report.findings.find(f => f.id === "images-locked")?.detail ?? "", /not cross-checked/);
});

test("HTTP 402 means the allowance is gone and outside images are accepted", async () => {
  const report = await checkBill("shop.example.com", site({ optimizer: "quota", cached: true }));
  assert.equal(report.findings[0].id, "images-quota");
  assert.equal(report.verdict, "open");
});

test("a self-hosted site that refuses a width gets another width, not a false pass", async () => {
  const report = await checkBill("shop.example.com", site({ optimizer: "self-hosted-width", cached: true, ownImage: false }));
  assert.equal(report.findings[0].id, "images-open");
});

test("no optimizer and a non-Next site are not reported as problems", async () => {
  assert.equal((await checkBill("shop.example.com", site({ optimizer: "absent", cached: true }))).verdict, "clean");
  const s = site({ optimizer: "open", next: false, cached: true });
  const report = await checkBill("shop.example.com", s);
  assert.ok(report.findings.some(f => f.id === "images-not-next"));
  assert.ok(!s.calls.some(call => call.url.includes("/_next/image")), "no optimizer request on a non-Next site");
});

test("a homepage rendered fresh on two visits is a warning", async () => {
  const report = await checkBill("shop.example.com", site({ optimizer: "locked" }));
  assert.equal(report.verdict, "warnings");
  assert.equal(report.findings[0].id, "page-uncached");
  assert.match(report.findings[0].detail, /x-vercel-cache: MISS, MISS/);
});

test("the free view keeps severity and titles and drops fixes and config", async () => {
  const report = lockReport(await checkBill("shop.example.com", site({ optimizer: "open" })));
  assert.equal(report.locked, true);
  assert.equal(report.summary.fail, 1);
  assert.ok(report.findings.every(f => f.fix === null && f.snippet === null));
  assert.ok(report.findings[0].title.length > 0);
  const clean = lockReport(await checkBill("shop.example.com", site({ optimizer: "locked", cached: true })));
  assert.equal(clean.locked, false, "nothing to unlock on a clean site");
});

test("private and odd addresses are refused before any request", async () => {
  const s = site({ optimizer: "open" });
  await assert.rejects(checkBill("http://shop.example.com", s));
  await assert.rejects(checkBill("127.0.0.1", s));
  await assert.rejects(checkBill("localhost", s));
  assert.equal(s.calls.length, 0);
});

test("helpers", () => {
  assert.equal(classifyProbe(null), "unknown");
  assert.equal(classifyProbe({ status: 400, type: "text/plain", text: "\"url\" parameter is not allowed" }), "locked");
  assert.equal(classifyProbe({ status: 400, type: "text/plain", text: "\"q\" parameter (quality) of 75 is not allowed" }), "retry-width");
  assert.equal(classifyProbe({ status: 200, type: "text/html", text: "<html>" }), "unknown");
  assert.deepEqual(ownOptimizedImage('x="/_next/image?url=%2Fa.png&amp;w=640&amp;q=75"'), { url: "/a.png", w: "640", q: "75" });
  assert.deepEqual(imageHostsFromHtml('/_next/image?url=https%3A%2F%2Fcdn.example.com%2Fa.png&w=1 /_next/image?url=%2Flocal.png&w=1 /_next/image?url=https%3A%2F%2Fshop.example.com%2Fb.png&w=1', "shop.example.com"), ["cdn.example.com"]);
  assert.match(pinnedImagesConfig([]), /your-image-host\.example\.com/);
});
