import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/site-nav";
import { GuideText } from "@/components/guide-text";
import { guideBySlug, guides, relatedGuides } from "@/lib/guides";
import { SITE_URL } from "@/lib/site";

export function generateStaticParams() {
  return guides.map((guide) => ({ slug: guide.slug }));
}

type GuideProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: GuideProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  if (!guide) return { title: "Guide not found | DeployDoctor" };
  return {
    title: `${guide.title} | DeployDoctor`,
    description: guide.description,
    alternates: { canonical: `/guides/${guide.slug}` },
    twitter: { card: "summary_large_image", title: guide.title, description: guide.description, images: [OG_IMAGE.url] },
    openGraph: { type: "article", siteName: "DeployDoctor", url: `/guides/${guide.slug}`, title: guide.title, description: guide.description, images: [{ ...OG_IMAGE, alt: guide.title }] },
  };
}

export default async function GuidePage({ params }: GuideProps) {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  if (!guide) notFound();
  const schema = {
    "@context": "https://schema.org", "@type": "TechArticle", headline: guide.title, description: guide.description,
    dateModified: guide.updated, url: `${SITE_URL}/guides/${guide.slug}`, citation: guide.docs?.map((doc) => doc.url),
    author: { "@type": "Organization", name: "DeployDoctor" }, publisher: { "@type": "Organization", name: "Nytto Labs" },
  };
  const others = relatedGuides(guide);
  return (
    <main className="site-shell">
      <SiteNav current="guides" />
      <article className="guide" lang="en">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
        <p className="section-kicker"><Link href="/guides">GUIDES</Link> · {guide.check.toUpperCase()}</p>
        <h1>{guide.title}</h1>
        <p className="guide-lead">{guide.description}</p>
        {guide.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            {section.body.map((paragraph) => <p key={paragraph.slice(0, 40)}><GuideText text={paragraph} /></p>)}
            {section.code && <pre><code>{section.code}</code></pre>}
          </section>
        ))}
        {guide.docs && <section><h2>Sources</h2><ul>{guide.docs.map((doc) => <li key={doc.url}><a href={doc.url} rel="noopener noreferrer">{doc.label}</a></li>)}</ul></section>}
        {guide.liveCheck ? (
          <aside className="guide-cta">
            <div>
              <h2>{guide.liveCheck.heading}</h2>
              <p>{guide.liveCheck.body}</p>
            </div>
            <div className="guide-cta-links">
              <Link href="/">Scan a repository instead →</Link>
              <Link className="cta-button" href={guide.liveCheck.href}>{guide.liveCheck.label}</Link>
            </div>
          </aside>
        ) : (
        <aside className="guide-cta">
          <div>
            <h2>Check common deployment risks before you push</h2>
            <p>DeployDoctor scans a GitHub repository for common deployment risks and points to relevant files when it finds them. Not every runtime issue can be found by static analysis. One free scan a day on public repositories; repository code is not executed.</p>
          </div>
          <div className="guide-cta-links">
            <Link href="/diagnose">Build already failed? Paste the log →</Link>
            <Link className="cta-button" href="/">Scan a repository →</Link>
          </div>
        </aside>
        )}
        <p className="guide-updated">Updated {guide.updated}</p>
        <nav className="guide-more" aria-label="More guides">
          <strong>More guides</strong>
          <ul>{others.map((other) => <li key={other.slug}><Link href={`/guides/${other.slug}`}>{other.title}</Link></li>)}</ul>
        </nav>
      </article>
    </main>
  );
}
