import { ImageResponse } from "next/og";
import { SPLASH } from "@/lib/pwa";

// Стартовые экраны для iPhone (при запуске с главного экрана): тёмный фон, логотип и название.

export function generateStaticParams() {
  return SPLASH.map(([w, h]) => ({ w: String(w), h: String(h) }));
}

export async function GET(_: Request, ctx: { params: Promise<{ w: string; h: string }> }) {
  const p = await ctx.params;
  const w = Math.min(3000, Math.max(300, parseInt(p.w, 10) || 1170));
  const h = Math.min(3200, Math.max(300, parseInt(p.h, 10) || 2532));
  const logo = Math.round(w * 0.24);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#0b1a24", color: "#ffffff" }}>
        <svg width={logo} height={logo} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9.25" stroke="#22d3ee" strokeWidth="1.8" />
          <ellipse cx="12" cy="12" rx="9.25" ry="3.6" stroke="#bae6fd" strokeWidth="1.5" transform="rotate(-24 12 12)" />
          <circle cx="12" cy="12" r="2.4" fill="#22d3ee" />
        </svg>
        <div style={{ marginTop: Math.round(w * 0.05), fontSize: Math.round(w * 0.075), letterSpacing: Math.round(w * 0.018), fontWeight: 700 }}>COSMOS</div>
        <div style={{ marginTop: Math.round(w * 0.02), fontSize: Math.round(w * 0.032), color: "#7dd3fc" }}>CRM автомойки</div>
      </div>
    ),
    { width: w, height: h },
  );
}
