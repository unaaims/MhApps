// Pruebas del servicio de avisos, sin Cloudflare: la base de datos D1 se imita con SQLite de Node (node:sqlite)
// y los servicios push de Apple/Google con un fetch falso que descifra lo que recibe como lo haría el móvil.
// Uso:  node pruebas/pruebas.mjs   (Node 22.13 o más)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import trabajador from '../src/index.js';
import { comprobar, endpointValido, planValido, REPETIR } from '../src/avisos.js';
import { b64u, cifrar, deB64u, derivar } from '../src/webpush.js';

const resultados = [];
const prueba = async (nombre, fn) => {
  try { await fn(); resultados.push(`OK    ${nombre}`); } catch (e) { resultados.push(`FALLO ${nombre}: ${e.message}`); }
};

// ---------- D1 de mentira sobre SQLite ----------
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const sentencia = (sql, args = []) => ({
    bind: (...a) => sentencia(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { prepare: (sql) => sentencia(sql), batch: async (lista) => Promise.all(lista.map((s) => s.run())), _db: db };
}

// ---------- Un «móvil»: claves de su suscripción y cómo descifra lo que le llega ----------
async function movil(nombre) {
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publica = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const endpoint = `https://web.push.apple.com/${nombre}`;
  return {
    endpoint,
    suscripcion: { endpoint, keys: { p256dh: b64u(publica), auth: b64u(auth) } },
    async descifrar(cuerpo) {
      const sal = cuerpo.slice(0, 16);
      const largo = cuerpo[20];
      const asPublica = cuerpo.slice(21, 21 + largo);
      const clave = await crypto.subtle.importKey('raw', asPublica, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: clave }, par.privateKey, 256));
      const { cek, nonce } = await derivar(ecdh, auth, publica, asPublica, sal);
      const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
      const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, k, cuerpo.slice(21 + largo)));
      assert.equal(claro.at(-1), 2, 'falta el delimitador del último registro');
      return JSON.parse(new TextDecoder().decode(claro.slice(0, -1)));
    },
  };
}

// Servicio de avisos con su base de datos, sus claves y un «internet» que entrega a los móviles.
async function montar() {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', par.privateKey);
  const env = { DB: d1(), VAPID_PUBLICA: b64u(await crypto.subtle.exportKey('raw', par.publicKey)), VAPID_PRIVADA: JSON.stringify(jwk) };
  const moviles = new Map();
  const recibidos = [];
  globalThis.fetch = async (url, op) => {
    const m = moviles.get(url);
    if (!m) return new Response('', { status: 410 });   // dispositivo que ya no existe
    // Lo que comprobaría Apple: JWT firmado con la clave pública que se usó al suscribirse.
    const [, t, k] = op.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
    assert.equal(k, env.VAPID_PUBLICA);
    const [cab, carga, firma] = t.split('.');
    const pub = await crypto.subtle.importKey('raw', deB64u(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, deB64u(firma), new TextEncoder().encode(`${cab}.${carga}`)), 'firma VAPID');
    const datosJwt = JSON.parse(new TextDecoder().decode(deB64u(carga)));
    assert.equal(datosJwt.aud, 'https://web.push.apple.com');
    assert.equal(op.headers['Content-Encoding'], 'aes128gcm');
    recibidos.push({ movil: url, datos: await m.descifrar(op.body) });
    return new Response('', { status: 201 });
  };
  const pedir = (ruta, cuerpo, token, metodo = 'POST') => trabajador.fetch(new Request(`https://avisos.example${ruta}`, {
    method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { 'X-MVO-Avisos': token } : {}) },
    ...(metodo === 'POST' ? { body: JSON.stringify(cuerpo) } : {}),
  }), env);
  return { env, moviles, recibidos, pedir };
}

const TOKEN = b64u(crypto.getRandomValues(new Uint8Array(32)));
const OTRO = b64u(crypto.getRandomValues(new Uint8Array(32)));
// 2026-12-01 a la hora indicada, en Madrid (UTC+1 en diciembre).
const a = (hhmm, dia = '2026-12-01') => Date.parse(`${dia}T${hhmm}:00+01:00`);
const plan = (hechos = []) => ({ zona: 'Europe/Madrid', recordatorios: [{ id: 'a', titulo: 'Pastilla', hora: '08:00' }, { id: 'b', titulo: 'Vitaminas', hora: '10:00' }], hechos: { '2026-12-01': hechos } });

