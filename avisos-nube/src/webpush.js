// Web Push con WebCrypto (lo que trae Cloudflare Workers, y también Node y los navegadores).
// Es lo mismo que avisos.py hace en Python, pero aquí el navegador del servidor ya trae la criptografía:
//   - RFC 8291 (cifrado «aes128gcm»): ECDH P-256 + HKDF-SHA-256 + AES-128-GCM. Solo el móvil puede leer el aviso.
//   - RFC 8292 (VAPID): el servicio firma cada envío (ECDSA P-256) para que Apple o Google sepan que es él.
const texto = new TextEncoder();

export const b64u = (datos) => btoa(String.fromCharCode(...new Uint8Array(datos))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const deB64u = (t) => Uint8Array.from(atob(String(t).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (String(t).length % 4)) % 4)), (c) => c.charCodeAt(0));

export function unir(...partes) {
  const u = partes.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p)));
  const salida = new Uint8Array(u.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of u) { salida.set(p, i); i += p.length; }
  return salida;
}

async function hmac(clave, datos) {
  const k = await crypto.subtle.importKey('raw', clave, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, datos));
}

// Claves de cifrado (CEK) y nonce a partir del secreto compartido. Se usa al cifrar y, en las pruebas, al descifrar.
export async function derivar(ecdh, secretoAuth, uaPublica, asPublica, sal) {
  const prkClave = await hmac(secretoAuth, ecdh);
  const ikm = await hmac(prkClave, unir(texto.encode('WebPush: info\0'), uaPublica, asPublica, [1]));
  const prk = await hmac(sal, ikm);
  const cek = (await hmac(prk, unir(texto.encode('Content-Encoding: aes128gcm\0'), [1]))).slice(0, 16);
  const nonce = (await hmac(prk, unir(texto.encode('Content-Encoding: nonce\0'), [1]))).slice(0, 12);
  return { cek, nonce };
}

// Cifra `datos` (bytes) para una suscripción. `efimera` y `sal` solo los pasan las pruebas (valores del RFC).
export async function cifrar(datos, p256dh, auth, { efimera, sal } = {}) {
  const uaPublica = deB64u(p256dh);
  // importKey comprueba que el punto está en la curva P-256 (si no, lanza): protege del ataque «invalid curve».
  const clave = await crypto.subtle.importKey('raw', uaPublica, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const par = efimera || (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']));
  const asPublica = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: clave }, par.privateKey, 256));
  const s = sal || crypto.getRandomValues(new Uint8Array(16));
  const { cek, nonce } = await derivar(ecdh, deB64u(auth), uaPublica, asPublica, s);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, unir(datos, [2])));
  return unir(s, [0, 0, 0x10, 0], [asPublica.length], asPublica, cifrado);   // cabecera: sal, rs=4096, clave pública
}

// Cabecera Authorization de VAPID. `privada` es la clave en formato JWK (d, x, y), guardada como secreto del Worker.
const jwts = new Map();
export async function cabeceraVapid(endpoint, privadaJwk, publica, contacto, ahora = Date.now()) {
  const audiencia = new URL(endpoint).origin;
  const clave = `${publica}|${audiencia}`;   // si cambia la clave VAPID, el JWT guardado ya no vale
  const guardado = jwts.get(clave);
  if (!guardado || guardado.caduca - ahora / 1000 < 3600) {   // Apple pide no renovarlo más de una vez por hora
    const caduca = Math.floor(ahora / 1000) + 12 * 3600;
    const parte = (o) => b64u(texto.encode(JSON.stringify(o)));
    const firmado = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({ aud: audiencia, exp: caduca, sub: contacto })}`;
    const k = await crypto.subtle.importKey('jwk', { ...privadaJwk, key_ops: ['sign'], ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, texto.encode(firmado));   // r||s, 64 bytes
    jwts.set(clave, { jwt: `${firmado}.${b64u(firma)}`, caduca });
  }
  return `vapid t=${jwts.get(clave).jwt}, k=${publica}`;
}
