import type { MetadataRoute } from "next";

// Манифест: позволяет «Установить приложение» / «Добавить на главный экран».
// background_color — цвет стартового экрана на Android, пока загружается приложение.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "COSMOS CRM",
    short_name: "COSMOS",
    description: "Внутренняя CRM автомойки COSMOS",
    lang: "ru",
    start_url: "/",
    scope: "/",
    id: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b1a24",
    theme_color: "#ffffff",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512m", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
