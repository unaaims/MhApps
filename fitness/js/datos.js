// Capa de datos de MhFitness. Todo lo que toca el almacenamiento vive en "Almacen":
// para pasar a una base de datos basta con sustituir ese objeto. Almacen no sabe si hay cuenta: se lo pide a
// Cuentas (../comun/js/cuentas.js), que lo guarda en claro (sin cuenta) o cifrado con la contraseña (con cuenta).
const Datos = (() => {
  const APP = 'fitness';                 // también es la carpeta de la app y su dirección en el servidor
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
  const TIPOS_ENTRENO = { fuerza: 'Fuerza', cardio: 'Cardio', movilidad: 'Movilidad', deporte: 'Deporte' };
  const MOMENTOS = { desayuno: 'Desayuno', comida: 'Comida', cena: 'Cena', snack: 'Tentempié' };
  // Tipos de Documentos en MhFitness (la carpeta es la misma pantalla que en MhVida, ver comun/js/documentos.js).
  const TIPOS_DOC = { rutina: 'Rutina', dieta: 'Dieta', analitica: 'Analítica', revision: 'Revisión médica', nota: 'Nota', otro: 'Otro' };

  const COLECCIONES = ['entrenos', 'rutinas', 'comidas', 'pesos', 'recetas', 'dietaRegistro', 'dietaPruebas', 'dietaAlimentos', 'dietaDias', 'dietaComidas', 'documentos'];
  const OBJETOS = ['ajustes', 'objetivos', 'dietaObjetivos'];
  // Lo que es de esta app. Lo demás se descarta al cargar: así una copia de antes de separar las apps
  // (con tareas, gastos…) no mete datos de MhVida en esta.
  const PROPIAS = new Set(['version', ...OBJETOS, ...COLECCIONES]);

  function estadoDeEjemplo() {
    const zona = Util.zonaDelNavegador();
    const hoy = Util.ahoraEn(zona).iso;
    const d = (dias) => Util.sumarDias(hoy, dias);
    const id = Util.nuevoId;

    return {
      version: VERSION,
      ajustes: { nombre: '', zona },
      objetivos: { entrenosSemana: 4, kcalDia: 2200, pesoObjetivo: 72 },
      entrenos: [
        { id: id(), fecha: hoy, tipo: 'cardio', minutos: 30, nota: 'Carrera suave' },
        { id: id(), fecha: d(-2), tipo: 'fuerza', minutos: 55, nota: 'Tren superior' },
        { id: id(), fecha: d(-4), tipo: 'movilidad', minutos: 20, nota: '' },
        { id: id(), fecha: d(-5), tipo: 'fuerza', minutos: 60, nota: 'Pierna' },
        { id: id(), fecha: d(-8), tipo: 'deporte', minutos: 90, nota: 'Pádel' },
      ],
      comidas: [
        { id: id(), fecha: hoy, momento: 'desayuno', descripcion: 'Tostadas con tomate y café con leche', kcal: 420 },
        { id: id(), fecha: hoy, momento: 'comida', descripcion: 'Lentejas con verduras y fruta', kcal: 650 },
      ],
      pesos: [
        { id: id(), fecha: d(-35), kg: 76.4 }, { id: id(), fecha: d(-28), kg: 76.0 }, { id: id(), fecha: d(-21), kg: 75.7 },
        { id: id(), fecha: d(-14), kg: 75.1 }, { id: id(), fecha: d(-7), kg: 75.2 }, { id: id(), fecha: hoy, kg: 74.8 },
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
    const estado = { ...guardado };
    estado.ajustes = { ...base.ajustes, ...guardado.ajustes };
    estado.objetivos = { ...base.objetivos, ...guardado.objetivos };
    for (const c of COLECCIONES) if (!Array.isArray(estado[c])) estado[c] = [];
    if (!Util.zonaValida(estado.ajustes.zona)) estado.ajustes.zona = base.ajustes.zona;

    // Las pruebas de alimentos de Dietas se siembran una sola vez (ids fijos: dos dispositivos no las duplican).
    if (!(guardado.ajustes && guardado.ajustes.dietasSembradas)) {
      if (typeof DietasDatos !== 'undefined') {
        for (const p of DietasDatos.PRUEBAS_BASE) if (!estado.dietaPruebas.some((x) => x.id === p.id)) estado.dietaPruebas.push({ ...p, estado: 'pendiente', fecha: '', resultado: '' });
      }
      estado.ajustes.dietasSembradas = true;
    }

    // El plan de dieta (alimentos, días, comidas y objetivos) pasa de js/dietas-datos.js al estado una sola vez.
    // Después ya es tuyo: se edita en la app y la bandera impide volver a sembrar lo que hayas borrado.
    if (!(guardado.ajustes && guardado.ajustes.dietaPlanSembrado)) sembrarPlanDieta(estado);

    for (const k of Object.keys(estado)) if (!PROPIAS.has(k)) delete estado[k];
    Util.limpiarIds(estado);   // ningún id raro llega a pintarse (ver Util.limpiarIds)
    estado.version = VERSION;
    return estado;
  }

  // Copia la semilla del plan de dieta al estado. Solo añade lo que falta (por id), así que repetirla no duplica nada.
  function sembrarPlanDieta(estado) {
    if (typeof DietasDatos === 'undefined') return;
    const s = DietasDatos.semilla();
    for (const c of ['dietaAlimentos', 'dietaDias', 'dietaComidas']) {
      for (const x of s[c]) if (!estado[c].some((y) => y.id === x.id)) estado[c].push(x);
    }
    if (!estado.dietaObjetivos || typeof estado.dietaObjetivos !== 'object') estado.dietaObjetivos = s.dietaObjetivos;
    estado.ajustes.dietaPlanSembrado = true;
  }

  // Lo primero que ve quien instala la app: nada apuntado y la bienvenida (ajustes.porEmpezar) para poner su nombre.
  function estadoVacio() {
    const base = estadoDeEjemplo();
    return { version: VERSION, ajustes: { ...base.ajustes, porEmpezar: true }, objetivos: base.objetivos };
  }

  function restablecer() {
    const estado = Util.conEjemplo() ? estadoDeEjemplo() : estadoVacio();
    for (const c of COLECCIONES) if (!Array.isArray(estado[c])) estado[c] = [];
    sembrarPlanDieta(estado);
    Almacen.guardar(estado);
    return estado;
  }

  return { APP, CLAVE, TIPOS_ENTRENO, MOMENTOS, TIPOS_DOC, cargar, normalizar, restablecer, guardar: Almacen.guardar };
})();
