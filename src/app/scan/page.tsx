import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { ogImage } from "@/lib/og";
import { ScanAnythingForm } from "./scan-anything-form";

const TITLE = "Scan anything before you ship";
const SUB = "Paste a repo, a live app, a build log or your .env. Leaked keys, open databases, bill leaks and broken builds, in one box.";

export const metadata: Metadata = {
  title: `${TITLE} | DeployDoctor`,
  description: "One box for everything that can go wrong at launch. Paste a GitHub repo, a live app, a failed build log, a next.config, a SQL migration or an .env: DeployDoctor runs every check that fits. Code and .env text is scanned in your browser and never uploaded.",
  alternates: { canonical: "/scan" },
  openGraph: { title: TITLE, description: SUB, url: "/scan", type: "website", images: ogImage(TITLE, SUB).openGraph },
  twitter: { card: "summary_large_image", title: TITLE, images: ogImage(TITLE, SUB).twitter },
};

export default function ScanAnythingPage() {
  return <main className="site-shell"><SiteNav current="scan-anything" /><article className="guide leak-page">
    <p className="section-kicker">NEW · SCAN ANYTHING</p>
    <h1>Paste it. <em className="ob-em">We&apos;ll find what bites.</em></h1>
    <p className="guide-lead">A repo, a live app, a failed build log, a next.config, a SQL migration or an .env. One box: it works out what you pasted and runs every check that fits. Code and .env text never leaves your browser.</p>
    <ScanAnythingForm />
    <h2>What it catches</h2>
    <ul>
      <li><strong>Leaked keys</strong>: Stripe, OpenAI, Anthropic, AWS, GitHub and Supabase service_role, in code, an .env or the JavaScript your live app ships.</li>
      <li><strong>Secrets behind public names</strong>: a <code>NEXT_PUBLIC_</code> or <code>VITE_</code> variable with SECRET, SERVICE_ROLE or TOKEN in it is written into every visitor&apos;s browser.</li>
      <li><strong>An open database</strong>: Supabase tables made without Row Level Security, in your SQL or live on your site.</li>
      <li><strong>Bill leaks</strong>: a wildcard image host that lets strangers make Vercel resize their images on your account.</li>
      <li><strong>Malware in repos</strong>: install scripts, hidden downloads and password stealers, before you run something from GitHub.</li>
      <li><strong>Failed builds</strong>: which error broke the deploy and the fix, from the log.</li>
      <li><strong>Fake payments</strong>: a Stripe webhook that never checks its signature.</li>
    </ul>
    <h2>Where it goes</h2>
    <p>Pasted code, config, SQL and .env text is checked by JavaScript on this page: it is not sent to DeployDoctor or anyone else. A repo name or a site address goes to the matching check (<Link href="/is-this-repo-safe">repo safety</Link>, <Link href="/safe">Is my app safe?</Link>, <Link href="/bill-check">bill check</Link>), which reads only what is public. A build log stays in this tab until you ask for <Link href="/diagnose">the AI diagnosis</Link>.</p>
  </article></main>;
}
