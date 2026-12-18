/* Enamel admin dashboard service worker.
 *
 * Only used for notifications: it shows the dashboard's own notifications
 * (Android Chrome and home-screen apps require a service worker for that) and
 * receives Web Push messages from the `appointment-push` Supabase function, so
 * notifications arrive even when the dashboard is closed. It has no fetch
 * handler, so it never intercepts or caches requests.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "إنامل دنتال هاوس", {
      body: data.body || "",
      icon: "/favicon.ico",
      badge: "/favicon.ico",
      tag: data.tag || undefined,
      lang: "ar",
      dir: "auto",
      data: { url: data.url || "/admin/appointments" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/admin/appointments";
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of all) {
        if (c.url.includes("/admin")) {
          await c.focus();
          if ("navigate" in c) {
            try {
              await c.navigate(target);
            } catch (_) {
              /* cross-origin or unsupported: focusing is enough */
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
