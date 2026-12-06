// Crea las claves VAPID del servicio (una sola vez). Uso:  node generar-claves.mjs
// - La PÚBLICA va en wrangler.toml (VAPID_PUBLICA). No es secreta: la app se la pide al servicio.
// - La PRIVADA es secreta: se guarda en Cloudflare con  npx wrangler secret put VAPID_PRIVADA  (pegas el JSON).
//   No la subas a GitHub. Si la cambias, cada móvil tendrá que volver a activar los avisos.
const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const privada = await crypto.subtle.exportKey('jwk', par.privateKey);
const publica = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
const b64u = (b) => Buffer.from(b).toString('base64url');
console.log('VAPID_PUBLICA (para wrangler.toml):\n' + b64u(publica));
console.log('\nVAPID_PRIVADA (secreto: pégalo en «npx wrangler secret put VAPID_PRIVADA»):\n'
  + JSON.stringify({ kty: privada.kty, crv: privada.crv, d: privada.d, x: privada.x, y: privada.y }));
