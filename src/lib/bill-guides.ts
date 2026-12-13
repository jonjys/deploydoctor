import type { Guide } from "./guides";

/**
 * Guides for the costs a live Next.js site can run up by itself. Each one answers a real search ("remotePatterns
 * wildcard", "image optimization 402", "x-vercel-cache MISS") and ends in the free live Bill Leak Check, which tests
 * exactly that on the reader's own site. The facts match what src/lib/bill-check.ts tests and tells the user.
 */
const billCheck = {
  href: "/bill-check",
  label: "Run the free Bill Leak Check →",
  heading: "Check your own live site",
  body: "Bill Leak Check sends a few GET requests to your Next.js site: one image request for a 1x1 pixel on our domain and two homepage visits. It tells you if strangers can use your image optimizer and if every visit runs a server function. The result is free; the exact fix and a ready next.config come with a 24-hour pass.",
};

export const billGuides: Guide[] = [
  {
    slug: "nextjs-image-remotepatterns-wildcard-bill",
    title: "Next.js remotePatterns hostname \"**\": strangers can run up your image bill",
    description: "A wildcard in images.remotePatterns turns /_next/image into a free public image resizer that you pay for. How to tell if your site is open, and the exact config that closes it.",
    check: "Bill leak",
    updated: "2026-12-13",
    liveCheck: billCheck,
    docs: [
      { label: "Next.js docs: Image component, remotePatterns", url: "https://nextjs.org/docs/app/api-reference/components/image#remotepatterns" },
      { label: "Vercel docs: Image Optimization limits and pricing", url: "https://vercel.com/docs/image-optimization/limits-and-pricing" },
    ],
    sections: [
      {
        heading: "Why a wildcard is expensive",
        body: [
          "next/image does not send your visitors the original file. It asks /_next/image on your own deployment to fetch the source, resize it and cache the result. images.remotePatterns is the list of hosts that endpoint is allowed to fetch from.",
          "With hostname set to \"**\" the list allows every host on the internet. Anyone can then call /_next/image?url=<any image>&w=1080 on your domain in a loop, with a new address each time. Every new image is a fresh transformation, and on Vercel transformations are what you pay for. On the Hobby plan the allowance runs out instead, and after that new images on your own pages fail with HTTP 402 too.",
        ],
        code: "// next.config.js: this is the problem\nmodule.exports = {\n  images: {\n    remotePatterns: [{ protocol: \"https\", hostname: \"**\" }],\n  },\n};",
      },
      {
        heading: "How it usually gets there",
        body: [
          "The first remote image fails with \"hostname is not configured under images\", someone searches the error, and the quickest answer that makes it go away is the wildcard. It works, the error is gone, and nothing reminds you later.",
          "Search the repository for remotePatterns and for the older images.domains setting. A pattern of \"*\" or \"**\" in hostname, or one that only says *.amazonaws.com or similar shared hosting, lets in far more than your own images.",
        ],
      },
      {
        heading: "Lock it to the hosts you actually use",
        body: [
          "List each host your images come from, and narrow the path when the host is shared with other people, such as a CMS or storage bucket. Then redeploy. Images from hosts you did not list now get a 400 from /_next/image instead of being resized.",
          "If you do not know every host, open the site, filter the network tab on _next/image and read the url parameter of each request. Those are the hosts that need to be on the list.",
        ],
        code: "// next.config.js: only your own sources\nmodule.exports = {\n  images: {\n    remotePatterns: [\n      { protocol: \"https\", hostname: \"cdn.your-cms.com\", pathname: \"/your-space/**\" },\n      { protocol: \"https\", hostname: \"your-project.supabase.co\", pathname: \"/storage/v1/object/public/**\" },\n    ],\n  },\n};",
      },
      {
        heading: "Verify it on the live site",
        body: [
          "Reading next.config is not proof that production runs that config. After the deploy, ask the live /_next/image to resize an image from a host you never allowed. A locked site answers 400. An open site returns the resized image. Bill Leak Check does exactly this with a 1x1 pixel from our own domain, so no one else's image is fetched.",
          "If it was open, look at image usage in the Vercel dashboard under Observability, Image Optimization, to see if someone already found it.",
        ],
      },
    ],
  },
  {
    slug: "vercel-image-optimization-402-payment-required",
    title: "Vercel image optimization returns 402: why your images stopped loading",
    description: "Images on a Vercel Hobby site suddenly fail and /_next/image answers HTTP 402 Payment Required. What used up the allowance, and how to stop it happening again next month.",
    check: "Bill leak",
    updated: "2026-12-13",
    liveCheck: billCheck,
    docs: [
      { label: "Vercel docs: Image Optimization limits and pricing", url: "https://vercel.com/docs/image-optimization/limits-and-pricing" },
      { label: "Next.js docs: Image component, unoptimized", url: "https://nextjs.org/docs/app/api-reference/components/image#unoptimized" },
    ],
    sections: [
      {
        heading: "What the 402 means",
        body: [
          "On the Hobby plan, image optimization has a monthly allowance. When it is used up, Vercel stops making new optimized images and /_next/image answers 402 Payment Required. After that, new images, including the ones on your own pages, come back broken.",
          "Open one broken image in a new tab. If the address starts with /_next/image and the status is 402, this is the cause, not a bug in your code.",
        ],
      },
      {
        heading: "Find out what used the allowance",
        body: [
          "In the Vercel dashboard, go to Observability, Image Optimization, and look at which source images were transformed. A handful of your own images with a few widths each is normal. Thousands of addresses you do not recognise means someone is using your optimizer as a free image service.",
          "That is only possible when images.remotePatterns allows hosts you do not own, usually because of a \"**\" wildcard. See the guide on the remotePatterns wildcard for the fix.",
        ],
      },
      {
        heading: "Get the site working again",
        body: [
          "Close the hole first, or a reset allowance will be spent the same way. Then either wait for the monthly reset, move the team to a paid plan, or mark images that do not need resizing as unoptimized so they are served as they are.",
        ],
        code: "// Serve one image without /_next/image\n<Image src=\"/logo.png\" alt=\"Logo\" width={120} height={40} unoptimized />\n\n// Or turn optimization off for the whole site (larger files for visitors)\nmodule.exports = { images: { unoptimized: true } };",
      },
      {
        heading: "Check that it cannot happen again",
        body: [
          "After the deploy, test the live site rather than the config file: an image request for a host you never allowed should get a 400. Bill Leak Check runs that request for you and tells you if the allowance is already gone (it reports the 402 too).",
        ],
      },
    ],
  },
  {
    slug: "x-vercel-cache-miss-every-request-nextjs",
    title: "x-vercel-cache: MISS on every request: why your Next.js page is never cached",
    description: "Your homepage looks the same for everyone, but every visit shows x-vercel-cache MISS and runs a function. The usual causes in the App Router and how to make the page static again.",
    check: "Bill leak",
    updated: "2026-12-13",
    liveCheck: billCheck,
    docs: [
      { label: "Next.js docs: Dynamic APIs and rendering", url: "https://nextjs.org/docs/app/building-your-application/rendering/server-components" },
      { label: "Next.js docs: Route segment config (revalidate, dynamic)", url: "https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config" },
      { label: "Vercel docs: x-vercel-cache header", url: "https://vercel.com/docs/headers/response-headers#x-vercel-cache" },
    ],
    sections: [
      {
        heading: "See it with two requests",
        body: [
          "Request the page twice and compare the headers. HIT or STALE on the second request means the CDN answered from cache. MISS twice in a row, often with cache-control: private, no-cache, no-store, means each visit ran a server function. Every crawler, uptime pinger and bot then costs function time instead of nothing.",
        ],
        code: "curl -sI https://your-site.com | grep -i -E \"x-vercel-cache|cache-control\"\ncurl -sI https://your-site.com | grep -i -E \"x-vercel-cache|cache-control\"",
      },
      {
        heading: "What makes a page dynamic",
        body: [
          "In the App Router a page becomes dynamic when anything it renders reads the request: cookies(), headers(), searchParams, or a fetch with cache: \"no-store\". It also happens when the page or layout sets export const dynamic = \"force-dynamic\". The cause is often not in the page itself but in the root layout, for example a header component that reads a cookie to show a login button.",
          "next build prints which routes are static and which are dynamic. Run it locally and look at the symbol next to /.",
        ],
      },
      {
        heading: "Make it static again",
        body: [
          "Move the per-user part to the client (fetch the login state in a client component after the page loads), or out of the layout and into the pages that need it. If the content changes now and then, cache it for a while instead of building it on every request.",
        ],
        code: "// app/page.tsx: rebuild at most once an hour\nexport const revalidate = 3600;\n\nexport default async function Home() {\n  const posts = await fetch(\"https://api.example.com/posts\", { next: { revalidate: 3600 } }).then((r) => r.json());\n  return <Posts posts={posts} />;\n}",
      },
      {
        heading: "Confirm on production",
        body: [
          "Redeploy and repeat the two curl requests. The second one should say HIT or STALE. Bill Leak Check runs the same two visits and reports the cache state together with the image optimizer check.",
        ],
      },
    ],
  },
];
