// Servicio de avisos de MhVida en Cloudflare Workers: envía los avisos de los recordatorios aunque la app esté
// cerrada y sin depender de ningún PC encendido. Sirve para cualquiera que use la app.
//
// Cada persona tiene un «espacio»: la app crea un código secreto al azar (token), lo guarda en sus datos (así lo
// comparten todos sus dispositivos) y lo manda en la cabecera X-MVO-Avisos. Aquí solo se guarda su huella SHA-256:
// ni siquiera quien lea la base de datos puede hacerse pasar por ti.
//
// Qué se guarda (base de datos D1, ver schema.sql): por espacio, la zona horaria, las HORAS y los ids de los
// recordatorios y los ids de los marcados hoy y ayer. Los TÍTULOS no salen del móvil: el aviso lleva solo ids y
// horas, cifrado, y el service worker del móvil pone el nombre. Por dispositivo, su dirección push y sus claves.
//
// Cada minuto (Cron Trigger) se mira qué recordatorios han llegado a su hora sin tick y se avisa; se repite cada
// REPETIR minutos hasta que se marca.
import { cabeceraVapid, cifrar, deB64u } from './webpush.js';

export const REPETIR = 90;           // minutos (hora y media) entre un aviso y el siguiente mientras siga sin tick
const REINTENTAR = 5;            // minutos para volver a intentar un aviso que no llegó a ningún dispositivo
const MAX_SUSCRIPCIONES = 10;      // dispositivos por espacio
const MAX_RECORDATORIOS = 100;
const MAX_ESPACIOS = 2000;         // tope de seguridad para el plan gratis: nadie puede llenar la base de datos
const MAX_CUERPO = 20000;
const SERVICIOS_PUSH = ['.push.apple.com', 'fcm.googleapis.com', '.push.services.mozilla.com', '.notify.windows.com'];
const TOKEN = /^[A-Za-z0-9_-]{32,64}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// ---------- Utilidades ----------
const CORS = {
  // Sin cookies: la autorización va en una cabecera que la web pone a mano, así que cualquier origen puede llamar
  // (la app se abre desde GitHub Pages, desde tu PC o desde una copia de otra persona).
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-MVO-Avisos',
  'Access-Control-Max-Age': '86400',
};
const json = (datos, estado = 200) => new Response(JSON.stringify(datos), { status: estado, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });

async function huella(token) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function endpointValido(endpoint) {
  try {
    const u = new URL(String(endpoint));
    const host = u.hostname.toLowerCase();
    return u.protocol === 'https:' && String(endpoint).length < 1000
      && SERVICIOS_PUSH.some((s) => host === s.replace(/^\./, '') || host.endsWith(s));
  } catch { return false; }
}

function suscripcionValida(s) {
  if (!s || typeof s !== 'object' || !endpointValido(s.endpoint)) return null;
  const { p256dh, auth } = s.keys || {};
  try {
    if (deB64u(p256dh).length !== 65 || deB64u(auth).length < 16) return null;
  } catch { return null; }
  return { endpoint: String(s.endpoint), p256dh: String(p256dh), auth: String(auth) };
}

// Se queda solo con lo imprescindible: aunque la app mandara títulos, aquí no se guardan.
export function planValido(plan) {
  if (!plan || typeof plan !== 'object') throw new Error('Plan no válido');
  let zona = String(plan.zona || '').slice(0, 60);
  try { new Intl.DateTimeFormat('en', { timeZone: zona || 'UTC' }); } catch { zona = ''; }
  const recordatorios = (Array.isArray(plan.recordatorios) ? plan.recordatorios : []).slice(0, MAX_RECORDATORIOS)
    .filter((r) => r && HORA.test(String(r.hora)))
    .map((r) => ({ id: String(r.id).slice(0, 60), hora: String(r.hora) }));
  const hechos = {};
  if (plan.hechos && typeof plan.hechos === 'object') {
    for (const [fecha, ids] of Object.entries(plan.hechos).slice(0, 3)) {
      if (FECHA.test(fecha) && Array.isArray(ids)) hechos[fecha] = ids.slice(0, MAX_RECORDATORIOS).map((x) => String(x).slice(0, 60));
    }
  }
  return { zona, recordatorios, hechos };
}

// Fecha y minuto del día en la zona de esa persona.
export function horaLocal(zona, ahora) {
  const p = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: zona || 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ahora)).forEach((x) => { p[x.type] = x.value; });
  return { fecha: `${p.year}-${p.month}-${p.day}`, minuto: Number(p.hour) * 60 + Number(p.minute) };
}

