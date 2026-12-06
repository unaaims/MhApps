// Documentos (de las dos apps): una carpeta donde dejar lo que quieras tener a mano.
// Hay dos clases de documento:
//   - escritos en la app: título, tipo, texto y vencimiento (como las recetas de MhFitness);
//   - archivos adjuntos: PDF, Word, PowerPoint, Excel, fotos, .txt… El contenido vive solo en este dispositivo
//     (ver archivos.js); en el estado queda su ficha: { archivo: { nombre, mime, tamano } }.
// La búsqueda es por palabras (sin IA): ignora tildes, plurales y palabras vacías, y mira también el nombre del archivo.
// Los tipos (seguro, contrato…) los pone cada app en Datos.TIPOS_DOC.
Modulos.documentos = (() => {
  const { e, icono } = UI;
  const tipos = () => Datos.TIPOS_DOC;
  const ICONO_TIPO = { nota: 'nota', factura: 'pago', contrato: 'documentos' };
  const AREA_TIPO = { seguro: 'trabajo', contrato: 'personal', factura: 'dinero', nota: 'hogar', otro: 'neutra' };
  const VACIAS = new Set('a al algo como con cual cuando de del donde el en es esta este la las lo los me mi mis para por que quien se su sus tengo tiene un una y ya hay hasta sobre'.split(' '));
  const PIDE_FECHA = /(venc|caduc|expira|cuando|renov|valid)/;

  // ----- Clases de archivo, por extensión -----
  // «ver»: el navegador lo enseña él solo (se abre en una pestaña). El resto (Word, PowerPoint…) se descarga y lo
  // abre el programa del sistema: Word en el PC, la vista previa en el iPhone.
  const CLASES = [
    { clase: 'pdf', nombre: 'PDF', ext: ['pdf'], ver: true },
    { clase: 'word', nombre: 'Word', ext: ['doc', 'docx', 'odt', 'rtf', 'pages'] },
    { clase: 'presentacion', nombre: 'PowerPoint', ext: ['ppt', 'pptx', 'odp', 'key'] },
    { clase: 'hoja', nombre: 'Excel', ext: ['xls', 'xlsx', 'ods', 'csv', 'numbers'] },
    { clase: 'imagen', nombre: 'Imagen', ext: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'bmp', 'avif'], ver: true },
    { clase: 'texto', nombre: 'Texto', ext: ['txt', 'md', 'json', 'log'], ver: true },
    // Páginas web y SVG pueden llevar código (JavaScript). Abiertos aquí se ejecutarían con los permisos de la app
    // (verían tus datos y tus claves), así que se descargan y los abre el navegador como un archivo cualquiera.
    { clase: 'web', nombre: 'Página web', ext: ['html', 'htm', 'xhtml', 'xml', 'svg', 'mht', 'mhtml'] },
    { clase: 'audio', nombre: 'Audio', ext: ['mp3', 'm4a', 'wav', 'ogg', 'aac', 'flac'], ver: true },
    { clase: 'video', nombre: 'Vídeo', ext: ['mp4', 'mov', 'webm', 'm4v'], ver: true },
    { clase: 'comprimido', nombre: 'Comprimido', ext: ['zip', 'rar', '7z'] },
  ];
  const OTRA = { clase: 'otro', nombre: 'Archivo', ext: [] };
  // MIME de las que el navegador a veces no sabe (sin él, un PDF se descargaría en vez de abrirse).
  const MIME = { pdf: 'application/pdf', txt: 'text/plain', md: 'text/plain', csv: 'text/csv', json: 'application/json', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', mp3: 'audio/mpeg', mp4: 'video/mp4', mov: 'video/quicktime' };
  const extension = (nombre) => (/\.([a-z0-9]{1,8})$/i.exec(nombre || '') || [])[1]?.toLowerCase() || '';
  const claseDe = (archivo) => CLASES.find((c) => c.ext.includes(extension(archivo.nombre))) || OTRA;
  const sinExtension = (nombre) => nombre.replace(/\.[a-z0-9]{1,8}$/i, '');

  const nombreTipo = (d) => tipos()[d.tipo] || d.tipo || '';
  // Lo que cuenta como «tipo» al buscar: el tipo, la clase de archivo y su extensión («pdf», «word»…).
  const textoTipo = (d) => [nombreTipo(d), d.archivo ? `${claseDe(d.archivo).nombre} ${extension(d.archivo.nombre)} ${d.archivo.nombre}` : ''].join(' ');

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
        const titulo = Util.normalizar(d.titulo), texto = Util.normalizar(d.texto || ''), tipo = Util.normalizar(textoTipo(d));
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

  // «PDF · 820 KB», o el aviso de que el archivo se adjuntó en otro dispositivo.
  function metaArchivo(d) {
    const c = claseDe(d.archivo);
    const aqui = Archivos.presente(d.id) || !Archivos.listo;
    return `<span class="doc-clase doc-${c.clase}">${c.nombre} · ${Util.tamano(d.archivo.tamano || 0)}</span>${aqui ? '' : '<span>·</span><span class="doc-fuera">En otro dispositivo</span>'}`;
  }

  function fila(d, terminos, hoy) {
    const abrir = d.archivo && Archivos.presente(d.id)
      ? `<button class="boton-mini" id="abrir-${e(d.id)}" data-accion="doc-abrir" data-id="${e(d.id)}" aria-label="Abrir: ${e(d.titulo)}">${icono('externo')}</button>` : '';
    const acciones = abrir + UI.botonEditar('documento', d.id, d.titulo) + UI.botonBorrar('documentos', d.id, d.titulo, 'Documento eliminado.', 'doc-buscar');
    const meta = [d.tipo ? `<span>${e(nombreTipo(d))}</span>` : '', d.archivo ? metaArchivo(d) : '', d.vence ? textoVence(d, hoy) : ''].filter(Boolean).join('<span>·</span>');
    const iconoDoc = d.archivo ? 'documento' : ICONO_TIPO[d.tipo] || 'documento';
    return `
      <li class="fila fila-doc ${d.archivo ? 'fila-archivo' : ''}" data-doc="${e(d.id)}">
        ${UI.iconoFila(iconoDoc, AREA_TIPO[d.tipo] || 'neutra')}
        <div class="fila-cuerpo">
          <p class="fila-titulo"><button class="boton-texto doc-titulo" id="ver-${e(d.id)}" data-accion="ver" data-form="docVer" data-id="${e(d.id)}" aria-label="Ver el documento: ${e(d.titulo)}">${e(d.titulo)}</button></p>
          <p class="fila-meta">${meta}</p>
          ${d.texto ? `<p class="fila-extracto">${fragmento(d, terminos)}</p>` : ''}
        </div>
        <div class="fila-acciones">${acciones}</div>
      </li>`;
  }

  // Lista de resultados; también la usa cada app para refrescar mientras se escribe.
  function resultados({ estado, ui, hoy }) {
    const consulta = (ui.consulta || '').trim();
    const todos = [...estado.documentos].sort((a, b) => (a.vence || '9999').localeCompare(b.vence || '9999') || a.titulo.localeCompare(b.titulo, 'es'));
    const { resultados: lista, terminos, pideFecha } = buscar(todos, consulta);
    if (!todos.length) return UI.vacio('Aún no hay nada. Adjunta un PDF, un Word o una foto, o escribe un documento aquí mismo, y lo tendrás siempre a mano.');
    if (!lista.length) return UI.vacio(`No hay nada que coincida con «${e(consulta)}». Prueba con otra palabra del título, del texto o del nombre del archivo.`);
    const conFecha = consulta && pideFecha ? lista.find((d) => d.vence) : null;
    const nArchivos = lista.filter((d) => d.archivo).length;
    const recuento = consulta
      ? Util.plural(lista.length, 'resultado', 'resultados')
      : `${Util.plural(lista.length, 'documento', 'documentos')}${nArchivos ? `, ${Util.plural(nArchivos, 'archivo adjunto', 'archivos adjuntos')}` : ''}`;
    return `
      ${conFecha ? respuesta(conFecha, hoy) : ''}
      <p class="ayuda" id="doc-recuento">${recuento}</p>
      <ul class="lista">${lista.map((d) => fila(d, terminos, hoy)).join('')}</ul>`;
  }

  function pintar(ctx) {
    const ejemplos = Datos.EJEMPLOS_DOC || [];
    const acciones = `
      <button class="boton" id="btn-adjuntar" data-accion="doc-adjuntar">${icono('adjuntar')}<span>Adjuntar</span></button>
      <input type="file" id="doc-archivos" multiple hidden>
      ${UI.botonPrincipal('documento', 'Escribir')}`;
    return `
      ${UI.cabecera({ titulo: 'Documentos', subtitulo: 'Tu carpeta: archivos y textos, a mano y localizables', accion: acciones })}
      <section class="tarjeta" aria-labelledby="h-buscar">
        <h2 id="h-buscar" class="oculto-visual">Buscar en tus documentos</h2>
        <div class="buscador">
          ${icono('buscar')}
          <label class="oculto-visual" for="doc-buscar">Busca o pregunta por una fecha</label>
          <input id="doc-buscar" type="search" data-filtro="documentos" autocomplete="off" placeholder="Busca por título, texto o archivo" value="${e(ctx.ui.consulta || '')}">
        </div>
        ${ejemplos.length ? `<div class="ejemplos">${ejemplos.map((q, i) => `<button class="pastilla" id="ejemplo-${i}" data-accion="doc-consulta" data-q="${e(q)}">${e(q)}</button>`).join('')}</div>` : ''}
        <p class="ayuda doc-donde">Los archivos que adjuntas se guardan solo en este dispositivo${Cuentas.enCuenta ? ', cifrados con tu cuenta' : ''}. Para llevarlos a otro, usa «Descargar datos» en Ajustes.</p>
        <div id="doc-resultados">${resultados(ctx)}</div>
      </section>`;
  }

  // ----- Adjuntar -----
  // Los de texto (.txt, .md…) guardan además su contenido en la ficha: así se buscan por lo que dicen y se
  // detecta su fecha de vencimiento, como en los documentos escritos en la app.
  const LEER_TEXTO = new Set(['txt', 'md', 'csv', 'json', 'log', 'xml']);

  async function adjuntar(archivos, h) {
    const lista = [...archivos];
    if (!lista.length) return;
    const { hoy } = h.contexto();
    const anadidos = [];
    for (const f of lista) {
      const id = Util.nuevoId();
      try {
        await Archivos.guardar(id, f);
      } catch (err) {
        h.tostada(err.message && err.message.includes('pesa más') ? err.message : `No se ha podido guardar «${f.name}» en este dispositivo.`);
        continue;
      }
      const ext = extension(f.name);
      const texto = LEER_TEXTO.has(ext) && f.size < 1024 * 1024 ? (await f.text()).slice(0, 20000) : '';
      const detectada = texto ? Util.detectarVencimiento(texto, hoy) : '';
      const doc = {
        id, creado: hoy, titulo: sinExtension(f.name).slice(0, 80) || f.name, tipo: 'otro', texto, vence: detectada, venceDetectada: !!detectada,
        archivo: { nombre: f.name.slice(0, 200), mime: f.type || MIME[ext] || 'application/octet-stream', tamano: f.size },
      };
      h.estado().documentos.push(doc);
      anadidos.push(doc);
    }
    if (!anadidos.length) return;
    h.guardar();
    h.pintar({ foco: 'btn-adjuntar' });
    h.tostada(anadidos.length === 1 ? `Añadido: ${anadidos[0].archivo.nombre}` : `${anadidos.length} archivos añadidos.`);
  }

  // ----- Abrir y descargar -----
  function descargarBlob(blob, nombre) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  async function contenido(d, h) {
    let blob = null;
    try { blob = await Archivos.leer(d.id, d.archivo.mime); } catch { /* se avisa abajo */ }
    if (!blob) {
      h.tostada('Este archivo no está en este dispositivo. Tráelo con «Descargar datos» y «Cargar datos» (en Ajustes).');
      h.repintarSinMolestar();
    }
    return blob;
  }

  // Lo que el navegador sabe enseñar (PDF, fotos, texto…) se abre en una pestaña nueva; lo demás (Word,
  // PowerPoint…) se descarga y lo abre el programa del sistema. Si el navegador bloquea la pestaña, se descarga.
  // Con qué tipo se abre en pestaña: solo tipos que el navegador enseña sin ejecutar nada. El tipo guardado en la
  // ficha no basta (puede venir de una copia .json o de otro dispositivo): un .txt con tipo text/html ejecutaría código.
  const MIME_INERTE = /^(application\/pdf|image\/(png|jpeg|gif|webp|avif|bmp|heic|heif)|audio\/[\w.+-]+|video\/[\w.+-]+)$/i;
  function tipoParaAbrir(archivo) {
    const clase = claseDe(archivo);
    if (!clase.ver) return '';
    if (clase.clase === 'texto') return 'text/plain;charset=utf-8';
    const mime = String(archivo.mime || '').toLowerCase().split(';')[0].trim();
    if (MIME_INERTE.test(mime)) return mime;
    const deExtension = MIME[extension(archivo.nombre)] || '';
    return MIME_INERTE.test(deExtension) ? deExtension : '';
  }

  async function abrir(d, h) {
    const blob = await contenido(d, h);
    if (!blob) return;
    const tipo = tipoParaAbrir(d.archivo);
    if (tipo) {
      const url = URL.createObjectURL(new File([blob], d.archivo.nombre, { type: tipo }));
      const ventana = window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 5 * 60000);   // la pestaña ya lo ha cargado
      if (ventana) return;
    }
    descargarBlob(blob, d.archivo.nombre);
    h.tostada(`Descargado: ${d.archivo.nombre}`);
  }

  // Un documento escrito en la app se descarga como .txt; uno adjunto, tal cual.
  async function descargar(d, h) {
    if (!d.archivo) {
      const nombre = `${Util.normalizar(d.titulo).replace(/[^a-z0-9ñ]+/g, '-').replace(/^-|-$/g, '') || 'documento'}.txt`;
      descargarBlob(new Blob([`${d.titulo}\n\n${d.texto || ''}\n`], { type: 'text/plain;charset=utf-8' }), nombre);
      return h.tostada(`Descargado: ${nombre}`);
    }
    const blob = await contenido(d, h);
    if (blob) { descargarBlob(blob, d.archivo.nombre); h.tostada(`Descargado: ${d.archivo.nombre}`); }
  }

  // Acciones de la pantalla (data-accion="doc-…"). Devuelve true si la ha atendido.
  function accion(nombre, d, el, h) {
    const doc = () => h.estado().documentos.find((x) => x.id === d.id);
    switch (nombre) {
      case 'doc-adjuntar': document.getElementById('doc-archivos')?.click(); return true;
      case 'doc-abrir': if (doc()?.archivo) abrir(doc(), h); return true;
      case 'doc-descargar': if (doc()) descargar(doc(), h); return true;
      case 'doc-consulta':
        h.ui.consulta = d.q;
        h.pintar({ foco: 'doc-buscar' });
        return true;
      default: return false;
    }
  }

  // Ganchos que cada app reenvía desde Nucleo: elegir archivos y escribir en el buscador.
  function alCambiar(el, h) {
    if (el.id !== 'doc-archivos') return false;
    const archivos = [...el.files];
    el.value = '';
    adjuntar(archivos, h);
    return true;
  }

  function alEscribir(el, h) {
    if (el.dataset.filtro !== 'documentos') return false;
    h.ui.consulta = el.value;
    document.getElementById('doc-resultados').innerHTML = resultados(h.contexto());
    return true;
  }

  // Vista previa de una foto dentro de la ficha (la llama Formularios.docVer al abrirse).
  async function vistaPrevia(d, dialogo) {
    const hueco = dialogo.querySelector('#doc-vista');
    if (!hueco || !d.archivo || claseDe(d.archivo).clase !== 'imagen' || !Archivos.presente(d.id)) return;
    const blob = await Archivos.leer(d.id, d.archivo.mime).catch(() => null);
    if (!blob || !dialogo.contains(hueco)) return;
    const url = URL.createObjectURL(blob);
    hueco.innerHTML = `<img src="${url}" alt="${e(d.titulo)}">`;
    dialogo.addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
  }

  return { pintar, resultados, accion, alCambiar, alEscribir, adjuntar, claseDe, vistaPrevia };
})();

