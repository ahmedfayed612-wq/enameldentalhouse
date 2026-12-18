/* Enamel admin dashboard service worker.
 *
 * Only used to display system notifications (Android Chrome and installed
 * home-screen apps require notifications to be shown through a service
 * worker). It has no fetch handler, so it never intercepts or caches requests.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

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
