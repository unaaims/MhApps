// Service worker de MhVida: guarda la app en el dispositivo para que se abra sin el PC.
// Su alcance es la carpeta organizacion/: cada app tiene el suyo y su propia caché. Los archivos de ../comun/ también se
// guardan aquí (cada app su copia), así cada una se abre sin conexión aunque la otra no esté instalada.
// Solo guarda la propia app (HTML, CSS, JS, iconos). Los datos van aparte: en la copia local
// de cada navegador y, cuando hay conexión con el PC, en el servidor (ver ../comun/js/sincro.js).
// La versión de la caché ya no se sube a mano: servidor.py sustituye este nombre por 'mvo-organizacion-<huella>',
// una huella (hash) de este archivo y de todos los de ARCHIVOS. Si cambia un solo byte, cambia la huella,
// el navegador ve un sw.js distinto y renueva la caché. El valor de aquí solo se usa si otro servidor sirve la app.
const CACHE = 'mvo-organizacion-v1';
const PROPIA = (k) => k.startsWith('mvo-organizacion-') || k.startsWith('mvo-app-');   // las suyas y las de antes de separar
const ARCHIVOS = [
  './', 'index.html', 'manifest.webmanifest', '../comun/css/estilos.css', '../comun/css/fuentes/literata-normal.woff2',
  '../comun/css/fuentes/literata-cursiva.woff2', 'iconos/icono-180.png', 'iconos/icono-192.png', 'iconos/icono-512.png',
  '../comun/js/utilidades.js', '../comun/js/cuentas.js', 'js/datos.js', '../comun/js/servidor.js', '../comun/js/sincro.js', '../comun/js/archivos.js',
  '../comun/js/calendario.js', '../comun/js/ui.js', 'js/modulos/panel.js', 'js/modulos/finanzas.js', '../comun/js/documentos.js',
  'js/modulos/viajes.js', 'js/recordatorios.js', '../comun/js/nucleo.js', 'js/app.js',
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      // Solo borra sus cachés viejas: la otra app comparte el sitio (y el almacén de cachés) y tiene las suyas.
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE && PROPIA(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Huella de una respuesta, para saber si el archivo ha cambiado en el PC.
const huella = (r) => (r ? `${r.headers.get('ETag') || ''}|${r.headers.get('Last-Modified') || ''}|${r.headers.get('Content-Length') || ''}` : '');

// Trae la versión del PC, la guarda y avisa a la app si era distinta de la que había.
async function refrescar(peticion, guardada) {
  const fresca = await fetch(peticion, { cache: 'no-store' });
  if (!fresca.ok) return fresca;
  const cache = await caches.open(CACHE);
  await cache.put(peticion, fresca.clone());
  if (guardada && huella(guardada) !== huella(fresca)) {
    const clientes = await self.clients.matchAll();
    clientes.forEach((c) => c.postMessage({ tipo: 'app-actualizada' }));
  }
  return fresca;
}

self.addEventListener('fetch', (ev) => {
  const url = new URL(ev.request.url);
  // Los datos nunca se sirven desde aquí: siempre van al PC.
  if (ev.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  // El manifiesto con la clave del dispositivo lo genera el servidor: no vale el guardado.
  if (url.pathname.endsWith('manifest.webmanifest') && url.search) return;

  // Lo guardado se entrega al instante y, en segundo plano, se pone al día desde el PC.
  ev.respondWith((async () => {
    const guardada = await (await caches.open(CACHE)).match(ev.request, { ignoreSearch: true });   // de su caché, no de la otra app
    const actualizacion = refrescar(ev.request, guardada).catch(() => null);
    if (guardada) { ev.waitUntil(actualizacion); return guardada; }
    return (await actualizacion) || new Response('Sin conexión con el PC.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  })());
});

// ----- Avisos con la app cerrada (Web Push) -----
// El servicio de avisos (en la nube, avisos-nube/, o tu PC, avisos.py) manda, cifrado, qué recordatorios siguen sin tick. El navegador despierta a este service worker
// aunque la app esté cerrada, y aquí se enseña el aviso. Safari exige enseñar SIEMPRE uno por cada push: si no, retira
// el permiso. Por eso, si resulta que ya los marcaste en este móvil (y el PC aún no lo sabe), se dice eso mismo.
const CACHE_AVISOS = 'mvo-avisos-organizacion';   // la app deja aquí los ticks de hoy (ver js/recordatorios.js)

// Lo que dejó la app: títulos de los recordatorios (la nube solo manda ids y horas) y los ticks de hoy.
async function datosDeLaApp() {
  try {
    const r = await (await caches.open(CACHE_AVISOS)).match('avisos-hechos.json');
    return (r && (await r.json())) || {};
  } catch { return {}; }
}

async function avisoDePush(datos) {
  const opciones = { tag: 'mvo-recordatorios', renotify: true, icon: 'iconos/icono-192.png', badge: 'iconos/icono-192.png' };
  if (datos.tipo !== 'recordatorios') {
    return self.registration.showNotification(datos.titulo || 'MhVida', { ...opciones, body: datos.cuerpo || '' });
  }
  const local = await datosDeLaApp();
  const hechos = local.fecha === datos.fecha ? local.ids || [] : [];
  const faltan = (datos.items || []).filter((r) => !hechos.includes(r.id))
    .map((r) => ({ ...r, titulo: r.titulo || (local.titulos || {})[r.id] || 'Recordatorio' }));
  if (!faltan.length) {
    return self.registration.showNotification('Ya está marcado', {
      ...opciones, renotify: false, silent: true,
      body: 'Lo marcaste en este móvil, pero aún no se ha enviado. Abre la app con conexión y dejará de avisar.',
    });
  }
  return self.registration.showNotification(faltan.length === 1 ? faltan[0].titulo : `${faltan.length} recordatorios sin marcar`, {
    ...opciones,
    body: faltan.length === 1 ? `Era a las ${faltan[0].hora}. Te lo repito cada hora y media hasta que lo marques.`
      : faltan.map((r) => `${r.titulo} (${r.hora})`).join(' · '),
  });
}

self.addEventListener('push', (ev) => {
  let datos = {};
  try { datos = ev.data ? ev.data.json() : {}; } catch { /* aviso sin contenido legible: se enseña uno genérico */ }
  ev.waitUntil(avisoDePush(datos));
});

// Al tocar un aviso se abre la app (o se vuelve a ella si ya estaba abierta).
self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  ev.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientes) => {
    const abierta = clientes.find((c) => 'focus' in c);
    return abierta ? abierta.focus() : self.clients.openWindow('./');
  }));
});
