import { ImageResponse } from "next/og";

// Значки приложения генерируются при сборке: 32 — вкладка браузера, 180 — iPhone, 192/512 — Android,
// «m» — вариант для круглых и скруглённых масок Android (логотип поменьше, чтобы не обрезался).
const SIZES = ["32", "180", "192", "512", "512m"];

export function generateStaticParams() {
  return SIZES.map((size) => ({ size }));
}

export async function GET(_: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size } = await ctx.params;
  const maskable = size.endsWith("m");
  const px = Math.min(1024, Math.max(16, parseInt(size, 10) || 192));
  const logo = Math.round(px * (maskable ? 0.5 : 0.64));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b1a24" }}>
        <svg width={logo} height={logo} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9.25" stroke="#22d3ee" strokeWidth="1.8" />
          <ellipse cx="12" cy="12" rx="9.25" ry="3.6" stroke="#bae6fd" strokeWidth="1.5" transform="rotate(-24 12 12)" />
          <circle cx="12" cy="12" r="2.4" fill="#22d3ee" />
        </svg>
      </div>
    ),
    { width: px, height: px },
  );
}
