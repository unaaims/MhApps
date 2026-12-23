// Piezas de interfaz compartidas por todos los módulos. Funciones puras que devuelven HTML.
// Todo texto que venga del usuario pasa por Util.escapar.

// Registros que rellenan los archivos de js/modulos/:
//   Modulos[ruta] = { pintar(ctx) }
//   Formularios[tipo] = { nombre | titulo, coleccion?, campos(d, ctx), guardar(d, existente, ctx) -> mensaje }
const Modulos = {};
const Formularios = {};

const UI = (() => {
  const e = Util.escapar;

  const TRAZOS = {
    inicio: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    finanzas: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><path d="M16 15h2"/>',
    salud: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    documentos: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h6"/>',
    ajustes: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    luna: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    borrar: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
    calendario: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    correo: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
    tareas: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    pago: '<path d="M17 6a7 7 0 1 0 0 12M5 10h9M5 14h9"/>',
    cita: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    documento: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
    nota: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5"/>',
    opciones: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
    receta: '<circle cx="9.5" cy="13" r="6.5"/><path d="M14.6 8.4L21 3"/><circle cx="9.5" cy="13" r="2.2"/>',
    dieta: '<path d="M3 12h18a9 9 0 0 1-5 7.5V21H8v-1.5A9 9 0 0 1 3 12z"/><path d="M12 12c0-4 2-7 6-8 .5 3.5-1 6.5-4 8M9 12c0-2.5-1-4.5-3.5-5.5"/>',
    subir: '<path d="M6 15l6-6 6 6"/>',
    bajar: '<path d="M6 9l6 6 6-6"/>',
    anterior: '<path d="M15 6l-6 6 6 6"/>',
    siguiente: '<path d="M9 6l6 6-6 6"/>',
    buscar: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    meta: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
    repetir: '<path d="M4 11a8 8 0 0 1 14-4l2 2M20 13a8 8 0 0 1-14 4l-2-2"/><path d="M20 4v5h-5M4 20v-5h5"/>',
    entreno: '<path d="M4 9v6M8 6v12M16 6v12M20 9v6M8 12h8"/>',
    comida: '<path d="M6 3v8M4 3v4a2 2 0 0 0 4 0V3M6 11v10M18 21V3c-2 2-3 5-3 9h3"/>',
    adjuntar: '<path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/>',
    externo: '<path d="M14 5h5v5M19 5l-8 8"/><path d="M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4"/>',
    viaje: '<path d="M21 3L3 10.5l7 2.5 2.5 7z"/><path d="M10 13l4-4"/>',
    peso: '<path d="M5 6h14l1 14H4z"/><path d="M12 10v3"/><path d="M9 6a3 3 0 0 1 6 0"/>',
  };
  const icono = (nombre) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[nombre] || TRAZOS.documento}</svg>`;

  // La navegación la pone cada app al arrancar (ver comun/js/nucleo.js): [{ ruta, nombre, icono?, hijas? }].
  // «hijas»: pantallas que no salen en la navegación y cuelgan de esta sección.
  let NAV = [];
  const ponerNavegacion = (lista) => { NAV = lista || []; };
  const indiceNav = (ruta) => NAV.findIndex((n) => n.ruta === ruta || (n.hijas || []).includes(ruta));

  // Los enlaces se crean una sola vez y luego solo cambia cuál está activo: así el fondo del activo (que el CSS
  // coloca con --i y --n) se desliza de uno a otro.
  function navegacion(contenedor, rutaActual) {
    const activo = indiceNav(rutaActual);
    if (contenedor.children.length !== NAV.length) {
      contenedor.innerHTML = NAV.map((n) => `<a class="nav-enlace" href="#/${n.ruta}">${icono(n.icono || n.ruta)}<span>${n.nombre}</span></a>`).join('');
      contenedor.style.setProperty('--n', NAV.length);
    }
    contenedor.style.setProperty('--i', Math.max(0, activo));
    [...contenedor.children].forEach((a, i) => {
      if (i === activo) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  // "accion" es el HTML del botón principal de la pantalla (opcional).
  function cabecera({ titulo, subtitulo, extra = '', accion = '' }) {
    return `
      <header class="cabecera">
        <div class="cabecera-texto">
          <h1>${titulo}</h1>
          <p class="cabecera-fecha">${subtitulo}</p>
          ${extra}
        </div>
        <div class="cabecera-acciones">
          ${accion}
          <button class="boton-icono" id="btn-ajustes" data-accion="ajustes" aria-label="Ajustes">${icono('ajustes')}</button>
        </div>
      </header>`;
  }

  const botonPrincipal = (tipo, texto, { rapido = false } = {}) =>
    `<button class="boton boton-primario boton-anadir" id="btn-anadir" data-accion="anadir" data-tipo="${tipo}" ${rapido ? 'data-rapido="1"' : ''} aria-label="${texto}">${icono('mas')}<span>${texto}</span></button>`;

  const CIRCUNFERENCIA = 2 * Math.PI * 24;

  // El trazo se pinta vacío; app.js lo anima hasta data-fraccion.
  function anillo(clave, fraccion, centro) {
    return `
      <div class="anillo" aria-hidden="true">
        <svg viewBox="0 0 58 58">
          <circle class="anillo-pista" cx="29" cy="29" r="24" fill="none" stroke-width="6"/>
          <circle class="anillo-valor" data-anillo="${clave}" data-fraccion="${Util.limitar(fraccion)}" cx="29" cy="29" r="24" fill="none" stroke-width="6"
            stroke-dasharray="${CIRCUNFERENCIA}" stroke-dashoffset="${CIRCUNFERENCIA}"/>
        </svg>
        <span class="anillo-centro"><span>${centro}</span></span>
      </div>`;
  }

  // Tarjeta de dato con anillo. "color" es el nombre de un token CSS.
  function dato(clave, color, fraccion, centro, etiqueta, nota) {
    return `
      <article class="dato" style="--c: var(${color})">
        ${anillo(clave, fraccion, centro)}
        <div class="dato-texto">
          <p class="dato-etiqueta"><span class="oculto-visual">${centro.replace(/<[^>]+>/g, '')} </span>${etiqueta}</p>
          <p class="dato-nota">${nota}</p>
        </div>
      </article>`;
  }

  const barra = (fraccion, exceso = false) =>
    `<div class="barra ${exceso ? 'exceso' : ''}"><span style="width:${(Util.limitar(fraccion) * 100).toFixed(1)}%"></span></div>`;

  function tarjeta({ id, titulo, accion = '', cuerpo, clase = '' }) {
    return `
      <section class="tarjeta ${clase}" aria-labelledby="h-${id}">
        <div class="tarjeta-cabecera"><h2 id="h-${id}">${titulo}</h2>${accion}</div>
        ${cuerpo}
      </section>`;
  }

  const botonAnadir = (tipo, texto) =>
    `<button class="boton-texto" id="btn-anadir-${tipo}" data-accion="anadir" data-tipo="${tipo}">${icono('mas')}${texto}</button>`;

  const botonEditar = (form, id, nombre) =>
    `<button class="boton-mini editar" id="ed-${e(form)}-${e(id)}" data-accion="editar" data-form="${e(form)}" data-id="${e(id)}" aria-label="Editar: ${e(nombre)}">${icono('editar')}</button>`;

  // "foco" es el id del control que recibe el foco tras borrar.
  const botonBorrar = (coleccion, id, nombre, mensaje, foco) =>
    `<button class="boton-mini borrar" id="del-${e(coleccion)}-${e(id)}" data-accion="borrar" data-col="${e(coleccion)}" data-id="${e(id)}" data-msg="${e(mensaje)}" data-foco="${e(foco)}" aria-label="Borrar: ${e(nombre)}">${icono('borrar')}</button>`;

  const etiqueta = (texto, area) => `<span class="etiqueta area-${e(area)}">${e(texto)}</span>`;
  const iconoFila = (nombre, area) => `<span class="fila-icono area-${e(area)}">${icono(nombre)}</span>`;

  // Zona que se recorre con el dedo, el ratón o las flechas (ver comun/js/gestos.js). «n» es cuántas marcas lleva dentro.
  const explorar = ({ id, lectura, etiqueta: nombre, n, clase = '', cuerpo }) =>
    `<div class="explorar ${clase}" id="${id}" data-explorar="${lectura}" role="slider" tabindex="0" aria-label="${nombre}" aria-valuemin="1" aria-valuemax="${Math.max(1, n)}" aria-valuenow="1" aria-valuetext="Usa las flechas para recorrerlo">${cuerpo}</div>`;
  const marca = ({ x, g, t = '', n = '', i = '' }) =>
    `data-x="${Number(x).toFixed(4)}" data-g="${e(g)}" data-t="${e(t)}" data-n="${e(n)}" data-i="${e(i)}"`;

  const vacio = (texto) => `<p class="vacio">${texto}</p>`;

  // ----- Formularios -----
  const opciones = (mapa, elegido) =>
    Object.entries(mapa).map(([valor, nombre]) => `<option value="${e(valor)}" ${valor === elegido ? 'selected' : ''}>${e(typeof nombre === 'string' ? nombre : nombre.nombre)}</option>`).join('');

  const campo = (id, texto, control, ayuda = '') =>
    `<div class="campo"><label for="${id}">${texto}</label>${control}${ayuda ? `<p class="ayuda">${ayuda}</p>` : ''}</div>`;

  const texto = (nombre, etiquetaCampo, valor, { marcador = '', max = 120, requerido = true } = {}) =>
    campo(`c-${nombre}`, etiquetaCampo, `<input id="c-${nombre}" name="${nombre}" ${requerido ? 'required' : ''} maxlength="${max}" autocomplete="off" placeholder="${e(marcador)}" value="${e(valor ?? '')}">`);

  const fecha = (nombre, etiquetaCampo, valor, { requerido = true, ayuda = '' } = {}) =>
    campo(`c-${nombre}`, etiquetaCampo, `<input id="c-${nombre}" name="${nombre}" type="date" ${requerido ? 'required' : ''} value="${e(valor ?? '')}">`, ayuda);

  const cantidad = (nombre, etiquetaCampo, valor, { min = 0, paso = 1, max = '', requerido = true } = {}) =>
    campo(`c-${nombre}`, etiquetaCampo, `<input id="c-${nombre}" name="${nombre}" type="number" inputmode="decimal" min="${min}" ${max !== '' ? `max="${max}"` : ''} step="${paso}" ${requerido ? 'required' : ''} value="${e(valor ?? '')}">`);

  const selector = (nombre, etiquetaCampo, mapa, elegido) =>
    campo(`c-${nombre}`, etiquetaCampo, `<select id="c-${nombre}" name="${nombre}">${opciones(mapa, elegido)}</select>`);

  const dosColumnas = (...campos) => `<div class="campos-2">${campos.join('')}</div>`;

  return {
    e, icono, ponerNavegacion, navegacion, indiceNav, explorar, marca, cabecera, botonPrincipal, CIRCUNFERENCIA, anillo, dato, barra, tarjeta,
    botonAnadir, botonEditar, botonBorrar, etiqueta, iconoFila, vacio,
    opciones, campo, texto, fecha, cantidad, selector, dosColumnas,
  };
})();
