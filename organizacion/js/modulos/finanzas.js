// Finanzas: gasto del mes frente al presupuesto, metas de ahorro y pagos fijos.
Modulos.finanzas = (() => {
  const { e, icono } = UI;
  const { CATEGORIAS } = Datos;
  const suma = (lista, campo) => lista.reduce((t, x) => t + (Number(x[campo]) || 0), 0);

  function vista({ estado, ui, hoy }) {
    const mesActual = Util.mesDe(hoy);
    const mes = ui.mes || mesActual;
    const gastos = estado.gastos.filter((g) => g.fecha.startsWith(mes)).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const porCategoria = Object.keys(CATEGORIAS).map((clave) => {
      const gastado = suma(gastos.filter((g) => g.categoria === clave), 'importe');
      const limite = Number(estado.presupuestos[clave]) || 0;
      return { clave, ...CATEGORIAS[clave], gastado, limite, exceso: limite > 0 && gastado > limite };
    });
    return {
      mes, esActual: mes === mesActual, gastos, porCategoria,
      total: suma(gastos, 'importe'),
      presupuesto: suma(porCategoria, 'limite'),
      diasRestantes: Util.diasDelMes(mes) - Number(hoy.slice(8)) + 1,
    };
  }

  // Consejo generado con plantilla: excesos, margen diario y meta más cercana.
  function consejo(v, { estado }) {
    const frases = [];
    const excesos = v.porCategoria.filter((c) => c.exceso);
    if (excesos.length) {
      frases.push(`Te has pasado en ${excesos.map((c) => `${c.nombre} (+${Util.euros(Math.round((c.gastado - c.limite) * 100) / 100)})`).join(' y ')}.`);
    }
    const margen = v.presupuesto - v.total;
    if (!v.esActual) {
      frases.push(margen >= 0 ? `Cerraste el mes ${Util.euros(Math.round(margen))} por debajo del presupuesto.` : `Cerraste el mes ${Util.euros(Math.round(-margen))} por encima del presupuesto.`);
    } else if (margen > 0) {
      frases.push(`Te quedan ${Util.euros(Math.round(margen))} para ${Util.plural(v.diasRestantes, 'día', 'días')}: unos ${Util.euros(Math.round(margen / v.diasRestantes))} al día.`);
    } else if (v.presupuesto > 0) {
      frases.push(`Has superado el presupuesto del mes en ${Util.euros(Math.round(-margen))}.`);
    }
    const meta = estado.metas.filter((m) => m.ahorrado < m.objetivo).sort((a, b) => (a.objetivo - a.ahorrado) - (b.objetivo - b.ahorrado))[0];
    if (meta) frases.push(`Te faltan ${Util.euros(meta.objetivo - meta.ahorrado)} para «${e(meta.nombre)}».`);
    if (!excesos.length && v.total > 0 && margen > 0) frases.unshift('Vas dentro del presupuesto en todas las categorías.');
    return frases.join(' ');
  }

  // El mes día a día: una barra por día con lo gastado. Los días que faltan se quedan en un punto.
  const fmtDia = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  function mesPorDias(v, hoy) {
    const n = Util.diasDelMes(v.mes);
    const dias = Array.from({ length: n }, (_, i) => {
      const fecha = `${v.mes}-${String(i + 1).padStart(2, '0')}`;
      const suyos = v.gastos.filter((g) => g.fecha === fecha);
      return { fecha, i, total: suma(suyos, 'importe'), conceptos: suyos.map((g) => g.concepto).join(', ') };
    });
    const max = Math.max(...dias.map((d) => d.total), 1);
    const barras = dias.map((d) => {
      const futuro = d.fecha > hoy;
      const nombre = d.fecha === hoy ? 'Hoy' : fmtDia.format(new Date(`${d.fecha}T12:00:00Z`));
      const datos = futuro && !d.total ? '' : UI.marca({ x: (d.i + 0.5) / n, g: d.total ? Util.euros(d.total) : 'Nada', t: nombre, n: d.conceptos });
      return `<i class="mes-dia ${d.total ? '' : 'cero'} ${futuro ? 'futuro' : ''} ${d.fecha === hoy ? 'es-hoy' : ''}" style="--alto:${(d.total / max * 100).toFixed(1)}%" ${datos}></i>`;
    }).join('');
    return `
      ${UI.explorar({ id: 'mes-dias', lectura: 'lectura-mes', etiqueta: 'Gasto de cada día del mes', n: dias.filter((d) => d.fecha <= hoy || d.total).length, clase: 'mes-dias', cuerpo: `<div class="mes-barras" style="--dias:${n}" aria-hidden="true">${barras}</div>` })}
      <p class="lectura lectura-linea" id="lectura-mes"><span class="lec-n">Recorre las barras para ver cada día.</span></p>`;
  }

  function resumen(v, ctx) {
    const ritmo = v.esActual ? Number(ctx.hoy.slice(8)) / Util.diasDelMes(v.mes) : null;
    return `
      <section class="tarjeta lienzo ancho" aria-labelledby="h-mes">
        <div class="tarjeta-cabecera">
          <h2 id="h-mes">Gastado en ${Util.nombreMes(v.mes)}</h2>
          <div class="navegador">
            <button class="boton-mini" id="btn-mes-anterior" data-accion="mover-mes" data-delta="-1" aria-label="Mes anterior">${icono('anterior')}</button>
            ${v.esActual ? '' : '<button class="boton-texto" id="btn-mes-actual" data-accion="mover-mes" data-delta="0">Este mes</button>'}
            <button class="boton-mini" id="btn-mes-siguiente" data-accion="mover-mes" data-delta="1" aria-label="Mes siguiente" ${v.esActual ? 'disabled' : ''}>${icono('siguiente')}</button>
          </div>
        </div>
        <p class="cifra">${Util.euros(v.total)} <span class="cifra-nota">de ${Util.euros(v.presupuesto)} presupuestados</span></p>
        <div class="con-ritmo" ${ritmo !== null && v.presupuesto ? `style="--ritmo:${(ritmo * 100).toFixed(1)}%"` : ''}>${UI.barra(v.presupuesto ? v.total / v.presupuesto : 0, v.total > v.presupuesto)}</div>
        ${ritmo !== null && v.presupuesto ? '<p class="ritmo-nota">La raya marca por dónde irías gastando lo mismo cada día.</p>' : ''}
        ${v.gastos.length ? mesPorDias(v, ctx.hoy) : ''}
        <p class="consejo">${consejo(v, ctx) || 'Aún no hay gastos este mes. Añade el primero para ver cómo vas.'}</p>
      </section>`;
  }

  function presupuestos(v) {
    const filas = v.porCategoria.map((c) => `
      <li class="fila fila-barra area-${c.area}">
        <div class="fila-cuerpo">
          <p class="fila-titulo"><span>${c.nombre}</span><span class="importe ${c.exceso ? 'vencida' : ''}">${Util.euros(c.gastado)} <span class="tenue">/ ${Util.euros(c.limite)}</span></span></p>
          ${UI.barra(c.limite ? c.gastado / c.limite : 0, c.exceso)}
        </div>
      </li>`).join('');
    return UI.tarjeta({
      id: 'presupuestos', titulo: 'Presupuesto por categoría',
      accion: `<button class="boton-texto" id="btn-anadir-presupuesto" data-accion="anadir" data-tipo="presupuesto">${icono('editar')}Límites</button>`,
      cuerpo: `<ul class="lista">${filas}</ul>`,
    });
  }

  // Último gasto apuntado: el de fecha más reciente y, a igual fecha, el último que se añadió.
  function ultimoGasto(estado) {
    let mejor = null;
    estado.gastos.forEach((g, i) => { if (!mejor || g.fecha > mejor.g.fecha || (g.fecha === mejor.g.fecha && i >= mejor.i)) mejor = { g, i }; });
    return mejor ? mejor.g : null;
  }

  // Gastos de los últimos 60 días agrupados por concepto. «Habituales» son los que se repiten (dos veces o más).
  function gruposDeGastos(estado, hoy) {
    const desde = Util.sumarDias(hoy, -60);
    const grupos = new Map();
    estado.gastos.forEach((g, i) => {
      if (g.fecha > hoy || g.fecha < desde) return;
      const clave = Util.normalizar(g.concepto);
      const grupo = grupos.get(clave) || { clave, veces: 0, ultima: g, orden: i };
      grupo.veces += 1;
      if (g.fecha > grupo.ultima.fecha || (g.fecha === grupo.ultima.fecha && i >= grupo.orden)) { grupo.ultima = g; grupo.orden = i; }
      grupos.set(clave, grupo);
    });
    return [...grupos.values()].sort((a, b) => b.veces - a.veces || b.ultima.fecha.localeCompare(a.ultima.fecha));
  }
  const habitualesGasto = (estado, hoy) => gruposDeGastos(estado, hoy).filter((g) => g.veces >= 2).slice(0, 5);
  const conceptosConocidos = (estado, hoy) => gruposDeGastos(estado, hoy).slice(0, 30).map((g) => g.ultima.concepto);

  // Lo que se sabe de un concepto por lo ya apuntado: su categoría (y, si es idéntico, su último importe).
  function sugerir(estado, texto) {
    const t = Util.normalizar(texto);
    if (t.length < 2) return null;
    let exacta = null, parcial = null;
    estado.gastos.forEach((g, i) => {
      const c = Util.normalizar(g.concepto);
      const masReciente = (x) => !x || g.fecha > x.g.fecha || (g.fecha === x.g.fecha && i >= x.i);
      if (c === t) { if (masReciente(exacta)) exacta = { g, i }; }
      else if (t.length >= 3 && c.startsWith(t)) { if (masReciente(parcial)) parcial = { g, i }; }
    });
    const acierto = exacta || parcial;
    return acierto ? { categoria: acierto.g.categoria, importe: acierto.g.importe, exacta: !!exacta } : null;
  }

  // Al escribir el concepto en el formulario: pone la categoría que usaste la última vez y, si el importe sigue vacío, también el importe.
  function sugerirEnFormulario(input, raiz, estado) {
    const s = sugerir(estado, input.value);
    if (!s) return;
    const categoria = raiz.querySelector('#c-categoria');
    if (categoria && !categoria.dataset.manual && Datos.CATEGORIAS[s.categoria]) categoria.value = s.categoria;
    const importe = raiz.querySelector('#c-importe');
    if (s.exacta && importe && importe.value === '') importe.value = s.importe;
  }

  const categoriaInicial = (estado) => (ultimoGasto(estado) ? ultimoGasto(estado).categoria : 'otros');

  function gastos(v, { estado, hoy }) {
    const filas = v.gastos.map((g) => `
      <li class="fila">
        <div class="fila-cuerpo">
          <p class="fila-titulo"><span>${e(g.concepto)}</span><span class="importe">${Util.euros(g.importe)}</span></p>
          <p class="fila-meta">${UI.etiqueta(CATEGORIAS[g.categoria].nombre, CATEGORIAS[g.categoria].area)}<span>${Util.fechaCorta(g.fecha)}${g.fecha === hoy ? ' · hoy' : ''}</span></p>
        </div>
        <div class="fila-acciones">
          <button class="boton-mini" id="rep-gasto-${g.id}" data-accion="gas-repetir" data-id="${g.id}" aria-label="Repetir hoy: ${e(g.concepto)}">${icono('repetir')}</button>
          ${UI.botonEditar('gasto', g.id, g.concepto)}
          ${UI.botonBorrar('gastos', g.id, g.concepto, 'Gasto eliminado.', 'btn-anadir-gasto')}
        </div>
      </li>`).join('');
    const habit = habitualesGasto(estado, hoy);
    return UI.tarjeta({
      id: 'gastos', titulo: `Gastos · ${v.gastos.length}`,
      accion: `<div class="navegador">${ultimoGasto(estado) ? `<button class="boton-texto" id="btn-repetir-gasto" data-accion="gas-repetir" aria-label="Repetir hoy el último gasto">${icono('repetir')}Último</button>` : ''}${UI.botonAnadir('gasto', 'Gasto')}</div>`,
      cuerpo: `
        ${habit.length ? `
          <div class="habituales" role="group" aria-label="Gastos habituales">
            <p class="titulo-seccion">Habituales · un toque y se apunta hoy</p>
            <div class="ejemplos">
              ${habit.map((h, i) => `<button class="pastilla" id="gh-${i}" data-accion="gas-habitual" data-clave="${e(h.clave)}" aria-label="Apuntar hoy: ${e(h.ultima.concepto)}, ${Util.euros(h.ultima.importe)}">${icono('mas')}${e(h.ultima.concepto)} · ${Util.euros(h.ultima.importe)}</button>`).join('')}
            </div>
          </div>` : ''}
        ${filas ? `<ul class="lista">${filas}</ul>` : UI.vacio('No hay gastos en este mes. Apunta uno con «Gasto» y se sumará a su categoría.')}`,
    });
  }

  function metas({ estado }) {
    const filas = estado.metas.map((m) => {
      const f = m.objetivo ? m.ahorrado / m.objetivo : 0;
      return `
      <li class="fila fila-barra area-salud">
        <div class="fila-cuerpo">
          <p class="fila-titulo"><span>${e(m.nombre)}</span><span class="importe">${Math.round(Util.limitar(f) * 100)} %</span></p>
          ${UI.barra(f)}
          <p class="fila-meta"><span>${Util.euros(m.ahorrado)} de ${Util.euros(m.objetivo)}</span>${f >= 1 ? '<span class="etiqueta plana area-salud">Conseguida</span>' : `<span>Faltan ${Util.euros(m.objetivo - m.ahorrado)}</span>`}</p>
        </div>
        <div class="fila-acciones">
          <button class="boton-mini" id="ap-meta-${m.id}" data-accion="editar" data-form="aportacion" data-id="${m.id}" aria-label="Aportar a: ${e(m.nombre)}">${icono('mas')}</button>
          ${UI.botonEditar('meta', m.id, m.nombre)}
          ${UI.botonBorrar('metas', m.id, m.nombre, 'Meta eliminada.', 'btn-anadir-meta')}
        </div>
      </li>`;
    }).join('');
    return UI.tarjeta({
      id: 'metas', titulo: 'Metas de ahorro', accion: UI.botonAnadir('meta', 'Meta'),
      cuerpo: filas ? `<ul class="lista">${filas}</ul>` : UI.vacio('Sin metas todavía. Crea una, por ejemplo «Vacaciones», y ve sumando aportaciones.'),
    });
  }

  function pagosFijos({ estado, hoy }) {
    const filas = estado.pagosFijos
      .map((p) => ({ ...p, proximo: Util.proximoDia(p.dia, hoy) }))
      .sort((a, b) => a.proximo.localeCompare(b.proximo))
      .map((p) => {
        const dias = Util.diasEntre(hoy, p.proximo);
        return `
        <li class="fila">
          ${UI.iconoFila('repetir', 'dinero')}
          <div class="fila-cuerpo">
            <p class="fila-titulo"><span>${e(p.nombre)}</span><span class="importe">${Util.euros(p.importe)}</span></p>
            <p class="fila-meta"><span>Cada día ${e(p.dia)}</span><span>·</span><span ${dias <= 1 ? 'class="vencida"' : ''}>${Util.plazo(p.proximo, hoy)}, ${Util.fechaCorta(p.proximo)}</span></p>
          </div>
          <div class="fila-acciones">
            ${UI.botonEditar('pagoFijo', p.id, p.nombre)}
            ${UI.botonBorrar('pagosFijos', p.id, p.nombre, 'Pago fijo eliminado.', 'btn-anadir-pagoFijo')}
          </div>
        </li>`;
      }).join('');
    return UI.tarjeta({
      id: 'pagos', titulo: 'Pagos fijos', accion: UI.botonAnadir('pagoFijo', 'Pago fijo'),
      cuerpo: filas
        ? `<ul class="lista">${filas}</ul><p class="ayuda pie-tarjeta">Cuando falten 7 días o menos aparecen solos en los avisos del Inicio.</p>`
        : UI.vacio('Añade el alquiler, las suscripciones o cualquier cobro mensual y te avisaremos una semana antes.'),
    });
  }

  function pintar(ctx) {
    const v = vista(ctx);
    return `
      ${UI.cabecera({ titulo: 'Finanzas', subtitulo: 'Presupuesto, ahorro y pagos', accion: UI.botonPrincipal('gasto', 'Gasto') })}
      <div class="rejilla">
        ${resumen(v, ctx)}
        ${presupuestos(v)}
        ${gastos(v, ctx)}
        ${metas(ctx)}
        ${pagosFijos(ctx)}
        <a class="acceso acceso-ancho ancho" id="btn-viajes" href="#/viajes">
          <span class="fila-icono area-personal">${icono('viaje')}</span>
          <span class="acceso-texto"><span>Viajes</span><span class="tenue">Presupuesto de un viaje y cuentas entre quienes vais</span></span>
          ${icono('siguiente')}
        </a>
      </div>`;
  }

  // Para el Inicio: lo gastado este mes frente al presupuesto.
  function resumenInicio({ estado, hoy }) {
    const v = vista({ estado, ui: {}, hoy });
    return { total: v.total, presupuesto: v.presupuesto };
  }

  // Acciones de un toque (las pide app.js con data-accion="gas-…").
  function accion(nombre, d, el, ctx, app) {
    const { estado, hoy, ui } = ctx;
    let g = null;
    if (nombre === 'gas-repetir') g = d.id ? estado.gastos.find((x) => x.id === d.id) : ultimoGasto(estado);
    else if (nombre === 'gas-habitual') g = (habitualesGasto(estado, hoy).find((h) => h.clave === d.clave) || {}).ultima;
    if (!g) return app.tostada('No hay ningún gasto que repetir.');
    estado.gastos.push({ id: Util.nuevoId(), concepto: g.concepto, importe: g.importe, fecha: hoy, categoria: g.categoria });
    ui.mes = null;   // se vuelve al mes actual para ver el gasto nuevo
    app.guardar();
    app.pintar({ foco: el.id });
    return app.tostada(`${g.concepto}: ${Util.euros(g.importe)} apuntados hoy en ${Datos.CATEGORIAS[g.categoria].nombre}.`);
  }

  return { pintar, resumenInicio, accion, sugerirEnFormulario, conceptosConocidos, categoriaInicial };
})();

