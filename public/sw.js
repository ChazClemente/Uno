// Pinakasimpleng service worker: para ma-install ang app at may maayos na mensahe kapag walang internet.
// Walang kino-cache na data, kaya laging bago ang code at ang mga transaction mo.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>' +
    '<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#0d1210;color:#fff;font-family:system-ui,sans-serif;text-align:center">' +
    '<div><h1>You’re offline</h1><p>Connect to the internet, then reopen Uno.</p></div>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })))
})