await prueba('Cifrado: coincide byte a byte con el ejemplo oficial del RFC 8291', async () => {
  const jwk = { kty: 'EC', crv: 'P-256', d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    x: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'.slice(0) };
  const pub = deB64u('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  jwk.x = b64u(pub.slice(1, 33)); jwk.y = b64u(pub.slice(33));
  const efimera = {
    privateKey: await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']),
    publicKey: await crypto.subtle.importKey('raw', pub, { name: 'ECDH', namedCurve: 'P-256' }, true, []),
  };
  const cuerpo = await cifrar(new TextEncoder().encode('When I grow up, I want to be a watermelon'),
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg',
    { efimera, sal: deB64u('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(b64u(cuerpo), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

await prueba('Validación: solo servicios push conocidos y el plan pierde los títulos', async () => {
  assert.ok(endpointValido('https://web.push.apple.com/x'));
  assert.ok(endpointValido('https://fcm.googleapis.com/fcm/send/x'));
  assert.ok(!endpointValido('https://evil.com/.push.apple.com'));
  assert.ok(!endpointValido('https://push.apple.com.evil.com/x'));
  assert.ok(!endpointValido('http://web.push.apple.com/x'));
  const p = planValido(plan());
  assert.deepEqual(p.recordatorios, [{ id: 'a', hora: '08:00' }, { id: 'b', hora: '10:00' }]);
  assert.ok(!JSON.stringify(p).includes('Pastilla'), 'el título llega a la nube');
});

await prueba('Avisa a su hora, repite cada hora y media y para con el tick (aunque se marque en otro dispositivo)', async () => {
  const s = await montar();
  const m1 = await movil('iphone'); const m2 = await movil('pc');
  s.moviles.set(m1.endpoint, m1); s.moviles.set(m2.endpoint, m2);
  assert.equal((await s.pedir('/suscribir', { suscripcion: m1.suscripcion, plan: plan() }, TOKEN)).status, 200);
  assert.equal((await s.pedir('/suscribir', { suscripcion: m2.suscripcion }, TOKEN)).status, 200);
  const vuelta = async (hhmm) => { s.recibidos.length = 0; await comprobar(s.env, a(hhmm)); return s.recibidos; };
  assert.equal((await vuelta('07:59')).length, 0);
  let r = await vuelta('08:00');
  assert.equal(r.length, 2, 'llega a los dos dispositivos');
  assert.deepEqual(r[0].datos.items, [{ id: 'a', hora: '08:00' }]);
  assert.equal(r[0].datos.fecha, '2026-12-01');
  assert.equal(REPETIR, 90, 'repite cada hora y media');
  assert.equal((await vuelta('08:30')).length, 0, 'repite a la media hora');
  assert.equal((await vuelta('09:29')).length, 0, 'repite antes de tiempo');
  assert.equal((await vuelta('09:30')).length, 2, 'no repite a la hora y media');
  r = await vuelta('10:00');
  assert.deepEqual(r[0].datos.items.map((x) => x.id), ['a', 'b'], 'el nuevo sale al momento');
  // El tick se pone en el «PC» (el otro dispositivo, mismo código): para para los dos.
  const p = await s.pedir('/plan', { plan: plan(['a']) }, TOKEN);
  assert.deepEqual(await p.json(), { guardado: true });
  r = await vuelta('11:30');
  assert.deepEqual(r[0].datos.items.map((x) => x.id), ['b']);
  await s.pedir('/plan', { plan: plan(['a', 'b']) }, TOKEN);
  assert.equal((await vuelta('13:00')).length, 0, 'todo marcado y sigue avisando');
  // Día nuevo: vuelve a empezar.
  s.recibidos.length = 0; await comprobar(s.env, a('08:01', '2026-12-02'));
  assert.equal(s.recibidos.length, 2);
});

await prueba('Espacios separados, código obligatorio y dispositivos caducados se olvidan', async () => {
  const s = await montar();
  const m1 = await movil('ana'); const m2 = await movil('luis');
  s.moviles.set(m1.endpoint, m1); s.moviles.set(m2.endpoint, m2);
  assert.equal((await s.pedir('/suscribir', { suscripcion: m1.suscripcion, plan: plan() })).status, 401, 'sin código');
  assert.equal((await s.pedir('/suscribir', { suscripcion: m1.suscripcion, plan: plan() }, 'corto')).status, 401, 'código corto');
  await s.pedir('/suscribir', { suscripcion: m1.suscripcion, plan: plan() }, TOKEN);
  await s.pedir('/suscribir', { suscripcion: m2.suscripcion, plan: { zona: 'Europe/Madrid', recordatorios: [] } }, OTRO);
  await comprobar(s.env, a('09:00'));
  assert.deepEqual(s.recibidos.map((x) => x.movil), [m1.endpoint], 'avisa a quien no toca');
  // Con el código de otro no se puede probar ni dar de baja un dispositivo ajeno.
  assert.equal((await s.pedir('/probar', { endpoint: m1.endpoint }, OTRO)).status, 404);
  // En la base de datos no está el código, solo su huella.
  assert.ok(!JSON.stringify(s.env.DB._db.prepare('SELECT * FROM espacios').all()).includes(TOKEN));
  // Un dispositivo que Apple da por desaparecido (410) se borra.
  s.moviles.delete(m1.endpoint);
  await comprobar(s.env, a('10:31'));
  assert.equal(s.env.DB._db.prepare('SELECT COUNT(*) AS n FROM suscripciones WHERE endpoint = ?').get(m1.endpoint).n, 0);
  // Plan de un espacio que no existe: el servicio lo dice para que la app vuelva a apuntarse.
  assert.deepEqual(await (await s.pedir('/plan', { plan: plan() }, b64u(crypto.getRandomValues(new Uint8Array(32))))).json(), { guardado: false });
});

await prueba('Si el aviso no llega a ningún dispositivo, se reintenta a los 5 minutos y no a la hora y media', async () => {
  const s = await montar();
  const m = await movil('rechazo');
  s.moviles.set(m.endpoint, m);
  await s.pedir('/suscribir', { suscripcion: m.suscripcion, plan: plan() }, TOKEN);
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response('{"reason":"BadWebPushTopic"}', { status: 400 });
  await comprobar(s.env, a('08:00'));
  globalThis.fetch = real;
  s.recibidos.length = 0; await comprobar(s.env, a('08:03'));
  assert.equal(s.recibidos.length, 0, 'reintenta demasiado pronto');
  await comprobar(s.env, a('08:05'));
  assert.equal(s.recibidos.length, 1, 'no reintenta a los 5 minutos');
  s.recibidos.length = 0; await comprobar(s.env, a('08:20'));
  assert.equal(s.recibidos.length, 0, 'tras llegar, vuelve a esperar la hora y media');
});

await prueba('Probar aviso, clave pública y CORS', async () => {
  const s = await montar();
  const m = await movil('prueba');
  s.moviles.set(m.endpoint, m);
  await s.pedir('/suscribir', { suscripcion: m.suscripcion, plan: plan() }, TOKEN);
  assert.deepEqual(await (await s.pedir('/probar', { endpoint: m.endpoint }, TOKEN)).json(), { entregado: true, codigo: 201 });
  assert.equal(s.recibidos[0].datos.tipo, 'prueba');
  const clave = await s.pedir('/clave', null, null, 'GET');
  assert.equal((await clave.json()).clave, s.env.VAPID_PUBLICA);
  assert.equal(clave.headers.get('Access-Control-Allow-Origin'), '*');
  const pre = await trabajador.fetch(new Request('https://avisos.example/plan', { method: 'OPTIONS' }), s.env);
  assert.equal(pre.status, 204);
  assert.ok(pre.headers.get('Access-Control-Allow-Headers').includes('X-MVO-Avisos'));
});

console.log(resultados.join('\n'));
process.exitCode = resultados.some((r) => r.startsWith('FALLO')) ? 1 : 0;