// ----- Formularios de Finanzas -----
Formularios.gasto = {
  nombre: 'gasto', coleccion: 'gastos',
  campos(d, { estado, hoy }) {
    const concepto = d.concepto ?? d.titulo ?? '';
    const conocidos = Modulos.finanzas.conceptosConocidos(estado, hoy);
    const elegida = d.categoria || Modulos.finanzas.categoriaInicial(estado);
    return `
      ${UI.cantidad('importe', 'Importe (€)', d.importe, { min: 0.01, paso: 0.01 })}
      ${UI.campo('c-titulo', 'Concepto', `<input id="c-titulo" name="titulo" maxlength="120" autocomplete="off" list="lista-conceptos" data-sugerir="categoria" placeholder="Opcional: supermercado" value="${UI.e(concepto)}">`, 'Si lo dejas vacío, se usa el nombre de la categoría.')}
      <datalist id="lista-conceptos">${conocidos.map((n) => `<option value="${UI.e(n)}"></option>`).join('')}</datalist>
      ${UI.dosColumnas(
        UI.campo('c-categoria', 'Categoría', `<select id="c-categoria" name="categoria" ${d.categoria ? 'data-manual="1"' : ''}>${UI.opciones(Datos.CATEGORIAS, elegida)}</select>`),
        UI.fecha('fecha', 'Fecha', d.fecha || hoy))}`;
  },
  guardar(d, existente, { estado }) {
    const concepto = (d.titulo || '').trim() || Datos.CATEGORIAS[d.categoria].nombre;
    const campos = { concepto, importe: Math.round(Number(d.importe) * 100) / 100, fecha: d.fecha, categoria: d.categoria };
    if (existente) { Object.assign(existente, campos); return 'Gasto actualizado.'; }
    estado.gastos.push({ id: Util.nuevoId(), ...campos });
    return `Gasto de ${Util.euros(campos.importe)} apuntado en ${Datos.CATEGORIAS[campos.categoria].nombre}.`;
  },
};

