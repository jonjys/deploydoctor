import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyInput, scanPastedText, triageLog } from "../src/lib/scan-anything";

// Built at runtime so no secret-shaped literal sits in the repository.
const body = (length: number) => Array.from({ length }, (_, index) => "aB3dE6gH9jK2mN5pQ8sT1vW4yZ7cF0"[(index * 7) % 30]).join("");
const stripeLive = ["sk", "live", body(32)].join("_");
const jwt = (role: string) => ["eyJhbGciOiJIUzI1NiJ9", Buffer.from(JSON.stringify({ iss: "supabase", role })).toString("base64url"), body(43)].join(".");
const ids = (text: string) => scanPastedText(text).map(f => `${f.status}:${f.id}`);

test("one box: repos, live apps, logs and code are told apart by their shape", () => {
  assert.deepEqual(classifyInput("   "), { kind: "empty" });
  for (const repo of ["vercel/next.js", "https://github.com/vercel/next.js", "github.com/vercel/next.js/tree/canary", "https://github.com/acme/shop.git"]) {
    const target = classifyInput(repo);
    assert.equal(target.kind, "repo", repo);
    assert.match((target as { repo: string }).repo, /^(vercel\/next\.js|acme\/shop)$/, repo);
  }
  assert.deepEqual(classifyInput("my-app.lovable.app"), { kind: "site", url: "https://my-app.lovable.app", host: "my-app.lovable.app" });
  assert.deepEqual(classifyInput("https://Shop.Example.com/pricing"), { kind: "site", url: "https://shop.example.com/pricing", host: "shop.example.com" });
  for (const notSite of ["localhost", "hello", "https://user:pw@example.com", "127.0.0.1"]) assert.notEqual(classifyInput(notSite).kind, "site", notSite);
  const log = "Running build in Washington, D.C.\n> next build\nFailed to compile.\nModule not found: Can't resolve '@/lib/x'\nError: Command \"npm run build\" exited with 1";
  assert.equal(classifyInput(log).kind, "log");
  assert.equal(classifyInput("Type error: Property 'x' does not exist on type 'Y'.\n  12 | const a = b.x\nnext build failed").kind, "log");
  assert.equal(classifyInput(`import { createClient } from "@supabase/supabase-js";\nexport const db = createClient(url, key);`).kind, "text");
  assert.equal(classifyInput("STRIPE_SECRET_KEY=abc\nNEXT_PUBLIC_SITE_URL=https://x.com").kind, "text");
});

test("pasted code: live keys are reported masked, never echoed", () => {
  const findings = scanPastedText(`const stripe = new Stripe("${stripeLive}");`);
  assert.equal(findings[0].status, "fail");
  assert.match(findings[0].title, /Stripe live secret key/);
  assert.equal(JSON.stringify(findings).includes(stripeLive), false);
  assert.ok(ids(`const admin = createClient(url, "${jwt("service_role")}")`).some(id => id.startsWith("fail:key-supabase-service-role")));
  assert.deepEqual(ids(`const supabase = createClient(url, "${jwt("anon")}")`), ["pass:public-keys", "pass:clean"]);
});

test("pasted .env: a secret behind a browser-public prefix is a fail; public-by-design names are not", () => {
  const env = "NEXT_PUBLIC_STRIPE_SECRET_KEY=x\nVITE_SUPABASE_SERVICE_ROLE_KEY=y\nNEXT_PUBLIC_SUPABASE_ANON_KEY=z\nNEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=w\nNEXT_PUBLIC_SITE_URL=u\nSTRIPE_SECRET_KEY=v";
  assert.deepEqual(ids(env).filter(id => id.startsWith("fail")).sort(), ["fail:public-NEXT_PUBLIC_STRIPE_SECRET_KEY", "fail:public-VITE_SUPABASE_SERVICE_ROLE_KEY"]);
});

test("pasted next.config: a wildcard image host is the bill leak, pinned hosts are fine", () => {
  assert.ok(ids(`module.exports = { images: { remotePatterns: [{ protocol: "https", hostname: "**" }] } }`).includes("fail:bill-wildcard"));
  assert.ok(ids(`images: { domains: ["*"] }`).includes("fail:bill-wildcard"));
  assert.ok(!ids(`images: { remotePatterns: [{ protocol: "https", hostname: "images.example.com" }] }`).includes("fail:bill-wildcard"));
  assert.equal(scanPastedText(`images: { remotePatterns: [{ hostname: "**" }] }`).find(f => f.id === "bill-wildcard")?.href, "/bill-check");
});

test("pasted SQL: tables without Row Level Security are named with the line that closes them", () => {
  const sql = `create table public.profiles (id uuid primary key);\ncreate table if not exists "orders" (id bigint);\nalter table public.profiles enable row level security;`;
  const rls = scanPastedText(sql).find(f => f.id === "rls-missing")!;
  assert.match(rls.title, /Table orders is created without Row Level Security/);
  assert.equal(rls.fix, `alter table public."orders" enable row level security;`);
  assert.ok(ids(`create table a (id int);\nALTER TABLE a ENABLE ROW LEVEL SECURITY;`).includes("pass:rls-on"));
});

test("pasted code: service_role in browser code and unsigned Stripe webhooks are flagged", () => {
  assert.ok(ids(`"use client";\nconst db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);`).includes("fail:service-role-client"));
  assert.ok(!ids(`import "server-only";\nconst db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY);`).includes("fail:service-role-client"));
  const unsigned = `export async function POST(req) { const event = await req.json(); // stripe webhook\n if (event.type === "checkout.session.completed") grant(); }`;
  assert.ok(ids(unsigned).includes("warn:stripe-unsigned"));
  assert.ok(!ids(unsigned.replace("await req.json()", "stripe.webhooks.constructEvent(raw, sig, secret)")).includes("warn:stripe-unsigned"));
});

test("a build log gets a local first look; the page never uploads pasted code", () => {
  assert.deepEqual(triageLog("Module not found: Can't resolve 'x'\nnpm ERR! code ELIFECYCLE"), { matched: true, titles: ["An import cannot be resolved"], firstLine: 1 });
  assert.equal(triageLog("nothing known here").matched, false);
  const client = readFileSync("src/app/scan/scan-anything-form.tsx", "utf8");
  assert.match(client, /const findings = scanPastedText\(text\);/);
  // Code and .env text is scanned in the browser: the only POSTs carry a repo name or a site address.
  for (const call of client.match(/fetch\([^)]*\)/g) ?? []) assert.doesNotMatch(call, /target\.text|text:/, call);
  assert.doesNotMatch(readFileSync("src/lib/text-leaks.ts", "utf8"), /node:|Buffer\b/);
});
