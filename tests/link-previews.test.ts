import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { ogImage } from "../src/lib/og";

const APP = new URL("../src/app/", import.meta.url).pathname;
const pages = (dir: string): string[] => readdirSync(dir).flatMap(entry => {
  const path = join(dir, entry);
  return statSync(path).isDirectory() ? pages(path) : entry === "page.tsx" ? [path] : [];
});

test("every page that sets its own openGraph also sets its image, so shared links never unfurl as a grey box", () => {
  const missing = pages(APP).filter(file => {
    const source = readFileSync(file, "utf8");
    if (!/openGraph\s*:/.test(source)) return false;
    const fileImage = ["opengraph-image.tsx", "opengraph-image.png"].some(name => existsSync(join(dirname(file), name)));
    return !fileImage && !/images\s*:/.test(source);
  }).map(file => file.replace(APP, ""));
  assert.deepEqual(missing, []);
});

test("preview images carry the page's title and stay within bounds", () => {
  const image = ogImage("Is my app safe?", "Leaked keys and open tables");
  assert.match(image.openGraph[0].url, /^\/api\/og\?title=Is\+my\+app\+safe%3F&sub=Leaked\+keys\+and\+open\+tables$/);
  assert.equal(image.openGraph[0].width, 1200);
  assert.ok(ogImage("x".repeat(500)).openGraph[0].url.length < 140);
});
