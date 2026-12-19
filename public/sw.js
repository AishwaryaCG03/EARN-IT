self.onfetch = (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== location.origin ||
    !(
      /^\/assets\//.test(u.pathname) ||
      [
        "/",
        "/192.png",
        "/512.png",
        "/ridge.png",
        "/manifest.webmanifest",
      ].includes(u.pathname)
    ) ||
    u.search ||
    u.hash ||
    e.request.method !== "GET"
  )
    return;
  e.respondWith(
    caches.open("earn1").then(async (c) => {
      try {
        const res = await fetch(e.request);
        if (res.ok) await c.put(e.request, res.clone());
        return res;
      } catch {
        return c.match(e.request, { ignoreVary: true });
      }
    }),
  );
};
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open("earn1"),
        res = await fetch("/"),
        html = await res.clone().text();
      await cache.put("/", res);
      const cssPath = html.match(/href="(\/assets\/[^"]+\.css)"/)?.[1];
      if (cssPath) {
        const css = await (await fetch(cssPath)).text();
        await cache.addAll([
          ...new Set(
            Array.from(
              css.matchAll(/\/assets\/[^()"\s]+\.woff2/g),
              (m) => m[0],
            ),
          ),
        ]);
      }
      await cache.addAll([
        "/ridge.png",
        "/192.png",
        "/512.png",
        "/manifest.webmanifest",
        ...Array.from(
          html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
          (x) => x[1],
        ),
      ]);
    })(),
  ),
);
