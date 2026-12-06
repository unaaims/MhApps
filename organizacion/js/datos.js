// Capa de datos de MhVida. Todo lo que toca el almacenamiento vive en "Almacen":
// para pasar a una base de datos basta con sustituir ese objeto. Almacen no sabe si hay cuenta: se lo pide a
// Cuentas (../comun/js/cuentas.js), que lo guarda en claro (sin cuenta) o cifrado con la contraseña (con cuenta).
const Datos = (() => {
  const APP = 'organizacion';            // también es la carpeta de la app y su dirección en el servidor
  const CLAVE = `mvo:${APP}:estado`;     // sin cuenta, cada app su clave: las dos comparten el almacenamiento del navegador
  const VERSION = 2;

  const Almacen = {
    leer() {
      try { const texto = Cuentas.leer('estado'); return texto ? JSON.parse(texto) : null; } catch { return null; }
    },
    guardar(estado) {
      try { return Cuentas.escribir('estado', JSON.stringify(estado)); } catch { return false; }
    },
  };

  // ----- Vocabularios -----
  const AREAS = { trabajo: 'Trabajo', salud: 'Salud', dinero: 'Dinero', hogar: 'Hogar', personal: 'Personal' };
  const PRIORIDADES = { alta: 'Alta', media: 'Media', baja: 'Baja' };
  const TIPOS_AVISO = { pago: 'Pago', cita: 'Cita', documento: 'Documento' };
  // "area" reutiliza la paleta de áreas para dar color a cada categoría.
  const CATEGORIAS = {
    vivienda: { nombre: 'Vivienda', area: 'trabajo' },
    comida: { nombre: 'Comida', area: 'hogar' },
    transporte: { nombre: 'Transporte', area: 'personal' },
    ocio: { nombre: 'Ocio', area: 'dinero' },
    salud: { nombre: 'Salud', area: 'salud' },
    otros: { nombre: 'Otros', area: 'neutra' },
  };
  const TIPOS_DOC = { seguro: 'Seguro', contrato: 'Contrato', factura: 'Factura', nota: 'Nota', otro: 'Otro' };
  const EJEMPLOS_DOC = ['¿Cuándo vence mi seguro?', 'contrato de alquiler', 'garantía'];   // búsquedas de muestra en Documentos

  const COLECCIONES = ['eventos', 'tareas', 'avisos', 'correos', 'gastos', 'metas', 'pagosFijos', 'documentos', 'viajes', 'recordatorios', 'recordatoriosHechos'];
  const OBJETOS = ['ajustes', 'fuentes', 'presupuestos'];
  // Lo que es de esta app. Lo demás se descarta al cargar: así una copia de antes de separar las apps
  // (con entrenos, comidas…) no mete datos de MhFitness en esta.
  const PROPIAS = new Set(['version', ...OBJETOS, ...COLECCIONES]);

  // Recordatorios diarios de los datos de ejemplo. La app de verdad empieza sin ninguno: cada uno crea los suyos.
  const recordatoriosEjemplo = () => [
    { id: 'rec-despertar', titulo: 'Medicación de la mañana', detalle: 'Nada más despertar', hora: '08:00', activo: true },
    { id: 'rec-manana', titulo: 'Suplementos', detalle: 'Por la mañana', hora: '09:30', activo: true },
    { id: 'rec-noche', titulo: 'Medicación de la noche', detalle: 'Por la noche', hora: '22:30', activo: true },
  ];

  // Fuentes externas simuladas. Cada una devuelve datos de ejemplo en "obtener";
  // para conectar una API real, sustituye esa función por la llamada correspondiente
  // y mantén la forma de los objetos que devuelve.
  const Fuentes = {
    calendario: {
      nombre: 'Calendario', descripcion: 'Eventos de tu agenda', coleccion: 'eventos',
      obtener(hoy) {
        const ev = (titulo, dias, hora, area, hecho = false) =>
          ({ id: Util.nuevoId(), titulo, fecha: Util.sumarDias(hoy, dias), hora, area, hecho, origen: 'calendario' });
        return [
          ev('Reunión de equipo', 0, '09:00', 'trabajo', true),
          ev('Dentista', 0, '11:30', 'salud'),
          ev('Recoger paquete en la oficina de Correos', 0, '17:00', 'hogar'),
          ev('Gimnasio: pierna', 0, '19:30', 'salud'),
          ev('Revisión del coche', 1, '10:00', 'hogar'),
          ev('Presentación al cliente', 1, '12:00', 'trabajo'),
        ];
      },
    },
    correo: {
      nombre: 'Correo', descripcion: 'Mensajes importantes sin leer', coleccion: 'correos',
      obtener() {
        return [
          { id: Util.nuevoId(), de: 'Banco', asunto: 'Tu extracto mensual ya está disponible', origen: 'correo' },
          { id: Util.nuevoId(), de: 'Lucía (trabajo)', asunto: 'Cambios en el informe trimestral', origen: 'correo' },
          { id: Util.nuevoId(), de: 'Comunidad de vecinos', asunto: 'Convocatoria de junta', origen: 'correo' },
        ];
      },
    },
    tareas: {
      nombre: 'Tareas', descripcion: 'Tu gestor de tareas', coleccion: 'tareas',
      obtener(hoy) {
        const ta = (titulo, prioridad, dias, area) =>
          ({ id: Util.nuevoId(), titulo, prioridad, limite: Util.sumarDias(hoy, dias), area, hecha: false, completadaEl: null, origen: 'tareas' });
        return [
          ta('Enviar el informe trimestral', 'alta', 0, 'trabajo'),
          ta('Revisar suscripciones que ya no uso', 'media', -2, 'dinero'),
          ta('Pedir cita con el médico de cabecera', 'media', 1, 'salud'),
          ta('Comparar tarifas de luz', 'baja', 5, 'hogar'),
        ];
      },
    },
  };

  function estadoDeEjemplo() {
    const zona = Util.zonaDelNavegador();
    const hoy = Util.ahoraEn(zona).iso;
    const d = (dias) => Util.sumarDias(hoy, dias);
    const id = Util.nuevoId;
    const diaDelMes = (dias) => Math.min(28, Number(d(dias).slice(8)));
    const fechaTexto = (iso) => iso.split('-').reverse().join('/');
    const [ana, luis, marta] = [id(), id(), id()];

    return {
      version: VERSION,
      ajustes: { nombre: '', zona, recordatoriosSembrados: true },
      recordatorios: recordatoriosEjemplo(),
      recordatoriosHechos: [],
      fuentes: { calendario: true, correo: true, tareas: true },

      // Panel de Vida
      eventos: [
        ...Fuentes.calendario.obtener(hoy),
        { id: id(), titulo: 'Comida con Marta', fecha: hoy, hora: '14:00', area: 'personal', hecho: false, origen: 'manual' },
      ],
      tareas: [
        ...Fuentes.tareas.obtener(hoy),
        { id: id(), titulo: 'Renovar el abono de transporte', prioridad: 'alta', limite: d(-1), area: 'dinero', hecha: false, completadaEl: null, origen: 'manual' },
        { id: id(), titulo: 'Llamar a la abuela', prioridad: 'media', limite: hoy, area: 'personal', hecha: false, completadaEl: null, origen: 'manual' },
        { id: id(), titulo: 'Hacer la compra semanal', prioridad: 'media', limite: hoy, area: 'hogar', hecha: true, completadaEl: hoy, origen: 'manual' },
      ],
      avisos: [
        { id: id(), titulo: 'Cita para la ITV', fecha: d(6), tipo: 'cita' },
        { id: id(), titulo: 'Renovación del DNI', fecha: d(20), tipo: 'documento' },
      ],
      correos: Fuentes.correo.obtener(hoy),

      // Finanzas
      presupuestos: { vivienda: 800, comida: 320, transporte: 90, ocio: 120, salud: 60, otros: 80 },
      gastos: [
        { id: id(), concepto: 'Supermercado', importe: 64.3, fecha: d(-1), categoria: 'comida' },
        { id: id(), concepto: 'Cena con amigos', importe: 48, fecha: d(-2), categoria: 'ocio' },
        { id: id(), concepto: 'Farmacia', importe: 12.4, fecha: d(-3), categoria: 'salud' },
        { id: id(), concepto: 'Frutería', importe: 18.5, fecha: d(-4), categoria: 'comida' },
        { id: id(), concepto: 'Concierto', importe: 65, fecha: d(-5), categoria: 'ocio' },
        { id: id(), concepto: 'Abono de transporte', importe: 54.6, fecha: d(-6), categoria: 'transporte' },
        { id: id(), concepto: 'Regalo de cumpleaños', importe: 30, fecha: d(-7), categoria: 'otros' },
        { id: id(), concepto: 'Cine', importe: 19.8, fecha: d(-8), categoria: 'ocio' },
        { id: id(), concepto: 'Luz y agua', importe: 68.2, fecha: d(-9), categoria: 'vivienda' },
      ],
      metas: [
        { id: id(), nombre: 'Viaje a Lisboa', objetivo: 1500, ahorrado: 900 },
        { id: id(), nombre: 'Fondo de emergencia', objetivo: 3000, ahorrado: 1250 },
      ],
      pagosFijos: [
        { id: id(), nombre: 'Cuota del gimnasio', importe: 35, dia: diaDelMes(1) },
        { id: id(), nombre: 'Alquiler', importe: 750, dia: diaDelMes(3) },
        { id: id(), nombre: 'Internet y móvil', importe: 42, dia: diaDelMes(12) },
      ],

      // Viajes
      viajes: [{
        id: id(), nombre: 'Escapada a Lisboa', presupuesto: 900,
        limites: { alojamiento: 400, transportes: 200, comida: 200, compras: 60 },
        personas: [{ id: ana, nombre: 'Ana' }, { id: luis, nombre: 'Luis' }, { id: marta, nombre: 'Marta' }],
        gastos: [
          { id: id(), detalle: 'Apartamento 3 noches', concepto: 'alojamiento', importe: 330, fecha: d(-6), pago: ana },
          { id: id(), detalle: 'Vuelos', concepto: 'transportes', importe: 174, fecha: d(-6), pago: 'medias' },
          { id: id(), detalle: 'Metro y tranvía', concepto: 'transportes', importe: 27.6, fecha: d(-4), pago: luis },
          { id: id(), detalle: 'Cena en Alfama', concepto: 'comida', importe: 84, fecha: d(-4), pago: luis },
          { id: id(), detalle: 'Pasteles de Belém', concepto: 'comida', importe: 12.9, fecha: d(-3), pago: marta },
          { id: id(), detalle: 'Crema de sol', concepto: 'compras', importe: 14.5, fecha: d(-5), pago: marta },
          { id: id(), detalle: 'Recuerdos', concepto: 'compras', importe: 52, fecha: d(-3), pago: ana },
        ],
      }],

      // Documentos
      documentos: [
        {
          id: id(), ejemplo: true, titulo: 'Póliza del seguro del coche', tipo: 'seguro', creado: d(-40), vence: d(4), venceDetectada: true,
          texto: `Seguro a todo riesgo con franquicia de 300 €. Tomador: titular del vehículo.\nFecha de vencimiento: ${fechaTexto(d(4))}. Se renueva automáticamente salvo aviso con un mes de antelación.\nTeléfono de asistencia en carretera: 900 000 000.`,
        },
        {
          id: id(), ejemplo: true, titulo: 'Contrato de alquiler', tipo: 'contrato', creado: d(-200), vence: d(165), venceDetectada: true,
          texto: `Contrato de arrendamiento de vivienda. Renta mensual de 750 €, a pagar los cinco primeros días de cada mes.\nFianza: una mensualidad. El contrato es válido hasta el ${fechaTexto(d(165))}, prorrogable por años.\nLos gastos de comunidad corren a cargo del propietario.`,
        },
        {
          id: id(), ejemplo: true, titulo: 'Garantía del portátil', tipo: 'factura', creado: d(-300), vence: d(430), venceDetectada: false,
          texto: 'Factura de compra del portátil. Tres años de garantía del fabricante. Número de serie apuntado en la caja.',
        },
        { id: id(), ejemplo: true, titulo: 'Ideas para el regalo de mamá', tipo: 'nota', creado: d(-3), vence: '', venceDetectada: false, texto: 'Un curso de cerámica, la novela que comentó o una escapada de fin de semana.' },
      ],
    };
  }

  // Devuelve el estado guardado, actualizado a la versión actual, o los datos de ejemplo si no hay nada.
  function cargar() {
    return normalizar(Almacen.leer()) || restablecer();
  }

  function normalizar(guardado) {
    if (!guardado || typeof guardado !== 'object' || Array.isArray(guardado)) return null;
    const base = estadoDeEjemplo();
    const desdeV1 = (guardado.version || 1) < 2;
    const estado = { ...guardado };
    estado.ajustes = { ...base.ajustes, ...guardado.ajustes };
    estado.fuentes = { ...base.fuentes, ...guardado.fuentes };
    estado.presupuestos = { ...base.presupuestos, ...guardado.presupuestos };
    for (const c of COLECCIONES) if (!Array.isArray(estado[c])) estado[c] = [];
    if (!Util.zonaValida(estado.ajustes.zona)) estado.ajustes.zona = base.ajustes.zona;

    if (desdeV1) {
      // Las notas rápidas de la versión 1 pasan a ser documentos de tipo "nota".
      for (const n of Array.isArray(guardado.notas) ? guardado.notas : []) {
        estado.documentos.push({ id: n.id || Util.nuevoId(), titulo: String(n.texto || '').slice(0, 60), tipo: 'nota', texto: n.texto || '', creado: n.fecha || '', vence: '', venceDetectada: false });
      }
      delete estado.notas;
    }
    estado.gastos.forEach((g) => { if (!CATEGORIAS[g.categoria]) g.categoria = 'otros'; });
    for (const k of Object.keys(estado)) if (!PROPIAS.has(k)) delete estado[k];
    Util.limpiarIds(estado);   // ningún id raro llega a pintarse (ver Util.limpiarIds)
    estado.version = VERSION;
    return estado;
  }

  // Lo primero que ve quien instala la app: nada apuntado y la bienvenida (ajustes.porEmpezar) para poner su nombre.
  function estadoVacio() {
    const zona = Util.zonaDelNavegador();
    return {
      version: VERSION,
      ajustes: { nombre: '', zona, porEmpezar: true },
      fuentes: { calendario: false, correo: false, tareas: false },   // las fuentes son simuladas: sin datos de ejemplo
      presupuestos: { vivienda: 0, comida: 0, transporte: 0, ocio: 0, salud: 0, otros: 0 },
    };
  }

  function restablecer() {
    const estado = Util.conEjemplo() ? estadoDeEjemplo() : estadoVacio();
    for (const c of COLECCIONES) if (!Array.isArray(estado[c])) estado[c] = [];
    Almacen.guardar(estado);
    return estado;
  }

  // Al conectar una fuente sin datos, trae los suyos.
  function sincronizar(estado, clave) {
    const fuente = Fuentes[clave];
    if (estado[fuente.coleccion].some((x) => x.origen === clave)) return;
    const hoy = Util.ahoraEn(estado.ajustes.zona).iso;
    estado[fuente.coleccion].push(...fuente.obtener(hoy));
  }

  // Avisos de los próximos días: los creados a mano más los que salen de Finanzas y Documentos.
  function avisosProximos(estado, hoy, dias) {
    const limite = Util.sumarDias(hoy, dias);
    const dentro = (fecha) => fecha >= hoy && fecha <= limite;
    return [
      ...estado.avisos.filter((a) => dentro(a.fecha)).map((a) => ({ ...a, origen: 'manual' })),
      ...estado.pagosFijos
        .map((p) => ({ id: p.id, titulo: p.nombre, fecha: Util.proximoDia(p.dia, hoy), tipo: 'pago', importe: p.importe, origen: 'finanzas' }))
        .filter((a) => dentro(a.fecha)),
      ...estado.documentos
        .filter((x) => x.vence && dentro(x.vence))
        .map((x) => ({ id: x.id, titulo: `Vence: ${x.titulo}`, fecha: x.vence, tipo: 'documento', origen: 'documentos' })),
    ].sort((a, b) => a.fecha.localeCompare(b.fecha));
  }

  return {
    APP, CLAVE, AREAS, PRIORIDADES, TIPOS_AVISO, CATEGORIAS, TIPOS_DOC, EJEMPLOS_DOC, Fuentes,
    cargar, normalizar, restablecer, sincronizar, avisosProximos, guardar: Almacen.guardar,
  };
})();
