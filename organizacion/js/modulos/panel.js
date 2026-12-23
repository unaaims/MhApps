// Panel de Vida: lo que toca hoy, secciones, agenda, tareas, avisos y calendario.
Modulos.inicio = (() => {
  const { e, icono } = UI;
  const { AREAS, PRIORIDADES, TIPOS_AVISO, Fuentes } = Datos;
  const ORDEN_PRIORIDAD = { alta: 0, media: 1, baja: 2 };
  const AREA_AVISO = { pago: 'dinero', cita: 'salud', documento: 'personal' };

  // Datos derivados que necesita el panel.
  function vista({ estado, ui, hoy }) {
    const f = estado.fuentes;
    const visible = (x) => x.origen === 'manual' || !!f[x.origen];
    const porHora = (a, b) => a.hora.localeCompare(b.hora);
    const tareas = estado.tareas.filter(visible);
    const pendientes = tareas.filter((t) => !t.hecha).sort((a, b) =>
      (a.limite || '9999').localeCompare(b.limite || '9999') || ORDEN_PRIORIDAD[a.prioridad] - ORDEN_PRIORIDAD[b.prioridad]);
    const diaAgenda = Util.sumarDias(hoy, ui.diaAgenda || 0);
    return {
      diaAgenda,
      eventosHoy: estado.eventos.filter((x) => x.fecha === hoy && visible(x)).sort(porHora),
      eventosAgenda: estado.eventos.filter((x) => x.fecha === diaAgenda && visible(x)).sort(porHora),
      tareas, pendientes,
      vencidas: pendientes.filter((t) => t.limite && t.limite < hoy),
      delDia: tareas.filter((t) => t.limite === hoy || (t.hecha && t.completadaEl === hoy)),
      avisos: Datos.avisosProximos(estado, hoy, 7),
      correos: f.correo ? estado.correos : [],
    };
  }


  const textoAvisos = () => ({
    pendiente: '<button class="boton-texto" id="rec-activar-avisos" data-accion="rec-avisos">Activar avisos en este dispositivo</button>',
    activados: {
      push: `<span class="ayuda">Avisos activados: a su hora te aviso aunque la app esté cerrada, y repito cada hora y media hasta que lo marques. ${Recordatorios.origen() === 'nube'
        ? 'El servicio de avisos solo guarda las horas, no los nombres.' : 'Salen del PC: tiene que estar encendido.'}</span> <button class="boton-texto" id="rec-probar-aviso" data-accion="rec-probar">Probar aviso</button>`,
      local: Recordatorios.pushPosible()
        ? '<span class="ayuda">Ahora solo te aviso con la app abierta.</span> <button class="boton-texto" id="rec-activar-push" data-accion="rec-avisos">Avisarme también con la app cerrada</button>'
        : '<span class="ayuda">Avisos activados, solo con la app abierta: en esta versión no hay un servicio que los envíe con la app cerrada.</span>',
    }[Recordatorios.modoAvisos()],
    bloqueados: '<span class="ayuda">Los avisos están bloqueados para esta app. Se cambia en los ajustes del navegador o del móvil.</span>',
    'no-disponible': '<span class="ayuda">Para recibir avisos en el iPhone, instala la app en la pantalla de inicio y vuelve a abrir esta pantalla.</span>',
  }[Recordatorios.estadoAvisos()]);

  // La agenda del día: eventos y recordatorios diarios en una sola lista, por hora, con su barra de progreso.
  function agenda(v, { estado, ui, hoy, hhmm: ahora }) {
    const desplazamiento = ui.diaAgenda || 0;
    const dia = v.diaAgenda;
    const titulo = desplazamiento === 0 ? 'Agenda de hoy' : desplazamiento === 1 ? 'Agenda de mañana' : desplazamiento === -1 ? 'Agenda de ayer' : `Agenda · ${Util.fechaLarga(dia)}`;
    const items = [
      ...Recordatorios.delDia(estado, dia).map((r) => ({ tipo: 'rec', hora: r.hora, hecho: r.hecho, r })),
      ...v.eventosAgenda.map((ev) => ({ tipo: 'ev', hora: ev.hora, hecho: !!ev.hecho, ev })),
    ].sort((x, y) => x.hora.localeCompare(y.hora) || (x.tipo === 'rec' ? -1 : 1));

    const filaEvento = (ev) => `
      <li class="fila ${ev.hecho ? 'hecha' : ''}">
        <span class="fila-hora">${e(ev.hora)}</span>
        <div class="fila-cuerpo">
          <p class="fila-titulo">${e(ev.titulo)}</p>
          <p class="fila-meta">${UI.etiqueta(AREAS[ev.area] || ev.area, ev.area)}</p>
        </div>
        <div class="fila-acciones">
          <label class="toque"><input type="checkbox" class="casilla" id="chk-eventos-${ev.id}" data-accion="alternar" data-col="eventos" data-campo="hecho" data-id="${ev.id}" ${ev.hecho ? 'checked' : ''} aria-label="Marcar como hecho: ${e(ev.titulo)}"></label>
          ${UI.botonEditar('evento', ev.id, ev.titulo)}
          ${UI.botonBorrar('eventos', ev.id, ev.titulo, 'Evento eliminado.', 'btn-anadir-evento')}
        </div>
      </li>`;

    const filaRec = (r) => {
      const atrasado = !r.hecho && (dia < hoy || (dia === hoy && r.hora < ahora));
      return `
      <li class="fila fila-rec ${r.hecho ? 'hecha' : ''} ${atrasado ? 'atrasada' : ''}">
        <span class="fila-hora">${e(r.hora)}</span>
        <div class="fila-cuerpo">
          <p class="fila-titulo">${e(r.titulo)}</p>
          <p class="fila-meta">${r.detalle ? `<span>${e(r.detalle)}</span>` : '<span>Recordatorio</span>'}${atrasado ? `<span class="vencida">${dia < hoy ? 'No hecho' : 'Atrasado'}</span>` : ''}</p>
        </div>
        <div class="fila-acciones">
          <label class="toque"><input type="checkbox" class="casilla" id="chk-rec-${r.id}" data-accion="alternar-rec" data-id="${r.id}" data-dia="${dia}" ${r.hecho ? 'checked' : ''} ${dia > hoy ? 'disabled' : ''} aria-label="Marcar como hecho: ${e(r.titulo)}"></label>
          ${UI.botonEditar('recordatorio', r.id, r.titulo)}
          ${UI.botonBorrar('recordatorios', r.id, r.titulo, 'Recordatorio eliminado.', 'btn-anadir-recordatorio')}
        </div>
      </li>`;
    };

    const total = items.length;
    const hechos = items.filter((x) => x.hecho).length;
    const pct = total ? Math.round((hechos / total) * 100) : 0;
    const progreso = total ? `
      <div class="dia-progreso" id="agenda-progreso">
        <p class="dia-progreso-texto"><span>${hechos} de ${total} ${total === 1 ? 'hecho' : 'hechos'}</span><b>${pct}%</b></p>
        <div class="dia-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Progreso del día"><span style="width:${pct}%"></span></div>
      </div>` : '';

    const filas = items.map((x) => (x.tipo === 'rec' ? filaRec(x.r) : filaEvento(x.ev))).join('');
    const sinEventos = desplazamiento !== 0 ? 'No hay nada ese día.' : 'Hoy no hay nada en la agenda. Añade un evento o un recordatorio.';
    return UI.tarjeta({
      id: 'agenda', titulo,
      accion: `
        <div class="navegador">
          <button class="boton-mini" id="btn-dia-anterior" data-accion="mover-dia" data-delta="-1" aria-label="Día anterior">${icono('anterior')}</button>
          ${desplazamiento ? '<button class="boton-texto" id="btn-dia-hoy" data-accion="mover-dia" data-delta="0">Hoy</button>' : ''}
          <button class="boton-mini" id="btn-dia-siguiente" data-accion="mover-dia" data-delta="1" aria-label="Día siguiente">${icono('siguiente')}</button>
          ${UI.botonAnadir('evento', 'Evento')}
        </div>`,
      cuerpo: `
        ${progreso}
        ${filas ? `<ol class="lista">${filas}</ol>` : UI.vacio(sinEventos)}
        <p class="agenda-pie">
          <button class="boton-texto" id="btn-anadir-recordatorio" data-accion="anadir" data-tipo="recordatorio">+ Recordatorio diario</button>
          ${textoAvisos()}
        </p>`,
    });
  }

  // ----- Calendario: próximos eventos de Notion Calendar en una tira horizontal, un día detrás de otro -----
  const DIAS_CALENDARIO = 14;
  const fmtDiaCorto = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const hhmm = (iso) => iso.slice(11, 16);
  const nombreDia = (fecha, hoy) => {
    const n = Util.diasEntre(hoy, fecha);
    return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : fmtDiaCorto.format(new Date(`${fecha}T12:00:00Z`));
  };

  function tarjetaEvento(ev, fecha, ahora) {
    const cuando = ev.todoElDia
      ? (ev.fin > fecha ? `Hasta el ${Util.fechaCorta(ev.fin)}` : 'Todo el día')
      : ev.propio ? hhmm(ev.inicio) : `${hhmm(ev.inicio)}–${hhmm(ev.fin)}`;
    const enCurso = !ev.todoElDia && ev.inicio <= ahora;
    return `
      <li class="cal-evento area-${e(ev.color)}">
        <p class="cal-hora">${cuando}${enCurso ? ' · ahora' : ''}</p>
        <p class="cal-titulo">${e(ev.titulo)}</p>
        <p class="cal-meta">${e(ev.calendario)}${ev.lugar ? ` · ${e(ev.lugar)}` : ''}</p>
      </li>`;
  }

  // Todas las clases de un día caben en una sola tarjeta; al pulsarla se despliegan debajo.
  function tarjetaClases(clases, fecha, abierta) {
    const asignaturas = [...new Set(clases.map((c) => c.asignatura || c.titulo))];
    return `
      <li>
        <button class="cal-evento cal-clases area-trabajo" id="cal-clases-${fecha}" data-accion="ver-clases" data-dia="${fecha}" aria-expanded="${abierta}" aria-controls="cal-detalle">
          <span class="cal-hora">${hhmm(clases[0].inicio)}–${hhmm(clases[clases.length - 1].fin)}</span>
          <span class="cal-titulo">${Util.plural(clases.length, 'clase', 'clases')}</span>
          <span class="cal-meta">${e(asignaturas.join(' · '))}</span>
        </button>
      </li>`;
  }

  function detalleClases(clases, fecha, hoy) {
    const filas = clases.map((c) => `
      <li class="fila">
        <span class="fila-hora ancha">${hhmm(c.inicio)}–${hhmm(c.fin)}</span>
        <div class="fila-cuerpo">
          <p class="fila-titulo"><span>${e(c.asignatura || c.titulo)}${c.tipo ? ` · ${e(c.tipo)}` : ''}</span>${c.lugar ? `<span class="importe">Aula ${e(c.lugar)}</span>` : ''}</p>
          <p class="fila-meta"><span>${e(c.titulo)}${c.grupo ? ` · grupo ${e(c.grupo)}` : ''}${c.sesion ? ` · sesión ${c.sesion}` : ''}</span></p>
        </div>
      </li>`).join('');
    const dia = nombreDia(fecha, hoy);
    return `
      <div class="cal-detalle" id="cal-detalle">
        <div class="tarjeta-cabecera">
          <h3 class="titulo-seccion">Clases · ${dia === 'Hoy' || dia === 'Mañana' ? dia.toLowerCase() : Util.fechaLarga(fecha)}</h3>
          <button class="boton-texto" id="cal-cerrar" data-accion="ver-clases" data-dia="${fecha}">Cerrar</button>
        </div>
        <ol class="lista">${filas}</ol>
      </div>`;
  }

  function calendario({ estado, ui, hoy, hhmm: horaActual }) {
    // Además de Notion Calendar, salen los eventos que añades tú en la app (no los de ejemplo ni los ya hechos).
    const propios = estado.eventos.filter((x) => x.origen === 'manual' && !x.hecho);
    const dias = Calendario.proximos(hoy, horaActual, DIAS_CALENDARIO, propios);
    const ahora = `${hoy}T${horaActual}`;
    const { actualizado } = Calendario.estado;
    const abierto = dias.find((d) => d.fecha === ui.clasesDia)?.elementos.find((x) => x.clases);
    const tira = dias.map((d) => `
      <div class="cal-dia ${d.fecha === hoy ? 'cal-hoy' : ''}" role="group" aria-label="${nombreDia(d.fecha, hoy)}">
        <p class="cal-fecha" aria-hidden="true">${nombreDia(d.fecha, hoy)}</p>
        <ul class="cal-eventos">
          ${d.elementos.map((x) => (x.clases ? tarjetaClases(x.clases, d.fecha, d.fecha === ui.clasesDia) : tarjetaEvento(x.evento, d.fecha, ahora))).join('')}
        </ul>
      </div>`).join('');
    const vacio = actualizado
      ? `No hay nada en tu calendario en los próximos ${DIAS_CALENDARIO} días.`
      : 'Aún no se han cargado los eventos de Notion Calendar. Los eventos que añadas en la app aparecerán aquí.';
    return UI.tarjeta({
      id: 'calendario', titulo: 'Calendario', clase: 'ancho',
      accion: actualizado ? `<span class="ayuda" id="cal-actualizado">Actualizado ${Util.relativa(actualizado.slice(0, 10), hoy)}, ${hhmm(actualizado)}</span>` : '',
      cuerpo: dias.length
        ? `<div class="cal-tira" id="cal-tira" tabindex="0" role="group" aria-label="Próximos eventos. Desliza en horizontal para ver más días.">${tira}</div>
           ${abierto ? detalleClases(abierto.clases, ui.clasesDia, hoy) : ''}`
        : UI.vacio(vacio),
    });
  }

  function textoLimite(t, hoy) {
    if (!t.limite) return '';
    if (t.hecha) return `<span>Fecha: ${Util.relativa(t.limite, hoy)}</span>`;
    if (t.limite < hoy) return `<span class="vencida">Venció ${Util.relativa(t.limite, hoy)}</span>`;
    return `<span>Para ${Util.relativa(t.limite, hoy)}</span>`;
  }

  function filaTarea(t, hoy) {
    return `
      <li class="fila ${t.hecha ? 'hecha' : ''}">
        <label class="toque"><input type="checkbox" class="casilla" id="chk-tareas-${e(t.id)}" data-accion="alternar" data-col="tareas" data-campo="hecha" data-id="${e(t.id)}" ${t.hecha ? 'checked' : ''} aria-label="Completar: ${e(t.titulo)}"></label>
        <div class="fila-cuerpo">
          <p class="fila-titulo">${e(t.titulo)}</p>
          <p class="fila-meta">
            ${UI.etiqueta(AREAS[t.area] || t.area, t.area)}
            ${t.prioridad === 'alta' ? '<span class="etiqueta plana prio-alta">Prioridad alta</span>' : `<span>Prioridad ${e((PRIORIDADES[t.prioridad] || t.prioridad).toLowerCase())}</span>`}
            ${textoLimite(t, hoy)}
          </p>
        </div>
        <div class="fila-acciones">
          ${UI.botonEditar('tarea', t.id, t.titulo)}
          ${UI.botonBorrar('tareas', t.id, t.titulo, 'Tarea eliminada.', 'tarea-rapida')}
        </div>
      </li>`;
  }

  function tareas(v, { ui, hoy }) {
    const hechas = v.tareas.filter((t) => t.hecha);
    return UI.tarjeta({
      id: 'tareas', titulo: 'Tareas', accion: UI.botonAnadir('tarea', 'Con detalles'),
      cuerpo: `
        <form class="entrada-rapida" data-rapida="tarea" novalidate>
          <label class="oculto-visual" for="tarea-rapida">Nueva tarea</label>
          <input id="tarea-rapida" name="titulo" maxlength="120" autocomplete="off" placeholder="Escribe una tarea y pulsa Intro" enterkeyhint="done">
          <button type="submit" class="boton-mini" aria-label="Añadir tarea">${icono('mas')}</button>
        </form>
        ${v.pendientes.length
          ? `<ul class="lista">${v.pendientes.map((t) => filaTarea(t, hoy)).join('')}</ul>`
          : UI.vacio(v.tareas.length ? 'Todo hecho. No queda nada pendiente.' : 'Aún no hay tareas. Escribe la primera aquí arriba.')}
        ${hechas.length ? `
          <details class="completadas" id="completadas" ${ui.completadasAbiertas ? 'open' : ''}>
            <summary>Completadas (${hechas.length})</summary>
            <ul class="lista">${hechas.map((t) => filaTarea(t, hoy)).join('')}</ul>
          </details>` : ''}`,
    });
  }

  function avisos(v, { hoy }) {
    const filas = v.avisos.map((a) => {
      const dias = Util.diasEntre(hoy, a.fecha);
      const manual = a.origen === 'manual';
      return `
      <li class="fila">
        ${UI.iconoFila(a.tipo, AREA_AVISO[a.tipo] || 'personal')}
        <div class="fila-cuerpo">
          <p class="fila-titulo">${e(a.titulo)}</p>
          <p class="fila-meta">
            <span>${e(TIPOS_AVISO[a.tipo] || a.tipo)}${a.importe ? ` · ${Util.euros(a.importe)}` : ''}</span><span>·</span>
            <span ${dias <= 1 ? 'class="vencida"' : ''}>${Util.plazo(a.fecha, hoy)}, ${Util.fechaCorta(a.fecha)}</span>
          </p>
        </div>
        <div class="fila-acciones">
          ${manual
            ? UI.botonEditar('aviso', a.id, a.titulo) + UI.botonBorrar('avisos', a.id, a.titulo, 'Aviso eliminado.', 'btn-anadir-aviso')
            : `<a class="boton-mini" href="#/${a.origen}" aria-label="Ver en ${a.origen === 'finanzas' ? 'Finanzas' : 'Documentos'}: ${e(a.titulo)}">${icono('siguiente')}</a>`}
        </div>
      </li>`;
    }).join('');
    return UI.tarjeta({
      id: 'avisos', titulo: 'Avisos y vencimientos · 7 días', accion: UI.botonAnadir('aviso', 'Aviso'),
      cuerpo: filas ? `<ul class="lista">${filas}</ul>` : UI.vacio('Nada vence en los próximos 7 días. Los pagos fijos y los documentos con fecha aparecerán aquí solos.'),
    });
  }

  // ----- Hoy: lo que toca hoy, con hora y sin hora, en un solo bloque -----
  // Eventos de la agenda de hoy y de Notion Calendar. Los de la agenda ya salen de «estado.eventos»; a Calendario no se le pasan
  // para no repetirlos.
  function conHora(v, { hoy, hhmm: ahora }) {
    const items = v.eventosHoy.map((ev) => ({ orden: ev.hora, hora: ev.hora, fin: '', titulo: ev.titulo, meta: AREAS[ev.area] || ev.area, area: ev.area, hecho: ev.hecho }));
    const dia = Calendario.proximos(hoy, ahora, 0, []).find((d) => d.fecha === hoy);
    for (const x of dia ? dia.elementos : []) {
      if (x.clases) {
        const c = x.clases;
        items.push({
          orden: hhmm(c[0].inicio), hora: hhmm(c[0].inicio), fin: hhmm(c[c.length - 1].fin), titulo: Util.plural(c.length, 'clase', 'clases'),
          meta: [...new Set(c.map((k) => k.asignatura || k.titulo))].join(' · '), area: 'trabajo', clases: true,
        });
      } else {
        const ev = x.evento;
        items.push({
          orden: ev.todoElDia ? '' : hhmm(ev.inicio), hora: ev.todoElDia ? 'Todo el día' : hhmm(ev.inicio), fin: ev.todoElDia ? '' : hhmm(ev.fin),
          titulo: ev.titulo, meta: `${ev.calendario}${ev.lugar ? ` · ${ev.lugar}` : ''}`, area: ev.color,
          enCurso: !ev.todoElDia && ev.inicio <= `${hoy}T${ahora}`,
        });
      }
    }
    return items.sort((a, b) => a.orden.localeCompare(b.orden));
  }

  const filaHora = (x, i, siguiente) => `
    <li class="hoy-fila area-${e(x.area)} ${x.hecho ? 'hecha' : ''}" data-i="${i}" ${x === siguiente ? 'data-siguiente' : ''}>
      <span class="hoy-hora ${x.hora.length > 5 ? 'dia' : ''}">${e(x.hora)}${x.fin ? `<small>${e(x.fin)}</small>` : ''}</span>
      <div class="fila-cuerpo">
        <p class="fila-titulo"><span>${e(x.titulo)}${x.enCurso ? '<span class="hoy-ahora">Ahora</span>' : ''}</span></p>
        <p class="fila-meta">${e(x.meta)}</p>
      </div>
    </li>`;

  // «En 25 min», «En 3 h 10 min», «Hace 2 h»: cuánto falta (o hace) para una hora de hoy.
  function distancia(hora, ahora) {
    const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    const n = min(hora) - min(ahora);
    if (n === 0) return 'Ahora mismo';
    const h = Math.floor(Math.abs(n) / 60);
    const m = Math.abs(n) % 60;
    return `${n > 0 ? 'En' : 'Hace'} ${[h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ')}`;
  }

  // La línea del día: lo que tiene hora, colocado a escala, con lo que ya ha pasado del día relleno.
  // Arriba van los eventos y debajo, más pequeños, los recordatorios.
  function lineaDelDia(horas, { estado, hoy, hhmm: ahora }) {
    const enHoras = (h) => Number(h.slice(0, 2)) + Number(h.slice(3, 5)) / 60;
    const eventos = horas.map((x, i) => ({ ...x, i })).filter((x) => x.orden);
    const recs = Recordatorios.delDia(estado, hoy);
    const todas = [...eventos.map((x) => enHoras(x.orden)), ...recs.map((r) => enHoras(r.hora)), enHoras(ahora)];
    const desde = Math.min(7, Math.floor(Math.min(...todas)));
    const hasta = 24;
    const pos = (h) => (h - desde) / (hasta - desde);
    const pct = (h) => `${(pos(h) * 100).toFixed(2)}%`;
    const marcas = eventos.map((x) => {
      const ini = enHoras(x.orden);
      const fin = x.fin && x.fin > x.orden ? enHoras(x.fin) : 0;
      const nota = [x.hecho ? 'Hecho' : distancia(x.orden, ahora), x.meta].join(' · ');
      return `<i class="linea-ev ${x.hecho ? 'hecha' : ''} ${fin ? 'dura' : ''}" style="left:${pct(ini)}${fin ? `;width:${((fin - ini) / (hasta - desde) * 100).toFixed(2)}%` : ''}" ${UI.marca({ x: pos(ini), g: x.hora, t: x.titulo, n: nota, i: x.i })}></i>`;
    }).join('') + recs.map((r) => {
      const ini = enHoras(r.hora);
      const nota = r.hecho ? 'Recordatorio hecho' : r.hora < ahora ? 'Recordatorio atrasado' : `${distancia(r.hora, ahora)} · Recordatorio`;
      return `<i class="linea-rec ${r.hecho ? 'hecha' : ''}" style="left:${pct(ini)}" ${UI.marca({ x: pos(ini), g: r.hora, t: r.titulo, n: nota })}></i>`;
    }).join('');
    const rotulos = [8, 12, 16, 20].map((h) => `<span style="left:${pct(h)}">${h}</span>`).join('');
    return UI.explorar({
      id: 'linea-dia', lectura: 'lectura-hoy', etiqueta: 'La línea del día', n: eventos.length + recs.length, clase: 'linea',
      cuerpo: `<div class="linea-pista" aria-hidden="true"><b class="linea-pasado" style="width:${pct(enHoras(ahora))}"></b>${marcas}<b class="linea-ahora" style="left:${pct(enHoras(ahora))}"></b></div><div class="linea-horas" aria-hidden="true">${rotulos}</div>`,
    });
  }

  // Lo que no puede esperar: tareas vencidas, de hoy o de prioridad alta, recordatorios atrasados y los avisos de hoy y mañana.
  // (El entreno que toca está en el «Hoy» de MhFitness.)
  function filaHoyTarea(t, hoy) {
    const venc = t.limite && t.limite < hoy;
    return `
      <li class="fila ${t.hecha ? 'hecha' : ''}">
        <label class="toque"><input type="checkbox" class="casilla" id="hoy-chk-${t.id}" data-accion="alternar" data-col="tareas" data-campo="hecha" data-id="${t.id}" ${t.hecha ? 'checked' : ''} aria-label="Completar: ${e(t.titulo)}"></label>
        <div class="fila-cuerpo">
          <p class="fila-titulo">${e(t.titulo)}</p>
          <p class="fila-meta">
            ${venc ? `<span class="vencida">Venció ${Util.relativa(t.limite, hoy)}</span>` : t.limite === hoy ? '<span>Para hoy</span>' : '<span class="etiqueta plana prio-alta">Prioridad alta</span>'}
            ${UI.etiqueta(AREAS[t.area] || t.area, t.area)}
          </p>
        </div>
      </li>`;
  }

  function hoyBloque(v, ctx) {
    const { hoy, hhmm: ahora } = ctx;
    const horas = conHora(v, ctx);
    const urgentes = v.pendientes.filter((t) => (t.limite && t.limite <= hoy) || t.prioridad === 'alta');
    const avisosCerca = v.avisos.filter((a) => Util.diasEntre(hoy, a.fecha) <= 1);
    const visibles = urgentes.slice(0, 5);
    const resto = urgentes.length - visibles.length;

    const nPend = v.pendientes.length;
    const nVenc = v.vencidas.length;
    const nDia = v.delDia.length;
    const hechasDia = v.delDia.filter((t) => t.hecha).length;
    const pct = nDia ? Math.round((hechasDia / nDia) * 100) : 0;

    // Frase de resumen generada con plantilla a partir de lo que hay hoy.
    const siguiente = horas.find((x) => !x.hecho && x.orden && x.orden >= ahora);
    const frases = [];
    if (urgentes.length) frases.push(`Te quedan ${Util.plural(urgentes.length, 'tarea', 'tareas')} que no pueden esperar${nVenc ? `, ${nVenc === 1 ? '1 ya vencida' : `${nVenc} ya vencidas`}` : ''}.`);
    else if (nPend) frases.push(`Tienes ${Util.plural(nPend, 'tarea pendiente', 'tareas pendientes')}, ninguna urgente.`);
    else frases.push('No te queda ninguna tarea pendiente.');
    if (v.correos.length) frases.push(`Tienes ${Util.plural(v.correos.length, 'correo importante sin leer', 'correos importantes sin leer')}.`);

    const filasHacer = [
      ...visibles.map((t) => filaHoyTarea(t, hoy)),
      ...Recordatorios.atrasados(ctx.estado, hoy, ahora).map((r) => `
        <li class="fila fila-rec atrasada">
          <label class="toque"><input type="checkbox" class="casilla" id="hoy-chk-rec-${r.id}" data-accion="alternar-rec" data-id="${r.id}" data-dia="${hoy}" aria-label="Marcar como hecho: ${e(r.titulo)}"></label>
          <div class="fila-cuerpo">
            <p class="fila-titulo">${e(r.titulo)}</p>
            <p class="fila-meta"><span class="vencida">Atrasado desde las ${e(r.hora)}</span>${r.detalle ? `<span>·</span><span>${e(r.detalle)}</span>` : ''}</p>
          </div>
        </li>`),
      ...avisosCerca.map((a) => `
        <li class="fila">
          ${UI.iconoFila(a.tipo, AREA_AVISO[a.tipo] || 'personal')}
          <div class="fila-cuerpo">
            <p class="fila-titulo">${e(a.titulo)}</p>
            <p class="fila-meta"><span class="vencida">${e(Util.plazo(a.fecha, hoy))}</span>${a.importe ? `<span>·</span><span>${Util.euros(a.importe)}</span>` : ''}</p>
          </div>
        </li>`),
    ].filter(Boolean);

    return `
      <section class="hoy ancho" aria-labelledby="h-hoy">
        <div class="tarjeta lienzo hoy-dia">
        <h2 id="h-hoy">Hoy</h2>
        <p class="lectura" id="lectura-hoy">${siguiente
    ? `<span class="lec-g">${e(siguiente.hora)}</span><span class="lec-t">${e(siguiente.titulo)}</span><span class="lec-n">${distancia(siguiente.orden, ahora)} · ${e(siguiente.meta)}</span>`
    : `<span class="lec-g">Libre</span><span class="lec-t">${horas.length ? 'Ya no te queda nada con hora' : 'Hoy no tienes nada con hora'}</span><span class="lec-n">${horas.length ? 'Lo de hoy está abajo por si quieres repasarlo' : 'Añade un evento y aparecerá en la línea del día'}</span>`}</p>
        ${lineaDelDia(horas, ctx)}
        ${horas.length ? `<ol class="billetes" data-par="linea-dia" aria-label="Con hora">${horas.map((x, i) => filaHora(x, i, siguiente)).join('')}</ol>` : ''}
        <p class="hoy-cifras" aria-label="Resumen de hoy">
          <span data-hoy="eventos"><b>${horas.length}</b> ${horas.length === 1 ? 'evento' : 'eventos'}</span>
          <span data-hoy="pendientes"><b>${nPend}</b> ${nPend === 1 ? 'pendiente' : 'pendientes'}</span>
          <span data-hoy="vencidas" class="${nVenc ? 'alerta' : ''}"><b>${nVenc}</b> ${nVenc === 1 ? 'vencida' : 'vencidas'}</span>
          <span data-hoy="hecho"><b>${pct}%</b> hecho hoy</span>
        </p>
        </div>
        <div class="tarjeta hoy-hacer">
            <h3 class="titulo-tarjeta">Por hacer</h3>
            <p class="ayuda hoy-lead">${frases.join(' ')}</p>
            ${filasHacer.length ? `<ul class="lista">${filasHacer.join('')}</ul>` : UI.vacio('Nada urgente. Lo que venza hoy aparecerá aquí.')}
            ${resto > 0 ? `<p class="ayuda hoy-resto">Y ${Util.plural(resto, 'tarea más', 'tareas más')} en Tareas.</p>` : ''}
        </div>
      </section>`;
  }

  // ----- Secciones: cada una con el dato que más importa hoy -----
  function secciones(v, ctx) {
    const { estado, hoy } = ctx;
    const fila = ({ ruta, nombre, area, ic, dato, sub = '', fraccion = null, exceso = false }) => `
      <li class="fila fila-seccion">
        <a class="seccion area-${area}" id="sec-${ruta}" href="#/${ruta}">
          ${UI.iconoFila(ic, area)}
          <span class="seccion-texto">
            <span class="seccion-nombre">${nombre}</span>
            <span class="seccion-dato">${dato}</span>
            ${sub ? `<span class="seccion-sub">${sub}</span>` : ''}
            ${fraccion === null ? '' : UI.barra(fraccion, exceso)}
          </span>
          <span class="seccion-flecha" aria-hidden="true">${icono('siguiente')}</span>
        </a>
      </li>`;
    const filas = [];

    const f = Modulos.finanzas.resumenInicio(ctx);
    const margen = Math.round(f.presupuesto - f.total);
    filas.push(fila({
      ruta: 'finanzas', nombre: 'Finanzas', area: 'dinero', ic: 'finanzas',
      dato: !f.presupuesto ? `Gastado <b>${Util.euros(Math.round(f.total))}</b> este mes`
        : margen >= 0 ? `Quedan <b>${Util.euros(margen)}</b> este mes` : `Te has pasado <b>${Util.euros(-margen)}</b> este mes`,
      sub: f.presupuesto ? `Gastado ${Util.euros(Math.round(f.total))} de ${Util.euros(f.presupuesto)}` : 'Sin presupuesto puesto',
      fraccion: f.presupuesto ? f.total / f.presupuesto : 0, exceso: f.presupuesto > 0 && f.total > f.presupuesto,
    }));

    const viaje = estado.viajes.filter((x) => !x.archivado).pop();
    if (viaje) {
      const c = Modulos.viajes.cuentas(viaje);
      const p = c.pagos[0];
      filas.push(fila({
        ruta: 'viajes', nombre: 'Viajes', area: 'hogar', ic: 'viaje', dato: `<b>${e(viaje.nombre)}</b>`,
        sub: p ? `${e(p.de.nombre)} paga a ${e(p.a.nombre)} ${Util.euros(p.importe / 100)}${c.pagos.length > 1 ? ` y ${c.pagos.length - 1} más` : ''}`
          : c.personas.length > 1 ? 'Cuentas al día' : `Gastado ${Util.euros(c.total / 100)}`,
      }));
    }

    const docs = estado.documentos;
    const venceYa = docs.filter((d) => d.vence && d.vence >= hoy).sort((a, b) => a.vence.localeCompare(b.vence))[0];
    filas.push(fila({
      ruta: 'documentos', nombre: 'Documentos', area: 'personal', ic: 'documentos',
      dato: `<b>${Util.plural(docs.length, 'documento', 'documentos')}</b>`,
      sub: venceYa ? `Próximo vencimiento: «${e(venceYa.titulo)}», ${Util.relativa(venceYa.vence, hoy)}` : 'Sin vencimientos próximos',
    }));

    return UI.tarjeta({ id: 'secciones', titulo: 'Tus secciones', cuerpo: `<ul class="lista">${filas.join('')}</ul>` });
  }

  // Las fuentes conectadas viven en Ajustes: son de ejemplo y no hace falta tocarlas a diario.
  function fuentes({ estado }) {
    const AREA = { calendario: 'trabajo', correo: 'hogar', tareas: 'personal' };
    const filas = Object.entries(Fuentes).map(([clave, f]) => {
      const activa = !!estado.fuentes[clave];
      const n = estado[f.coleccion].filter((x) => x.origen === clave).length;
      return `
      <li class="fila">
        ${UI.iconoFila(clave, AREA[clave])}
        <div class="fila-cuerpo">
          <p class="fila-titulo">${f.nombre}</p>
          <p class="fila-meta"><span>${activa ? `Conectado · ${n} de ejemplo` : `Desconectado · ${f.descripcion.toLowerCase()}`}</span></p>
        </div>
        <input type="checkbox" role="switch" class="conmutador" id="f-${clave}" data-accion="alternar-fuente" data-id="${clave}" ${activa ? 'checked' : ''} aria-label="Conectar ${f.nombre}">
      </li>`;
    }).join('');
    return `
      <div class="zona-extra">
        <h3 class="titulo-seccion">Fuentes conectadas</h3>
        <p class="ayuda">Datos de ejemplo, no una conexión real. Desconectar una oculta sus datos; lo que apuntes a mano siempre se ve.</p>
        <ul class="lista">${filas}</ul>
      </div>`;
  }

  // Añadir rápido, siempre a mano justo bajo el saludo.
  function rapido() {
    const botones = [['tarea', 'Tarea', 'tareas', 'personal'], ['evento', 'Evento', 'calendario', 'trabajo'], ['gasto', 'Gasto', 'pago', 'dinero'], ['nota', 'Nota', 'nota', 'hogar']];
    return `
      <section class="rapido" aria-label="Añadir rápido">
        ${botones.map(([tipo, nombre, ic, area]) => `
          <button class="rapido-boton area-${area}" id="btn-rapido-${tipo}" data-accion="anadir" data-tipo="${tipo}" data-rapido="1" aria-label="Añadir ${nombre.toLowerCase()}"><span class="fila-icono">${icono(ic)}</span><span>${nombre}</span></button>`).join('')}
      </section>`;
  }

  function pintar(ctx) {
    const v = vista(ctx);
    const nombre = ctx.estado.ajustes.nombre;
    const saludo = Util.saludo(ctx.hora);
    return `
      ${UI.cabecera({
        titulo: nombre ? `${saludo}, ${e(nombre)}` : saludo,
        subtitulo: Util.fechaLarga(ctx.hoy),
        extra: nombre ? '' : '<p><button class="enlace-nombre" id="btn-nombre" data-accion="ajustes">Añade tu nombre</button></p>',
        accion: UI.botonPrincipal('tarea', 'Añadir', { rapido: true }),
      })}
      ${rapido()}
      <div class="rejilla">
        ${hoyBloque(v, ctx)}
        ${agenda(v, ctx)}
        ${avisos(v, ctx)}
        ${secciones(v, ctx)}
        ${calendario(ctx)}
        ${tareas(v, ctx)}
      </div>`;
  }

  return { pintar, fuentes };
})();

