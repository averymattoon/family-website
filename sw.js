/* Runs in the background to show birthday notifications. It saves nothing, so the site is always the latest version. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch (x) { /* show the plain version */ }
  e.waitUntil(self.registration.showNotification(m.title || "There's a birthday today", {
    body: m.body || "Open the site to see whose.", icon: "images/icon-192.png", tag: m.tag || "birthday",
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL("#birthdays", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (tabs) => {
    const tab = tabs.find((t) => t.url.startsWith(self.registration.scope));
    if (!tab) return self.clients.openWindow(url);
    await tab.focus();
    return tab.navigate(url).catch(() => self.clients.openWindow(url));
  }));
});