Formularios.presupuesto = {
  titulo: 'Límites mensuales',
  campos(d, { estado }) {
    return `
      <p class="ayuda">Lo máximo que quieres gastar al mes en cada categoría.</p>
      <div class="campos-2">
        ${Object.entries(Datos.CATEGORIAS).map(([clave, c]) => UI.cantidad(`lim-${clave}`, `${c.nombre} (€)`, estado.presupuestos[clave], { min: 0, paso: 1 })).join('')}
      </div>`;
  },
  guardar(d, existente, { estado }) {
    for (const clave of Object.keys(Datos.CATEGORIAS)) estado.presupuestos[clave] = Math.max(0, Number(d[`lim-${clave}`]) || 0);
    return 'Límites actualizados.';
  },
};

Formularios.meta = {
  nombre: 'meta', coleccion: 'metas',
  campos(d) {
    return `
      ${UI.texto('titulo', 'Meta', d.nombre, { marcador: 'Por ejemplo: vacaciones', max: 60 })}
      ${UI.dosColumnas(UI.cantidad('objetivo', 'Objetivo (€)', d.objetivo, { min: 1, paso: 1 }), UI.cantidad('ahorrado', 'Ya ahorrado (€)', d.ahorrado ?? 0, { min: 0, paso: 1 }))}`;
  },
  guardar(d, existente, { estado }) {
    const campos = { nombre: d.titulo, objetivo: Number(d.objetivo), ahorrado: Number(d.ahorrado) || 0 };
    if (existente) { Object.assign(existente, campos); return 'Meta actualizada.'; }
    estado.metas.push({ id: Util.nuevoId(), ...campos });
    return 'Meta creada.';
  },
};