// ----- Formularios del panel -----
Formularios.tarea = {
  nombre: 'tarea', coleccion: 'tareas',
  campos(d) {
    return `
      ${UI.texto('titulo', 'Tarea', d.titulo, { marcador: 'Por ejemplo: pedir cita' })}
      ${UI.dosColumnas(UI.selector('prioridad', 'Prioridad', Datos.PRIORIDADES, d.prioridad || 'media'), UI.selector('area', 'Área', Datos.AREAS, d.area || 'personal'))}
      ${UI.fecha('limite', 'Fecha límite (opcional)', d.limite, { requerido: false })}`;
  },
  guardar(d, existente, { estado }) {
    const campos = { titulo: d.titulo, prioridad: d.prioridad, limite: d.limite || '', area: d.area };
    if (existente) { Object.assign(existente, campos); return 'Tarea actualizada.'; }
    estado.tareas.push({ id: Util.nuevoId(), ...campos, hecha: false, completadaEl: null, origen: 'manual' });
    return 'Tarea añadida.';
  },
};

Formularios.evento = {
  nombre: 'evento', coleccion: 'eventos',
  campos(d, { hoy, hora, ui }) {
    const sugerida = `${String(Math.min(hora + 1, 23)).padStart(2, '0')}:00`;
    return `
      ${UI.texto('titulo', 'Evento', d.titulo, { marcador: 'Por ejemplo: comida con Ana' })}
      ${UI.dosColumnas(
        UI.fecha('fecha', 'Fecha', d.fecha || Util.sumarDias(hoy, ui.diaAgenda || 0)),
        UI.campo('c-hora', 'Hora', `<input id="c-hora" name="hora" type="time" required value="${UI.e(d.hora || sugerida)}">`))}
      ${UI.selector('area', 'Área', Datos.AREAS, d.area || 'personal')}`;
  },
  guardar(d, existente, { estado, hoy }) {
    const campos = { titulo: d.titulo, fecha: d.fecha, hora: d.hora, area: d.area };
    if (existente) { Object.assign(existente, campos); return 'Evento actualizado.'; }
    estado.eventos.push({ id: Util.nuevoId(), ...campos, hecho: false, origen: 'manual' });
    return d.fecha === hoy ? 'Evento añadido a la agenda y al calendario de hoy.' : `Evento guardado para ${Util.relativa(d.fecha, hoy)}. También sale en el calendario.`;
  },
};

