import { ImageResponse } from "next/og";

export const alt = "DeployDoctor: why your deploy fails on Vercel";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The shared link preview, in the Nytto Labs Obsidian look. */
export default function Image() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 76px", color: "#f1f0eb", background: "radial-gradient(ellipse 60% 75% at 82% 30%, rgba(73,117,111,.38), transparent 75%), radial-gradient(ellipse 55% 60% at 10% 100%, rgba(59,57,83,.3), transparent 75%), #090b0e" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 30, fontWeight: 700, letterSpacing: -1 }}>
          <div style={{ width: 44, height: 44, borderRadius: 22, border: "2px solid #bff5e0", marginRight: 16, display: "flex" }} />DeployDoctor
        </div>
        <div style={{ display: "flex", fontSize: 20, color: "#b4bfbd", border: "1px solid rgba(217,230,229,.25)", borderRadius: 999, padding: "8px 18px" }}>A Nytto Labs tool</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 20, letterSpacing: 4, color: "#bff5e0", marginBottom: 26 }}>
          <div style={{ width: 34, height: 2, background: "#bff5e0", marginRight: 16 }} />VERCEL DEPLOY CHECKS
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 92, fontWeight: 700, lineHeight: 1, letterSpacing: -5 }}>
          <span>Why your deploy</span>
          <span style={{ color: "#bff5e0" }}>fails on Vercel.</span>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#b4bfbd" }}>
        <span>Free GitHub repo scan · build-log diagnosis</span>
        <span style={{ color: "#f1f0eb" }}>deploydoctor.nyttolabs.com</span>
      </div>
    </div>,
    size,
  );
}
