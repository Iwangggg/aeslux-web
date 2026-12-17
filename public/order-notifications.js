self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const route = event.notification.data?.kind === "stock" ? "/admin/stok" : "/admin/pesanan?status=pending";
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const admin = windows.find(client => new URL(client.url).pathname.startsWith("/admin/"));
    if (admin) {
      const opened = await admin.navigate(route);
      if (opened) return opened.focus();
    }
    return self.clients.openWindow(route);
  })());
});
