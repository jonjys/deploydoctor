import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

// Routes import server-only modules; tests run outside Next.
const require = createRequire(import.meta.url);
require.cache[require.resolve("server-only")] = { exports: {}, loaded: true } as NodeModule;

const ORIGIN = "https://deploydoctor.test";
const routes = ["fix/diff", "fix/outcome", "fix/diagnose", "stripe/confirm", "stripe/restore"] as const;
const post = (path: string, body: string) => new Request(`${ORIGIN}/api/${path}`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body });

test("a malformed request is the client's mistake (400/413), never reported as an outage (5xx)", async () => {
  for (const path of routes) {
    const { POST } = await import(`../src/app/api/${path}/route`) as { POST: (request: Request) => Promise<Response> };
    for (const [label, body] of [["invalid JSON", "{"], ["empty body", ""], ["null", "null"], ["huge body", "a".repeat(200_000)]] as const) {
      const response = await POST(post(path, body));
      assert.ok(response.status >= 400 && response.status < 500, `${path} with ${label} answered ${response.status}`);
    }
  }
});
