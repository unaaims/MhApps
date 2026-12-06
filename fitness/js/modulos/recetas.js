// Recetas: las que guardas (por ejemplo, de un vídeo de TikTok) con sus macros por ración, ingredientes,
// preparación y el enlace al vídeo. Se llega desde Comida. «Apuntar hoy» la pasa a las comidas del día.
Modulos.recetas = (() => {
  const { e, icono } = UI;
  const g0 = (n) => Math.round(Number(n) || 0);
  const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // Solo enlaces web: un «javascript:» pegado por error no debe acabar en un href.
  const enlaceSeguro = (url) => (/^https?:\/\//i.test(String(url || '').trim()) ? String(url).trim() : '');

  function fila(r) {
    const video = enlaceSeguro(r.origen);
    return `
      <li class="fila fila-receta">
        ${UI.iconoFila('comida', 'hogar')}
        <div class="fila-cuerpo">
          <p class="fila-titulo"><span>${e(r.nombre)}</span><span class="importe">${Util.numero(r.kcal)} kcal</span></p>
          <p class="fila-meta">
            <span>${Datos.MOMENTOS[r.momento] || 'Comida'}</span>
            <span>·</span><span>P ${g0(r.proteina)} g</span><span>H ${g0(r.hidratos)} g</span><span>G ${g0(r.grasa)} g</span>
          </p>
          <p class="fila-meta">
            ${video ? `<a class="boton-texto" id="video-${e(r.id)}" href="${e(video)}" target="_blank" rel="noopener">${icono('externo')}Ver el vídeo</a>` : ''}
            <button class="boton-texto" id="rec-${e(r.id)}" data-accion="rec-apuntar" data-id="${e(r.id)}" aria-label="Apuntar hoy: ${e(r.nombre)}">Apuntar hoy${icono('siguiente')}</button>
          </p>
          ${r.ingredientes || r.pasos ? `
            <details class="desplegable">
              <summary>Ver receta</summary>
              ${r.ingredientes ? `<p class="fila-meta"><b>Ingredientes</b></p><ul class="movs">${r.ingredientes.split(/\r?\n/).filter(Boolean).map((l) => `<li><span>${e(l)}</span></li>`).join('')}</ul>` : ''}
              ${r.pasos ? `<p class="fila-meta"><b>Preparación</b></p><p class="ayuda">${e(r.pasos).replace(/\r?\n/g, '<br>')}</p>` : ''}
            </details>` : ''}
        </div>
        <div class="fila-acciones">
          ${UI.botonEditar('receta', r.id, r.nombre)}
          ${UI.botonBorrar('recetas', r.id, r.nombre, 'Receta eliminada.', 'btn-anadir')}
        </div>
      </li>`;
  }

  // La lista, filtrada por lo que se escribe en el buscador (nombre o ingredientes, sin importar acentos).
  function resultados({ estado, ui }) {
    const q = sinAcentos(ui.recetaBusqueda).trim();
    const lista = [...(estado.recetas || [])]
      .filter((r) => !q || sinAcentos(`${r.nombre} ${r.ingredientes}`).includes(q))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    if (!(estado.recetas || []).length) return UI.vacio('Aún no hay recetas. Crea una con «Receta» o guarda la de un vídeo con herramientas/anadir_recetas.py.');
    if (!lista.length) return UI.vacio('Ninguna receta coincide con la búsqueda.');
    return `<ul class="lista">${lista.map(fila).join('')}</ul>`;
  }

  function pintar(ctx) {
    const n = (ctx.estado.recetas || []).length;
    return `
      ${UI.cabecera({ titulo: 'Recetas', subtitulo: Util.plural(n, 'receta guardada', 'recetas guardadas'), extra: '<p><a class="enlace-volver" id="volver-comida" href="#/comida">← Volver a Comida</a></p>', accion: UI.botonPrincipal('receta', 'Receta') })}
      <div class="rejilla">
        ${UI.tarjeta({
    id: 'recetas', titulo: 'Tus recetas', clase: 'ancho',
    cuerpo: `
            <p class="ayuda">Cada cifra es por ración. «Apuntar hoy» la añade a las comidas de hoy con sus calorías y macros.</p>
            ${n > 3 ? `<div class="campo"><label for="receta-buscar" class="oculto-visual">Buscar receta</label><input id="receta-buscar" type="search" data-filtro="recetas" placeholder="Buscar por nombre o ingrediente" value="${e(ctx.ui.recetaBusqueda || '')}" autocomplete="off"></div>` : ''}
            <div id="receta-resultados">${resultados(ctx)}</div>`,
  })}
      </div>`;
  }

  function accion(nombre, d, el, ctx, app) {
    const { estado, hoy } = ctx;
    if (nombre !== 'rec-apuntar') return undefined;
    const r = (estado.recetas || []).find((x) => x.id === d.id);
    if (!r) return undefined;
    estado.comidas.push({
      id: Util.nuevoId(), fecha: hoy, momento: r.momento || 'comida', descripcion: r.nombre, kcal: r.kcal,
      proteina: r.proteina ?? null, hidratos: r.hidratos ?? null, grasa: r.grasa ?? null,
    });
    app.guardar();
    app.pintar({ foco: `rec-${r.id}` });
    return app.tostada(`«${r.nombre}» apuntada para hoy.`);
  }

  return { pintar, resultados, accion };
})();

// Una receta: nombre, momento, calorías y macros por ración, y opcionalmente ingredientes, preparación y el vídeo de origen.
Formularios.receta = {
  nombre: 'receta', coleccion: 'recetas',
  campos(d) {
    const macroCampo = (k) => (d[k] === undefined || d[k] === null || d[k] === '' ? '' : d[k]);
    return `
      ${UI.texto('titulo', 'Nombre', d.nombre, { marcador: 'Por ejemplo: pollo con arroz al curry', max: 80 })}
      ${UI.dosColumnas(UI.selector('momento', 'Momento', Datos.MOMENTOS, d.momento || 'comida'), UI.cantidad('kcal', 'Calorías por ración (kcal)', d.kcal ?? '', { min: 0, max: 5000, paso: 5, requerido: false }))}
      <div class="campos-3">
        ${UI.cantidad('proteina', 'Proteínas (g)', macroCampo('proteina'), { min: 0, max: 500, paso: 0.5, requerido: false })}
        ${UI.cantidad('hidratos', 'Hidratos (g)', macroCampo('hidratos'), { min: 0, max: 800, paso: 0.5, requerido: false })}
        ${UI.cantidad('grasa', 'Grasas (g)', macroCampo('grasa'), { min: 0, max: 500, paso: 0.5, requerido: false })}
      </div>
      <p class="ayuda">Macros por ración. Si dejas las calorías vacías, se calculan: 4 por gramo de proteína o de hidratos y 9 por gramo de grasa.</p>
      ${UI.campo('c-ingredientes', 'Ingredientes', `<textarea id="c-ingredientes" name="ingredientes" rows="5" spellcheck="false" placeholder="150 g pechuga de pollo&#10;100 g arroz">${UI.e(d.ingredientes || '')}</textarea>`, 'Uno por línea.')}
      ${UI.campo('c-pasos', 'Preparación (opcional)', `<textarea id="c-pasos" name="pasos" rows="4" spellcheck="false">${UI.e(d.pasos || '')}</textarea>`)}
      ${UI.texto('origen', 'Enlace del vídeo (opcional)', d.origen, { max: 300, requerido: false })}`;
  },
  guardar(d, existente, { estado, avisar }) {
    const macro = (v) => (v === undefined || v === '' ? null : Math.max(0, Math.round(Number(v) * 10) / 10 || 0));
    const proteina = macro(d.proteina), hidratos = macro(d.hidratos), grasa = macro(d.grasa);
    let kcal = d.kcal === undefined || d.kcal === '' ? null : Math.round(Number(d.kcal));
    if (kcal === null) {
      if (proteina === null && hidratos === null && grasa === null) { avisar('Pon las calorías o, al menos, algún macro.'); return false; }
      kcal = Math.round(4 * (proteina || 0) + 4 * (hidratos || 0) + 9 * (grasa || 0));
    }
    const campos = {
      nombre: d.titulo.trim(), momento: d.momento || 'comida', kcal, proteina, hidratos, grasa,
      ingredientes: (d.ingredientes || '').trim(), pasos: (d.pasos || '').trim(), origen: (d.origen || '').trim(),
    };
    if (existente) { Object.assign(existente, campos); return 'Receta actualizada.'; }
    if (!Array.isArray(estado.recetas)) estado.recetas = [];
    estado.recetas.push({ id: Util.nuevoId(), ...campos });
    return `«${campos.nombre}» guardada.`;
  },
};