Formularios.aportacion = {
  titulo: 'Aportar a la meta', coleccion: 'metas',
  campos(d) {
    return `
      <p class="ayuda">«${UI.e(d.nombre)}»: llevas ${Util.euros(d.ahorrado)} de ${Util.euros(d.objetivo)}.</p>
      ${UI.cantidad('importe', 'Cantidad a sumar (€)', '', { min: 1, paso: 1 })}`;
  },
  guardar(d, meta) {
    meta.ahorrado = Math.round((meta.ahorrado + Number(d.importe)) * 100) / 100;
    return meta.ahorrado >= meta.objetivo ? `Meta «${meta.nombre}» conseguida.` : `Sumados ${Util.euros(Number(d.importe))}. Faltan ${Util.euros(meta.objetivo - meta.ahorrado)}.`;
  },
};

Formularios.pagoFijo = {
  nombre: 'pago fijo', coleccion: 'pagosFijos',
  campos(d) {
    return `
      ${UI.texto('titulo', 'Pago', d.nombre, { marcador: 'Por ejemplo: alquiler', max: 60 })}
      ${UI.dosColumnas(UI.cantidad('importe', 'Importe (€)', d.importe, { min: 0.01, paso: 0.01 }), UI.cantidad('dia', 'Día del mes', d.dia ?? 1, { min: 1, max: 31, paso: 1 }))}`;
  },
  guardar(d, existente, { estado }) {
    const campos = { nombre: d.titulo, importe: Math.round(Number(d.importe) * 100) / 100, dia: Math.round(Util.limitar(Number(d.dia), 1, 31)) };
    if (existente) { Object.assign(existente, campos); return 'Pago fijo actualizado.'; }
    estado.pagosFijos.push({ id: Util.nuevoId(), ...campos });
    return 'Pago fijo añadido.';
  },
};
