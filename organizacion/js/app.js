// MhVida: lo que es solo de esta app. El resto (estado, pintado, diálogos, sincronización…) está en
// comun/js/nucleo.js, que llama a estos ganchos cuando pasa algo que no sabe resolver.
(() => {
  const $ = (selector) => document.querySelector(selector);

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
      if (accion && accion.startsWith('doc-')) return Modulos.documentos.accion(accion, d, el, h);
      switch (accion) {
        case 'rec-avisos':
          Recordatorios.activarAvisos().then((e) => {
            h.pintar();
            const cerrada = Recordatorios.modoAvisos() === 'push';
            h.tostada(e !== 'activados' ? 'No se han podido activar los avisos.'
              : cerrada ? `Avisos activados: te llegarán aunque la app esté cerrada${Recordatorios.origen() === 'pc' ? ' (con el PC encendido)' : ''}.`
                : 'Avisos activados en este dispositivo (con la app abierta).');
          });
          return true;
        case 'rec-probar':
          Recordatorios.probar().then((r) => {
            h.pintar();
            // El motivo exacto del rechazo (p. ej. «403 {"reason":"BadJwtToken"}») ayuda a saber qué falla.
            if (r.startsWith('no-entregado:')) { h.tostada(`No se ha podido entregar el aviso (${r.slice(13).trim()}).`); return; }
            h.tostada({
              enviado: 'Aviso de prueba enviado: debería llegarte en unos segundos.',
              'no-entregado': 'El servicio de avisos no ha podido entregarlo. Prueba otra vez en un rato.',
              'sin-pc': 'No hay conexión con el servicio de avisos. ¿Tienes internet?',
              'sin-push': 'Este dispositivo no está apuntado en el servicio de avisos. Vuelve a activar los avisos.',
            }[r] || 'No se ha podido enviar el aviso de prueba.');
          });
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
        default: return false;
      }
    },

    alCambiar(el, d, h) {
      if (Modulos.documentos.alCambiar(el, h)) return true;   // archivos elegidos para adjuntar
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
      return Modulos.documentos.alEscribir(el, h);
    },

    alEnviar(form, h) {
      if (form.dataset.rapida === 'tarea') { tareaRapida(form, h); return true; }
      return false;
    },

    alPlegar(el, h) {
      if (el.id === 'completadas') h.ui.completadasAbiertas = el.open;
    },

    // Cada cambio (un tick, un recordatorio nuevo) o los datos que llegan de otro dispositivo se le cuentan al PC,
    // que es quien avisa con la app cerrada.
    alGuardar(h) { Recordatorios.publicar(h.estado()); },
    alAdoptar(h) { Recordatorios.publicar(h.estado()); },
    alConectar(h) { Recordatorios.publicar(h.estado()); },   // p. ej. el móvil vuelve a la wifi de casa con ticks nuevos

    alArrancar(h) {
      Recordatorios.iniciar(() => h.contexto());   // avisos de lo que no se ha hecho a su hora
      // El calendario llega del PC; mientras tanto se muestra la última copia guardada.
      const cargarCalendario = () => Calendario.cargar().then((cambio) => { if (cambio) h.repintarSinMolestar(); });
      cargarCalendario();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) cargarCalendario(); });
    },
  });
})();
