// Documentos: archivo de textos con búsqueda local y detección de fechas de vencimiento.
// La búsqueda es por palabras (sin IA): ignora tildes, plurales y palabras vacías.
Modulos.documentos = (() => {
  const { e, icono } = UI;
  const { TIPOS_DOC } = Datos;
  const ICONO_TIPO = { seguro: 'documento', contrato: 'documentos', factura: 'pago', nota: 'nota', otro: 'documento', obsidian: 'obsidian' };
  const AREA_TIPO = { seguro: 'trabajo', contrato: 'personal', factura: 'dinero', nota: 'hogar', otro: 'neutra', obsidian: 'personal' };
  // Nombre del tipo; las notas de Obsidian añaden carpeta y etiquetas para que también se pueda buscar por ellas.
  const nombreTipo = (d) => (d.externo ? 'Obsidian' : TIPOS_DOC[d.tipo] || d.tipo);
  const textoTipo = (d) => (d.externo ? `obsidian ${d.carpeta} ${d.etiquetas.join(' ')}` : TIPOS_DOC[d.tipo] || '');
  const VACIAS = new Set('a al algo como con cual cuando de del donde el en es esta este la las lo los me mi mis para por que quien se su sus tengo tiene un una y ya hay hasta sobre'.split(' '));
  const PIDE_FECHA = /(venc|caduc|expira|cuando|renov|valid)/;
  const EJEMPLOS = ['¿Cuándo vence mi seguro?', 'contrato de alquiler', 'garantía'];

  // Palabras útiles de la consulta, sin plural, para comparar por inicio de palabra.
  function raices(consulta) {
    return Util.normalizar(consulta).split(/[^a-z0-9ñ]+/)
      .filter((p) => p.length > 1 && !VACIAS.has(p) && !PIDE_FECHA.test(p))
      .map((p) => (p.length > 4 ? p.replace(/(es|s)$/, '') : p));
  }

  function buscar(documentos, consulta) {
    const terminos = raices(consulta);
    const pideFecha = PIDE_FECHA.test(Util.normalizar(consulta));
    let resultados;
    if (!terminos.length) {
      resultados = pideFecha ? documentos.filter((d) => d.vence) : documentos;
    } else {
      resultados = documentos.map((d) => {
        const titulo = Util.normalizar(d.titulo), texto = Util.normalizar(d.texto), tipo = Util.normalizar(textoTipo(d));
        let puntos = 0;
        for (const t of terminos) {
          const inicio = new RegExp(`(^|[^a-z0-9ñ])${t}`);
          if (inicio.test(titulo)) puntos += 3;
          if (inicio.test(tipo)) puntos += 2;
          if (inicio.test(texto)) puntos += 1;
        }
        return { d, puntos };
      }).filter((r) => r.puntos > 0).sort((a, b) => b.puntos - a.puntos).map((r) => r.d);
    }
    return { resultados, terminos, pideFecha };
  }

  // Trozo del texto alrededor de la primera coincidencia, con la palabra resaltada.
  function fragmento(doc, terminos) {
    const texto = doc.texto.replace(/\s+/g, ' ').trim();
    const plano = Util.normalizar(texto);
    for (const t of terminos) {
      const c = new RegExp(`(^|[^a-z0-9ñ])(${t}[a-z0-9ñ]*)`).exec(plano);
      if (!c || plano.length !== texto.length) continue;
      const inicio = c.index + c[1].length, fin = inicio + c[2].length;
      const desde = Math.max(0, inicio - 50), hasta = Math.min(texto.length, fin + 70);
      return `${desde ? '…' : ''}${e(texto.slice(desde, inicio))}<mark>${e(texto.slice(inicio, fin))}</mark>${e(texto.slice(fin, hasta))}${hasta < texto.length ? '…' : ''}`;
    }
    return e(texto.slice(0, 120)) + (texto.length > 120 ? '…' : '');
  }

  function textoVence(doc, hoy) {
    if (!doc.vence) return '';
    const dias = Util.diasEntre(hoy, doc.vence);
    const texto = dias < 0 ? `Venció ${Util.relativa(doc.vence, hoy)}`
      : dias === 0 ? 'Vence hoy'
        : dias <= 30 ? `Vence ${Util.plazo(doc.vence, hoy).toLowerCase()}`
          : `Vence el ${Util.fechaCompleta(doc.vence)}`;
    return `<span ${dias <= 7 ? 'class="vencida"' : ''}>${texto}</span>`;
  }

  function respuesta(doc, hoy) {
    const dias = Util.diasEntre(hoy, doc.vence);
    return `
      <div class="respuesta" role="status">
        <p class="respuesta-titulo">${dias < 0 ? 'Venció el' : 'Vence el'} ${Util.fechaCompleta(doc.vence)}</p>
        <p>«${e(doc.titulo)}» · ${Util.plazo(doc.vence, hoy).toLowerCase()}${doc.venceDetectada ? ' · fecha detectada en el texto' : ''}</p>
      </div>`;
  }

  function fila(d, terminos, hoy) {
    const abrir = (nota) => `<a class="boton-mini" id="abrir-${e(d.id)}" href="${e(Boveda.enlace(nota))}" aria-label="Abrir en Obsidian: ${e(d.titulo)}">${icono('externo')}</a>`;
    const acciones = d.externo
      ? abrir(d)
      : (d.obsidian && Boveda.estado.disponible ? abrir({ ruta: d.obsidian }) : '')
        + UI.botonEditar('documento', d.id, d.titulo) + UI.botonBorrar('documentos', d.id, d.titulo, d.obsidian ? 'Eliminado de la app. La copia de Obsidian se conserva.' : 'Documento eliminado.', 'doc-buscar');
    // Dónde está la copia de Obsidian de un documento de la app.
    const copia = d.externo || d.ejemplo ? '' : `<span>·</span><span class="doc-copia">${d.obsidian ? 'En Obsidian' : 'Pendiente de copiar a Obsidian'}</span>`;
    return `
      <li class="fila fila-doc ${d.externo ? 'fila-obsidian' : ''}">
        ${UI.iconoFila(ICONO_TIPO[d.tipo] || 'documento', AREA_TIPO[d.tipo] || 'neutra')}
        <div class="fila-cuerpo">
          <p class="fila-titulo">${d.externo ? e(d.titulo) : `<button class="boton-texto doc-titulo" id="ver-${e(d.id)}" data-accion="ver" data-form="docVer" data-id="${e(d.id)}" aria-label="Ver el documento completo: ${e(d.titulo)}">${e(d.titulo)}</button>`}</p>
          <p class="fila-meta"><span>${e(nombreTipo(d))}${d.externo && d.carpeta ? ` · ${e(d.carpeta)}/` : ''}</span>${d.vence ? `<span>·</span>${textoVence(d, hoy)}` : ''}${copia}</p>
          ${d.texto ? `<p class="fila-extracto">${fragmento(d, terminos)}</p>` : ''}
        </div>
        <div class="fila-acciones">${acciones}</div>
      </li>`;
  }

  // Lista de resultados; también la usa app.js para refrescar mientras se escribe.
  function resultados({ estado, ui, hoy }) {
    const consulta = (ui.consulta || '').trim();
    const propios = [...estado.documentos].sort((a, b) => (a.vence || '9999').localeCompare(b.vence || '9999') || a.titulo.localeCompare(b.titulo, 'es'));
    const copias = new Set(estado.documentos.map((d) => d.obsidian).filter(Boolean));
    const todos = [...propios, ...Boveda.estado.notas.filter((n) => !copias.has(n.ruta))];
    const { resultados: lista, terminos, pideFecha } = buscar(todos, consulta);
    if (!todos.length) return UI.vacio('Aún no hay documentos. Pega aquí el texto de un contrato, un seguro o una factura y podrás buscarlo después.');
    if (!lista.length) return UI.vacio(`No hay nada que coincida con «${e(consulta)}». Prueba con otra palabra del título o del texto.`);
    const conFecha = consulta && pideFecha ? lista.find((d) => d.vence) : null;
    const nApp = lista.filter((d) => !d.externo).length, nOb = lista.length - nApp;
    const recuento = consulta
      ? Util.plural(lista.length, 'resultado', 'resultados')
      : `${Util.plural(nApp, 'documento', 'documentos')}${nOb ? ` y ${Util.plural(nOb, 'nota de Obsidian', 'notas de Obsidian')}` : ''}`;
    return `
      ${conFecha ? respuesta(conFecha, hoy) : ''}
      <p class="ayuda" id="doc-recuento">${recuento}</p>
      <ul class="lista">${lista.map((d) => fila(d, terminos, hoy)).join('')}</ul>`;
  }

  // Estado de la conexión con la bóveda de Obsidian.
  function conexion() {
    const b = Boveda.estado;
    if (b.disponible) {
      return `
        <p class="conexion" id="doc-conexion">
          <span class="punto punto-ok" aria-hidden="true"></span>
          <span>Obsidian conectado: bóveda «${e(b.nombre)}», ${Util.plural(b.notas.length, 'nota', 'notas')}.</span>
          <button class="boton-texto" id="btn-recargar-boveda" data-accion="recargar-boveda">Actualizar</button>
        </p>`;
    }
    return `
      <p class="conexion" id="doc-conexion">
        <span class="punto" aria-hidden="true"></span>
        <span>Obsidian sin conectar. Abre la app con <code>python servidor.py</code> para buscar también en tu bóveda.</span>
      </p>`;
  }

  function pintar(ctx) {
    return `
      ${UI.cabecera({ titulo: 'Documentos', subtitulo: 'Tu papeleo y tus notas, localizables', accion: UI.botonPrincipal('documento', 'Documento') })}
      <section class="tarjeta" aria-labelledby="h-buscar">
        <h2 id="h-buscar" class="oculto-visual">Buscar en tus documentos</h2>
        <div class="buscador">
          ${icono('buscar')}
          <label class="oculto-visual" for="doc-buscar">Busca o pregunta por una fecha</label>
          <input id="doc-buscar" type="search" data-filtro="documentos" autocomplete="off" placeholder="Busca o pregunta: ¿cuándo vence mi seguro?" value="${e(ctx.ui.consulta || '')}">
        </div>
        <div class="ejemplos">
          ${EJEMPLOS.map((q, i) => `<button class="pastilla" id="ejemplo-${i}" data-accion="consulta" data-q="${e(q)}">${e(q)}</button>`).join('')}
        </div>
        ${conexion()}
        <div id="doc-resultados">${resultados(ctx)}</div>
      </section>`;
  }

  return { pintar, resultados };
})();