const minutos = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function pendientes(plan, fecha, minuto) {
  const hechos = new Set(plan.hechos?.[fecha] || []);
  return plan.recordatorios.filter((r) => !hechos.has(r.id) && minutos(r.hora) <= minuto)
    .sort((a, b) => a.hora.localeCompare(b.hora) || a.id.localeCompare(b.id));
}

// ---------- Envío ----------
async function enviar(env, s, datos) {
  try {
    const cuerpo = await cifrar(new TextEncoder().encode(JSON.stringify(datos)), s.p256dh, s.auth);
    const r = await fetch(s.endpoint, {
      method: 'POST',
      body: cuerpo,
      headers: {
        Authorization: await cabeceraVapid(s.endpoint, JSON.parse(env.VAPID_PRIVADA), env.VAPID_PUBLICA, env.CONTACTO || 'https://unaaims.github.io/MhApps/'),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(REPETIR * 60),   // si el móvil está apagado, caduca a la hora y media (ya llegará el siguiente)
        Urgency: 'high',
        // Sin cabecera Topic: Apple rechazaba «recordatorios» con BadWebPushTopic (aunque cumple el RFC 8030).
      },
    });
    if (r.status >= 300) {
      // Apple y Google explican el rechazo en el cuerpo (p. ej. {"reason":"BadJwtToken"}): se apunta para verlo
      // con «npx wrangler tail» y se devuelve en «Probar aviso».
      ultimoMotivo = `${r.status} ${(await r.text()).slice(0, 200)}`;
      console.log(`Aviso rechazado por ${new URL(s.endpoint).host}: ${ultimoMotivo}`);
    }
    return r.status;
  } catch (error) {
    ultimoMotivo = `error: ${error.message}`;
    console.error('Aviso no enviado:', error.message);
    return 0;
  }
}
let ultimoMotivo = '';

async function mandar(env, suscripciones, datos) {
  const codigos = await Promise.all(suscripciones.map((s) => enviar(env, s, datos)));
  const caducadas = suscripciones.filter((_, i) => codigos[i] === 404 || codigos[i] === 410).map((s) => s.endpoint);
  if (caducadas.length) {
    await env.DB.batch(caducadas.map((e) => env.DB.prepare('DELETE FROM suscripciones WHERE endpoint = ?').bind(e)));
  }
  return codigos;
}

// Una vuelta del reloj: avisa de lo que toca. Devuelve lo enviado (para las pruebas).
export async function comprobar(env, ahora = Date.now()) {
  const { results: espacios } = await env.DB.prepare(
    'SELECT e.id, e.plan, e.enviado FROM espacios e WHERE EXISTS (SELECT 1 FROM suscripciones s WHERE s.espacio = e.id)').all();
  const enviados = [];
  for (const e of espacios) {
    const plan = JSON.parse(e.plan);
    const { fecha, minuto } = horaLocal(plan.zona, ahora);
    const salen = pendientes(plan, fecha, minuto);
    let ultimo = e.enviado ? JSON.parse(e.enviado) : null;
    if (!ultimo || ultimo.fecha !== fecha) ultimo = { fecha, minuto: -9999, ids: [] };
    const nuevos = salen.filter((r) => !ultimo.ids.includes(r.id));
    if (!salen.length || (!nuevos.length && minuto - ultimo.minuto < REPETIR)) continue;
    const datos = { tipo: 'recordatorios', fecha, items: salen.slice(0, 20) };
    const { results: subs } = await env.DB.prepare('SELECT endpoint, p256dh, auth FROM suscripciones WHERE espacio = ?').bind(e.id).all();
    const codigos = await mandar(env, subs, datos);
    // Solo cuenta como enviado si llegó a algún dispositivo. Si todos fallaron (Apple caído, un rechazo…), no se
    // espera hora y media: se apunta como si hubiera salido hace (REPETIR - REINTENTAR) minutos, y se reintenta a los REINTENTAR.
    const llego = codigos.some((c) => c >= 200 && c < 300);
    const enviado = { fecha, minuto: llego ? minuto : minuto - REPETIR + REINTENTAR, ids: salen.map((r) => r.id) };
    await env.DB.prepare('UPDATE espacios SET enviado = ? WHERE id = ?').bind(JSON.stringify(enviado), e.id).run();
    enviados.push({ espacio: e.id, datos });
  }
  return enviados;
}

