import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lockdownSql, ownerColumn } from "../src/lib/lockdown-sql";
import { checkAppSafety, ownerToken } from "../src/lib/app-safety";
import { safeHostFromContext } from "../src/lib/checkout-guard";

const uuid = (name: string) => ({ name, format: "uuid" });
const text = (name: string) => ({ name, format: "text" });

test("the owner column is the one that holds the user's id, never a text column or a guess", () => {
  assert.equal(ownerColumn({ table: "orders", columns: [uuid("id"), uuid("user_id"), text("note")] }), "user_id");
  assert.equal(ownerColumn({ table: "posts", columns: [uuid("id"), uuid("author_id")] }), "author_id");
  assert.equal(ownerColumn({ table: "profiles", columns: [uuid("id"), text("name")] }), "id", "a profile row per auth user");
  assert.equal(ownerColumn({ table: "orders", columns: [uuid("id"), text("user_id")] }), null, "auth.uid() = a text column would fail");
  assert.equal(ownerColumn({ table: "products", columns: [uuid("id"), text("title")] }), null);
  assert.equal(ownerColumn({ table: "orders", columns: null }), null);
});

test("the SQL turns RLS on everywhere, gives owners their rows, and leaves other tables closed unless opened on purpose", () => {
  const sql = lockdownSql([
    { table: "profiles", columns: [uuid("id"), text("name")] },
    { table: "orders", columns: [uuid("id"), uuid("user_id")] },
    { table: "products", columns: [uuid("id"), text("title")] },
    { table: "notes", columns: null },
    { table: "bad\"; drop table x; --", columns: null },
  ]);
  assert.match(sql, /^-- Locks down 4 tables/);
  assert.match(sql, /\nbegin;\n[\s\S]*\ncommit;\n$/);
  for (const table of ["profiles", "orders", "products", "notes"]) assert.match(sql, new RegExp(`alter table public\\."${table}" enable row level security;`));
  assert.match(sql, /create policy "Owners use their own orders" on public\."orders" for all to authenticated using \(\(select auth\.uid\(\)\) = "user_id"\) with check \(\(select auth\.uid\(\)\) = "user_id"\);/);
  assert.match(sql, /drop policy if exists "Owners use their own orders" on public\."orders";/, "running it twice does not fail");
  assert.match(sql, /= "id"\)/, "profiles use their own id");
  assert.match(sql, /\n-- create policy "Anyone can read products" on public\."products" for select using \(true\);/, "a public read is offered, commented out");
  assert.match(sql, /\n-- create policy "Anyone can read orders" on public\."orders" for select using \(true\);/, "owner tables can be made public on purpose");
  assert.ok(!/\ncreate policy "Anyone can read/.test(sql), "nothing is reopened by default");
  assert.ok(!sql.includes("drop table"), "a table name that is not an identifier is left out");
});

const SECRET = "test-secret-test-secret-test-secret-42";
const REF = "abcdefghijklmnopqrst";
const ANON = ["eyJhbGciOiJIUzI1NiJ9", Buffer.from(JSON.stringify({ ref: REF, role: "anon" })).toString("base64url"), "sIgNaTuRe".repeat(5)].join(".");

test("a verified owner with a readable table gets SQL written from the schema's columns", async () => {
  const token = ownerToken("shop.example.com", SECRET);
  const fetcher = async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    if (u.hostname === `${REF}.supabase.co`) {
      if (u.pathname === "/rest/v1/") return new Response(JSON.stringify({ paths: { "/orders": {} }, definitions: { orders: { properties: { id: { format: "uuid" }, owner_id: { format: "uuid" }, total: { format: "numeric" } } } } }));
      return new Response(null, { status: 206, headers: { "content-range": "0-0/12" } });
    }
    if (u.pathname === "/") return new Response(`<html><head><meta name="deploydoctor-verify" content="${token}"></head><script src="/a.js"></script></html>`, { headers: { "content-type": "text/html" } });
    if (u.pathname === "/a.js") return new Response(init.method === "HEAD" ? null : `createClient("https://${REF}.supabase.co","${ANON}")`);
    return new Response("<!doctype html>", { status: 404, headers: { "content-type": "text/html" } });
  };
  const report = await checkAppSafety("shop.example.com", { fetcher: fetcher as typeof fetch, resolve: async () => {}, secret: SECRET });
  assert.deepEqual(report.exposedTables, [{ table: "orders", rows: 12 }]);
  assert.equal(report.lockdown?.tables, 1);
  assert.match(report.lockdown!.sql!, /= "owner_id"\)/);
});

test("the SQL is part of the pass: the API strips it without one, and the buyer comes back to the same site", () => {
  const route = readFileSync(new URL("../src/app/api/safe/route.ts", import.meta.url), "utf8");
  assert.match(route, /activePlan\(customer\)/);
  assert.match(route, /if \(!paid\) report\.lockdown = \{ tables: report\.lockdown\.tables, sql: null, locked: true \}/);
  const form = readFileSync(new URL("../src/app/safe/safe-form.tsx", import.meta.url), "utf8");
  assert.match(form, /context=\{`safe:\$\{report\.host\}`\}/);
  assert.equal(safeHostFromContext("safe:Shop.Example.com"), "shop.example.com");
  for (const bad of ["safe:", "safe:localhost", "safe:a..b", "safe:x.com/evil", "safe:-x.com", "safety:a/b"]) assert.equal(safeHostFromContext(bad), undefined, bad);
  const confirm = readFileSync(new URL("../src/app/api/stripe/confirm/route.ts", import.meta.url), "utf8");
  assert.match(confirm, /safeHostFromContext\(checkout\.metadata\.context\)/);
  const back = readFileSync(new URL("../src/components/checkout-confirmation.tsx", import.meta.url), "utf8");
  assert.match(back, /\/safe\?url=\$\{encodeURIComponent\(safeHost\)\}/);
});