// ----- Formularios de Documentos -----
Formularios.documento = {
  nombre: 'documento', coleccion: 'documentos',
  campos(d) {
    return `
      ${UI.texto('titulo', 'Título', d.titulo, { marcador: 'Por ejemplo: seguro del hogar', max: 80 })}
      ${UI.dosColumnas(
        UI.selector('tipo', 'Tipo', Datos.TIPOS_DOC, d.tipo || 'otro'),
        UI.fecha('vence', 'Vence (opcional)', d.vence, { requerido: false }))}
      ${UI.campo('c-texto', 'Texto', `<textarea id="c-texto" name="texto" maxlength="20000" placeholder="Pega aquí el contenido o apunta lo importante">${UI.e(d.texto || '')}</textarea>`,
        'Si dejas la fecha vacía, se busca en el texto algo como «válido hasta el 14/03/2027».')}`;
  },
  guardar(d, existente, ctx) {
    const { estado, hoy } = ctx;
    const detectada = d.vence ? '' : Util.detectarVencimiento(d.texto || '', hoy);
    const campos = { titulo: d.titulo, tipo: d.tipo, texto: (d.texto || '').trim(), vence: d.vence || detectada, venceDetectada: !d.vence && !!detectada };
    if (existente) Object.assign(existente, campos);
    else estado.documentos.push({ id: Util.nuevoId(), creado: hoy, ...campos });
    return `${existente ? 'Documento actualizado.' : 'Documento guardado.'}${detectada ? ` Vencimiento detectado: ${Util.fechaCompleta(detectada)}.` : ''}`;
  },
};

