// Eldia's service worker. It does one thing: show the owner a notice the API pushed (a card paid,
// was refused, or asks for approval) and open the app when it is tapped. No caching, no offline.
//
// The app may live under a base path (`/app` on Vercel), and this file with it, so every path is
// resolved against the worker's own scope: the API sends "/home", which here means <scope>home.
const at = (path) => new URL(String(path).replace(/^\//, ""), self.registration.scope).href;

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Eldia", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Eldia", {
      body: data.body || "",
      icon: at("/brand/eldia-mark.svg"),
      data: { url: at(data.url || "/home") },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || at("/home");
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if ("focus" in c) return c.navigate(url).then((w) => w && w.focus());
      return self.clients.openWindow(url);
    }),
  );
});
