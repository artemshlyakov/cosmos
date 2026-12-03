import type { Metadata, Viewport } from "next";
// Шрифт Inter хранится в проекте (пакет fontsource), поэтому сборка и работа не зависят от интернета и Google
import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import { SPLASH } from "@/lib/pwa";

export const metadata: Metadata = {
  title: { default: "COSMOS CRM", template: "%s · COSMOS CRM" },
  description: "Внутренняя CRM автомойки COSMOS",
  robots: { index: false, follow: false },
  applicationName: "COSMOS CRM",
  icons: {
    icon: [{ url: "/pwa-icon/32", sizes: "32x32", type: "image/png" }, { url: "/pwa-icon/192", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/pwa-icon/180", sizes: "180x180", type: "image/png" }],
  },
  // запуск с главного экрана iPhone: без адресной строки, со своим стартовым экраном
  appleWebApp: {
    capable: true,
    title: "COSMOS",
    statusBarStyle: "default",
    startupImage: SPLASH.map(([w, h, dw, dh, dpr]) => ({
      url: `/pwa-splash/${w}/${h}`,
      media: `(device-width: ${dw}px) and (device-height: ${dh}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`,
    })),
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("cosmos-theme");if(t==="dark")document.documentElement.dataset.theme="dark"}catch(e){}` }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
