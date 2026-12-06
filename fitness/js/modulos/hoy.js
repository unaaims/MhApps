// Hoy (pantalla de entrada de MhFitness): el entreno que toca, el menú del día y cómo vas de calorías,
// con acceso directo a cada sección. Es lo que antes salía mezclado en el Inicio de la app única.
Modulos.hoy = (() => {
  const { e, icono } = UI;

  // El entreno de hoy: empezar la rutina que toca, registrar uno suelto, o nada si es día de descanso.
  function entreno(s) {
    if (!s.toca) {
      return `
        <li class="fila">
          ${UI.iconoFila('entreno', 'salud')}
          <div class="fila-cuerpo">
            <p class="fila-titulo">Hoy es día de descanso</p>
            <p class="fila-meta"><span>Plan de la semana: ${e(s.hechos)} de ${e(s.objetivo)}</span></p>
          </div>
          <div class="fila-acciones"><button class="boton-texto" id="hoy-registrar-entreno" data-accion="anadir" data-tipo="entreno">Registrar</button></div>
        </li>`;
    }
    return `
      <li class="fila ${s.hechoHoy ? 'hecha' : ''}">
        ${UI.iconoFila('entreno', 'salud')}
        <div class="fila-cuerpo">
          <p class="fila-titulo">${s.hechoHoy ? 'Entreno de hoy hecho' : `Hoy toca ${e(s.toca.toLowerCase())}`}</p>
          <p class="fila-meta"><span>Plan de la semana: ${e(s.hechos)} de ${e(s.objetivo)}</span></p>
        </div>
        <div class="fila-acciones">${s.hechoHoy ? '' : s.rutinaId
    ? `<button class="boton-texto" id="hoy-empezar-rutina" data-accion="ent-empezar-rutina" data-id="${e(s.rutinaId)}">Empezar</button>`
    : '<button class="boton-texto" id="hoy-registrar-entreno" data-accion="anadir" data-tipo="entreno">Registrar</button>'}</div>
      </li>`;
  }

  // Cada sección con el dato que más importa hoy (mismo estilo que «Tus secciones» de MhVida).
  function secciones(s, ctx) {
    const { estado, hoy } = ctx;
    const fila = ({ ruta, nombre, area, ic, dato, sub = '', fraccion = null }) => `
      <li class="fila fila-seccion">
        <a class="seccion area-${area}" id="sec-${ruta}" href="#/${ruta}">
          ${UI.iconoFila(ic, area)}
          <span class="seccion-texto">
            <span class="seccion-nombre">${nombre}</span>
            <span class="seccion-dato">${dato}</span>
            ${sub ? `<span class="seccion-sub">${sub}</span>` : ''}
            ${fraccion === null ? '' : UI.barra(fraccion)}
          </span>
          <span class="seccion-flecha" aria-hidden="true">${icono('siguiente')}</span>
        </a>
      </li>`;
    const menu = Modulos.dietas ? Modulos.dietas.resumenHoy(hoy, estado) : null;   // sin Dietas en la versión web
    const nRecetas = (estado.recetas || []).length;
    const filas = [
      fila({
        ruta: 'gimnasio', nombre: 'Gimnasio', area: 'salud', ic: 'entreno',
        dato: `<b>${e(s.hechos)} de ${e(s.objetivo)}</b> entrenos esta semana`,
        sub: 'Rutinas, plan de la semana, constancia y progreso',
        fraccion: s.objetivo ? s.hechos / s.objetivo : 0,
      }),
      fila({
        ruta: 'comida', nombre: 'Comida', area: 'hogar', ic: 'comida',
        dato: `<b>${Util.numero(s.kcal)} de ${Util.numero(s.kcalDia)}</b> kcal hoy`,
        sub: 'Comidas del día, macros y peso',
        fraccion: s.kcalDia ? s.kcal / s.kcalDia : 0,
      }),
      menu && fila({
        ruta: 'dietas', nombre: 'Dietas', area: 'salud', ic: 'comida',
        dato: `Hoy: <b>${e(menu.nombre.toLowerCase())}${menu.variante ? ` ${e(menu.variante)}` : ''}</b>`,
        sub: `${Util.numero(menu.kcal)} kcal en el menú de hoy`,
      }),
      fila({
        ruta: 'recetas', nombre: 'Recetas', area: 'personal', ic: 'nota',
        dato: `<b>${Util.plural(nRecetas, 'receta', 'recetas')}</b> guardadas`,
        sub: 'Con sus macros y el enlace al vídeo',
      }),
    ];
    return UI.tarjeta({ id: 'secciones', titulo: 'Tus secciones', clase: 'ancho', cuerpo: `<ul class="lista">${filas.filter(Boolean).join('')}</ul>` });
  }

  function pintar(ctx) {
    const s = Modulos.salud.resumenInicio(ctx);
    const nombre = ctx.estado.ajustes.nombre;
    const saludo = Util.saludo(ctx.hora);
    const frase = !s.toca ? 'Hoy toca descansar.' : s.hechoHoy ? 'El entreno de hoy ya está hecho.' : `Hoy toca ${e(s.toca.toLowerCase())}.`;
    return `
      ${UI.cabecera({
    titulo: nombre ? `${saludo}, ${e(nombre)}` : saludo,
    subtitulo: Util.fechaLarga(ctx.hoy),
    extra: nombre ? '' : '<p><button class="enlace-nombre" id="btn-nombre" data-accion="ajustes">Añade tu nombre</button></p>',
    accion: UI.botonPrincipal('entreno', 'Añadir', { rapido: true }),
  })}
      <div class="rejilla">
        <section class="tarjeta hoy ancho" aria-labelledby="h-hoy">
          <div class="tarjeta-cabecera"><h2 id="h-hoy">Hoy</h2></div>
          <p class="hoy-lead">${frase} Llevas ${Util.numero(s.kcal)} de ${Util.numero(s.kcalDia)} kcal.</p>
          <ul class="lista">${entreno(s)}</ul>
        </section>
        ${secciones(s, ctx)}
      </div>`;
  }

  return { pintar };
})();
