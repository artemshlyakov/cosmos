/* COSMOS: уведомление для клиента, если запись не подтвердили вовремя. Страницы не кэширует. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { title: "COSMOS", body: event.data ? event.data.text() : "" }; }
  const opts = {
    body: d.body || "",
    icon: "/img/cosmos-logo-512.png?v=20261116-perf",
    badge: "/img/cosmos-logo-512.png?v=20261116-perf",
    tag: d.tag || "booking",
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: { url: d.url || "/", phone: d.phone || "" },
  };
  if (d.phone) opts.actions = [{ action: "call", title: "Позвонить" }];
  event.waitUntil(self.registration.showNotification(d.title || "COSMOS", opts));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil((async () => {
    // нажатие на уведомление или на «Позвонить» открывает набор номера мойки
    if (data.phone) { await self.clients.openWindow("tel:" + data.phone); return; }
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (wins[0] && "focus" in wins[0]) { await wins[0].focus(); return; }
    await self.clients.openWindow(data.url || "/");
  })());
});