// Vista completa de un documento: el texto entero, con saltos de línea y los enlaces pulsables.
Formularios.docVer = {
  nombre: 'documento', coleccion: 'documentos', soloLectura: true,
  titulo: (d) => d.titulo,
  campos(d) {
    const enlazado = UI.e(d.texto || '').replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
    return `
      <p class="ayuda">${UI.e(Datos.TIPOS_DOC[d.tipo] || d.tipo || '')}${d.vence ? ` · vence ${UI.e(Util.fechaCompleta(d.vence))}` : ''}</p>
      <div class="doc-texto">${enlazado.replace(/\n/g, '<br>') || '<span class="tenue">Sin texto.</span>'}</div>`;
  },
  acciones(d) {
    return `<button type="button" class="boton" data-accion="editar" data-form="documento" data-id="${UI.e(d.id)}">Editar</button>`;
  },
};

// Nota rápida: un documento de tipo "nota" cuyo título es la primera línea.
Formularios.nota = {
  nombre: 'nota',
  campos(d) {
    return UI.campo('c-titulo', 'Nota', `<textarea id="c-titulo" name="titulo" required maxlength="2000" placeholder="Escribe lo que no quieres olvidar">${UI.e(d.titulo || '')}</textarea>`, 'Se guarda en Documentos y se copia a Obsidian.');
  },
  guardar(d, existente, ctx) {
    const { estado, hoy } = ctx;
    const primera = d.titulo.split('\n')[0];
    const nota = { tipo: 'nota', texto: d.titulo, vence: '', venceDetectada: false, titulo: primera.length > 60 ? `${primera.slice(0, 57)}…` : primera };
    estado.documentos.push({ id: Util.nuevoId(), creado: hoy, ...nota });
    return 'Nota guardada en Documentos.';
  },
};
