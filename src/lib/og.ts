/**
 * The link preview image for a page that sets its own openGraph. A page's openGraph replaces the root layout's
 * whole object, images included, so every page that sets one must pass its image here or it unfurls as a grey box.
 */
export function ogImage(title: string, subtitle?: string) {
  const params = new URLSearchParams({ title: title.slice(0, 90), ...(subtitle ? { sub: subtitle.slice(0, 140) } : {}) });
  const url = `/api/og?${params.toString()}`;
  return { openGraph: [{ url, width: 1200, height: 630, alt: title }], twitter: [url] };
}
