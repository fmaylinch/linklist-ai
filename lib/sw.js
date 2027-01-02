// Cache only the anonymous shell, local artwork and hashed assets.
// Never intercept account, public share, API or cross-origin requests.
const key = "linklist-shell-__VERSION__-__BUILD__";
const keep = new Set([key]);
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(key);
      const page = await fetch("/", { cache: "reload" });
      if (!page.ok) throw Error();
      const html = await page.clone().text();
      const assets = [
        ...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g),
      ].map((m) => m[1]);
      await c.addAll([
        ...new Set(assets),
        ...Array.from({ length: 6 }, (_, i) => "/covers/" + i + ".webp"),
      ]);
      await c.put("/", page);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      await Promise.all(
        (await caches.keys())
          .filter((name) => !keep.has(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const req = e.request,
    u = new URL(req.url);
  if (u.origin !== location.origin || req.method !== "GET") return;
  const shell = u.pathname === "/" && req.mode === "navigate";
  if (
    !shell &&
    !u.pathname.startsWith("/_next/static/") &&
    !u.pathname.startsWith("/covers/")
  )
    return;
  e.respondWith(
    (async () => {
      const c = await caches.open(key),
        id = shell ? "/" : req;
      const cached = await c.match(id);
      if (!shell && cached) return cached;
      try {
        const res = await fetch(req);
        if (res.ok && !res.redirected) await c.put(id, res.clone());
        return res;
      } catch (err) {
        if (cached) return cached;
        throw err;
      }
    })(),
  );
});
