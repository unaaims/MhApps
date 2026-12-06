// MhFitness: lo que es solo de esta app. El resto (estado, pintado, diálogos, sincronización…) está en
// comun/js/nucleo.js, que llama a estos ganchos cuando pasa algo que no sabe resolver.
(() => {
  const $ = (selector) => document.querySelector(selector);

  // Lo que las pantallas de entreno, ejercicios, dietas y comida necesitan de la app.
  const ayudas = (h) => ({
    guardar: h.guardar, pintar: h.pintar, tostada: h.tostada, borrarDe: h.borrarDe,
    cerrarDialogo: h.cerrarDialogo, abrirFormulario: h.abrirFormulario,
  });

  function accion(nombre, d, el, h) {
    if (!nombre) return false;
    if (nombre.startsWith('ent-')) { Modulos.entreno.accion(nombre, d, el, h.contexto(), ayudas(h)); return true; }
    if (nombre.startsWith('ej-')) { Modulos.ejercicios.accion(nombre, d, el, h.contexto(), ayudas(h)); return true; }
    if (nombre.startsWith('die-') && Modulos.dietas) { Modulos.dietas.accion(nombre, d, el, h.contexto(), ayudas(h)); return true; }
    if (/^(com|sal)-/.test(nombre)) { Modulos.salud.accion(nombre, d, el, h.contexto(), ayudas(h)); return true; }
    if (nombre.startsWith('doc-')) return Modulos.documentos.accion(nombre, d, el, h);
    if (nombre.startsWith('rec-')) { Modulos.recetas.accion(nombre, d, el, h.contexto(), ayudas(h)); return true; }
    return false;
  }

  // Dietas es opcional: la versión web publicada no la lleva (es un plan personal; ver herramientas/preparar_web.py).
  const conDietas = !!Modulos.dietas;
  Nucleo.arrancar({
    rutas: ['hoy', 'gimnasio', 'comida', 'recetas', ...(conDietas ? ['dietas'] : []), 'entreno', 'ejercicios', 'documentos'],
    titulos: { hoy: 'MhFitness', gimnasio: 'Gimnasio', comida: 'Comida', recetas: 'Recetas', dietas: 'Dietas', entreno: 'Entreno', ejercicios: 'Ejercicios', documentos: 'Documentos' },
    // «hijas»: pantallas que no salen en la navegación y cuelgan de esta sección.
    navegacion: [
      { ruta: 'hoy', nombre: 'Hoy', icono: 'inicio' },
      { ruta: 'gimnasio', nombre: 'Gimnasio', icono: 'entreno', hijas: ['entreno', 'ejercicios'] },
      { ruta: 'comida', nombre: 'Comida', icono: 'comida', hijas: [...(conDietas ? ['dietas'] : []), 'recetas'] },
      { ruta: 'documentos', nombre: 'Documentos', icono: 'documentos' },
    ],
    redirecciones: { salud: 'gimnasio' },   // enlaces de cuando todo estaba en «Salud»
    rapidos: { entreno: 'Entreno', comida: 'Comida', peso: 'Peso' },
    ui: { consulta: '', recetaBusqueda: '', entrenoId: null, progresoEj: null, descansoFin: 0, descansoSeg: 90, ejModo: null, ejBusqueda: '', ejMusculo: '', ejEquipo: '' },
    uiAlRestablecer: { entrenoId: null, progresoEj: null },
    nombreCopia: 'mhfitness',
    bienvenida: 'Tus entrenos, lo que comes y tus recetas: rutinas, plan de la semana, macros, peso y recetas con su vídeo.',
    esCopia: (leido) => Array.isArray(leido.entrenos),

    alClic: (nombre, d, el, h) => accion(nombre, d, el, h),
    alCambiar: (el, d, h) => Modulos.documentos.alCambiar(el, h) || (d.accion && d.accion.startsWith('ent-') ? accion(d.accion, d, el, h) : false),

    alEscribir(el, h) {
      if (Modulos.documentos.alEscribir(el, h)) return true;
      if (el.dataset.filtro === 'recetas') {
        h.ui.recetaBusqueda = el.value;
        $('#receta-resultados').innerHTML = Modulos.recetas.resultados(h.contexto());
        return true;
      }
      if (el.dataset.filtro !== 'ejercicios') return false;
      h.ui.ejBusqueda = el.value;
      $('#ej-resultados').innerHTML = Modulos.ejercicios.resultados(h.contexto());
      return true;
    },

    alArrancar(h) {
      // El calendario (clases y partidos) decide qué menú de Dietas toca: llega del PC, como en MhVida.
      const cargarCalendario = () => Calendario.cargar().then((cambio) => { if (cambio) h.repintarSinMolestar(); });
      cargarCalendario();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) cargarCalendario(); });
    },
  });
})();
