// Hoy (pantalla de entrada de MhFitness): el entreno que toca, el menú del día y cómo vas de calorías,
// con acceso directo a cada sección. Es lo que antes salía mezclado en el Inicio de la app única.
Modulos.hoy = (() => {
  const { e, icono } = UI;

  // La barra de la semana: un par de discos por cada entreno del plan. Los hechos están cargados; los que
  // faltan, dibujados solo con su contorno.
  function barraDiscos(hechos, objetivo) {
    const n = Math.min(7, Math.max(1, Math.round(objetivo), hechos));
    const ancho = 15, hueco = 4, medio = 170, tope = 46;
    const discos = Array.from({ length: n }, (_, i) => {
      const alto = 104 - i * 9;
      const puesto = i < hechos;
      const x = tope + i * (ancho + hueco);
      const disco = (dir) => `<rect class="disco ${puesto ? 'puesto' : ''}" style="--k:${i};--dir:${dir}" x="${(dir > 0 ? medio + x : medio - x - ancho).toFixed(1)}" y="${(60 - alto / 2).toFixed(1)}" width="${ancho}" height="${alto}" rx="5"/>`;
      return disco(1) + disco(-1);
    }).join('');
    return `
      <svg class="barra-discos" viewBox="0 0 340 120" role="img" aria-label="${Util.plural(hechos, 'entreno hecho', 'entrenos hechos')} de ${objetivo} esta semana">
        <rect class="barra-eje" x="2" y="56" width="336" height="8" rx="4"/>
        <rect class="barra-tope" x="${medio + tope - 9}" y="48" width="6" height="24" rx="2"/><rect class="barra-tope" x="${medio - tope + 3}" y="48" width="6" height="24" rx="2"/>
        ${discos}
      </svg>`;
  }

  // El botón de hoy: empezar la rutina que toca o registrar un entreno suelto.
  function botonEntreno(s) {
    if (s.toca && s.hechoHoy) return '';
    return s.toca && s.rutinaId
      ? `<button class="boton boton-tinta" id="hoy-empezar-rutina" data-accion="ent-empezar-rutina" data-id="${e(s.rutinaId)}">${icono('entreno')}Empezar</button>`
      : `<button class="boton boton-tinta" id="hoy-registrar-entreno" data-accion="anadir" data-tipo="entreno">${icono('mas')}Registrar entreno</button>`;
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
        ruta: 'dietas', nombre: 'Dietas', area: 'salud', ic: 'dieta',
        dato: `Hoy: <b>${e(menu.nombre.toLowerCase())}${menu.variante ? ` ${e(menu.variante)}` : ''}</b>`,
        sub: `${Util.numero(menu.kcal)} kcal en el menú de hoy`,
      }),
      fila({
        ruta: 'recetas', nombre: 'Recetas', area: 'personal', ic: 'receta',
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
        <section class="tarjeta lienzo hoy-gimnasio ancho" aria-labelledby="h-hoy">
          <h2 id="h-hoy" class="hoy-titular">${frase}</h2>
          ${barraDiscos(s.hechos, s.objetivo)}
          <div class="hoy-gimnasio-pie">
            <p>Llevas <b>${e(s.hechos)} de ${e(s.objetivo)}</b> entrenos esta semana y <b>${Util.numero(s.kcal)}</b> de ${Util.numero(s.kcalDia)} kcal hoy.</p>
            ${botonEntreno(s)}
          </div>
        </section>
        ${secciones(s, ctx)}
      </div>`;
  }

  return { pintar };
})();
