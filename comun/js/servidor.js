// Acceso al servidor local (servidor.py). Sin servidor no hay sincronización ni Obsidian, y la app
// trabaja solo con los datos de este navegador. Pasa en dos casos:
//   - archivo abierto con doble clic (file://);
//   - versión web publicada (GitHub Pages): la página lleva <meta name="mvo-web">, que pone la
//     publicación (.github/workflows/pages.yml). Ahí la app sí se instala y funciona sin conexión.
const Servidor = (() => {
  const CLAVE_GUARDADA = 'mvo:clave';
  const web = !!document.querySelector('meta[name="mvo-web"]');
  const disponible = location.protocol !== 'file:' && !web;

  // El móvil llega la primera vez con ?clave=…; se guarda y se quita de la dirección.
  try {
    const parametros = new URLSearchParams(location.search);
    const clave = parametros.get('clave');
    if (clave) {
      localStorage.setItem(CLAVE_GUARDADA, clave);
      parametros.delete('clave');
      const resto = parametros.toString();
      history.replaceState(null, '', location.pathname + (resto ? `?${resto}` : '') + location.hash);
    }
  } catch { /* sin almacenamiento: se pedirá la clave en cada visita */ }

  function leerClave() {
    try { return localStorage.getItem(CLAVE_GUARDADA) || ''; } catch { return ''; }
  }

  // En iPhone la app de la pantalla de inicio no comparte datos con Safari. Para que nazca con la clave,
  // el manifiesto que lee «Añadir a pantalla de inicio» la lleva en su dirección de arranque.
  function enlazarManifiesto() {
    const enlace = document.querySelector('link[rel="manifest"]');
    const clave = leerClave();
    if (enlace && clave && disponible) enlace.href = `manifest.webmanifest?clave=${encodeURIComponent(clave)}`;
  }
  enlazarManifiesto();

  function ponerClave(clave) {
    try { localStorage.setItem(CLAVE_GUARDADA, clave.trim()); } catch { /* nada */ }
    enlazarManifiesto();
  }

  function cabeceras() {
    const clave = leerClave();
    // Con una cuenta del PC abierta va también su sesión (X-MVO-Sesion): la clave dice «este dispositivo puede
    // hablar con el PC»; la sesión, «y es esta cuenta».
    const sesion = typeof Cuentas !== 'undefined' ? Cuentas.cabeceras() : {};
    return { 'X-MVO': '1', 'Content-Type': 'application/json', ...(clave ? { 'X-MVO-Clave': clave } : {}), ...sesion };
  }

  // fetch con las cabeceras propias y sin caché. Lanza si no hay red o si el PC no contesta a tiempo
  // (un PC apagado no responde: sin límite, cada intento se quedaría colgado).
  function pedir(ruta, opciones = {}) {
    const limite = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(8000) } : {};
    return fetch(ruta, { cache: 'no-store', ...limite, ...opciones, headers: cabeceras() });
  }

  return { disponible, web, pedir, ponerClave, cabeceras };
})();
