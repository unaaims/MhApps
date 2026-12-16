# Servicio de avisos de MhVida (Cloudflare Workers)

Hace que los recordatorios de MhVida **avisen aunque la app esté cerrada**, sin necesitar tu PC encendido, y para
**cualquiera que use la app** (también la versión de GitHub Pages). Es gratis con el plan Free de Cloudflare.

## Cómo funciona

```
app (móvil) ──código + horas + ticks──▶ Worker (Cloudflare) ──cada minuto──▶ Apple/Google ──▶ móvil: sw.js enseña el aviso
```

1. Al activar los avisos, la app crea un **código secreto al azar** (va con tus datos, así lo comparten todos tus
   dispositivos) y le pide al navegador una **suscripción push**: una dirección de Apple/Google y dos claves.
2. La app manda al Worker la suscripción y el **plan**: ids y horas de los recordatorios y cuáles tienen el tick.
   **Nunca los títulos**: el aviso lleva solo ids y el service worker del móvil pone el nombre.
3. Cada minuto (Cron Trigger) el Worker mira qué ha llegado a su hora sin tick y avisa. Repite cada hora y media (90 minutos)
   hasta que lo marcas. Si lo marcas en otro dispositivo también para, porque comparten el código.
4. El aviso va **cifrado de extremo a extremo** (RFC 8291): Apple o Google lo transportan pero no pueden leerlo.

En la base de datos (D1) solo hay la huella SHA-256 del código (no el código), la zona horaria, horas, ids de los
recordatorios y las suscripciones. Quien la leyera vería «08:00, id a1b2», no «Medicación».

Archivos: `src/index.js` (entrada), `src/avisos.js` (rutas y lógica), `src/webpush.js` (cifrado y firma VAPID),
`schema.sql` (tablas), `wrangler.toml` (configuración), `generar-claves.mjs`, `pruebas/pruebas.mjs`.

## Publicarlo (una sola vez, unos 15 minutos)

Necesitas **Node.js** (versión LTS de https://nodejs.org) y una cuenta **gratis** en https://dash.cloudflare.com/sign-up.
Todo se hace en Git Bash desde la carpeta del proyecto:

```bash
cd avisos-nube

# 1. Conecta wrangler (la herramienta de Cloudflare) con tu cuenta: se abre el navegador para aceptar.
npx wrangler login

# 2. Crea la base de datos. Copia el «database_id» que te enseña y pégalo en wrangler.toml (donde pone PON-AQUI…).
npx wrangler d1 create mhvida-avisos

# 3. Crea las tablas.
npx wrangler d1 execute mhvida-avisos --remote --file schema.sql

# 4. Crea las claves VAPID (con las que el servicio firma los avisos).
node generar-claves.mjs
#    - Pega la PÚBLICA en wrangler.toml, en VAPID_PUBLICA.
#    - La PRIVADA NO la guardes en ningún archivo: la usarás en el paso 6.

# 5. Publica el servicio. Al final te da su dirección: https://mhvida-avisos.<tu-subdominio>.workers.dev
npx wrangler deploy

# 6. Guarda la clave privada como secreto (pega el JSON entero cuando lo pida).
npx wrangler secret put VAPID_PRIVADA
```

7. Comprueba que responde: abre `https://mhvida-avisos.<tu-subdominio>.workers.dev/clave` en el navegador: tiene que
   salir `{"clave":"B…"}` con tu clave pública.
8. Pon esa dirección (sin barra final) en `organizacion/index.html`:
   `<meta name="mvo-avisos" content="https://mhvida-avisos.<tu-subdominio>.workers.dev">`.
   Haz commit y push: GitHub Pages se actualiza solo y las apps instaladas se ponen al día al abrirlas.
9. En el iPhone: abre MhVida (instalada en la pantalla de inicio), pulsa **Activar avisos en este dispositivo**
   (o «Avisarme también con la app cerrada» si ya los tenías) y luego **Probar aviso**.

Opcional, más seguro: en el `Content-Security-Policy` de `organizacion/index.html`, cambia `https://*.workers.dev`
por tu dirección exacta. Así la app solo puede conectarse a tu servicio.

## Límites del plan gratis

- 100.000 peticiones al día y 5 Cron Triggers por cuenta (aquí se usa 1).
- 10 ms de CPU por ejecución del Cron: cifrar y firmar un aviso cuesta del orden de 1 ms, así que caben unos pocos
  avisos por minuto. Para ti y algunas personas sobra; con cientos de usuarios habría que pasar al plan de pago
  (5 $/mes) o repartir los envíos en una cola.
- Tope de seguridad: 2.000 espacios y 10 dispositivos por espacio (`src/avisos.js`). Los espacios sin dispositivos
  y sin cambios en 60 días se borran solos.

## Mantenimiento

- Ver lo que pasa en directo: `npx wrangler tail`.
- Cambiar el código: edita `src/`, `npm run pruebas` y `npx wrangler deploy`.
- Si cambias las claves VAPID, todos los móviles tendrán que volver a activar los avisos (la app lo hace sola al abrirse
  si el permiso ya estaba dado).
- Las pruebas no necesitan Cloudflare: `node pruebas/pruebas.mjs` (Node 22.13 o más) imita la base de datos con
  SQLite y a Apple/Google con un fetch que descifra el aviso como lo haría el móvil.
