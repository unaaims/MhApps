// Recordatorios diarios (medicación, hábitos…): se repiten cada día y se marcan como hechos día a día.
//
// Avisos: hay dos maneras, y la app usa la mejor que tenga a mano.
//  - «push» (con la app CERRADA): un servicio que está siempre encendido sabe a qué hora es cada recordatorio y cuáles
//    tienen el tick. Cuando uno llega a su hora sin tick, manda un aviso al móvil a través del servicio push del
//    fabricante (Apple, Google…), y sw.js lo enseña aunque la app no esté abierta. Repite cada hora y media hasta el tick.
//    Quién envía, por orden de preferencia:
//      1. «nube»: el servicio de avisos en Cloudflare Workers (carpeta avisos-nube/), si su dirección está en
//         <meta name="mvo-avisos"> del index.html. No depende de ningún PC y vale para cualquiera que use la app.
//         Solo recibe horas e ids, nunca los títulos; cada persona se identifica con un código al azar
//         (ajustes.avisosCodigo, que viaja con sus datos para que lo compartan todos sus dispositivos).
//      2. «pc»: tu propio servidor.py (avisos.py), si la app se abre desde el PC. Solo con el PC encendido.
//  - «local» (de reserva): la propia app comprueba cada minuto mientras está abierta.
const Recordatorios = (() => {
  const REPETIR = 90;       // minutos (hora y media) entre un aviso y el siguiente mientras siga sin tick (igual que avisos.py)
  const CLAVE_AVISOS = 'mvo:rec-avisos:v2';
  const CLAVE_PUSH = 'mvo:rec-push:v1';          // dirección de la suscripción si este dispositivo recibe avisos del PC
  const CACHE_SW = 'mvo-avisos-organizacion';    // aquí deja la app los ticks de hoy para que sw.js los lea
  const HECHOS_SW = 'avisos-hechos.json';

  const minutos = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  const idHecho = (id, fecha) => `${id}|${fecha}`;

  // Los de un día, por hora, con si están hechos.
  function delDia(estado, fecha) {
    return (estado.recordatorios || [])
      .filter((r) => r.activo !== false)
      .map((r) => ({ ...r, hecho: (estado.recordatoriosHechos || []).some((h) => h.id === idHecho(r.id, fecha)) }))
      .sort((a, b) => a.hora.localeCompare(b.hora) || a.titulo.localeCompare(b.titulo));
  }

  function marcar(estado, id, fecha, hecho) {
    if (!Array.isArray(estado.recordatoriosHechos)) estado.recordatoriosHechos = [];
    const clave = idHecho(id, fecha);
    const i = estado.recordatoriosHechos.findIndex((h) => h.id === clave);
    if (hecho && i < 0) { estado.recordatoriosHechos.push({ id: clave, rec: id, fecha }); retirar(); }
    if (!hecho && i >= 0) estado.recordatoriosHechos.splice(i, 1);
  }

  // Los de hoy cuya hora ya pasó y siguen sin hacerse.
  const atrasados = (estado, hoy, ahora) => delDia(estado, hoy).filter((r) => !r.hecho && r.hora < ahora);

  // ----- Lo que necesita quien avisa: el «plan» -----
  // Solo id, hora (y título, si es tu PC) y los ticks de ayer y hoy. Con cuenta, tus datos van cifrados y nadie
  // más puede leerlos; por eso la app manda aparte esta lista mínima (solo si activas los avisos con la app cerrada).
  function plan(estado, conTitulos = true) {
    const zona = estado.ajustes?.zona || Util.zonaDelNavegador();
    const hoy = Util.ahoraEn(zona).iso;
    const hechos = {};
    for (const fecha of [Util.sumarDias(hoy, -1), hoy]) {
      hechos[fecha] = (estado.recordatoriosHechos || []).filter((h) => h.fecha === fecha).map((h) => h.rec || String(h.id).split('|')[0]);
    }
    const recordatorios = (estado.recordatorios || []).filter((r) => r.activo !== false)
      .map(({ id, titulo, hora }) => (conTitulos ? { id, titulo, hora } : { id, hora }));
    return { zona, recordatorios, hechos };
  }

  // ----- Avisos del dispositivo -----
  const permiso = () => ('Notification' in window ? Notification.permission : 'no-disponible');
  const estadoAvisos = () => ({ granted: 'activados', denied: 'bloqueados', default: 'pendiente' }[permiso()] || 'no-disponible');
  // Dirección del servicio de avisos en la nube (vacía si no se ha publicado). Las pruebas la cambian con MVO_AVISOS_NUBE.
  const nube = () => (window.MVO_AVISOS_NUBE ?? document.querySelector('meta[name="mvo-avisos"]')?.content ?? '').trim().replace(/\/+$/, '');
  const conPC = () => typeof Servidor !== 'undefined' && Servidor.disponible;
  const origen = () => (nube() ? 'nube' : conPC() ? 'pc' : '');
  // ¿Puede este dispositivo recibir avisos con la app cerrada? Hace falta alguien que los envíe, https y Push API.
  const pushPosible = () => !!origen() && window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window;
  const leerPush = () => { try { return localStorage.getItem(CLAVE_PUSH) || ''; } catch { return ''; } };
  const modoAvisos = () => (estadoAvisos() === 'activados' && pushPosible() && leerPush() ? 'push' : 'local');

  let obtenerContexto = null;

  // El código del espacio de avisos en la nube: 32 bytes al azar, guardado en los datos (ajustes.avisosCodigo).
  function codigo() {
    const ctx = obtenerContexto && obtenerContexto();
    if (!ctx) return '';
    const ajustes = ctx.estado.ajustes;
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(ajustes.avisosCodigo || '')) {
      ajustes.avisosCodigo = aB64u(crypto.getRandomValues(new Uint8Array(32)));
      ctx.persistir?.();
    }
    return ajustes.avisosCodigo;
  }

  // Habla con quien envía los avisos: el servicio de la nube o el PC. Misma forma de rutas en los dos.
  function pedirAvisos(ruta, opciones = {}) {
    if (origen() === 'nube') {
      const limite = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(10000) } : {};
      return fetch(`${nube()}/${ruta}`, { cache: 'no-store', ...limite, ...opciones,
        headers: { 'Content-Type': 'application/json', ...(ruta === 'clave' ? {} : { 'X-MVO-Avisos': codigo() }) } });
    }
    return Servidor.pedir(`api/avisos/${ruta}`, opciones);
  }
  const preparado = { registro: null, clave: null };   // listos de antemano: Safari pide suscribirse nada más tocar el botón

  const deB64u = (texto) => {
    const b = atob(texto.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (texto.length % 4)) % 4));
    return Uint8Array.from(b, (c) => c.charCodeAt(0));
  };
  const aB64u = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function preparar() {
    if (!pushPosible()) return;
    try {
      // Hace falta un service worker ya activo (la primera vez que se abre la app aún se está instalando).
      preparado.registro = await Promise.race([navigator.serviceWorker.ready, new Promise((ok) => setTimeout(() => ok(null), 5000))]);
      const r = await pedirAvisos('clave');
      if (r.ok) preparado.clave = (await r.json()).clave || null;
    } catch { /* PC apagado o fuera de casa: se intentará la próxima vez */ }
  }

  // Le dice al PC «manda los avisos de este espacio (mis datos o mi cuenta) a este dispositivo».
  async function registrarEnPC(suscripcion) {
    const estado = obtenerContexto ? obtenerContexto().estado : null;
    const cuerpo = { suscripcion: suscripcion.toJSON(), ...(estado ? { plan: plan(estado, origen() === 'pc') } : {}) };
    const r = await pedirAvisos('suscribir', { method: 'POST', body: JSON.stringify(cuerpo) });
    if (!r.ok) return false;
    const antes = modoAvisos();
    try { localStorage.setItem(CLAVE_PUSH, suscripcion.endpoint); } catch { /* nada */ }
    if (antes !== modoAvisos()) obtenerContexto?.().repintar?.();   // el texto de los avisos cambia
    ultimoPlan = cuerpo.plan ? JSON.stringify(cuerpo.plan) : '';
    return true;
  }

  // Suscripción al servicio push con la clave de ESTE PC (si el PC cambió de clave, se rehace).
  async function suscribir() {
    if (!preparado.registro || !preparado.clave) await preparar();
    if (!preparado.registro || !preparado.clave) return false;
    const pm = preparado.registro.pushManager;
    let s = await pm.getSubscription();
    const suya = s?.options?.applicationServerKey;
    if (s && suya && aB64u(suya) !== preparado.clave) { await s.unsubscribe(); s = null; }
    if (!s) s = await pm.subscribe({ userVisibleOnly: true, applicationServerKey: deB64u(preparado.clave) });
    return registrarEnPC(s);
  }

  async function activarAvisos() {
    if (!('Notification' in window)) return 'no-disponible';
    // Con el PC a mano, lo primero es suscribirse (Safari solo lo deja justo después de tocar el botón,
    // y la propia suscripción ya pide el permiso).
    if (pushPosible() && preparado.registro && preparado.clave) {
      try {
        const s = await preparado.registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64u(preparado.clave) });
        await registrarEnPC(s);
        return estadoAvisos();
      } catch { /* se sigue por el camino normal */ }
    }
    try { await Notification.requestPermission(); } catch { /* el navegador no deja preguntar */ }
    if (estadoAvisos() === 'activados') await suscribir().catch(() => false);
    return estadoAvisos();
  }

  // Manda ahora un aviso de prueba desde el PC a este dispositivo.
  async function probar() {
    const endpoint = leerPush();
    if (!endpoint) return 'sin-push';
    try {
      const r = await pedirAvisos('probar', { method: 'POST', body: JSON.stringify({ endpoint }) });
      if (r.status === 404) { try { localStorage.removeItem(CLAVE_PUSH); } catch { /* nada */ } return 'sin-push'; }
      if (!r.ok) return 'error';
      const d = await r.json();
      return d.entregado ? 'enviado' : `no-entregado${d.motivo ? `: ${d.motivo}` : d.codigo !== undefined ? `: ${d.codigo}` : ''}`;
    } catch { return 'sin-pc'; }
  }

  // ----- Mantener al PC al día -----
  // Cada vez que se guarda (un tick, un recordatorio nuevo…) o llegan datos de otro dispositivo, el plan cambia.
  let ultimoPlan = '';
  let espera = null;
  function publicar(estado) {
    clearTimeout(espera);
    espera = setTimeout(() => enviarPlan(estado), 800);
  }

  async function enviarPlan(estado, forzar = false) {
    guardarParaSW(estado);
    const p = plan(estado, origen() === 'pc');
    if (modoAvisos() !== 'push') return;
    const texto = JSON.stringify(p);
    if (texto === ultimoPlan && !forzar) return;
    try {
      const r = await pedirAvisos('plan', { method: 'POST', body: JSON.stringify({ plan: p }) });
      if (!r.ok) return;
      ultimoPlan = texto;
      if (!(await r.json()).guardado) suscribir().catch(() => {});   // el PC no conoce este dispositivo: se vuelve a apuntar
    } catch { /* PC apagado o fuera de casa: se enviará al volver */ }
  }

  // sw.js no puede leer los datos de la app, pero sí la caché. Ahí van los títulos (el aviso de la nube solo trae ids)
  // y los ticks de hoy: si quien avisa aún no se ha enterado de que lo marcaste, el aviso lo dirá en vez de pedirlo.
  function guardarParaSW(estado) {
    if (!('caches' in window)) return;
    const p = plan(estado);
    const hoy = Util.ahoraEn(p.zona).iso;
    const titulos = Object.fromEntries(p.recordatorios.map((r) => [r.id, r.titulo]));
    const cuerpo = JSON.stringify({ fecha: hoy, ids: p.hechos[hoy] || [], titulos });
    caches.open(CACHE_SW).then((c) => c.put(HECHOS_SW, new Response(cuerpo, { headers: { 'Content-Type': 'application/json' } }))).catch(() => {});
  }

  // Retira de la pantalla de avisos el recordatorio que ya no hace falta (porque se marcó, aquí o en otro dispositivo).
  async function retirar() {
    try {
      const registro = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
      if (!registro) return;
      for (const n of await registro.getNotifications({ tag: 'mvo-recordatorios' })) n.close();
    } catch { /* sin avisos que retirar */ }
  }

  async function mostrar(titulo, cuerpo) {
    const opciones = { body: cuerpo, tag: 'mvo-recordatorios', renotify: true, icon: 'iconos/icono-192.png', badge: 'iconos/icono-192.png' };
    try {
      const registro = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
      if (registro) return registro.showNotification(titulo, opciones);
    } catch { /* se prueba el aviso normal */ }
    try { new Notification(titulo, opciones); } catch { /* sin avisos */ }
  }

  function leerAvisos(hoy) {
    try { const a = JSON.parse(localStorage.getItem(CLAVE_AVISOS) || '{}'); return a.fecha === hoy ? a : { fecha: hoy, ultimo: -999 }; } catch { return { fecha: hoy, ultimo: -999 }; }
  }

  // Aviso «local» (sin PC): mientras la app está abierta, avisa de lo que ha llegado a su hora sin tick y lo repite
  // cada REPETIR minutos hasta que lo marques. Si los avisos llegan del PC, aquí solo se retiran los ya hechos.
  function comprobar(obtener) {
    if (estadoAvisos() !== 'activados') return;
    const { estado, hoy, hhmm } = obtener();
    const ahora = minutos(hhmm);
    const tarde = delDia(estado, hoy).filter((r) => !r.hecho && r.hora <= hhmm);
    if (!tarde.length) { retirar(); return; }   // nada pendiente: si quedaba un aviso a la vista, se quita
    if (modoAvisos() === 'push') return;         // de esto ya se encarga el PC
    const registro = leerAvisos(hoy);
    if (ahora - registro.ultimo < REPETIR) return;
    registro.ultimo = ahora;
    try { localStorage.setItem(CLAVE_AVISOS, JSON.stringify(registro)); } catch { /* sin almacenamiento: puede repetir el aviso */ }
    mostrar(tarde.length === 1 ? tarde[0].titulo : 'Recordatorios pendientes', tarde.map((r) => `${r.titulo} (${r.hora})`).join(' · '));
  }

  function iniciar(obtener) {
    obtenerContexto = obtener;
    const mirar = () => comprobar(obtener);
    setInterval(mirar, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) mirar(); });
    mirar();
    guardarParaSW(obtener().estado);
    // Al abrir: si este dispositivo ya tiene suscripción (o el permiso está dado), se confirma con el PC.
    // Así el PC vuelve a conocerlo aunque se haya borrado datos/avisos/ o se haya cambiado de cuenta.
    preparar().then(() => {
      if (estadoAvisos() === 'activados' && pushPosible()) return suscribir();
      return false;
    }).catch(() => {});
  }

  return {
    delDia, marcar, atrasados, estadoAvisos, modoAvisos, origen, pushPosible, activarAvisos, probar, publicar, iniciar, comprobar, minutos, plan,
  };
})();