// ----- Formularios de Documentos -----
// El mismo formulario escribe un documento nuevo y edita la ficha de uno adjunto (título, tipo, vencimiento y notas).
Formularios.documento = {
  nombre: 'documento', coleccion: 'documentos',
  campos(d) {
    const adjunto = d.archivo
      ? `<p class="ayuda doc-adjunto">Archivo: <b>${UI.e(d.archivo.nombre)}</b> · ${Util.tamano(d.archivo.tamano || 0)}</p>` : '';
    return `
      ${adjunto}
      ${UI.texto('titulo', 'Título', d.titulo, { marcador: 'Por ejemplo: seguro del hogar', max: 80 })}
      ${UI.dosColumnas(
        UI.selector('tipo', 'Tipo', Datos.TIPOS_DOC, d.tipo || 'otro'),
        UI.fecha('vence', 'Vence (opcional)', d.vence, { requerido: false }))}
      ${UI.campo('c-texto', d.archivo ? 'Notas' : 'Texto', `<textarea id="c-texto" name="texto" maxlength="20000" placeholder="${d.archivo ? 'Lo que quieras recordar de este archivo' : 'Escribe aquí el contenido, pega un texto o apunta lo importante'}">${UI.e(d.texto || '')}</textarea>`,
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

// Vista completa de un documento: el texto entero (con los enlaces pulsables) y, si es un archivo, abrir y descargar.
Formularios.docVer = {
  nombre: 'documento', coleccion: 'documentos', soloLectura: true,
  titulo: (d) => d.titulo,
  campos(d) {
    const enlazado = UI.e(d.texto || '').replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
    const tipo = UI.e(Datos.TIPOS_DOC[d.tipo] || d.tipo || '');
    const vence = d.vence ? ` · vence ${UI.e(Util.fechaCompleta(d.vence))}` : '';
    if (!d.archivo) {
      return `
        <p class="ayuda">${tipo}${vence}</p>
        <div class="doc-texto">${enlazado.replace(/\n/g, '<br>') || '<span class="tenue">Sin texto.</span>'}</div>`;
    }
    const c = Modulos.documentos.claseDe(d.archivo);
    const aqui = Archivos.presente(d.id);
    return `
      <p class="ayuda">${tipo}${vence}</p>
      <p class="doc-ficha"><b>${UI.e(d.archivo.nombre)}</b><br><span class="tenue">${c.nombre} · ${Util.tamano(d.archivo.tamano || 0)}${d.creado ? ` · añadido el ${UI.e(Util.fechaCompleta(d.creado))}` : ''}</span></p>
      ${aqui ? '<div id="doc-vista" class="doc-vista"></div>' : '<p class="aviso-doc" role="status">Este archivo se adjuntó en otro dispositivo y no está en este. Para traerlo: en el otro, Ajustes → «Descargar datos»; aquí, «Cargar datos».</p>'}
      ${d.texto ? `<div class="doc-texto">${enlazado.replace(/\n/g, '<br>')}</div>` : ''}`;
  },
  alAbrir(d, ctx, dialogo) { Modulos.documentos.vistaPrevia(d, dialogo); },
  acciones(d) {
    const id = UI.e(d.id);
    const aqui = !d.archivo || Archivos.presente(d.id);
    return `
      ${d.archivo && aqui ? `<button type="button" class="boton boton-primario" id="doc-ver-abrir" data-accion="doc-abrir" data-id="${id}">Abrir</button>` : ''}
      ${aqui ? `<button type="button" class="boton" id="doc-ver-descargar" data-accion="doc-descargar" data-id="${id}">${d.archivo ? 'Descargar' : 'Descargar .txt'}</button>` : ''}
      <button type="button" class="boton" data-accion="editar" data-form="documento" data-id="${id}">Editar</button>`;
  },
};

// Nota rápida: un documento de tipo "nota" cuyo título es la primera línea.
Formularios.nota = {
  nombre: 'nota',
  campos(d) {
    return UI.campo('c-titulo', 'Nota', `<textarea id="c-titulo" name="titulo" required maxlength="2000" placeholder="Escribe lo que no quieres olvidar">${UI.e(d.titulo || '')}</textarea>`, 'Se guarda en Documentos.');
  },
  guardar(d, existente, ctx) {
    const { estado, hoy } = ctx;
    const primera = d.titulo.split('\n')[0];
    const nota = { tipo: 'nota', texto: d.titulo, vence: '', venceDetectada: false, titulo: primera.length > 60 ? `${primera.slice(0, 57)}…` : primera };
    estado.documentos.push({ id: Util.nuevoId(), creado: hoy, ...nota });
    return 'Nota guardada en Documentos.';
  },
};
