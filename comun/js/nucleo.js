// Núcleo común de las dos apps (MhVida y MhFitness): estado, rutas, pintado, diálogos, borrar y deshacer,
// ajustes, copia de seguridad, cuentas, sincronización con el PC e instalación.
//
// Cada app llama a Nucleo.arrancar(config) desde su js/app.js con lo que es solo suyo: sus pantallas, su
// navegación y sus acciones. El núcleo no sabe nada de tareas ni de entrenos: cuando pasa algo que no es
// suyo (un clic, un cambio, un envío...), pregunta primero a la app con un «gancho». Si la app lo atiende,
// devuelve true y el núcleo no hace nada más. Es el patrón de «inversión de control»: no es la app la que
// llama al núcleo para cada cosa, sino el núcleo el que llama a la app en los puntos que ella rellena.
//
// config:
//   rutas: ['inicio', ...]            pantallas válidas; la primera es la de entrada
//   titulos: { ruta: 'Título' }       el de la primera ruta es el nombre de la app
//   navegacion: [{ ruta, nombre, icono?, hijas? }]
//   redirecciones: { vieja: 'nueva' } enlaces antiguos
//   rapidos: { tipo: 'Nombre' }       tipos del «Añadir rápido» (botón + con data-rapido="1")
//   ui: { ... }                       estado de interfaz propio de la app (no se guarda)
//   uiAlRestablecer: { ... }          lo que vuelve a su valor al restablecer los datos de ejemplo
//   nombreCopia: 'mhvida'             principio del nombre del archivo de copia
//   esCopia(leido) -> bool            si un archivo importado es una copia de esta app
//   ajustesExtra(h) -> html           bloques propios en Ajustes
//   alClic(accion, d, el, h) -> bool  ganchos de eventos: true = atendido
//   alCambiar(el, d, h) -> bool
//   alEscribir(el, h) -> bool
//   alEnviar(form, h) -> bool
//   alPlegar(el, h)                   evento «toggle» de un <details>
//   alGuardar(h), alAdoptar(h), alConectar(h), alArrancar(h)
const Nucleo = (() => {
  // Antes de nada, la cuenta: si hace falta iniciar sesión, se pide aquí y la app arranca después, ya con los datos
  // de esa cuenta descifrados en memoria (así el resto del código sigue leyendo y guardando de forma síncrona).
  function arrancar(config) {
    const main = document.querySelector('#contenido');
    const titulo = config.titulos[config.rutas[0]];
    Cuentas.preparar(Datos.APP)
      .then(async (paso) => {
        if (paso !== 'acceso') return;
        document.title = titulo;
        await Cuentas.pantallaDeAcceso(main, { titulo, texto: config.bienvenida || '' });
      })
      .catch(() => { /* sin IndexedDB o sin cifrado: se sigue como siempre */ })
      .then(() => iniciar(config));
  }

  function iniciar(config) {
    const $ = (selector) => document.querySelector(selector);
    const RUTAS = config.rutas;
    const TITULOS = config.titulos;
    const INICIO = RUTAS[0];
    const RAPIDOS = config.rapidos || {};
    const gancho = (nombre, ...args) => (typeof config[nombre] === 'function' ? config[nombre](...args) : undefined);

    // Antes de separar las apps, todo se guardaba con estas claves. Los datos buenos están en el PC (y cada app
    // los baja de allí), así que la copia vieja de este navegador solo ocupa sitio.
    try { localStorage.removeItem('mvo:estado:v1'); localStorage.removeItem('mvo:sincro:v1'); } catch { /* nada */ }
    UI.ponerNavegacion(config.navegacion);
    let estado = Datos.cargar();
    let ruta = leerRuta();
    let anillos = {};              // última fracción pintada de cada anillo, para animar desde ella
    const ui = { ...(config.ui || {}) };   // estado de interfaz que no se guarda
    let borrado = null;            // último elemento eliminado, para "Deshacer"
    let abridorId = null;          // control que abrió el diálogo, para devolverle el foco
    let temporizadorTostada = null;

    const dialogo = $('#dialogo');
    const main = $('#contenido');

    function leerRuta() {
      const r = location.hash.replace(/^#\/?/, '');
      const nueva = (config.redirecciones || {})[r];
      if (nueva) { location.replace(`#/${nueva}`); return nueva; }
      return RUTAS.includes(r) ? r : INICIO;
    }

    // Lo que recibe cada módulo y cada formulario.
    function contexto(extra = {}) {
      const { iso: hoy, hora, hhmm } = Util.ahoraEn(estado.ajustes.zona);
      return { estado, ui, hoy, hora, hhmm, avisar: tostada, repintar: repintarSinMolestar, persistir: guardar, ...extra };
    }

    window.MVOEstado = () => estado;   // lo leen el entrenador y las pruebas

    function guardar() {
      if (!Datos.guardar(estado)) tostada('No se han podido guardar los cambios en este navegador.');
      Sincro.enviar();
      gancho('alGuardar', h);
    }

    function pintar({ cambioDeRuta = false, foco = null } = {}) {
      const focoId = foco || (main.contains(document.activeElement) ? document.activeElement.id : null);
      if (cambioDeRuta) anillos = {};
      const sitios = cambioDeRuta ? null : Gestos.medir(main);   // dónde estaba cada fila, para deslizarla a su sitio nuevo

      const desplazamiento = $('#cal-tira')?.scrollLeft || 0;   // la tira del calendario no debe volver al principio
      main.innerHTML = avisoConexion() + (estado.ajustes.porEmpezar ? bienvenida() : Modulos[ruta].pintar(contexto()));
      if (desplazamiento && $('#cal-tira')) $('#cal-tira').scrollLeft = desplazamiento;

      main.classList.remove('cambio');
      if (cambioDeRuta) { void main.offsetWidth; main.classList.add('cambio'); }

      UI.navegacion($('#nav-lateral'), ruta);
      UI.navegacion($('#nav-inferior'), ruta);
      Gestos.preparar(main);
      if (sitios) Gestos.deslizar(main, sitios);
      document.title = ruta === INICIO ? TITULOS[INICIO] : `${TITULOS[ruta]} · ${TITULOS[INICIO]}`;

      animarAnillos();
      Modulos[ruta].alMostrar?.(contexto());   // p. ej. el temporizador de descanso del entreno
      if (focoId) document.getElementById(focoId)?.focus({ preventScroll: true });
    }

    // ----- Bienvenida: la primera vez que se abre la app (sin datos) -----
    // Solo se pide el nombre para el saludo. Dónde se guardan los datos depende de si hay cuenta (ver cuentas.js).
    function textoDondeSeGuarda() {
      if (!Cuentas.enCuenta) return 'Todo lo que apuntes se guarda solo en este dispositivo, sin cuenta. Descarga una copia de vez en cuando desde Ajustes.';
      const u = Util.escapar(Cuentas.usuario);
      return Cuentas.enElPC
        ? `Estás en tu cuenta «${u}»: lo que apuntes se guarda cifrado con tu contraseña y se sincroniza con el PC.`
        : `Estás en tu cuenta «${u}»: lo que apuntes se guarda cifrado con tu contraseña en este dispositivo. Para llevarla a otro, usa «Exportar cuenta» en Ajustes.`;
    }

    function bienvenida() {
      const zona = Util.escapar(estado.ajustes.zona);
      return `
        <section class="bienvenida" aria-labelledby="h-bienvenida">
          <h1 id="h-bienvenida">Te damos la bienvenida a ${Util.escapar(TITULOS[INICIO])}</h1>
          <p class="bienvenida-texto">${config.bienvenida || ''}</p>
          <p class="ayuda">${textoDondeSeGuarda()}</p>
          <div class="campo">
            <label for="bienvenida-nombre">¿Cómo te llamas?</label>
            <input id="bienvenida-nombre" maxlength="40" autocomplete="given-name" placeholder="Tu nombre (opcional)">
          </div>
          <p class="ayuda">Zona horaria: ${zona}. Se cambia en Ajustes.</p>
          <div class="fila-botones">
            <button type="button" class="boton boton-primario" id="btn-empezar" data-accion="empezar">Empezar</button>
            <button type="button" class="boton" id="btn-bienvenida-copia" data-accion="importar">Cargar mis datos</button>
            <input type="file" id="archivo-importar" accept="application/json,.json" hidden>
          </div>
        </section>`;
    }

    function empezar() {
      estado.ajustes.nombre = ($('#bienvenida-nombre')?.value || '').trim().slice(0, 40);
      delete estado.ajustes.porEmpezar;
      guardar();
      pintar({ cambioDeRuta: true });
      $('h1')?.focus?.();
    }

    // ----- Sincronización con el PC -----
    let repintadoPendiente = false;

    // Hay alguien escribiendo si el foco está en un campo con texto.
    function escribiendo() {
      const el = document.activeElement;
      return !!el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && el.type !== 'checkbox' && !!el.value;
    }

    // Repinta ya, o en cuanto se cierre el diálogo o se deje de escribir.
    function repintarSinMolestar() {
      if (dialogo.open || escribiendo()) { repintadoPendiente = true; return; }
      repintadoPendiente = false;
      pintar();
    }

    function textoSincro() {
      const i = Sincro.info;
      if (Cuentas.enCuenta && !Cuentas.enElPC) return 'Tu cuenta está solo en este dispositivo, cifrada. Para tenerla en otro, expórtala (arriba, en «Cuenta») e impórtala allí.';
      if (i.sinSesion) return 'El PC ya no reconoce la sesión de esta cuenta. Cierra sesión y vuelve a entrar con el PC encendido.';
      if (Cuentas.enCuenta && !Sincro.info.activa && Servidor.disponible) return 'La sesión del PC está cerrada en este dispositivo. Cierra sesión y vuelve a entrar con el PC encendido para sincronizar.';
      if (Servidor.web) return 'Versión web: tus datos se guardan solo en este dispositivo y no se comparten con otros. Descarga una copia de vez en cuando (abajo) por si borras los datos del navegador.';
      if (!Servidor.disponible) return 'Desactivada: has abierto el archivo directamente. Arranca <code>servidor.py</code> para compartir los datos entre el PC y el móvil.';
      if (i.sinClave) return 'Este dispositivo no tiene la clave de acceso o no es la correcta. Escribe aquí la que muestra la ventana del servidor en el PC.';
      if (i.conectada) return 'Activa. Los cambios se guardan en el PC y aparecen en tus otros dispositivos en unos segundos.';
      return 'Sin conexión con el PC. Los cambios se guardan en este dispositivo y se enviarán cuando vuelva la conexión.';
    }

    // Franja visible solo cuando hay servidor pero no se llega a él.
    function avisoConexion() {
      const i = Sincro.info;
      if (!i.activa || !i.intentado || i.conectada) return '';
      return i.sinClave
        ? '<p class="aviso-conexion" role="status">Este dispositivo aún no tiene la clave de acceso. <button class="enlace-nombre" id="btn-poner-clave" data-accion="ajustes">Escribir la clave</button></p>'
        : '<p class="aviso-conexion" role="status">Sin conexión con el PC. Lo que apuntes se guarda aquí y se enviará al volver.</p>';
    }

    function animarAnillos() {
      const C = UI.CIRCUNFERENCIA;
      document.querySelectorAll('[data-anillo]').forEach((circulo) => {
        const clave = circulo.dataset.anillo;
        const nueva = Number(circulo.dataset.fraccion);
        circulo.style.transition = 'none';
        circulo.style.strokeDashoffset = C * (1 - (anillos[clave] ?? 0));
        circulo.getBoundingClientRect();
        circulo.style.transition = '';
        circulo.style.strokeDashoffset = C * (1 - nueva);
        anillos[clave] = nueva;
      });
    }

    function tostada(mensaje, conDeshacer = false) {
      const el = $('#tostada');
      el.innerHTML = `<span>${Util.escapar(mensaje)}</span>${conDeshacer ? '<button type="button" data-accion="deshacer">Deshacer</button>' : ''}`;
      el.classList.add('visible');
      clearTimeout(temporizadorTostada);
      temporizadorTostada = setTimeout(() => el.classList.remove('visible'), conDeshacer ? 6000 : 3500);
    }

    // ----- Acciones sobre los datos -----
    const buscar = (coleccion, id) => (Array.isArray(estado[coleccion]) ? estado[coleccion].find((x) => x.id === id) : null);

    // "obtenerLista" devuelve la lista de la que se borra. Es una función y no la lista misma porque,
    // si llegan datos de otro dispositivo antes de deshacer, la lista ya es otro objeto.
    function borrarDe(obtenerLista, id, mensaje, focoDespues) {
      const lista = obtenerLista();
      const indice = Array.isArray(lista) ? lista.findIndex((x) => x.id === id) : -1;
      if (indice < 0) return;
      borrado = { obtenerLista, indice, elemento: lista[indice] };
      lista.splice(indice, 1);
      guardar();
      pintar({ foco: focoDespues });
      tostada(mensaje, true);
    }

    function deshacer() {
      if (!borrado) return;
      const lista = borrado.obtenerLista();
      if (!Array.isArray(lista)) { borrado = null; return tostada('Ya no se puede recuperar.'); }
      lista.splice(Math.min(borrado.indice, lista.length), 0, borrado.elemento);
      borrado = null;
      guardar();
      pintar();
      tostada('Recuperado.');
    }

    // Un formulario encuentra lo que edita en su colección o, si es algo anidado (un gasto de un viaje),
    // con su propia función "buscar".
    const buscarParaFormulario = (def, id) => (def.buscar ? def.buscar(id, contexto()) : def.coleccion ? buscar(def.coleccion, id) : null);

    // ----- Diálogos -----
    function abrirFormulario(tipo, { existente = null, conSelector = false, textoPrevio = '', previo = {} } = {}) {
      const def = Formularios[tipo];
      if (!def) return;
      const ctx = contexto({ previo });
      const d = existente || (textoPrevio ? { titulo: textoPrevio } : {});
      const tituloDef = typeof def.titulo === 'function' ? Util.escapar(def.titulo(d, ctx)) : def.titulo;
      const titulo = conSelector && !existente ? 'Añadir rápido' : tituloDef || `${existente ? 'Editar' : 'Añadir'} ${def.nombre}`;
      const selector = conSelector && !existente ? `
        <fieldset class="selector-tipo">
          <legend class="oculto-visual">Qué quieres añadir</legend>
          ${Object.entries(RAPIDOS).map(([t, nombre]) => `<label><input type="radio" name="tipo-rapido" value="${t}" ${t === tipo ? 'checked' : ''}><span>${nombre}</span></label>`).join('')}
        </fieldset>` : '';
      dialogo.innerHTML = `
        <form data-form="${tipo}" data-id="${existente ? existente.id : ''}" novalidate>
          <h2 id="dialogo-titulo">${titulo}</h2>
          ${selector}
          ${def.campos(d, ctx)}
          <div class="dialogo-pie">
            ${def.soloLectura
    ? `<button type="button" class="boton" data-accion="cerrar-dialogo">Cerrar</button>${def.acciones ? def.acciones(d, ctx) : ''}`
    : '<button type="button" class="boton" data-accion="cerrar-dialogo">Cancelar</button><button type="submit" class="boton boton-primario">Guardar</button>'}
          </div>
          ${def.extra ? def.extra(ctx) : ''}
        </form>`;
      if (!dialogo.open) dialogo.showModal();
      dialogo.querySelector('input:not([type="radio"]), select, textarea')?.focus();
      def.alAbrir?.(d, ctx, dialogo);   // lo que se rellena después (p. ej. la vista previa de una foto de Documentos)
    }

    function cerrarDialogo() {
      if (dialogo.open) dialogo.close();
    }

    function enviarFormulario(form) {
      const def = Formularios[form.dataset.form];
      // Los espacios sobrantes no cuentan como texto: así "required" detecta los campos en blanco.
      form.querySelectorAll('input:not([type]), input[type="text"], textarea').forEach((c) => { c.value = c.value.trim(); });
      if (!form.reportValidity()) return;
      const d = Object.fromEntries(new FormData(form));
      const existente = form.dataset.id ? buscarParaFormulario(def, form.dataset.id) : null;
      const mensaje = def.guardar(d, existente, contexto());
      if (mensaje === false) return;
      guardar();
      cerrarDialogo();
      pintar({ foco: abridorId });
      tostada(mensaje);
    }

    // ----- Ajustes, copia de seguridad y datos de ejemplo -----
    Formularios.ajustes = {
      titulo: 'Ajustes',
      campos() {
        const zonas = Util.zonasDisponibles();
        const actual = estado.ajustes.zona;
        const lista = zonas.includes(actual) ? zonas : [actual, ...zonas];
        return `
          ${UI.campo('c-nombre', 'Tu nombre', `<input id="c-nombre" name="nombre" maxlength="40" autocomplete="given-name" value="${Util.escapar(estado.ajustes.nombre)}">`)}
          ${UI.campo('c-zona', 'Zona horaria', `<select id="c-zona" name="zona">${lista.map((z) => `<option ${z === actual ? 'selected' : ''}>${Util.escapar(z)}</option>`).join('')}</select>`)}`;
      },
      extra() {
        return `
          ${zonaCuenta()}
          <div class="zona-extra" id="zona-datos">
            <h3 class="titulo-seccion">Tus datos</h3>
            <p class="ayuda">Descarga todo lo de ${Util.escapar(TITULOS[INICIO])} en un archivo (.json), o carga un archivo descargado antes, aquí o en otro dispositivo. Al cargarlo, sustituye lo que hay ahora en la app.</p>
            <div class="fila-botones">
              <button type="button" class="boton" data-accion="exportar" id="btn-descargar-datos">Descargar datos</button>
              <button type="button" class="boton" data-accion="importar" id="btn-cargar-datos">Cargar datos</button>
              <input type="file" id="archivo-importar" accept="application/json,.json" hidden>
            </div>
          </div>
          <div class="zona-extra">
            <h3 class="titulo-seccion">Sincronización</h3>
            <p class="ayuda" id="estado-sincro">${textoSincro()}</p>
            ${Sincro.info.sinClave ? `
              <div class="campo campo-clave">
                <label for="c-clave">Clave de acceso</label>
                <input id="c-clave" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="La que muestra la ventana del PC">
              </div>
              <button type="button" class="boton" data-accion="guardar-clave">Usar esta clave</button>` : ''}
          </div>
          ${gancho('ajustesExtra', h) || ''}
          <div class="zona-extra">
            <h3 class="titulo-seccion">${Util.conEjemplo() ? 'Datos de ejemplo' : 'Empezar de cero'}</h3>
            <p class="ayuda">${Util.conEjemplo() ? 'Borra todo lo que has apuntado y vuelve a cargar los datos de ejemplo.' : `Borra todo lo que has apuntado ${Cuentas.enCuenta ? 'en esta cuenta' : 'en este dispositivo'}.`} Tus ajustes se conservan.</p>
            <button type="button" class="boton boton-peligro" data-accion="restablecer">${Util.conEjemplo() ? 'Restablecer datos de ejemplo' : 'Borrar todos mis datos'}</button>
          </div>`;
      },
      guardar(d) {
        estado.ajustes.nombre = (d.nombre || '').slice(0, 40);
        if (Util.zonaValida(d.zona)) estado.ajustes.zona = d.zona;
        return 'Ajustes guardados.';
      },
    };

    function descargar(datos, nombre) {
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
      enlace.download = nombre;
      document.body.append(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
    }

    // La copia lleva también los archivos adjuntos de Documentos (que no están en el estado, ver archivos.js).
    const conArchivos = () => typeof Archivos !== 'undefined' && Array.isArray(estado.documentos);

    async function exportar() {
      const archivos = conArchivos() ? await Archivos.paraCopia(estado.documentos).catch(() => ({})) : {};
      const n = Object.keys(archivos).length;
      descargar(n ? { ...estado, archivos } : estado, `${config.nombreCopia}-${contexto().hoy}.json`);
      tostada(n ? `Datos descargados, con ${Util.plural(n, 'archivo', 'archivos')}.` : 'Datos descargados.');
    }

    // ----- Cuenta -----
    function zonaCuenta() {
      if (!Cuentas.enCuenta) {
        return `
          <div class="zona-extra">
            <h3 class="titulo-seccion">Cuenta</h3>
            <p class="ayuda" id="estado-cuenta">Estás usando la app sin cuenta: tus datos están en este dispositivo, sin contraseña.${Cuentas.disponibles() ? ' Con una cuenta (usuario y contraseña) van cifrados y puedes tener varias.' : ''}</p>
            ${Cuentas.disponibles() ? '<button type="button" class="boton" data-accion="cuenta-acceso" id="btn-cuenta-acceso">Crear cuenta o iniciar sesión</button>' : ''}
          </div>`;
      }
      const u = Util.escapar(Cuentas.usuario);
      return `
        <div class="zona-extra">
          <h3 class="titulo-seccion">Cuenta</h3>
          <p class="ayuda" id="estado-cuenta">Has iniciado sesión como <b>${u}</b>. Tus datos se guardan cifrados con tu contraseña${Cuentas.enElPC ? ' y se sincronizan con el PC' : ', solo en este dispositivo'}.</p>
          <div class="fila-botones">
            <button type="button" class="boton" data-accion="cuenta-salir" id="btn-cuenta-salir">Cerrar sesión</button>
            <button type="button" class="boton" data-accion="cuenta-exportar" id="btn-cuenta-exportar">Exportar cuenta</button>
          </div>
          <p class="ayuda">«Exportar cuenta» descarga las dos apps de esta cuenta en un archivo cifrado. En otro dispositivo, elige «Importar» al iniciar sesión y escribe tu contraseña.</p>
          <button type="button" class="boton boton-peligro" data-accion="cuenta-quitar" id="btn-cuenta-quitar">Quitar la cuenta de este dispositivo</button>
        </div>`;
    }

    function exportarCuenta() {
      const datos = Cuentas.exportar();
      if (!datos) return;
      descargar(datos, `cuenta-${Cuentas.usuario}-${contexto().hoy}.json`);
      tostada('Cuenta exportada (cifrada).');
    }

    // Cambiar de cuenta es volver a empezar: se recarga la página y la pantalla de acceso decide.
    async function cambiarDeCuenta(accion) {
      if (accion === 'quitar') {
        const aviso = Cuentas.enElPC
          ? 'Se borrarán de este dispositivo los datos de esta cuenta. En el PC se quedan. ¿Continuar?'
          : 'Se borrarán de este dispositivo los datos de esta cuenta y no están en ningún otro sitio salvo que la hayas exportado. ¿Continuar?';
        if (!confirm(aviso)) return;
        await Sincro.ahora();   // que lo último llegue al PC antes de irse
        await Cuentas.quitarDeEsteDispositivo();
      } else if (accion === 'salir') {
        await Sincro.ahora();
        await Cuentas.salir();
      } else {
        Cuentas.irAlAcceso();
      }
      location.reload();
    }

    async function importar(archivo) {
      let nuevo = null;
      let leido = null;
      try {
        leido = JSON.parse(await archivo.text());
        if (leido && typeof leido.ajustes === 'object' && config.esCopia(leido)) nuevo = Datos.normalizar(leido);
      } catch { /* se avisa abajo */ }
      if (!nuevo) {
        // Los dos errores típicos: una cuenta exportada (va cifrada) o el archivo de la otra app.
        if (leido?.formato === 'mhapps-cuenta') return tostada('Ese archivo es una cuenta exportada: cárgala desde «Importar», al iniciar sesión.');
        if (leido && typeof leido.ajustes === 'object') return tostada(`Ese archivo es de la otra app: cárgalo allí, no en ${TITULOS[INICIO]}.`);
        return tostada(`Ese archivo no son datos de ${TITULOS[INICIO]}.`);
      }
      if (!confirm('Se sustituirán todos los datos actuales por los del archivo. ¿Continuar?')) return;
      if (typeof Archivos !== 'undefined' && Array.isArray(nuevo.documentos)) {
        // Primero los archivos que trae la copia; después se quitan los que ya no tiene ningún documento.
        await Archivos.desdeCopia(leido.archivos).catch(() => 0);
        await Archivos.limpiar(nuevo.documentos).catch(() => 0);
      }
      estado = nuevo;
      delete estado.ajustes.porEmpezar;   // restaurar desde la bienvenida también cuenta como empezar
      borrado = null;
      guardar();
      cerrarDialogo();
      pintar({ cambioDeRuta: true });
      tostada('Datos cargados.');
    }

    function restablecer() {
      if (!confirm(Util.conEjemplo() ? 'Se borrarán tus datos y se cargarán los de ejemplo. ¿Continuar?' : 'Se borrará todo lo que has apuntado en este dispositivo. ¿Continuar?')) return;
      const ajustes = estado.ajustes;
      estado = Datos.restablecer();
      estado.ajustes = ajustes;
      borrado = null;
      Object.assign(ui, config.uiAlRestablecer || {});
      guardar();
      cerrarDialogo();
      pintar({ cambioDeRuta: true });
      tostada('Datos de ejemplo restablecidos.');
    }

    // Lo que la app recibe en cada gancho. «estado» es una función porque el estado se sustituye
    // entero cuando llegan datos de otro dispositivo o se restaura una copia.
    const h = {
      estado: () => estado, ui, dialogo, contexto, guardar, pintar, repintarSinMolestar, tostada,
      borrarDe, buscar, buscarParaFormulario, cerrarDialogo, abrirFormulario,
    };

    // ----- Eventos de la interfaz -----
    document.addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-accion]');
      if (!el || el.tagName === 'INPUT') return;
      const d = el.dataset;
      if (!dialogo.contains(el) && el.id) abridorId = el.id;
      if (gancho('alClic', d.accion, d, el, h)) return;
      switch (d.accion) {
        case 'anadir': abrirFormulario(d.tipo, { conSelector: d.rapido === '1', previo: { ...d } }); break;
        case 'editar': abrirFormulario(d.form, { existente: buscarParaFormulario(Formularios[d.form], d.id) }); break;
        case 'ver': abrirFormulario(d.form, { existente: buscarParaFormulario(Formularios[d.form], d.id) }); break;
        case 'borrar': borrarDe(() => estado[d.col], d.id, d.msg, d.foco); break;
        case 'deshacer': deshacer(); break;
        case 'ajustes': abrirFormulario('ajustes'); break;
        case 'cerrar-dialogo': cerrarDialogo(); break;
        case 'restablecer': restablecer(); break;
        case 'empezar': empezar(); break;
        case 'exportar': exportar(); break;
        case 'cuenta-acceso': cambiarDeCuenta('acceso'); break;
        case 'cuenta-salir': cambiarDeCuenta('salir'); break;
        case 'cuenta-quitar': cambiarDeCuenta('quitar'); break;
        case 'cuenta-exportar': exportarCuenta(); break;
        case 'importar': $('#archivo-importar').click(); break;
        case 'guardar-clave': {
          const clave = $('#c-clave').value.trim();
          if (!clave) { $('#c-clave').focus(); break; }
          Servidor.ponerClave(clave);
          cerrarDialogo();
          tostada('Clave guardada. Conectando con el PC…');
          Sincro.ahora();
          gancho('alConectar', h);
          break;
        }
      }
    });

    document.addEventListener('change', (ev) => {
      const el = ev.target;
      if (el.name === 'tipo-rapido') {
        const textoPrevio = dialogo.querySelector('[name="titulo"]')?.value || '';
        abrirFormulario(el.value, { conSelector: true, textoPrevio });
        dialogo.querySelector('input[name="tipo-rapido"]:checked')?.focus();
        return;
      }
      if (el.id === 'archivo-importar') {
        if (el.files[0]) importar(el.files[0]);
        el.value = '';
        return;
      }
      const d = el.dataset;
      if (gancho('alCambiar', el, d, h)) return;
      if (d.accion === 'alternar') {
        const elemento = buscar(d.col, d.id);
        if (!elemento) return;
        elemento[d.campo] = el.checked;
        if (d.col === 'tareas') elemento.completadaEl = el.checked ? contexto().hoy : null;
        guardar();
        // Deja ver la marca un instante antes de que la fila cambie de sitio.
        el.closest('.fila')?.classList.toggle('hecha', el.checked);
        setTimeout(pintar, 180);
      }
    });

    // Al escribir en un buscador solo se repinta su lista, para no perder el cursor.
    document.addEventListener('input', (ev) => { gancho('alEscribir', ev.target, h); });

    document.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const form = ev.target;
      if (form.dataset.form) enviarFormulario(form);
      else gancho('alEnviar', form, h);
    });

    // "toggle" no burbujea: se escucha en captura para recordar si una lista desplegable está abierta.
    document.addEventListener('toggle', (ev) => { gancho('alPlegar', ev.target, h); }, true);

    Gestos.hoja(dialogo);
    // Clic en el fondo del diálogo: cerrar.
    dialogo.addEventListener('click', (ev) => { if (ev.target === dialogo) cerrarDialogo(); });
    dialogo.addEventListener('close', () => {
      dialogo.innerHTML = '';
      if (repintadoPendiente) repintarSinMolestar();
      aplicarVersionNueva();
      if (abridorId) document.getElementById(abridorId)?.focus({ preventScroll: true });
    });

    window.addEventListener('hashchange', () => {
      const anterior = UI.indiceNav(ruta);
      ruta = leerRuta();
      // La pantalla nueva entra desde el lado en que está su apartado en la barra.
      main.style.setProperty('--lado', Math.sign(UI.indiceNav(ruta) - anterior));
      pintar({ cambioDeRuta: true });
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    });

    // Cambios hechos en otra pestaña.
    window.addEventListener('storage', async (ev) => {
      if (!(await Cuentas.cambioEnOtraPestana(ev))) return;
      estado = Datos.cargar();
      repintarSinMolestar();
    });

    // Al dejar de escribir se aplica lo que llegó mientras tanto.
    document.addEventListener('focusout', () => setTimeout(() => { if (repintadoPendiente) repintarSinMolestar(); }, 0));

    // Mantiene al día el saludo, la fecha y los vencimientos, sin interrumpir a quien está escribiendo.
    setInterval(repintarSinMolestar, 60000);

    pintar();

    Sincro.iniciar({
      obtener: () => estado,
      // Llegan datos del PC (de otro dispositivo, o fusionados con lo de este).
      adoptar(nuevo) {
        // Lo que llega del PC pasa por la misma revisión que lo que se carga de este navegador o de una copia.
        estado = Datos.normalizar(nuevo) || estado;
        Datos.guardar(estado);
        borrado = null;
        repintarSinMolestar();
        gancho('alAdoptar', h);
      },
      // Cambia el estado de la conexión.
      alCambiar() {
        const linea = $('#estado-sincro');
        if (linea) linea.innerHTML = textoSincro();
        repintarSinMolestar();
        if (Sincro.info.conectada) gancho('alConectar', h);
      },
    });

    // Deja la app guardada en el dispositivo para abrirla sin el PC (necesita https o localhost).
    let versionNueva = false;
    function aplicarVersionNueva() {
      if (versionNueva && !dialogo.open && !escribiendo()) location.reload();
    }
    if (navigator.serviceWorker && window.isSecureContext && location.protocol !== 'file:') {   // con el PC o en la versión web
      navigator.serviceWorker.register('sw.js').catch(() => { /* sin instalación: la app sigue funcionando con conexión */ });
      // El PC tiene una versión más nueva de la app: se recarga en cuanto no moleste.
      navigator.serviceWorker.addEventListener('message', (ev) => {
        if (ev.data?.tipo !== 'app-actualizada') return;
        versionNueva = true;
        aplicarVersionNueva();
      });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) aplicarVersionNueva(); });
    }

    // Qué archivos adjuntos de Documentos hay en este dispositivo (IndexedDB es asíncrono: se repinta al saberlo).
    // De paso se borran los de documentos que ya no existen: borrados aquí antes de recargar, o en otro dispositivo.
    if (conArchivos()) {
      Archivos.iniciar()
        .then(() => Archivos.limpiar(estado.documentos))
        .catch(() => {})
        .then(() => { if (estado.documentos.some((d) => d.archivo)) repintarSinMolestar(); });   // sin archivos no cambia nada
    }

    gancho('alArrancar', h);
    return h;
  }

  return { arrancar };
})();
