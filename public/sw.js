self.addEventListener("install", (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate")
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response(
            '<meta name="viewport" content="width=device-width"><body style="background:#073d34;color:ivory;text-align:center;font:20px sans-serif;padding:20vh 8vw"><h1>Ingat Tak Ingat</h1>Reconnect to the internet to return to your table.<p><a style="color:#ffd269" href="/">Try again</a></p>',
            { headers: { "Content-Type": "text/html" } },
          ),
      ),
    );
});
