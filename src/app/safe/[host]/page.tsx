import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/site-nav";
import { ogImage } from "@/lib/og";
import { sealCurrent, sealDate, sealHost, SEAL_DAYS } from "@/lib/site-seal";
import { cachedSiteSeal } from "@/lib/site-seal-store";

type Params = { params: Promise<{ host: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const host = sealHost((await params).host);
  if (!host) return {};
  const seal = await cachedSiteSeal(host).catch(() => null);
  const current = sealCurrent(seal);
  const title = current ? `${host}: security checked by DeployDoctor` : `Is ${host} safe?`;
  const sub = current ? `Checked ${sealDate(seal.checkedAt)}: no secret keys, no open database tables, no public .env or .git.` : "Check any live app for leaked keys, open Supabase tables and public .env files.";
  const image = ogImage(title, sub);
  return {
    title: `${title} | DeployDoctor`,
    description: sub,
    alternates: { canonical: `/safe/${host}` },
    // Only a current seal is worth a search result; everything else is a page for the owner.
    robots: current ? undefined : { index: false, follow: true },
    openGraph: { title, description: sub, url: `/safe/${host}`, type: "website", images: image.openGraph },
    twitter: { card: "summary_large_image", title, images: image.twitter },
  };
}

/** The page a site's "Security checked" badge links to. It shows the owner's last verified check, never a finding. */
export default async function SiteSealPage({ params }: Params) {
  const host = sealHost((await params).host);
  if (!host) notFound();
  const seal = await cachedSiteSeal(host).catch(() => null);
  const lapsed = seal?.status === "checked" && !sealCurrent(seal);
  const current = sealCurrent(seal);
  return <main className="site-shell"><SiteNav current="safe" /><article className="guide leak-page">
    <p className="section-kicker"><Link href="/safe">IS MY APP SAFE?</Link></p>
    {current ? <>
      <div className="safe-verdict is-good">
        <p className="section-kicker">{host} · owner verified</p>
        <h1>Security checked</h1>
        <p>The owner of {host} proved they run the site and passed every check on {sealDate(seal.checkedAt)}.</p>
        <p className="safe-counts"><span>0 critical</span><span>{seal.passed} passed</span><span>valid {SEAL_DAYS} days</span></p>
      </div>
      <h2>What was checked</h2>
      <ul>
        <li><strong>No secret keys</strong> in the JavaScript every visitor downloads (Stripe, Supabase service_role, OpenAI, Anthropic, AWS, GitHub).</li>
        <li><strong>{seal.database ? "No database tables open to strangers" : "Database"}</strong>{seal.database ? ": the public Supabase key in the site could not read any table without signing in." : ": no Supabase project was found in the site, so there was no database to test."}</li>
        <li><strong>No public <code>.env</code> or <code>.git</code> files</strong>, and no readable source maps.</li>
      </ul>
      <p className="plugin-line">A check reads what the live site serves on that day. It is not an audit of the code or the servers behind it.</p>
    </> : <>
      <h1>Is {host} safe?</h1>
      <p className="guide-lead">{lapsed ? `The last check of ${host} is older than ${SEAL_DAYS} days, so it no longer counts.` : `${host} has no current DeployDoctor check.`} Only the site&apos;s owner can earn the badge, by proving they run the site and passing every check.</p>
      <p><Link className="cta-button" href={`/safe?url=${encodeURIComponent(host)}`}>Run the public checks on {host} →</Link></p>
    </>}
    <h2>Is your app safe?</h2>
    <p>Apps built with Lovable, Bolt, v0, Cursor and Claude Code often ship a secret key in the JavaScript or a Supabase table anyone can read. Paste your live address and get one answer in 30 seconds. Free.</p>
    <p><Link className="cta-button" href="/safe">Check my app free →</Link></p>
  </article></main>;
}
