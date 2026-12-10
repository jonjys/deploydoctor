import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { BillCheckForm } from "./bill-check-form";
import { ogImage } from "@/lib/og";

const TITLE = "Can strangers run up your Vercel bill?";
const LINE = "One wildcard in next.config turns your image optimizer into a free image service for the whole internet. Check yours.";

export const metadata: Metadata = {
  title: `${TITLE} Free live check | DeployDoctor`,
  description: "Paste your live Next.js app. DeployDoctor checks if anyone can use your /_next/image optimizer on your bill, and if every homepage visit runs a paid server function. Read-only, nothing saved.",
  alternates: { canonical: "/bill-check" },
  twitter: { card: "summary_large_image", title: TITLE, images: ogImage(TITLE, LINE).twitter },
  openGraph: { images: ogImage(TITLE, LINE).openGraph, title: TITLE, description: LINE, url: "/bill-check", type: "website" },
};

export default async function BillCheckPage({ searchParams }: { searchParams: Promise<{ url?: string | string[] }> }) {
  const { url } = await searchParams;
  const initial = typeof url === "string" ? url.trim().slice(0, 300) : "";
  return <main className="site-shell"><SiteNav current="safe" /><article className="guide leak-page">
    <p className="section-kicker">BILL LEAK CHECK</p>
    <h1>{TITLE}</h1>
    <p className="guide-lead">A lot of Next.js apps ship with <code>hostname: &quot;**&quot;</code> in <code>images.remotePatterns</code>, because it makes the image error go away. It also means anyone can point your <code>/_next/image</code> at any picture on the internet, in a loop, and you pay for every resize. Paste your live app and find out in about 10 seconds.</p>
    <BillCheckForm initialUrl={initial} />
    <h2>What it checks</h2>
    <ul>
      <li><strong>Your image optimizer.</strong> We ask your site to resize a 1x1 pixel from our own domain, a host you never allowed. If it does it, so will a script, a million times. On Vercel every new image is a billed transformation, and on Hobby your own images break once the allowance is gone.</li>
      <li><strong>Your homepage cache.</strong> If two visits in a row are both rendered fresh, every bot that hits your homepage costs you function time.</li>
    </ul>
    <h2>Why not just read the code?</h2>
    <p>Code scanners tell you a wildcard <em>might</em> be a problem. This asks the live site, so you see what is actually open right now, including config that only exists in production. It does not need your repo, a login or an install.</p>
    <h2>What it never does</h2>
    <p>GET requests only: your homepage twice, one of your own optimized images, and one 1x1 pixel. No outside images, no loops, nothing written, nothing stored. Only check sites you own or may test.</p>
    <p>Got a red item? The fix is a few lines in <code>next.config</code>. A <Link href="/pricing">24-hour pass</Link> ($2) gives you the exact block for your site.</p>
  </article></main>;
}
