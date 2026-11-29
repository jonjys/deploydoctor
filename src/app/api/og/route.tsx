import { ImageResponse } from "next/og";

export const runtime = "nodejs";

/** 1200x630 link preview with a page's own title. Text only, bounded lengths, cached at the CDN. */
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const title = (params.get("title") ?? "DeployDoctor").slice(0, 90);
  const sub = (params.get("sub") ?? "").slice(0, 140);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 76px", background: "#10231c", color: "#f4f2eb" }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 28, letterSpacing: 4, color: "#b9f227" }}>
        <div style={{ width: 20, height: 20, borderRadius: 10, background: "#b9f227", marginRight: 16 }} />DEPLOYDOCTOR
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: title.length > 40 ? 64 : 80, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>{title}</div>
        {sub && <div style={{ fontSize: 34, color: "#c9d3ce", marginTop: 24, lineHeight: 1.3 }}>{sub}</div>}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: "#9aa8a2" }}>
        <span style={{ color: "#f4f2eb", fontWeight: 700 }}>deploydoctor.nyttolabs.com</span><span>free · nothing is run</span>
      </div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable" } },
  );
}
