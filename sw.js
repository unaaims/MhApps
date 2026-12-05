// Retira la app de antes. Hasta que se separó en MhVida (/organizacion/) y MhFitness (/fitness/), la app
// única tenía aquí, en la raíz, su service worker. Los móviles que la tenían instalada piden de vez en cuando
// este archivo para ver si hay versión nueva: la hay, y lo que hace es borrar la caché vieja, darse de baja
// y recargar la página, que ahora es la de las dos apps. Las apps nuevas tienen el suyo en su carpeta.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('mvo-app-')) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
  })());
});
