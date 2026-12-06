// Cuentas de usuario: varias personas (o varias «vidas») en el mismo dispositivo, cada una con su usuario y
// su contraseña, y con los datos CIFRADOS con esa contraseña.
//
// Cómo funciona (la idea es la misma que usan los gestores de contraseñas):
//   1. Nunca se guarda la contraseña. Con ella y una «sal» aleatoria se calcula PBKDF2 (600 000 vueltas de SHA-256).
//      Es lento a propósito: a quien robe los datos le cuesta lo mismo probar cada contraseña posible.
//   2. De ese cálculo salen 512 bits que se parten en dos mitades independientes:
//        - la primera es la clave AES-GCM que cifra los datos (no sale nunca de este dispositivo);
//        - la segunda es el «autenticador» que se enseña al PC (servidor.py) para iniciar sesión allí.
//      El PC puede comprobar quién eres, pero no puede descifrar nada: solo guarda datos ya cifrados.
//   3. AES-GCM, además de cifrar, firma: si la contraseña no es la buena, descifrar FALLA (no da basura).
//      Por eso cada cuenta guarda un «verificador» (un texto conocido cifrado) con el que se comprueba la contraseña
//      sin conexión.
//   4. «Recordar en este dispositivo» guarda la clave AES en IndexedDB como CryptoKey NO EXTRAÍBLE: el navegador la usa
//      para cifrar y descifrar, pero ningún código (ni el nuestro) puede leer sus bytes.
// La consecuencia buena: nadie, ni el PC, puede leer tus datos sin tu contraseña. La mala: si la olvidas, no hay forma
// de recuperarlos (no existe «¿olvidaste tu contraseña?» sin que alguien más pueda leerlos).
//
// Sin cuenta («invitado») todo sigue como siempre: los datos en claro en este navegador (mvo:<app>:estado).
//
// Lo usan Datos (estado de la app), Sincro (su memoria de sincronización) y el núcleo (pantalla de acceso y Ajustes).
// Las dos apps comparten las cuentas y la sesión: están en el mismo sitio web.
const Cuentas = (() => {
  const APPS = ['organizacion', 'fitness'];
  const ITERACIONES = 600000;          // recomendación de OWASP (2023) para PBKDF2-SHA256
  const LISTA = 'mvo:cuentas';         // { usuario: { usuario, sal, iteraciones, verificador, servidor, token, creada } }
  const SESION = 'mvo:sesion';         // { tipo: 'cuenta', usuario } | { tipo: 'invitado' } | { tipo: 'fuera' }
  const TEXTO_VERIFICADOR = 'mvo-cuenta-ok';
  // Empieza y acaba en letra o número, y no es un nombre reservado de Windows (el PC guarda cada cuenta en una
  // carpeta con su nombre, y Windows quita el punto final: «unai.» sería la carpeta de «unai»). Igual que servidor.py.
  const USUARIO_VALIDO = /^(?!(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$))[a-z0-9](?:[a-z0-9._-]{1,30}[a-z0-9])$/;
  const MIN_CONTRASENA = 8;
  const FORMATO_EXPORTADA = 'mhapps-cuenta';

  let app = null;
  let cuenta = null;                   // registro de la cuenta abierta (null = sin cuenta)
  let clave = null;                    // CryptoKey AES-GCM de esa cuenta
  const memoria = new Map();           // nombre ('estado', 'sincro') -> texto ya descifrado
  const ultimaEscritura = new Map();   // nombre -> nº de la última escritura (para no pisar una nueva con una vieja)

  // ----- Utilidades -----
  const texto = new TextEncoder();
  const deTexto = new TextDecoder();
  const aBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const deBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const aleatorio = (n) => crypto.getRandomValues(new Uint8Array(n));
  const normalizarUsuario = (u) => String(u || '').trim().toLowerCase();
  const leerJSON = (k, defecto) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? defecto; } catch { return defecto; } };
  const escribirJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

  // crypto.subtle solo existe en contextos seguros (https, localhost). Con el móvil por http (sin OpenSSL) no hay cuentas.
  const disponibles = () => !!(window.crypto && crypto.subtle && window.isSecureContext);

  const lista = () => leerJSON(LISTA, {});
  const guardarLista = (l) => escribirJSON(LISTA, l);
  const sesion = () => leerJSON(SESION, null);
  const ponerSesion = (s) => escribirJSON(SESION, s);

  const claveDe = (nombre, usuario = cuenta?.usuario, a = app) => `mvo:cuenta:${usuario}:${a}:${nombre}`;
  const claveInvitado = (nombre, a = app) => `mvo:${a}:${nombre}`;

  // ----- Criptografía (WebCrypto, la del propio navegador: nada de librerías) -----
  async function derivar(contrasena, sal, iteraciones) {
    const material = await crypto.subtle.importKey('raw', texto.encode(contrasena), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deBase64(sal), iterations: iteraciones }, material, 512));
    const aes = await crypto.subtle.importKey('raw', bits.slice(0, 32), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    return { clave: aes, autenticador: aBase64(bits.slice(32)) };
  }

  // Cada cifrado usa un IV (número de un solo uso) nuevo: repetir IV con la misma clave rompe AES-GCM.
  async function cifrar(t, k = clave) {
    const iv = aleatorio(12);
    const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, texto.encode(t));
    return { iv: aBase64(iv), datos: aBase64(datos) };
  }

  async function descifrar(sobre, k = clave) {
    const plano = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBase64(sobre.iv) }, k, deBase64(sobre.datos));
    return deTexto.decode(plano);
  }

  // Lo mismo para binario (los archivos de Documentos, ver archivos.js): IV de 12 bytes + texto cifrado, en un solo ArrayBuffer.
  async function cifrarBytes(bytes, k = clave) {
    const iv = aleatorio(12);
    const datos = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes));
    const todo = new Uint8Array(12 + datos.length);
    todo.set(iv);
    todo.set(datos, 12);
    return todo.buffer;
  }

  async function descifrarBytes(buffer, k = clave) {
    const todo = new Uint8Array(buffer);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: todo.slice(0, 12) }, k, todo.slice(12));
  }

  async function comprobar(registro, k) {
    try { return (await descifrar(registro.verificador, k)) === TEXTO_VERIFICADOR; } catch { return false; }
  }

  // ----- IndexedDB: la clave recordada (CryptoKey no extraíble) -----
  function bd() {
    return new Promise((resolver, rechazar) => {
      const p = indexedDB.open('mvo-cuentas', 1);
      p.onupgradeneeded = () => p.result.createObjectStore('claves');
      p.onsuccess = () => resolver(p.result);
      p.onerror = () => rechazar(p.error);
    });
  }
  async function enBD(modo, accion) {
    const base = await bd();
    return new Promise((resolver, rechazar) => {
      const t = base.transaction('claves', modo);
      const p = accion(t.objectStore('claves'));
      t.oncomplete = () => { base.close(); resolver(p?.result); };
      t.onerror = () => { base.close(); rechazar(t.error); };
    });
  }
  const recordarClave = (u, k) => enBD('readwrite', (s) => s.put(k, u)).catch(() => {});
  const claveRecordada = (u) => enBD('readonly', (s) => s.get(u)).catch(() => null);
  const olvidarClave = (u) => enBD('readwrite', (s) => s.delete(u)).catch(() => {});

  // ----- Arranque -----
  // Devuelve 'listo' (se puede arrancar la app) o 'acceso' (hay que enseñar la pantalla de acceso).
  async function preparar(nombreApp) {
    app = nombreApp;
    const s = sesion();
    if (s?.tipo === 'cuenta') {
      const registro = lista()[s.usuario];
      if (!registro || !disponibles()) return 'acceso';
      const k = await claveRecordada(s.usuario);
      if (k && await comprobar(registro, k)) {
        await abrir(registro, k);
        return 'listo';
      }
      return 'acceso';
    }
    if (s?.tipo === 'invitado') return 'listo';
    if (s?.tipo === 'fuera') return 'acceso';
    // Sin sesión elegida: quien ya usaba la app sin cuentas sigue igual; quien llega nuevo ve la pantalla de acceso.
    if (hayDatosSinCuenta() || Util.conEjemplo() || !disponibles()) return 'listo';
    return 'acceso';
  }

  const hayDatosSinCuenta = () => APPS.some((a) => { try { return !!localStorage.getItem(claveInvitado('estado', a)); } catch { return false; } });

  async function abrir(registro, k) {
    cuenta = registro;
    clave = k;
    memoria.clear();
    for (const nombre of ['estado', 'sincro']) {
      const sobre = leerJSON(claveDe(nombre), null);
      if (!sobre) continue;
      try { memoria.set(nombre, await descifrar(sobre)); } catch { /* dato dañado: se ignora y se empieza de cero */ }
    }
  }

  // ----- Almacén que usan Datos y Sincro (síncrono: lee de la memoria descifrada) -----
  function leer(nombre) {
    if (!cuenta) { try { return localStorage.getItem(claveInvitado(nombre)); } catch { return null; } }
    return memoria.has(nombre) ? memoria.get(nombre) : null;
  }

  // Con cuenta, guarda en memoria al momento y cifra en segundo plano (AES de unos KB tarda menos de 1 ms).
  function escribir(nombre, t) {
    if (!cuenta) { try { localStorage.setItem(claveInvitado(nombre), t); return true; } catch { return false; } }
    memoria.set(nombre, t);
    const n = (ultimaEscritura.get(nombre) || 0) + 1;
    ultimaEscritura.set(nombre, n);
    const destino = claveDe(nombre);
    cifrar(t).then((sobre) => { if (ultimaEscritura.get(nombre) === n) escribirJSON(destino, sobre); });
    return true;
  }

  // Otra pestaña cambió el estado de esta app (o la sesión). Devuelve true si hay que recargar el estado.
  async function cambioEnOtraPestana(ev) {
    if (ev.key === SESION) { location.reload(); return false; }
    if (!cuenta) return ev.key === claveInvitado('estado');
    if (ev.key !== claveDe('estado') || !ev.newValue) return false;
    try { memoria.set('estado', await descifrar(JSON.parse(ev.newValue))); return true; } catch { return false; }
  }

  // ----- Sincronización con el PC -----
  // Sin cuenta: api/datos (lo de siempre). Con cuenta del PC: api/cuenta/datos con su sesión. Cuenta solo local: no hay.
  const rutaDatos = () => (!cuenta ? 'api/datos' : cuenta.servidor && cuenta.token ? 'api/cuenta/datos' : null);
  const cabeceras = () => (cuenta?.token ? { 'X-MVO-Sesion': cuenta.token } : {});
  // Lo que viaja al PC va cifrado: el servidor guarda y versiona un sobre que no puede abrir.
  const sellar = async (estado) => (cuenta ? cifrar(JSON.stringify(estado)) : estado);
  const abrirSobre = async (remoto) => (cuenta ? JSON.parse(await descifrar(remoto)) : remoto);

  async function pedirAlPC(ruta, cuerpo) {
    const r = await Servidor.pedir(ruta, { method: 'POST', body: JSON.stringify(cuerpo) });
    let d = {};
    try { d = await r.json(); } catch { /* sin cuerpo */ }
    return { estado: r.status, ok: r.ok, d };
  }

  function mensajeDelPC(r) {
    if (r.estado === 401) return 'Este dispositivo no tiene la clave de acceso del PC. Sigue sin cuenta y escríbela en Ajustes.';
    if (r.estado === 429) return 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.';
    return r.d.error || 'El PC no ha aceptado la petición.';
  }

  // ----- Crear, entrar, salir -----
  function validar(usuario, contrasena) {
    if (!disponibles()) throw new Error('Este navegador no permite cifrar aquí (hace falta https). Usa la app sin cuenta.');
    if (!USUARIO_VALIDO.test(usuario)) throw new Error('El usuario debe tener de 3 a 32 letras sin tildes, números, puntos, guiones o guiones bajos, y empezar y acabar en letra o número.');
    if (contrasena.length < MIN_CONTRASENA) throw new Error(`La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres.`);
  }

  async function crear({ usuario, contrasena, recordar = true, llevarDatos = false }) {
    usuario = normalizarUsuario(usuario);
    validar(usuario, contrasena);
    if (lista()[usuario]) throw new Error('Ya hay una cuenta con ese usuario en este dispositivo. Inicia sesión.');
    const sal = aBase64(aleatorio(16));
    const { clave: k, autenticador } = await derivar(contrasena, sal, ITERACIONES);
    const registro = { usuario, sal, iteraciones: ITERACIONES, verificador: await cifrar(TEXTO_VERIFICADOR, k), servidor: false, token: null, creada: new Date().toISOString().slice(0, 10) };

    // Con el PC a mano, la cuenta se crea también allí para sincronizar entre dispositivos.
    if (Servidor.disponible) {
      let r;
      try {
        r = await pedirAlPC('api/cuentas/crear', { usuario, sal, iteraciones: ITERACIONES, verificador: registro.verificador, autenticador });
      } catch { throw new Error('No se puede conectar con el PC para crear la cuenta. Comprueba que servidor.py está abierto.'); }
      if (r.estado === 409) throw new Error('Ese usuario ya existe en el PC. Elige otro, o inicia sesión con él.');
      if (!r.ok) throw new Error(mensajeDelPC(r));
      registro.servidor = true;
      registro.token = r.d.token;
    }

    const l = lista();
    l[usuario] = registro;
    if (!guardarLista(l)) throw new Error('No se ha podido guardar la cuenta en este navegador.');

    // «Llevar mis datos»: lo apuntado sin cuenta pasa a la cuenta (cifrado) y deja de estar en claro.
    if (llevarDatos) {
      for (const a of APPS) {
        const t = localStorage.getItem(claveInvitado('estado', a));
        if (!t) continue;
        escribirJSON(claveDe('estado', usuario, a), await cifrar(t, k));
        localStorage.removeItem(claveInvitado('estado', a));
        localStorage.removeItem(claveInvitado('sincro', a));
      }
      // Los archivos adjuntos de Documentos (IndexedDB, ver archivos.js) también pasan a la cuenta, ya cifrados.
      if (typeof Archivos !== 'undefined') await Archivos.llevarACuenta(usuario, (bytes) => cifrarBytes(bytes, k)).catch(() => {});
    }
    await iniciar(registro, k, recordar);
  }

  async function entrar({ usuario, contrasena, recordar = true }) {
    usuario = normalizarUsuario(usuario);
    if (!disponibles()) throw new Error('Este navegador no permite cifrar aquí (hace falta https). Usa la app sin cuenta.');
    if (!usuario || !contrasena) throw new Error('Escribe el usuario y la contraseña.');
    const incorrecto = 'Usuario o contraseña incorrectos.';
    let registro = lista()[usuario];

    if (registro) {
      // La cuenta ya está en este dispositivo: se comprueba sin conexión, descifrando el verificador.
      const { clave: k, autenticador } = await derivar(contrasena, registro.sal, registro.iteraciones);
      if (!await comprobar(registro, k)) throw new Error(incorrecto);
      if (registro.servidor && !registro.token && Servidor.disponible) {   // cerró sesión: pedir una nueva al PC
        try {
          const r = await pedirAlPC('api/cuentas/entrar', { usuario, autenticador });
          if (r.ok) registro = { ...registro, token: r.d.token };
        } catch { /* sin PC: se entra igual y se sincroniza cuando vuelva a iniciar sesión con el PC delante */ }
      }
      return iniciar(registro, k, recordar);
    }

    // No está aquí: si hay PC, se pide al PC (dispositivo nuevo). Primero su sal, para calcular lo mismo que al crearla.
    if (!Servidor.disponible) {
      throw new Error('No hay ninguna cuenta con ese usuario en este dispositivo. Si la tienes en otro, exporta allí la cuenta (Ajustes) e impórtala aquí.');
    }
    let r;
    try { r = await pedirAlPC('api/cuentas/sal', { usuario }); } catch { throw new Error('No se puede conectar con el PC.'); }
    if (!r.ok) throw new Error(mensajeDelPC(r));
    const { sal, iteraciones } = r.d;
    const { clave: k, autenticador } = await derivar(contrasena, sal, iteraciones);
    r = await pedirAlPC('api/cuentas/entrar', { usuario, autenticador });
    if (r.estado === 403) throw new Error(incorrecto);
    if (!r.ok) throw new Error(mensajeDelPC(r));
    registro = { usuario, sal, iteraciones, verificador: r.d.verificador, servidor: true, token: r.d.token, creada: r.d.creada || '' };
    if (!await comprobar(registro, k)) throw new Error(incorrecto);
    return iniciar(registro, k, recordar);
  }

  async function iniciar(registro, k, recordar) {
    const l = lista();
    l[registro.usuario] = registro;
    guardarLista(l);
    if (recordar) await recordarClave(registro.usuario, k);
    else await olvidarClave(registro.usuario);
    ponerSesion({ tipo: 'cuenta', usuario: registro.usuario });
    await abrir(registro, k);
  }

  function seguirSinCuenta() {
    cuenta = null; clave = null; memoria.clear();
    ponerSesion({ tipo: 'invitado' });
  }

  // Cerrar sesión: se olvida la clave y la sesión del PC. Los datos cifrados se quedan para la próxima vez.
  async function salir() {
    if (!cuenta) { ponerSesion({ tipo: 'fuera' }); return; }
    const registro = cuenta;
    if (registro.servidor && registro.token) {
      try { await pedirAlPC('api/cuentas/salir', {}); } catch { /* sin PC: la sesión del PC queda, pero ya no está aquí */ }
    }
    const l = lista();
    if (l[registro.usuario]) { l[registro.usuario].token = null; guardarLista(l); }
    await olvidarClave(registro.usuario);
    ponerSesion({ tipo: 'fuera' });
  }

  // Quita la cuenta de ESTE dispositivo (no del PC). Sus datos de aquí se borran.
  async function quitarDeEsteDispositivo() {
    if (!cuenta) return;
    const u = cuenta.usuario;
    await salir();
    for (const a of APPS) for (const n of ['estado', 'sincro']) localStorage.removeItem(claveDe(n, u, a));
    if (typeof Archivos !== 'undefined') await Archivos.borrarCuenta(u).catch(() => {});   // y sus archivos adjuntos
    const l = lista();
    delete l[u];
    guardarLista(l);
    cuenta = null;
  }

  // ----- Llevar la cuenta a otro dispositivo sin PC: un archivo con todo, cifrado -----
  // El archivo lleva la sal y el verificador, pero NO la clave: sin la contraseña es ilegible.
  function exportar() {
    if (!cuenta) return null;
    const apps = {};
    for (const a of APPS) apps[a] = leerJSON(claveDe('estado', cuenta.usuario, a), null);
    const { usuario, sal, iteraciones, verificador } = cuenta;
    return { formato: FORMATO_EXPORTADA, version: 1, usuario, sal, iteraciones, verificador, exportada: new Date().toISOString(), apps };
  }

  async function importar(textoArchivo, contrasena, recordar = true) {
    if (!disponibles()) throw new Error('Este navegador no permite cifrar aquí (hace falta https).');
    let d;
    try { d = JSON.parse(textoArchivo); } catch { d = null; }
    if (!d || d.formato !== FORMATO_EXPORTADA || !d.usuario || !d.sal || !d.verificador) throw new Error('Ese archivo no es una cuenta exportada.');
    const usuario = normalizarUsuario(d.usuario);
    if (!USUARIO_VALIDO.test(usuario)) throw new Error('Ese archivo no es una cuenta exportada.');
    const { clave: k } = await derivar(contrasena, d.sal, d.iteraciones || ITERACIONES);
    const nuevo = { usuario, sal: d.sal, iteraciones: d.iteraciones || ITERACIONES, verificador: d.verificador, servidor: false, token: null, creada: '' };
    if (!await comprobar(nuevo, k)) throw new Error('La contraseña no es la de esa cuenta.');
    const previo = lista()[usuario];
    if (previo) {
      if (!confirm(`Ya hay una cuenta «${usuario}» en este dispositivo. Sus datos de aquí se sustituirán por los del archivo. ¿Continuar?`)) throw new Error('Importación cancelada.');
      if (previo.sal === nuevo.sal) Object.assign(nuevo, { servidor: previo.servidor, token: previo.token, creada: previo.creada });
    }
    for (const a of APPS) {
      localStorage.removeItem(claveDe('sincro', usuario, a));
      if (d.apps && d.apps[a]) escribirJSON(claveDe('estado', usuario, a), d.apps[a]);
      else localStorage.removeItem(claveDe('estado', usuario, a));
    }
    await iniciar(nuevo, k, recordar);
  }

  // ----- Pantalla de acceso -----
  // Se enseña antes de arrancar la app. Resuelve cuando hay sesión (con cuenta o sin ella).
  function pantallaDeAcceso(contenedor, { titulo, texto: presentacion = '' }) {
    const e = Util.escapar;
    const s = sesion();
    const aqui = Object.keys(lista()).sort();
    const usuarioPrevio = s?.usuario || (aqui.length === 1 ? aqui[0] : '');
    const conDatos = hayDatosSinCuenta() && !Util.conEjemplo();
    const sinCifrado = !disponibles();
    const dondeSeGuarda = Servidor.disponible
      ? 'La cuenta se guarda también en el PC (cifrada) para tenerla en tus otros dispositivos.'
      : 'La cuenta vive en este dispositivo. Para llevarla a otro, expórtala desde Ajustes (el archivo va cifrado).';
    const casilla = (id, etiqueta, marcada = true) => `
      <label class="acceso-casilla" for="${id}"><input type="checkbox" class="casilla" id="${id}" ${marcada ? 'checked' : ''}> <span>${etiqueta}</span></label>`;

    contenedor.innerHTML = `
      <section class="bienvenida acceso" aria-labelledby="h-acceso">
        <h1 id="h-acceso" tabindex="-1">${e(titulo)}</h1>
        <p class="bienvenida-texto">${presentacion}</p>
        ${sinCifrado ? '<p class="ayuda">Aquí no se pueden usar cuentas: el navegador solo cifra en páginas seguras (https o este mismo PC). Puedes usar la app sin cuenta.</p>' : `
        <fieldset class="selector-tipo acceso-modos">
          <legend class="oculto-visual">Qué quieres hacer</legend>
          <label><input type="radio" name="acceso-modo" value="entrar" ${aqui.length || !Servidor.web ? 'checked' : ''}><span>Iniciar sesión</span></label>
          <label><input type="radio" name="acceso-modo" value="crear" ${aqui.length || !Servidor.web ? '' : 'checked'}><span>Crear cuenta</span></label>
          <label><input type="radio" name="acceso-modo" value="importar"><span>Importar</span></label>
        </fieldset>

        <form class="acceso-form" data-modo="entrar" novalidate>
          ${aqui.length ? `<p class="ayuda">Cuentas en este dispositivo: ${aqui.map((u) => `<button type="button" class="enlace-nombre" data-usuario="${e(u)}">${e(u)}</button>`).join(', ')}</p>` : ''}
          <div class="campo"><label for="acceso-usuario">Usuario</label>
            <input id="acceso-usuario" name="usuario" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" value="${e(usuarioPrevio)}" required></div>
          <div class="campo"><label for="acceso-contrasena">Contraseña</label>
            <input id="acceso-contrasena" name="contrasena" type="password" autocomplete="current-password" required></div>
          ${casilla('acceso-recordar', 'Mantener la sesión iniciada en este dispositivo')}
          <button type="submit" class="boton boton-primario" id="btn-entrar">Iniciar sesión</button>
        </form>

        <form class="acceso-form" data-modo="crear" novalidate hidden>
          <div class="campo"><label for="crear-usuario">Usuario</label>
            <input id="crear-usuario" name="usuario" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="32" required>
            <span class="ayuda">De 3 a 32 letras sin tildes, números, puntos o guiones. Por ejemplo: unai, unai.trabajo</span></div>
          <div class="campo"><label for="crear-contrasena">Contraseña</label>
            <input id="crear-contrasena" name="contrasena" type="password" autocomplete="new-password" minlength="${MIN_CONTRASENA}" required>
            <span class="ayuda">Al menos ${MIN_CONTRASENA} caracteres. Tus datos se cifran con ella: si la olvidas, no se pueden recuperar.</span></div>
          <div class="campo"><label for="crear-repetir">Repite la contraseña</label>
            <input id="crear-repetir" name="repetir" type="password" autocomplete="new-password" required></div>
          ${conDatos ? casilla('crear-llevar', 'Llevar a la cuenta lo que ya tengo apuntado en este dispositivo') : ''}
          ${casilla('crear-recordar', 'Mantener la sesión iniciada en este dispositivo')}
          <p class="ayuda">${dondeSeGuarda}</p>
          <button type="submit" class="boton boton-primario" id="btn-crear-cuenta">Crear cuenta</button>
        </form>

        <form class="acceso-form" data-modo="importar" novalidate hidden>
          <p class="ayuda">Elige el archivo que descargaste con «Exportar cuenta» en otro dispositivo y escribe la contraseña de esa cuenta.</p>
          <div class="campo"><label for="importar-archivo">Archivo de la cuenta</label>
            <input id="importar-archivo" name="archivo" type="file" accept="application/json,.json" required></div>
          <div class="campo"><label for="importar-contrasena">Contraseña</label>
            <input id="importar-contrasena" name="contrasena" type="password" autocomplete="current-password" required></div>
          ${casilla('importar-recordar', 'Mantener la sesión iniciada en este dispositivo')}
          <button type="submit" class="boton boton-primario" id="btn-importar-cuenta">Importar cuenta</button>
        </form>`}

        <p class="acceso-error" id="acceso-error" role="alert"></p>
        <div class="acceso-sin-cuenta">
          <button type="button" class="boton" id="btn-sin-cuenta">Seguir sin cuenta</button>
          <p class="ayuda">${conDatos ? 'Vuelves a lo que tienes apuntado en este dispositivo, sin contraseña.' : 'Los datos se quedan solo en este dispositivo, sin contraseña.'}</p>
        </div>
      </section>`;

    // Los eventos se escuchan en la propia sección: al arrancar la app se sustituye y se van con ella.
    const seccion = contenedor.querySelector('.acceso');
    const $ = (sel) => seccion.querySelector(sel);
    const error = (m) => { $('#acceso-error').textContent = m || ''; };
    const modo = (m) => {
      seccion.querySelectorAll('.acceso-form').forEach((f) => { f.hidden = f.dataset.modo !== m; });
      error('');
    };
    modo(seccion.querySelector('input[name="acceso-modo"]:checked')?.value || 'entrar');
    (usuarioPrevio ? $('#acceso-contrasena') : $('#h-acceso'))?.focus({ preventScroll: true });

    return new Promise((resolver) => {
      seccion.addEventListener('change', (ev) => { if (ev.target.name === 'acceso-modo') modo(ev.target.value); });
      seccion.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.id === 'btn-sin-cuenta') { seguirSinCuenta(); resolver(); }
        if (b.dataset.usuario) { $('#acceso-usuario').value = b.dataset.usuario; $('#acceso-contrasena').focus(); }
      });
      seccion.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const f = ev.target;
        const boton = f.querySelector('button[type="submit"]');
        const valor = (sel) => f.querySelector(sel)?.value || '';
        const marcada = (sel) => !!f.querySelector(sel)?.checked;
        const etiqueta = boton.textContent;
        error('');
        boton.disabled = true;
        boton.textContent = 'Comprobando…';   // PBKDF2 tarda (a propósito) medio segundo o más en un móvil
        try {
          if (f.dataset.modo === 'entrar') {
            await entrar({ usuario: valor('#acceso-usuario'), contrasena: valor('#acceso-contrasena'), recordar: marcada('#acceso-recordar') });
          } else if (f.dataset.modo === 'crear') {
            if (valor('#crear-contrasena') !== valor('#crear-repetir')) throw new Error('Las dos contraseñas no coinciden.');
            await crear({ usuario: valor('#crear-usuario'), contrasena: valor('#crear-contrasena'), recordar: marcada('#crear-recordar'), llevarDatos: marcada('#crear-llevar') });
          } else {
            const archivo = f.querySelector('#importar-archivo').files[0];
            if (!archivo) throw new Error('Elige el archivo de la cuenta.');
            await importar(await archivo.text(), valor('#importar-contrasena'), marcada('#importar-recordar'));
          }
          resolver();
        } catch (e2) {
          error(e2.message || 'No se ha podido completar.');
          boton.disabled = false;
          boton.textContent = etiqueta;
        }
      });
    });
  }

  return {
    preparar, pantallaDeAcceso, leer, escribir, cambioEnOtraPestana,
    rutaDatos, cabeceras, sellar, abrirSobre, cifrarBytes, descifrarBytes,
    crear, entrar, salir, seguirSinCuenta, quitarDeEsteDispositivo, exportar, importar,
    disponibles,
    get usuario() { return cuenta ? cuenta.usuario : ''; },
    get enCuenta() { return !!cuenta; },
    get enElPC() { return !!(cuenta && cuenta.servidor); },
    irAlAcceso() { ponerSesion({ tipo: 'fuera' }); },
  };
})();