// Limpieza diaria: espacios que llevan 60 días sin dispositivos ni cambios.
export async function limpiar(env, ahora) {
  await env.DB.prepare('DELETE FROM espacios WHERE actualizado < ? AND NOT EXISTS (SELECT 1 FROM suscripciones s WHERE s.espacio = espacios.id)')
    .bind(ahora - 60 * 86400000).run();
}

// ---------- Peticiones de la app ----------
export async function atender(peticion, env) {
  const url = new URL(peticion.url);
  if (peticion.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (peticion.method === 'GET' && url.pathname === '/clave') return json({ clave: env.VAPID_PUBLICA });
  if (peticion.method === 'GET' && url.pathname === '/') return json({ servicio: 'Avisos de MhVida', ok: true });
  if (peticion.method !== 'POST') return json({ error: 'No existe' }, 404);

  const token = peticion.headers.get('X-MVO-Avisos') || '';
  if (!TOKEN.test(token)) return json({ error: 'Falta el código del espacio' }, 401);
  const texto = await peticion.text();
  if (texto.length > MAX_CUERPO) return json({ error: 'Petición demasiado grande' }, 413);
  let datos;
  try { datos = JSON.parse(texto || '{}'); } catch { return json({ error: 'Datos no válidos' }, 400); }
  const espacio = await huella(token);
  const ahora = Date.now();

  try {
    if (url.pathname === '/suscribir') {
      const s = suscripcionValida(datos.suscripcion);
      if (!s) return json({ error: 'Suscripción no válida' }, 400);
      const existe = await env.DB.prepare('SELECT 1 FROM espacios WHERE id = ?').bind(espacio).first();
      if (!existe) {
        const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM espacios').first();
        if (n >= MAX_ESPACIOS) return json({ error: 'El servicio está lleno' }, 503);
      }
      // Sin plan (p. ej. el dispositivo aún no tiene datos), se conserva el que ya hubiera.
      const plan = JSON.stringify(planValido(datos.plan || {}));
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO espacios (id, plan, actualizado) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET
            plan = CASE WHEN ? THEN excluded.plan ELSE espacios.plan END, actualizado = excluded.actualizado`)
          .bind(espacio, plan, ahora, datos.plan ? 1 : 0),
        // Un dispositivo solo está en un espacio: si cambia de cuenta, deja de recibir los de la otra.
        env.DB.prepare('INSERT INTO suscripciones (endpoint, espacio, p256dh, auth, creada) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET espacio = excluded.espacio, p256dh = excluded.p256dh, auth = excluded.auth')
          .bind(s.endpoint, espacio, s.p256dh, s.auth, ahora),
      ]);
      const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM suscripciones WHERE espacio = ?').bind(espacio).first();
      if (n > MAX_SUSCRIPCIONES) {   // se quedan los más recientes
        await env.DB.prepare('DELETE FROM suscripciones WHERE espacio = ? AND endpoint NOT IN (SELECT endpoint FROM suscripciones WHERE espacio = ? ORDER BY creada DESC LIMIT ?)')
          .bind(espacio, espacio, MAX_SUSCRIPCIONES).run();
      }
      return json({ ok: true });
    }
    if (url.pathname === '/plan') {
      const r = await env.DB.prepare('UPDATE espacios SET plan = ?, actualizado = ? WHERE id = ?')
        .bind(JSON.stringify(planValido(datos.plan)), ahora, espacio).run();
      return json({ guardado: (r.meta?.changes || 0) > 0 });
    }
    if (url.pathname === '/baja') {
      await env.DB.prepare('DELETE FROM suscripciones WHERE endpoint = ? AND espacio = ?').bind(String(datos.endpoint || ''), espacio).run();
      return json({ ok: true });
    }
    if (url.pathname === '/probar') {
      const s = await env.DB.prepare('SELECT endpoint, p256dh, auth FROM suscripciones WHERE endpoint = ? AND espacio = ?')
        .bind(String(datos.endpoint || ''), espacio).first();
      if (!s) return json({ error: 'Este dispositivo no tiene los avisos activados' }, 404);
      ultimoMotivo = '';
      const [codigo] = await mandar(env, [s], { tipo: 'prueba', titulo: 'Aviso de prueba', cuerpo: 'Así te llegarán los recordatorios, aunque la app esté cerrada.' });
      const entregado = codigo >= 200 && codigo < 300;
      return json({ entregado, codigo, ...(entregado ? {} : { motivo: ultimoMotivo }) });
    }
  } catch (error) {
    return json({ error: String(error.message || error) }, 400);
  }
  return json({ error: 'No existe' }, 404);
}
