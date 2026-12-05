// MhVida: lo que es solo de esta app. El resto (estado, pintado, diálogos, sincronización…) está en
// comun/js/nucleo.js, que llama a estos ganchos cuando pasa algo que no sabe resolver.
(() => {
  const $ = (selector) => document.querySelector(selector);

  // Todo documento guardado en la app acaba también en la bóveda de Obsidian. No hace falta que sea al
  // momento: se copia en cuanto este dispositivo ve el PC (por ejemplo, al volver a casa con el móvil).
  let copiando = false;
  async function copiarAObsidian(h) {
    if (copiando || !Boveda.estado.disponible) return;
    const pendientes = h.estado().documentos.filter((d) => !d.obsidian && !d.ejemplo);
    if (!pendientes.length) return;
    copiando = true;
    const rutas = [];
    try {
      for (const p of pendientes) {
        const r = await Boveda.crear({ titulo: p.titulo, texto: p.texto, tipo: p.tipo, vence: p.vence, idApp: p.id }, { recargar: false });
        if (!r.ok) break;                                                    // sin conexión: se reintenta la próxima vez
        const doc = h.estado().documentos.find((d) => d.id === p.id);      // el estado puede haber cambiado mientras tanto
        if (doc && !doc.obsidian) { doc.obsidian = r.ruta; rutas.push(r.ruta); }
      }
    } finally {
      copiando = false;
    }
    if (!rutas.length) return;
    await Boveda.cargar();
    h.guardar();
    h.repintarSinMolestar();
    h.tostada(rutas.length === 1 ? `Copiado a Obsidian: ${rutas[0]}` : `${rutas.length} documentos copiados a Obsidian (${Boveda.estado.destino}/).`);
  }

  function tareaRapida(form, h) {
    const titulo = form.elements.titulo.value.trim();
    if (!titulo) return;
    h.estado().tareas.push({ id: Util.nuevoId(), titulo, prioridad: 'media', limite: '', area: 'personal', hecha: false, completadaEl: null, origen: 'manual' });
    h.guardar();
    h.pintar({ foco: 'tarea-rapida' });
    h.tostada('Tarea añadida.');
  }

  // Acciones de los viajes (cuentas entre personas).
  function accionViaje(accion, d, el, h) {
    const { ui } = h;
    const viaje = () => Modulos.viajes.actual(h.contexto());
    switch (accion) {
      case 'borrar-anidado': {   // algo de dentro de un viaje: un gasto o una persona
        const v = viaje();
        if (!v) return true;
        const motivo = Modulos.viajes.impedimento(v, d.lista, d.id);
        if (motivo) { h.tostada(motivo); return true; }
        h.borrarDe(() => h.estado().viajes.find((x) => x.id === v.id)?.[d.lista], d.id, d.msg, d.foco);
        return true;
      }
      case 'marcar-pagado': {   // un pago de las cuentas del viaje que ya se ha hecho
        const v = viaje();
        if (!v) return true;
        v.pagos = v.pagos || [];
        v.pagos.push({ id: Util.nuevoId(), de: d.de, a: d.a, importe: Number(d.centimos) / 100, fecha: h.contexto().hoy });
        h.guardar();
        h.pintar({ foco: 'viaje-pagos' });
        h.tostada('Pago registrado. Las cuentas están al día.');
        return true;
      }
      case 'filtrar-viaje':   // ver solo los gastos que pagó una persona (sin id: todos)
        ui.viajeFiltro = { ...(ui.viajeFiltro || {}), persona: d.id || null };
        h.pintar({ foco: el.id });
        return true;
      case 'ordenar-viaje':
        ui.viajeFiltro = { ...(ui.viajeFiltro || {}), orden: d.orden };
        h.pintar({ foco: el.id });
        return true;
      case 'alternar-directas':   // pagos simplificados <-> deudas directas
        ui.viajeDirectas = !ui.viajeDirectas;
        h.pintar({ foco: el.id });
        return true;
      case 'archivar-viaje': {
        const v = viaje();
        if (!v) return true;
        v.archivado = d.archivar === '1';
        if (v.archivado && ui.viajeId === v.id) ui.viajeId = null;
        h.guardar();
        h.pintar({ foco: v.archivado ? 'btn-anadir-viaje' : 'archivar-viaje' });
        h.tostada(v.archivado ? `«${v.nombre}» archivado. Lo encuentras en la lista de viajes.` : `«${v.nombre}» restaurado.`);
        return true;
      }
      case 'copiar-resumen': Modulos.viajes.copiarResumen(h.contexto()); return true;
      case 'exportar-viaje': Modulos.viajes.exportarCsv(h.contexto()); return true;
      case 'elegir-viaje':
        ui.viajeId = d.id;
        h.pintar({ foco: `viaje-${d.id}` });
        return true;
      default: return false;
    }
  }

  Nucleo.arrancar({
    rutas: ['inicio', 'finanzas', 'documentos', 'viajes'],
    titulos: { inicio: 'MhVida', finanzas: 'Finanzas', documentos: 'Documentos', viajes: 'Viajes' },
    // «hijas»: pantallas que no salen en la navegación y cuelgan de esta sección.
    navegacion: [
      { ruta: 'inicio', nombre: 'Inicio' },
      { ruta: 'finanzas', nombre: 'Finanzas', hijas: ['viajes'] },
      { ruta: 'documentos', nombre: 'Documentos' },
    ],
    rapidos: { tarea: 'Tarea', evento: 'Evento', gasto: 'Gasto', nota: 'Nota' },
    // Estado de interfaz que no se guarda: día de la agenda, mes de Finanzas, búsqueda de Documentos.
    ui: { completadasAbiertas: false, diaAgenda: 0, mes: null, consulta: '', clasesDia: null, viajeId: null },
    uiAlRestablecer: { diaAgenda: 0, mes: null, consulta: '' },
    nombreCopia: 'mhvida',
    bienvenida: 'Tu día en un vistazo: tareas, agenda, recordatorios diarios, finanzas, viajes y documentos.',
    esCopia: (leido) => Array.isArray(leido.tareas),

    ajustesExtra: (h) => Modulos.inicio.fuentes({ estado: h.estado() }),

    alClic(accion, d, el, h) {
      const { ui } = h;
      if (accion && accion.startsWith('gas-')) { Modulos.finanzas.accion(accion, d, el, h.contexto(), h); return true; }
      if (accionViaje(accion, d, el, h)) return true;
      switch (accion) {
        case 'rec-avisos':
          Recordatorios.activarAvisos().then((e) => { h.pintar(); h.tostada(e === 'activados' ? 'Avisos activados en este dispositivo.' : 'No se han podido activar los avisos.'); });
          return true;
        case 'mover-dia':
          ui.diaAgenda = Number(d.delta) ? ui.diaAgenda + Number(d.delta) : 0;
          h.pintar({ foco: document.getElementById(el.id) ? el.id : null });
          if (!document.getElementById(el.id)) $('#btn-dia-siguiente')?.focus({ preventScroll: true });
          return true;
        case 'mover-mes': {
          const actual = Util.mesDe(h.contexto().hoy);
          const destino = Number(d.delta) ? Util.sumarMeses(ui.mes || actual, Number(d.delta)) : actual;
          ui.mes = destino >= actual ? null : destino;
          h.pintar();
          if (!document.getElementById(el.id) || document.getElementById(el.id).disabled) $('#btn-mes-anterior')?.focus({ preventScroll: true });
          return true;
        }
        case 'ver-clases':
          ui.clasesDia = ui.clasesDia === d.dia ? null : d.dia;
          h.pintar({ foco: `cal-clases-${d.dia}` });
          return true;
        case 'recargar-boveda':
          Boveda.cargar().then((b) => {
            h.pintar({ foco: 'btn-recargar-boveda' });
            h.tostada(b.disponible ? `Bóveda actualizada: ${Util.plural(b.notas.length, 'nota', 'notas')}.` : 'No se pudo conectar con Obsidian.');
          });
          return true;
        case 'consulta':
          ui.consulta = d.q;
          h.pintar({ foco: 'doc-buscar' });
          return true;
        default: return false;
      }
    },

    alCambiar(el, d, h) {
      if (el.id === 'c-categoria') { el.dataset.manual = '1'; return true; }   // si eliges tú la categoría, ya no se sugiere otra
      if (d.accion === 'alternar-rec') {
        Recordatorios.marcar(h.estado(), d.id, d.dia, el.checked);
        h.guardar();
        el.closest('.fila')?.classList.toggle('hecha', el.checked);
        setTimeout(h.pintar, 180);
        return true;
      }
      if (d.accion === 'alternar-fuente') {
        h.estado().fuentes[d.id] = el.checked;
        if (el.checked) Datos.sincronizar(h.estado(), d.id);
        h.guardar(); h.pintar();
        h.tostada(`${Datos.Fuentes[d.id].nombre}: ${el.checked ? 'conectado' : 'desconectado'}.`);
        return true;
      }
      return false;
    },

    alEscribir(el, h) {
      // Al escribir el concepto de un gasto, se sugiere su categoría (y su importe) a partir de lo ya apuntado.
      if (el.dataset.sugerir === 'categoria') { Modulos.finanzas.sugerirEnFormulario(el, h.dialogo, h.estado()); return true; }
      if (el.dataset.filtro !== 'documentos') return false;
      h.ui.consulta = el.value;
      $('#doc-resultados').innerHTML = Modulos.documentos.resultados(h.contexto());
      return true;
    },

    alEnviar(form, h) {
      if (form.dataset.rapida === 'tarea') { tareaRapida(form, h); return true; }
      return false;
    },

    alPlegar(el, h) {
      if (el.id === 'completadas') h.ui.completadasAbiertas = el.open;
    },

    alGuardar: (h) => { copiarAObsidian(h); },
    alAdoptar: (h) => { copiarAObsidian(h); },          // por si han llegado documentos de otro dispositivo
    // Al volver la conexión con el PC, la bóveda vuelve a estar a mano: se copia lo pendiente.
    alConectar(h) {
      if (!Boveda.estado.disponible) Boveda.cargar().then((b) => { if (b.disponible) { h.repintarSinMolestar(); copiarAObsidian(h); } });
    },

    alArrancar(h) {
      Recordatorios.iniciar(() => h.contexto());   // avisos de lo que no se ha hecho a su hora
      // El calendario llega del PC; mientras tanto se muestra la última copia guardada.
      const cargarCalendario = () => Calendario.cargar().then((cambio) => { if (cambio) h.repintarSinMolestar(); });
      cargarCalendario();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) cargarCalendario(); });
      // Las notas de Obsidian llegan después: se repinta cuando están, sin interrumpir un diálogo abierto.
      Boveda.cargar().then((b) => { if (b.disponible) { h.repintarSinMolestar(); copiarAObsidian(h); } });
    },
  });
})();
