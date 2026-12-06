// Punto de entrada del Worker. Cloudflare solo admite aquí el «export default» con los manejadores:
// la lógica está en avisos.js (y la criptografía en webpush.js).
//   fetch      peticiones de la app (/clave, /suscribir, /plan, /baja, /probar)
//   scheduled  cada minuto (Cron Trigger): envía los avisos que tocan
import { atender, comprobar, limpiar } from './avisos.js';

export default {
  fetch: (peticion, env) => atender(peticion, env),
  async scheduled(evento, env, ctx) {
    const ahora = evento.scheduledTime || Date.now();
    ctx.waitUntil((async () => {
      await comprobar(env, ahora);
      const d = new Date(ahora);
      if (d.getUTCHours() === 3 && d.getUTCMinutes() === 17) await limpiar(env, ahora);
    })());
  },
};
