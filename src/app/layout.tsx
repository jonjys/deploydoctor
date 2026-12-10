import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Instrument_Sans, Instrument_Serif, Geist_Mono } from "next/font/google";
import { LangProvider } from "@/components/lang";
import { SiteFooter } from "@/components/site-footer";
import { getT } from "@/lib/lang";
import { siteRobots } from "@/lib/indexing";
import { OG_IMAGE } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

// Nytto Labs Obsidian type: a tight sans, one italic serif accent and a mono for code and labels.
const sans = Instrument_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const serif = Instrument_Serif({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = { themeColor: "#090b0e", colorScheme: "dark" };

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  const title = t("meta.title");
  const description = t("meta.desc");
  // Link previews on X, Threads, Slack etc. read these; without them a shared
  // link unfurls as bare text.
  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    applicationName: "DeployDoctor",
    openGraph: { type: "website", siteName: "DeployDoctor", url: "/", title, description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
    // Production is indexable. Preview deployments (VERCEL_ENV !== "production") are noindex.
    // A page that sets its own robots replaces this, which is how private pages stay noindex.
    robots: siteRobots(),
    // Live marker for the Nytto Labs Obsidian design.
    other: { "nytto-design": "obsidian-v3" },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { lang } = await getT();
  return (
    <html lang={lang} className={`${sans.variable} ${serif.variable} ${geistMono.variable}`}>
      <body>
        <a className="skip-link" href="#content">{lang === "sv" ? "Hoppa till innehållet" : "Skip to content"}</a>
        <LangProvider lang={lang}><div id="content" tabIndex={-1}>{children}</div><SiteFooter /></LangProvider>
        <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
