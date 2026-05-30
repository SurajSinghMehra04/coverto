// Service Worker: injects COOP + COEP headers so SharedArrayBuffer works
// on GitHub Pages (which can't set HTTP headers itself).
// This is the standard community workaround used by ffmpeg.wasm docs.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  if (e.request.cache === 'only-if-cached' && e.request.mode !== 'same-origin') return;

  e.respondWith(
    fetch(e.request).then((response) => {
      // Only modify same-origin HTML/JS responses; pass CDN resources through unchanged
      const type = response.headers.get('content-type') || '';
      const url  = e.request.url;

      // We want to add these headers to every response so the page itself
      // and all its sub-resources are covered.
      const newHeaders = new Headers(response.headers);
      newHeaders.set('Cross-Origin-Opener-Policy',   'same-origin');
      newHeaders.set('Cross-Origin-Embedder-Policy', 'require-corp');
      newHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');

      return new Response(response.body, {
        status:     response.status,
        statusText: response.statusText,
        headers:    newHeaders,
      });
    }).catch(() => fetch(e.request))
  );
});
