// Sincronización entre dispositivos. El PC guarda los datos (servidor.py) y cada navegador
// mantiene una copia local para abrir al instante y seguir funcionando sin conexión.
//
// Cada guardado lleva el número de versión del que partió. Si otro dispositivo guardó antes,
// el servidor lo rechaza y aquí se fusionan los dos: lo que cambió este dispositivo desde la
// última versión común se aplica sobre lo que hay en el servidor, elemento a elemento.
//
// Con cuenta (ver cuentas.js) es igual, pero en api/cuenta/datos y con el estado CIFRADO: el PC guarda y numera un
// sobre que no puede abrir, y la fusión se hace aquí, que es donde está la clave. Una cuenta solo de este dispositivo
// no sincroniza (no hay ruta).
const Sincro = (() => {
  const CADA_MS = 3000;

  let version = 0;        // última versión del servidor que conoce este dispositivo
  let base = null;        // estado (texto JSON) de esa versión: la referencia para fusionar
  let pendiente = false;  // hay cambios locales sin subir
  let cambios = 0;        // contador para saber si algo cambió mientras se subía
  let ocupado = false;
  let ganchos = null;     // { obtener(), adoptar(estado), alCambiar() }
  let espera = null;

  // Lo que se muestra en Ajustes.
  // sinSesion: el PC no reconoce la sesión de la cuenta (se cerró en el PC o se borró la cuenta allí).
  const info = { activa: false, conectada: false, sinClave: false, sinSesion: false, intentado: false, ultima: null };
  let ruta = 'api/datos';

  // Lo que recuerda entre visitas: sin cuenta en mvo:<app>:sincro; con cuenta, cifrado junto a sus datos.
  function leerMemoria() {
    try {
      const m = JSON.parse(Cuentas.leer('sincro') || 'null');
      if (m) ({ version = 0, base = null, pendiente = false } = m);
    } catch { /* se parte de cero */ }
  }

  function recordar() {
    Cuentas.escribir('sincro', JSON.stringify({ version, base, pendiente }));
  }

  function marcar(conectada, sinClave = false, sinSesion = false) {
    const primera = !info.intentado;
    info.intentado = true;
    if (!primera && info.conectada === conectada && info.sinClave === sinClave && info.sinSesion === sinSesion) return;
    info.conectada = conectada;
    info.sinClave = sinClave;
    info.sinSesion = sinSesion;
    ganchos.alCambiar();
  }

  // 401: falta la clave de acceso del PC. 403 en una ruta de cuenta: la sesión ya no vale.
  function rechazo(r) {
    if (r.status === 401) { marcar(false, true); return true; }
    if (r.status === 403 && Cuentas.enCuenta) { marcar(false, false, true); return true; }
    return false;
  }

  // Fusión a tres bandas. Listas de elementos con "id": se aplican altas, bajas y cambios locales.
  // El resto (ajustes, presupuestos, objetivos…): gana lo local solo si cambió respecto a la base.
  function fusionar(comun, local, remoto) {
    const resultado = JSON.parse(JSON.stringify(remoto));
    const texto = (x) => JSON.stringify(x);
    for (const clave of Object.keys(local)) {
      const l = local[clave], b = comun ? comun[clave] : undefined;
      const esLista = Array.isArray(l) && l.every((x) => x && typeof x === 'object' && x.id);
      if (!esLista) {
        if (texto(l) !== texto(b)) resultado[clave] = l;
        continue;
      }
      const antes = new Map((Array.isArray(b) ? b : []).map((x) => [x.id, texto(x)]));
      const ahora = new Set(l.map((x) => x.id));
      const lista = (Array.isArray(resultado[clave]) ? resultado[clave] : []).filter((x) => !(antes.has(x.id) && !ahora.has(x.id)));
      for (const x of l) {
        if (antes.get(x.id) === texto(x)) continue;          // sin cambios locales: vale lo del servidor
        const i = lista.findIndex((y) => y.id === x.id);
        if (i >= 0) lista[i] = x; else lista.push(x);
      }
      resultado[clave] = lista;
    }
    return resultado;
  }

  async function bajar() {
    const r = await Servidor.pedir(ruta);
    if (rechazo(r)) return;
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    marcar(true);
    if (d.estado == null) {            // el servidor aún no tiene datos: este dispositivo los aporta
      version = d.version; base = null; pendiente = true;
      return subir();
    }
    const remoto = Datos.normalizar(await Cuentas.abrirSobre(d.estado));
    const hayCambiosLocales = pendiente && base;
    const nuevo = hayCambiosLocales ? fusionar(JSON.parse(base), ganchos.obtener(), remoto) : remoto;
    version = d.version;
    base = JSON.stringify(remoto);
    pendiente = !!hayCambiosLocales;
    info.ultima = new Date();
    recordar();
    ganchos.adoptar(nuevo);
    if (pendiente) return subir();
  }

  async function subir() {
    const local = ganchos.obtener();
    const marca = cambios;
    const r = await Servidor.pedir(ruta, { method: 'PUT', body: JSON.stringify({ base: version, estado: await Cuentas.sellar(local) }) });
    if (rechazo(r)) return;
    if (r.status === 409) return bajar();   // otro dispositivo guardó antes: fusionar y reintentar
    if (!r.ok) throw new Error(String(r.status));
    version = (await r.json()).version;
    base = JSON.stringify(local);
    pendiente = cambios !== marca;
    info.ultima = new Date();
    recordar();
    marcar(true);
  }

  // Un paso de sincronización: sube lo pendiente o comprueba si hay algo nuevo.
  async function paso() {
    if (ocupado || !info.activa) return;
    ocupado = true;
    try {
      if (pendiente) {
        await subir();
      } else {
        const r = await Servidor.pedir(`${ruta}/version`);
        if (rechazo(r)) return;
        if (!r.ok) throw new Error(String(r.status));
        marcar(true);
        // base === null: este dispositivo aún no se ha sincronizado nunca.
        if ((await r.json()).version !== version || base === null) await bajar();
      }
    } catch {
      marcar(false);                       // sin conexión: se reintenta en el siguiente paso
    } finally {
      ocupado = false;
      if (pendiente && info.conectada) programar();
    }
  }

  function programar() {
    clearTimeout(espera);
    espera = setTimeout(paso, 250);
  }

  // Avisa de que el estado local ha cambiado.
  function enviar() {
    if (!info.activa) return;
    cambios += 1;
    pendiente = true;
    recordar();
    programar();
  }

  function iniciar(g) {
    ganchos = g;
    leerMemoria();
    ruta = Cuentas.rutaDatos();
    if (!Servidor.disponible || !ruta) return;
    info.activa = true;
    paso();
    setInterval(paso, CADA_MS);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) paso(); });
    window.addEventListener('online', paso);
  }

  return { info, iniciar, enviar, fusionar, ahora: paso };
})();