Formularios.recordatorio = {
  nombre: 'recordatorio diario', coleccion: 'recordatorios',
  campos(d) {
    return `
      ${UI.texto('titulo', 'Qué hay que hacer', d.titulo, { marcador: 'Por ejemplo: tomar Ventolin' })}
      ${UI.texto('detalle', 'Nota (opcional)', d.detalle, { marcador: 'Por ejemplo: nada más despertar', requerido: false })}
      ${UI.campo('c-hora', 'Hora', `<input id="c-hora" name="hora" type="time" required value="${UI.e(d.hora || '08:00')}">`, 'Se repite todos los días a esta hora.')}`;
  },
  guardar(d, existente, { estado }) {
    const campos = { titulo: d.titulo, detalle: (d.detalle || '').trim(), hora: d.hora };
    if (existente) { Object.assign(existente, campos); return 'Recordatorio actualizado.'; }
    estado.recordatorios.push({ id: Util.nuevoId(), ...campos, activo: true });
    return 'Recordatorio diario añadido: saldrá todos los días.';
  },
};

Formularios.aviso = {
  nombre: 'aviso', coleccion: 'avisos',
  campos(d, { hoy }) {
    return `
      ${UI.texto('titulo', 'Aviso', d.titulo, { marcador: 'Por ejemplo: renovar el carné' })}
      ${UI.dosColumnas(UI.fecha('fecha', 'Fecha', d.fecha || hoy), UI.selector('tipo', 'Tipo', Datos.TIPOS_AVISO, d.tipo || 'cita'))}`;
  },
  guardar(d, existente, { estado, hoy }) {
    const campos = { titulo: d.titulo, fecha: d.fecha, tipo: d.tipo };
    if (existente) Object.assign(existente, campos);
    else estado.avisos.push({ id: Util.nuevoId(), ...campos });
    const dias = Util.diasEntre(hoy, d.fecha);
    return dias >= 0 && dias <= 7 ? (existente ? 'Aviso actualizado.' : 'Aviso añadido.') : 'Aviso guardado. Se mostrará cuando falten 7 días o menos.';
  },
};
