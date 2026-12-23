// Pruebas de extremo a extremo de MhVida (/organizacion/) y MhFitness (/fitness/). Necesitan las apps servidas
// en http://localhost:5174 con datos de prueba:
//     python servidor.py --puerto 5174 --pruebas --datos pruebas/datos-de-prueba
// Así las pruebas nunca tocan tus datos reales: van a pruebas/datos-de-prueba/, que se vacían al empezar cada prueba.
// Los archivos adjuntos de Documentos viven en el navegador (IndexedDB) de cada contexto de prueba, no en el PC.
// Es una función para el servidor MCP de Playwright (browser_run_code con "filename"),
// pero sirve igual en un script propio: `await pruebas(page)`.
async (page) => {
  const RAIZ = 'http://localhost:5174/';
  // Cada prueba va a la app que le toca según su nombre (Salud, Entreno, Dietas… son de MhFitness).
  // URL es la dirección de esa app: todas las pruebas la usan como antes usaban la raíz.
  const DE_FITNESS = /^(MhFitness|Salud|Gimnasio|Comida|Entreno|Biblioteca|Entrenador|Dietas|Recetas)\b/;
  let URL = RAIZ + 'organizacion/';
  const usar = (app) => { URL = RAIZ + app + '/'; };
  const resultados = [];
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e)));
  // Un 409 es normal: es el servidor avisando de que otro dispositivo guardó antes.
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('409') && !m.text().includes('503') && !(m.location().url || '').includes('favicon')) errores.push(m.text()); });
  await page.addInitScript(() => { window.confirm = () => true; }); // las confirmaciones se aceptan solas
  // Las apps empiezan vacías; las pruebas trabajan con los datos de ejemplo (ver Util.conEjemplo).
  const conEjemplo = () => { try { localStorage.setItem('mvo:ejemplo', '1'); } catch { /* página sin almacenamiento */ } };
  await page.addInitScript(conEjemplo);
  const nuevoContexto = async (opciones = {}) => {
    const ctx = await page.context().browser().newContext(opciones);
    await ctx.addInitScript(conEjemplo);
    return ctx;
  };
  // En la página principal de las pruebas no se instala la app: serviría archivos guardados de una ejecución anterior.
  await page.addInitScript(() => { try { Object.defineProperty(navigator, 'serviceWorker', { get: () => undefined, configurable: true }); } catch { /* ya estaba hecho en una ejecución anterior */ } });
  await page.context().route('**/*', (route) => route.continue()); // sin caché

  const prueba = async (nombre, fn) => {
    usar(DE_FITNESS.test(nombre) ? 'fitness' : 'organizacion');
    try { await fn(); resultados.push(`OK    ${nombre}`); }
    catch (e) { resultados.push(`FALLO ${nombre}: ${String(e.message || e).split('\n')[0]}`); }
  };
  const igual = (real, esperado, que) => { if (real !== esperado) throw new Error(`${que}: esperaba ${JSON.stringify(esperado)}, hay ${JSON.stringify(real)}`); };
  const cierto = (valor, que) => { if (!valor) throw new Error(que); };
  const anillos = () => page.$$eval('.anillo-centro', (n) => n.map((x) => x.textContent.trim()).join('|'));
  // Las cifras del bloque «Hoy» del Inicio: eventos, pendientes, vencidas y % hecho.
  const hoyDatos = () => page.$$eval('[data-hoy] b', (n) => n.map((x) => x.textContent.trim()).join('|'));
  const sinDesborde = async () => igual(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'sin scroll horizontal');
  const reiniciar = async (ruta = '') => {
    // Se abre un archivo del mismo sitio que no arranca la app: así la página anterior no alcanza a subir
    // sus datos al servidor mientras se vacía todo.
    await page.goto(URL + 'manifest.webmanifest');
    await page.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase('mvo-archivos'); });
    for (const app of ['organizacion', 'fitness'])   // vacía los datos del servidor de pruebas (de las dos apps)
      await page.request.delete(RAIZ + app + '/api/datos', { headers: { 'X-MVO': '1' } });
    await page.goto(URL + ruta);
    await page.reload();
    await page.waitForSelector('h1');
    await sincronizado();
  };
  // Espera a que el navegador haya subido sus cambios al servidor.
  const sincronizado = (pag = page) => pag.waitForFunction(() => {
    if (typeof Datos === 'undefined') return false;
    const m = JSON.parse(localStorage.getItem(`mvo:${Datos.APP}:sincro`) || 'null');
    return !!m && m.version > 0 && !m.pendiente;
  });
  const guardar = () => page.click('#dialogo button[type="submit"]');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });

  // ---------- Inicio ----------
  await prueba('Inicio: primer uso carga datos de ejemplo y saluda según la hora', async () => {
    await reiniciar();
    const hora = new Date().getHours();
    const saludo = hora >= 6 && hora < 14 ? 'Buenos días' : hora >= 14 && hora < 21 ? 'Buenas tardes' : 'Buenas noches';
    igual(await page.textContent('h1'), saludo, 'saludo');
    igual(await hoyDatos(), '5|6|2|33%', 'contadores iniciales');
    cierto(await page.isVisible('#h-hoy'), 'falta el bloque «Hoy»');
    cierto(await page.isVisible('.rapido #btn-rapido-tarea'), 'falta la barra de añadir rápido bajo el saludo');
    cierto(!(await page.isVisible('#h-fuentes')), 'las fuentes conectadas siguen en el Inicio');
  });

  await prueba('Inicio: Hoy enseña lo urgente y se completa desde ahí; las secciones traen su dato y llevan a su pantalla', async () => {
    await reiniciar();
    const hoy = 'section[aria-labelledby="h-hoy"]';
    cierto((await page.textContent(hoy)).includes('Renovar el abono de transporte'), 'la tarea vencida no sale en Hoy');
    cierto((await page.textContent(hoy)).includes('Comida con Marta'), 'el evento de hoy no sale en Hoy');
    await page.check(`${hoy} li.fila:has-text("Renovar el abono") input.casilla`);
    await page.waitForSelector(`${hoy} li.fila:has-text("Renovar el abono")`, { state: 'detached' });
    cierto((await hoyDatos()).startsWith('5|5|1|'), 'completar desde Hoy no actualiza las cifras');

    // Gimnasio y Comida ya no salen aquí: son de MhFitness.
    for (const ruta of ['finanzas', 'viajes', 'documentos']) cierto(await page.isVisible(`#sec-${ruta}`), `falta la fila de ${ruta}`);
    for (const ruta of ['gimnasio', 'comida']) cierto(!(await page.isVisible(`#sec-${ruta}`)), `la fila de ${ruta} sigue en MhVida`);
    cierto((await page.textContent('#sec-finanzas')).includes('este mes'), 'Finanzas no trae su dato');
    await page.click('#sec-finanzas');
    await page.waitForFunction(() => document.querySelector('h1').textContent.trim() === 'Finanzas');
    await reiniciar();   // deja los datos de ejemplo intactos para las pruebas siguientes
  });

  await prueba('Inicio: crear, completar y borrar una tarea actualiza los contadores', async () => {
    await page.fill('#tarea-rapida', 'Tarea de prueba');
    await page.press('#tarea-rapida', 'Enter');
    igual(await hoyDatos(), '5|7|2|33%', 'tras crear');
    igual(await page.evaluate(() => document.activeElement.id), 'tarea-rapida', 'el foco sigue en el campo');
    await page.check('li.fila:has-text("Tarea de prueba") .casilla');
    await page.waitForTimeout(300);
    igual(await hoyDatos(), '5|6|2|50%', 'tras completar');
    await page.click('li.fila:has-text("Llamar a la abuela") .borrar');
    igual(await hoyDatos(), '5|5|2|67%', 'tras borrar');
    await page.click('#tostada button');
    igual(await hoyDatos(), '5|6|2|50%', 'tras deshacer');
  });

  await prueba('Inicio: los cambios se mantienen al recargar', async () => {
    await page.reload();
    await page.waitForSelector('h1');
    igual(await hoyDatos(), '5|6|2|50%', 'tras recargar');
    await page.click('#completadas summary');
    cierto(await page.isVisible('#completadas >> text=Tarea de prueba'), 'la tarea completada no aparece');
  });

  await prueba('Inicio: tarea con detalles, edición y validación de campo vacío', async () => {
    await page.click('#btn-anadir-tarea');
    await page.fill('#c-titulo', '   ');
    await guardar();
    cierto(await page.isVisible('#dialogo[open]'), 'el diálogo se cerró con el título vacío');
    await page.fill('#c-titulo', 'Tarea <b>con</b> detalles');
    await page.selectOption('#c-prioridad', 'alta');
    await guardar();
    cierto(await page.isVisible('text=Tarea <b>con</b> detalles'), 'el texto no se muestra escapado');
    igual(await page.evaluate(() => document.activeElement.id), 'btn-anadir-tarea', 'el foco vuelve al botón');
    await page.click('li.fila:has-text("detalles") [data-accion="editar"]');
    await page.fill('#c-titulo', 'Tarea editada');
    await guardar();
    cierto(await page.isVisible('text=Tarea editada'), 'no se guardó la edición');
  });

  await prueba('Inicio: agenda de otro día, evento nuevo y edición', async () => {
    await page.click('#btn-dia-siguiente');
    cierto(await page.isVisible('text=Agenda de mañana'), 'no cambió de día');
    cierto(await page.isVisible('text=Revisión del coche'), 'falta el evento de mañana');
    await page.click('#btn-anadir-evento');
    await page.fill('#c-titulo', 'Evento de prueba');
    await guardar();
    cierto(await page.isVisible('li.fila:has-text("Evento de prueba")'), 'el evento no aparece en mañana');
    await page.click('li.fila:has-text("Evento de prueba") [data-accion="editar"]');
    await page.fill('#c-titulo', 'Evento cambiado');
    await guardar();
    cierto(await page.isVisible('text=Evento cambiado'), 'no se editó el evento');
    await page.click('#btn-dia-hoy');
    cierto(await page.isVisible('text=Agenda de hoy'), 'no volvió a hoy');
  });

  await prueba('Inicio: los avisos incluyen pagos fijos y documentos que vencen', async () => {
    const avisos = await page.textContent('section[aria-labelledby="h-avisos"]');
    for (const t of ['Cuota del gimnasio', 'Alquiler', 'Póliza del seguro del coche', 'Cita para la ITV']) cierto(avisos.includes(t), `falta el aviso «${t}»`);
  });

  await prueba('Inicio: desconectar una fuente oculta sus datos y conserva los manuales', async () => {
    await page.click('#btn-ajustes');
    await page.uncheck('#f-calendario');
    await page.keyboard.press('Escape');
    igual((await hoyDatos()).split('|')[0], '1', 'eventos con el calendario desconectado');
    cierto(await page.isVisible('text=Comida con Marta'), 'desapareció el evento manual');
    await page.click('#btn-ajustes');
    await page.check('#f-calendario');
    await page.keyboard.press('Escape');
    igual((await hoyDatos()).split('|')[0], '5', 'eventos al reconectar');
  });

  await prueba('Inicio: añadir rápido cambia de tipo y guarda un gasto y una nota', async () => {
    await page.click('#btn-anadir');
    await page.fill('#c-titulo', 'Café');
    await page.check('input[name="tipo-rapido"][value="gasto"]');
    igual(await page.inputValue('#c-titulo'), 'Café', 'el texto se conserva al cambiar de tipo');
    await page.fill('#c-importe', '2.50');
    await guardar();
    await page.click('#btn-rapido-nota');
    await page.fill('#c-titulo', 'Nota de prueba rápida');
    await guardar();
    const e = await page.evaluate(() => JSON.parse(localStorage.getItem(Datos.CLAVE)));
    cierto(e.gastos.some((g) => g.concepto === 'Café' && g.importe === 2.5), 'no se guardó el gasto');
    cierto(e.documentos.some((d) => d.tipo === 'nota' && d.texto === 'Nota de prueba rápida'), 'no se guardó la nota');
  });

  await prueba('Ajustes: el nombre aparece en el saludo y la app es oscura aunque el sistema sea claro', async () => {
    await page.click('#btn-ajustes');
    await page.fill('#c-nombre', 'Prueba');
    await guardar();
    cierto((await page.textContent('h1')).endsWith(', Prueba'), 'el nombre no aparece en el saludo');
    igual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(15, 20, 48)', 'fondo oscuro');
    igual(await page.evaluate(() => getComputedStyle(document.querySelector('.tarjeta:not(.lienzo)')).backgroundColor), 'rgb(26, 33, 69)', 'tarjetas oscuras');
    igual(await page.$$eval('#btn-tema', (n) => n.length), 0, 'no debe haber botón de tema');
  });

  // ---------- Calendario ----------
  await prueba('Calendario: tira horizontal antes de Tareas, con las clases del día agrupadas y desplegables', async () => {
    // Calendario ficticio relativo a hoy, para no depender del real ni de la hora.
    const dia = (n) => { const d = new Date(Date.now() + n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
    const clase = (n, de, a, titulo, asignatura, tipo, lugar) => ({ id: titulo + n, titulo, inicio: `${dia(n)}T${de}`, fin: `${dia(n)}T${a}`, todoElDia: false, calendario: 'Clases', color: 'trabajo', lugar, clase: true, asignatura, tipo, grupo: '2', sesion: 7 });
    const eventos = [
      clase(1, '09:00', '11:00', 'AC.T.2', 'AC', 'Teoría', 'A-2-02'),
      clase(1, '11:00', '12:00', 'Com.T.2', 'Com', 'Teoría', 'A-2-02'),
      clase(1, '15:00', '17:00', 'ED.L.8', 'ED', 'Laboratorio', 'L-11'),
      { id: 'ex', titulo: 'Examen de prueba', inicio: `${dia(1)}T13:00`, fin: `${dia(1)}T14:00`, todoElDia: false, calendario: 'Exámenes', color: 'alerta', lugar: '' },
      { id: 'p', titulo: 'Partido de prueba', inicio: `${dia(2)}T21:00`, fin: `${dia(2)}T22:00`, todoElDia: false, calendario: 'Rayo Fifiano', color: 'salud', lugar: 'Polideportivo' },
      { id: 'e', titulo: 'Entrega de prueba', inicio: dia(-3), fin: dia(3), todoElDia: true, calendario: 'Tareas y deberes', color: 'dinero', lugar: '' },
      { id: 'v', titulo: 'Evento ya pasado', inicio: `${dia(-1)}T10:00`, fin: `${dia(-1)}T11:00`, todoElDia: false, calendario: 'Personal', color: 'personal', lugar: '' },
      { id: 'l', titulo: 'Evento lejano', inicio: `${dia(40)}T10:00`, fin: `${dia(40)}T11:00`, todoElDia: false, calendario: 'Personal', color: 'personal', lugar: '' },
    ];
    await page.route('**/api/calendario', (ruta) => ruta.fulfill({ json: { actualizado: `${dia(0)}T08:00`, eventos } }));
    try {
      await reiniciar();
      await page.waitForSelector('#cal-tira');
      const orden = await page.$$eval('main section[aria-labelledby]', (n) => n.map((x) => x.getAttribute('aria-labelledby')));
      cierto(orden.indexOf('h-calendario') >= 0 && orden.indexOf('h-calendario') < orden.indexOf('h-tareas'), 'el Calendario no va antes de Tareas');
      const tira = await page.textContent('#cal-tira');
      for (const t of ['Hoy', 'Mañana', 'Examen de prueba', 'Partido de prueba', 'Entrega de prueba', '3 clases', 'AC · Com · ED']) cierto(tira.includes(t), `falta «${t}» en la tira`);
      for (const t of ['Evento ya pasado', 'Evento lejano', 'AC.T.2', 'A-2-02']) cierto(!tira.includes(t), `no debería salir «${t}» en la tira`);
      igual(await page.$$eval('.cal-clases', (n) => n.length), 1, 'una sola tarjeta de clases');
      igual(await page.$eval('#cal-tira', (x) => getComputedStyle(x).overflowX), 'auto', 'desplazamiento horizontal');
      cierto(await page.$eval('#cal-tira', (x) => { const d = [...x.querySelectorAll('.cal-dia')]; return d.length >= 3 && d.every((el, i) => i === 0 || el.offsetLeft > d[i - 1].offsetLeft) && new Set(d.map((el) => el.offsetTop)).size === 1; }), 'los días no van uno detrás de otro en horizontal');

      await page.click('.cal-clases');
      igual(await page.getAttribute('.cal-clases', 'aria-expanded'), 'true', 'tarjeta desplegada');
      igual(await page.$$eval('#cal-detalle .fila', (n) => n.length), 3, 'clases en la vista ampliada');
      const detalle = await page.textContent('#cal-detalle');
      for (const t of ['09:00–11:00', 'AC · Teoría', 'Aula A-2-02', 'ED · Laboratorio', 'Aula L-11', 'sesión 7']) cierto(detalle.includes(t), `falta «${t}» en la vista ampliada`);
      igual(await page.evaluate(() => document.activeElement.className.includes('cal-clases')), true, 'el foco sigue en la tarjeta');
      await page.click('#cal-cerrar');
      igual(await page.$$eval('#cal-detalle', (n) => n.length), 0, 'la vista ampliada se cierra');

      await page.setViewportSize({ width: 375, height: 812 });
      cierto(await page.$eval('#cal-tira', (x) => x.scrollWidth > x.clientWidth), 'en móvil la tira no se desplaza');
      await sinDesborde();
      await page.$eval('#cal-tira', (x) => { x.scrollLeft = 150; });
      await page.click('.cal-clases');
      cierto(await page.$eval('#cal-tira', (x) => x.scrollLeft > 100), 'la tira vuelve al principio al desplegar');
      await sinDesborde();
    } finally {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.unroute('**/api/calendario');
    }
  });

  await prueba('Calendario: un evento añadido en la app aparece también en el calendario; una tarea no', async () => {
    await reiniciar();
    await page.click('#btn-dia-siguiente');
    await page.click('#btn-anadir-evento');
    await page.fill('#c-titulo', 'Cena de prueba');
    await page.fill('#c-hora', '21:30');
    await page.selectOption('#c-area', 'salud');
    await guardar();
    cierto((await page.textContent('#tostada')).includes('calendario'), 'el aviso no menciona el calendario');
    await page.waitForSelector('#cal-tira .cal-evento:has-text("Cena de prueba")');
    const tarjeta = await page.textContent('#cal-tira .cal-dia:has-text("Mañana") .cal-evento:has-text("Cena de prueba")');
    cierto(tarjeta.includes('21:30') && tarjeta.includes('Mi agenda'), 'la tarjeta no muestra la hora y «Mi agenda»');
    cierto(await page.isVisible('#cal-tira .cal-evento.area-salud:has-text("Cena de prueba")'), 'la tarjeta no lleva el color de su área');

    await page.fill('#tarea-rapida', 'Tarea que no es evento');
    await page.press('#tarea-rapida', 'Enter');
    await page.click('#btn-rapido-nota');
    await page.fill('#c-titulo', 'Nota que no es evento');
    await guardar();
    const tira = await page.textContent('#cal-tira');
    cierto(!tira.includes('Tarea que no es evento') && !tira.includes('Nota que no es evento'), 'en el calendario salen cosas que no son eventos');
    cierto(!tira.includes('Reunión de equipo') && !tira.includes('Revisión del coche'), 'salen los eventos de ejemplo de la fuente simulada');

    await page.click('li.fila:has-text("Cena de prueba") [data-accion="editar"]');
    await page.fill('#c-titulo', 'Cena cambiada');
    await guardar();
    await page.waitForSelector('#cal-tira .cal-evento:has-text("Cena cambiada")');
    await page.check('li.fila:has-text("Cena cambiada") .casilla');
    await page.waitForTimeout(300);
    cierto(!(await page.textContent('main')).includes('Cena cambiada') || !(await page.$$eval('#cal-tira', (n) => n.some((x) => x.textContent.includes('Cena cambiada')))), 'un evento hecho sigue en el calendario');
  });

  // ---------- Finanzas ----------
  await prueba('Finanzas: un gasto nuevo suma al mes y marca el exceso de su categoría', async () => {
    await reiniciar('#/finanzas');
    const antes = await page.textContent('.cifra');
    await page.click('#btn-anadir-gasto');
    await page.fill('#c-titulo', 'Compra grande');
    await page.fill('#c-importe', '400');
    await page.selectOption('#c-categoria', 'comida');
    await guardar();
    cierto(await page.textContent('.cifra') !== antes, 'el total no cambió');
    cierto(await page.isVisible('li.fila:has-text("Compra grande")'), 'el gasto no aparece');
    cierto((await page.textContent('.consejo')).includes('Comida'), 'el consejo no menciona el exceso en Comida');
    cierto(await page.isVisible('li.fila-barra:has-text("Comida") .barra.exceso'), 'la barra de Comida no marca exceso');
  });

  await prueba('Finanzas: límites, aportación a una meta y pago fijo nuevo', async () => {
    await page.click('#btn-anadir-presupuesto');
    await page.fill('#c-lim-comida', '900');
    await guardar();
    cierto(!(await page.isVisible('li.fila-barra:has-text("Comida") .barra.exceso')), 'Comida sigue en exceso tras subir el límite');
    await page.click('li.fila:has-text("Viaje a Lisboa") [data-form="aportacion"]');
    await page.fill('#c-importe', '600');
    await guardar();
    cierto(await page.isVisible('li.fila:has-text("Viaje a Lisboa") >> text=Conseguida'), 'la meta no figura como conseguida');
    await page.click('#btn-anadir-pagoFijo');
    await page.fill('#c-titulo', 'Seguro de prueba');
    await page.fill('#c-importe', '20');
    await page.fill('#c-dia', String(new Date().getDate()));
    await guardar();
    await page.goto(URL + '#/inicio');
    cierto((await page.textContent('section[aria-labelledby="h-avisos"]')).includes('Seguro de prueba'), 'el pago fijo de hoy no aparece en los avisos');
  });

  await prueba('Finanzas: navegación por meses', async () => {
    await page.goto(URL + '#/finanzas');
    cierto(await page.isDisabled('#btn-mes-siguiente'), 'se puede avanzar más allá del mes actual');
    const titulo = await page.textContent('#h-mes');
    await page.click('#btn-mes-anterior');
    cierto(await page.textContent('#h-mes') !== titulo, 'no cambió de mes');
    await page.click('#btn-mes-actual');
    igual(await page.textContent('#h-mes'), titulo, 'vuelta al mes actual');
  });

  // ---------- Viajes ----------
  await prueba('Finanzas: gasto en dos toques con importe primero, categoría sugerida, habituales y repetir', async () => {
    await reiniciar('#/finanzas');
    await page.click('#btn-anadir');
    igual(await page.evaluate(() => document.activeElement.id), 'c-importe', 'el importe no recibe el foco al abrir el formulario');
    const hoy = await page.inputValue('#c-fecha');
    await page.keyboard.press('Escape');
    const ayer = await page.evaluate((h) => Util.sumarDias(h, -1), hoy);
    const numGastos = async () => Number((await page.textContent('#h-gastos')).match(/\d+/)[0]);
    const apuntar = async (concepto, importe, categoria, fecha) => {
      await page.click('#btn-anadir');
      await page.fill('#c-importe', String(importe));
      if (concepto) await page.fill('#c-titulo', concepto);
      await page.selectOption('#c-categoria', categoria);
      await page.fill('#c-fecha', fecha);
      await guardar();
    };

    // Dos veces el mismo gasto en días distintos: ya es «habitual».
    await apuntar('Café de la esquina', 1.5, 'ocio', ayer);
    await apuntar('Café de la esquina', 1.5, 'ocio', hoy);

    // Al escribir el concepto se sugiere la categoría y, si es idéntico y no hay importe, también el importe.
    await page.click('#btn-anadir');
    await page.fill('#c-titulo', 'café de');
    igual(await page.inputValue('#c-categoria'), 'ocio', 'no sugiere la categoría al escribir el concepto');
    igual(await page.inputValue('#c-importe'), '', 'rellena el importe con un concepto a medias');
    await page.fill('#c-titulo', 'Café de la esquina');
    igual(await page.inputValue('#c-importe'), '1.5', 'no sugiere el importe de la última vez');
    await page.selectOption('#c-categoria', 'salud');
    await page.fill('#c-titulo', 'Café de la esquina ');
    igual(await page.inputValue('#c-categoria'), 'salud', 'cambia una categoría que el usuario ya eligió');
    await page.keyboard.press('Escape');

    // Un toque: habitual, último y repetir desde una fila.
    const n0 = await numGastos();
    await page.click('button[data-accion="gas-habitual"]:has-text("Café de la esquina")');
    igual(await numGastos(), n0 + 1, 'el habitual no apunta el gasto');
    cierto((await page.textContent('#tostada')).includes('apuntados hoy'), 'no avisa de que lo apuntó');
    await page.click('#btn-repetir-gasto');
    igual(await numGastos(), n0 + 2, 'repetir el último no apunta el gasto');
    await page.locator('li.fila:has-text("Café de la esquina") [data-accion="gas-repetir"]').first().click();
    igual(await numGastos(), n0 + 3, 'repetir desde la fila no apunta el gasto');

    // Sin concepto: se apunta con el nombre de la categoría.
    await page.click('#btn-anadir');
    await page.fill('#c-importe', '12');
    await page.selectOption('#c-categoria', 'salud');
    await guardar();
    cierto(await page.isVisible('li.fila:has-text("Salud"):has-text("12 €")'), 'un gasto sin concepto no se apunta con su categoría');
    await reiniciar();   // deja los datos de ejemplo intactos para las pruebas siguientes
  });

  await prueba('Viajes: sección escondida dentro de Finanzas, con presupuesto, conceptos de colores y gráfico global', async () => {
    await reiniciar('#/finanzas');
    igual(await page.$$eval('#nav-lateral a', (n) => n.length), 3, 'la navegación de MhVida sigue teniendo tres apartados');
    await page.click('#btn-viajes');
    await page.waitForSelector('#barra-viaje');
    igual(await page.getAttribute('#nav-lateral a[href="#/finanzas"]', 'aria-current'), 'page', 'Finanzas sigue marcada en la navegación');
    cierto((await page.textContent('h1')).includes('Escapada a Lisboa'), 'no se abre el viaje de ejemplo');

    await page.click('#btn-anadir-viaje');
    await page.fill('#c-titulo', 'Roma de prueba');
    await page.fill('#c-presupuesto', '1000');
    await page.fill('#c-lim-compras', '10');
    await guardar();
    igual(await page.textContent('h1'), 'Roma de prueba', 'se abre el viaje nuevo');
    for (const nombre of ['Ana', 'Luis', 'Marta']) {
      await page.click('#btn-anadir-persona');
      await page.fill('#c-titulo', nombre);
      await guardar();
    }
    await page.click('#btn-anadir-persona');
    await page.fill('#c-titulo', 'ana');
    await guardar();
    cierto(await page.isVisible('#dialogo[open]'), 'admite dos personas con el mismo nombre');
    await page.keyboard.press('Escape');

    const gasto = async (detalle, concepto, importe, quien) => {
      await page.click('#btn-anadir-gastoViaje');
      await page.fill('#c-titulo', detalle);
      await page.selectOption('#c-concepto', concepto);
      await page.fill('#c-importe', importe);
      await page.selectOption('#c-pago', { label: quien });
      await guardar();
    };
    await gasto('Hotel', 'alojamiento', '300', 'Pagó Ana');
    await gasto('Tren', 'transportes', '60', 'A medias (cada uno su parte)');
    await gasto('Cena', 'comida', '90', 'Pagó Luis');
    await gasto('Crema de sol', 'compras', '12', 'Pagó Ana');

    const limpio = (t) => t.replace(/\s+/g, ' ');
    const total = limpio(await page.textContent('section[aria-labelledby="h-viaje-total"] .cifra'));
    cierto(total.includes('462 €') && total.includes('de 1000 € presupuestados'), `total y presupuesto: ${total}`);
    cierto(limpio(await page.textContent('.consejo')).includes('Quedan 538 €'), 'no dice cuánto queda del presupuesto');

    // Gráfico global: un tramo por concepto, con anchos proporcionales y colores distintos.
    const tramos = await page.$$eval('#barra-viaje span', (n) => n.map((x) => ({ k: x.dataset.concepto, ancho: parseFloat(x.style.width), color: getComputedStyle(x).backgroundColor })));
    igual(tramos.map((t) => t.k).join(), 'alojamiento,transportes,comida,compras', 'tramos del gráfico');
    cierto(Math.abs(tramos[0].ancho - 30) < 0.1 && Math.abs(tramos[3].ancho - 1.2) < 0.1, 'los anchos no son proporcionales al gasto');
    igual(new Set(tramos.map((t) => t.color)).size, 4, 'cada concepto con su color');
    const leyenda = limpio(await page.textContent('.leyenda-viaje'));
    cierto(leyenda.includes('Alojamiento 300 € 65 %') && leyenda.includes('Compras 12 € 3 %'), `leyenda: ${leyenda}`);

    // Cada gasto dice para qué es y sale bajo su concepto; el límite superado se marca.
    cierto(limpio(await page.textContent('#concepto-compras')).includes('Crema de sol'), 'el detalle no sale bajo Compras');
    cierto(limpio(await page.textContent('#concepto-compras')).includes('12 € / 10 €'), 'no muestra el límite del concepto');
    cierto(await page.isVisible('#concepto-compras .barra.exceso'), 'no marca el límite superado');
    cierto(!(await page.isVisible('#concepto-comida .barra.exceso')), 'marca exceso donde no lo hay');
  });

  await prueba('Viajes: reparto entre personas, quién ha pagado más y pagos para quedar en paz', async () => {
    const limpio = (t) => t.replace(/\s+/g, ' ');
    // Total 462 €: a cada uno le tocan 154 €. Ana pagó 300 + 12 + 20, Luis 90 + 20, Marta 20.
    const cuentas = limpio(await page.innerText('section[aria-labelledby="h-viaje-personas"]'));
    for (const t of ['Ana Le deben 178 €', 'Ha pagado 332 €', 'Luis Debe 44 €', 'Ha pagado 110 €', 'Marta Debe 134 €', 'Le toca 154 €']) cierto(cuentas.includes(t), `falta «${t}» en las cuentas`);
    cierto(limpio(await page.innerText('#viaje-mayor')).includes('Quien más ha pagado: Ana, 332 €'), 'no dice quién ha pagado más');
    const pagos = limpio(await page.innerText('#viaje-pagos'));
    cierto(pagos.includes('Marta paga a Ana 134 €') && pagos.includes('Luis paga a Ana 44 €'), `pagos: ${pagos}`);

    // No se puede quitar a quien tiene gastos pagados.
    await page.click('li.fila:has-text("Ana") [data-lista="personas"]');
    cierto((await page.textContent('#tostada')).includes('tiene gastos pagados'), 'deja quitar a alguien con gastos pagados');
    cierto(await page.isVisible('li.fila:has-text("Ha pagado 332")'), 'Ana ha desaparecido');

    // Cambiar un gasto a «a medias» rehace las cuentas: Ana 12 + 100 + 20, Luis 90 + 100 + 20, Marta 100 + 20.
    await page.click('li.fila:has-text("Hotel") [data-accion="editar"]');
    await page.selectOption('#c-pago', { label: 'A medias (cada uno su parte)' });
    await guardar();
    const nuevas = limpio(await page.innerText('section[aria-labelledby="h-viaje-personas"]'));
    cierto(nuevas.includes('Luis Le deben 56 €') && nuevas.includes('Ana Debe 22 €') && nuevas.includes('Marta Debe 34 €'), `cuentas tras el cambio: ${nuevas}`);

    // Borrar un gasto y deshacer; todo se conserva al recargar.
    await page.click('li.fila:has-text("Cena") [data-lista="gastos"]');
    cierto(limpio(await page.textContent('section[aria-labelledby="h-viaje-total"] .cifra')).includes('372 €'), 'el total no baja al borrar');
    await page.click('#tostada button');
    cierto(limpio(await page.textContent('section[aria-labelledby="h-viaje-total"] .cifra')).includes('462 €'), 'deshacer no recupera el gasto');
    await sincronizado();
    await page.reload();
    await page.waitForSelector('#barra-viaje');
    await page.click('button.pastilla:has-text("Roma de prueba")');
    cierto(limpio(await page.innerText('#viaje-pagos')).includes('Marta paga a Luis 34 €'), 'las cuentas no se conservan al recargar');
    igual((await (await page.request.get(URL + 'api/datos')).json()).estado.viajes.length, 2, 'los viajes no llegan al archivo del PC');

    // Dos viajes: se cambia de uno a otro. En móvil no se desborda. Volver lleva a Finanzas.
    await page.click('button.pastilla:has-text("Escapada a Lisboa")');
    cierto((await page.textContent('h1')).includes('Escapada a Lisboa'), 'no cambia de viaje');
    await page.setViewportSize({ width: 375, height: 812 });
    await sinDesborde();
    igual(await page.$$eval('main *', (n) => n.filter((x) => x.getBoundingClientRect().right > innerWidth + 1).length), 0, 'elementos que se salen en móvil');
    igual(await page.$$eval('#nav-inferior a', (n) => n.length), 3, 'la barra inferior de MhVida sigue con tres apartados');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.click('#volver-finanzas');
    await page.waitForSelector('#btn-viajes');
  });

  await prueba('Viajes: gasto entre algunas personas, importes distintos y pagos marcados como hechos', async () => {
    const limpio = (t) => t.replace(/\s+/g, ' ');
    await reiniciar('#/finanzas');
    await page.click('#btn-viajes');
    await page.waitForSelector('#barra-viaje');
    await page.click('#btn-anadir-viaje');
    await page.fill('#c-titulo', 'Reparto fino');
    await guardar();
    for (const nombre of ['Ana', 'Luis', 'Marta']) {
      await page.click('#btn-anadir-persona');
      await page.fill('#c-titulo', nombre);
      await guardar();
    }
    const gasto = async (detalle, importe, quien) => {
      await page.click('#btn-anadir-gastoViaje');
      await page.fill('#c-titulo', detalle);
      await page.fill('#c-importe', importe);
      await page.selectOption('#c-pago', { label: quien });
      return page.locator('#dialogo');
    };
    // Taxi 30 € pagado por Ana, de todos: 10 € cada uno.
    await gasto('Taxi', '30', 'Pagó Ana');
    await guardar();
    // Cena 60 € pagada por Luis, solo entre Ana y Luis: 30 € cada uno. Marta no comparte.
    await gasto('Cena', '60', 'Pagó Luis');
    await page.uncheck('label.marca-persona:has-text("Marta") input');
    await guardar();
    // Hotel 100 € pagado por Marta, con importes distintos: Ana 50, Luis 30, Marta 20.
    await gasto('Hotel', '100', 'Pagó Marta');
    await page.selectOption('#c-modo', 'importes');
    await page.click('#dialogo summary');
    await page.locator('input[name^="parte-"]').nth(0).fill('50');
    await page.locator('input[name^="parte-"]').nth(1).fill('30');
    await page.locator('input[name^="parte-"]').nth(2).fill('10');
    await guardar();
    cierto((await page.isVisible('#dialogo[open]')), 'acepta importes que no suman el total');
    cierto(limpio(await page.textContent('#tostada')).includes('suman 90 €'), 'no avisa de que los importes no suman');
    await page.locator('input[name^="parte-"]').nth(2).fill('20');
    await guardar();

    // Ana: 30 pagado, 90 que le tocan (10 + 30 + 50). Luis: 60 pagado, 70 que le tocan. Marta: 100 pagado, 30 que le tocan.
    const cuentas = limpio(await page.innerText('section[aria-labelledby="h-viaje-personas"]'));
    for (const t of ['Ana Debe 60 €', 'Luis Debe 10 €', 'Marta Le deben 70 €']) cierto(cuentas.includes(t), `falta «${t}»: ${cuentas}`);
    cierto(limpio(await page.innerText('#viaje-pagos')).includes('Ana paga a Marta 60 €') && limpio(await page.innerText('#viaje-pagos')).includes('Luis paga a Marta 10 €'), 'pagos sugeridos');
    cierto(limpio(await page.innerText('.fila:has-text("Cena")')).includes('Entre Ana, Luis'), 'no dice con quién se reparte la cena');

    // Ana paga a Marta: se registra, las cuentas se recalculan y el pago aparece en «Pagos hechos».
    await page.click('button[aria-label="Marcar como pagado: Ana paga a Marta"]');
    const tras = limpio(await page.innerText('#viaje-pagos'));
    cierto(!tras.includes('Ana paga') && tras.includes('Luis paga a Marta 10 €'), `tras pagar: ${tras}`);
    cierto(limpio(await page.innerText('#viaje-hechos')).includes('Ana pagó a Marta'), 'el pago no aparece en «Pagos hechos»');
    await sincronizado();
    await page.reload();
    await page.waitForSelector('#barra-viaje');
    cierto(!limpio(await page.innerText('#viaje-pagos')).includes('Ana paga'), 'el pago no se conserva al recargar');

    // Deshacer el pago lo devuelve a las cuentas.
    await page.click('#viaje-hechos [data-lista="pagos"]');
    cierto(limpio(await page.innerText('#viaje-pagos')).includes('Ana paga a Marta 60 €'), 'deshacer el pago no devuelve la deuda');
  });

  await prueba('Viajes: reparto por partes, gasto en otra moneda, pago parcial, deudas directas, filtro, archivar y CSV', async () => {
    const limpio = (t) => t.replace(/\s+/g, ' ');
    await page.click('#btn-anadir-viaje');
    await page.fill('#c-titulo', 'Mixto');
    await guardar();
    for (const nombre of ['Ana', 'Luis']) {
      await page.click('#btn-anadir-persona');
      await page.fill('#c-titulo', nombre);
      await guardar();
    }
    // Vino 30 € pagado por Ana, por partes 2 y 1: Ana 20 €, Luis 10 €.
    await page.click('#btn-anadir-gastoViaje');
    await page.fill('#c-titulo', 'Vino');
    await page.fill('#c-importe', '30');
    await page.selectOption('#c-pago', { label: 'Pagó Ana' });
    await page.selectOption('#c-modo', 'partes');
    await page.click('#dialogo summary');
    await page.locator('input[name^="parte-"]').nth(0).fill('2');
    await page.locator('input[name^="parte-"]').nth(1).fill('1');
    await guardar();
    // Metro 22 $ pagado por Luis, con 1 € = 1,1 $: 20 € entre los dos.
    await page.click('#btn-anadir-gastoViaje');
    await page.fill('#c-titulo', 'Metro NY');
    await page.selectOption('#c-divisa', 'USD');
    await page.fill('#c-importeOrig', '22');
    await page.fill('#c-cambio', '1.1');
    await page.selectOption('#c-pago', { label: 'Pagó Luis' });
    await guardar();
    cierto(limpio(await page.innerText('#concepto-comida')).includes('Metro NY 20 €'), 'la compra en dólares no se pasa a euros');
    cierto(limpio(await page.innerText('#concepto-comida')).includes('22 $ (1 € = 1,1)'), 'no muestra el importe original');
    cierto(limpio(await page.innerText('#concepto-comida')).includes('Vino 30 €'), 'el vino no sale');
    cierto(limpio(await page.innerText('#concepto-comida')).includes('(por partes)'), 'no indica que el vino es por partes');
    // Ana: pagó 30 y le tocan 20 + 10 = 30. Luis: pagó 20 y le tocan 10 + 10 = 20. Están en paz.
    cierto(limpio(await page.innerText('#viaje-pagos')).includes('Nadie debe nada'), `cuentas tras vino y metro: ${await page.innerText('#viaje-pagos')}`);

    // Cena 20 € pagada por Luis, a partes iguales: Ana debe 10 € más.
    await page.click('#btn-anadir-gastoViaje');
    await page.fill('#c-titulo', 'Cena');
    await page.fill('#c-importe', '20');
    await page.selectOption('#c-pago', { label: 'Pagó Luis' });
    await guardar();
    cierto(limpio(await page.innerText('#viaje-pagos')).includes('Ana paga a Luis 10 €'), 'la cena no cambia las cuentas');

    // Pago parcial de 4 €: queda 6 €.
    await page.click('button[aria-label="Pagar otro importe: Ana a Luis"]');
    cierto((await page.inputValue('#c-importe')) === '10.00', 'el importe sugerido no aparece en el formulario');
    await page.fill('#c-importe', '4');
    await guardar();
    cierto(limpio(await page.innerText('#viaje-pagos')).includes('Ana paga a Luis 6 €'), 'el pago parcial no deja lo que falta');

    // Deudas directas: el mismo total, sin juntar.
    await page.click('#alternar-directas');
    cierto((await page.getAttribute('#alternar-directas', 'aria-pressed')) === 'true', 'no cambia a deudas directas');
    await page.click('#alternar-directas');

    // Filtro por quien pagó: se oculta el vino de Ana.
    await page.click('button.pastilla:has-text("Pagó Luis")');
    cierto(!(await page.isVisible('#concepto-comida li.fila:has-text("Vino")')), 'el filtro no oculta los gastos de otra persona');
    await page.click('#filtro-todos');

    // Exportar: un CSV con nombre del viaje.
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('#exportar-viaje')]);
    cierto(descarga.suggestedFilename().startsWith('viaje-mixto'), `nombre del CSV: ${descarga.suggestedFilename()}`);

    // Archivar: sale de la vista; se restaura desde su pastilla.
    await page.click('#archivar-viaje');
    cierto(!(await page.isVisible('h1:has-text("Mixto")')), 'el viaje archivado sigue abierto');
    await page.click('button.pastilla:has-text("Mixto")');
    cierto(await page.isVisible('#restaurar-viaje'), 'no se puede restaurar el viaje archivado');
    await page.click('#restaurar-viaje');
    cierto(!(await page.isVisible('#restaurar-viaje')), 'el viaje no vuelve a estar activo');
  });

  // ---------- Salud ----------
  await prueba('Salud: entreno, comida sugerida, peso y objetivos actualizan los datos', async () => {
    // Gimnasio: un entreno nuevo sale en «Entrenos recientes» y el objetivo semanal cambia el plan.
    await reiniciar('#/gimnasio');
    const numEntrenos = () => page.$$eval('[id^="del-entrenos-"]', (n) => n.length);
    const antes = await numEntrenos();
    await page.click('#btn-anadir-entreno');
    await page.fill('#c-fecha', await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }));
    await guardar();
    igual(await numEntrenos(), antes + 1, 'entrenos recientes');
    await page.click('#btn-anadir-objetivos');
    await page.fill('#c-entrenosSemana', '2');
    await guardar();
    igual(await page.evaluate(() => MVOEstado().objetivos.entrenosSemana), 2, 'el objetivo no cambió');
    igual(await page.$$eval('.dia-previsto, .dia-hecho, .dia-perdido', (n) => n.length >= 2), true, 'el plan refleja el objetivo');
    // Comida: la sugerencia de cena se apunta y el peso nuevo sale en su anillo.
    await page.goto(URL + '#/comida');
    await page.waitForSelector('#sug-cena');
    await page.click('#sug-cena');
    cierto((await page.inputValue('#c-titulo')).length > 3, 'la sugerencia no rellena el formulario');
    await guardar();
    cierto((await page.textContent('section[aria-labelledby="h-comidas"]')).includes('Cena'), 'la cena no quedó apuntada');
    cierto(!(await page.isVisible('#sug-cena')), 'la sugerencia de cena sigue visible');
    await page.click('#btn-anadir-peso');
    await page.fill('#c-kg', '74.1');
    await guardar();
    igual((await anillos()).split('|')[1], '74,1', 'peso actual');
  });

  // ---------- Documentos ----------
  await prueba('Salud: sesión de fuerza con series, descanso, la última vez, progreso y rutinas', async () => {
    const limpio = (t) => t.replace(/\s+/g, ' ');
    await reiniciar('#/salud');
    await page.click('#btn-empezar-sesion');
    await page.waitForSelector('#descanso');
    cierto((await page.textContent('h1')).includes('Sesión de fuerza'), 'no abre la pantalla de sesión');
    cierto(await page.isVisible('.sesion-cifras'), 'falta el resumen de la sesión');

    const anadirEjercicio = async (nombre) => {
      await page.click('#btn-anadir');   // lleva a la biblioteca; «Propio» crea un ejercicio con ese nombre
      await page.click('#btn-anadir-propio');
      await page.fill('#c-titulo', nombre);
      await guardar();
      await page.waitForSelector('#descanso');
    };
    const kg = page.locator('input[data-campo="kg"]');
    const reps = page.locator('input[data-campo="reps"]');
    await anadirEjercicio('Press banca');
    igual(await page.locator('li.serie:not(.serie-cabecera)').count(), 3, 'series de partida');
    await kg.nth(0).fill('60'); await kg.nth(0).press('Tab');
    await reps.nth(0).fill('8'); await reps.nth(0).press('Tab');
    await page.locator('input[data-accion="ent-hecha"]').nth(0).check();
    cierto(await page.isVisible('#descanso.activo'), 'no arranca el descanso al marcar la serie');
    const t0 = await page.textContent('#descanso-tiempo');
    await page.waitForTimeout(1400);
    cierto((await page.textContent('#descanso-tiempo')) !== t0, 'el temporizador no avanza');
    const cifras = limpio(await page.textContent('#sesion-resumen'));
    cierto(cifras.includes('1 serie hecha') && cifras.includes('480 kg'), `resumen de la sesión: ${cifras}`);
    await page.click('#btn-descanso-saltar');
    cierto(!(await page.isVisible('#descanso.activo')), 'saltar no para el descanso');

    await page.click('button:has-text("Añadir serie")');
    igual(await page.locator('li.serie:not(.serie-cabecera)').count(), 4, 'añadir serie');
    await page.click('#btn-terminar-sesion');
    await page.waitForSelector('#h-plan');
    const entrenos = limpio(await page.textContent('section[aria-labelledby="h-entrenos"]'));
    cierto(entrenos.includes('1 ejercicio') && entrenos.includes('480 kg'), `el entreno no resume la sesión: ${entrenos}`);
    cierto(limpio(await page.textContent('#progreso-texto')).includes('60 kg × 8'), 'el progreso no enseña la marca');

    // Segunda sesión: el ejercicio se copia de la última vez y se puede guardar como rutina.
    await page.click('#btn-empezar-sesion');
    await page.waitForSelector('#descanso');
    await anadirEjercicio('press banca');
    igual(await kg.nth(0).inputValue(), '60', 'no copia el peso de la última vez');
    cierto(limpio(await page.textContent('.ej-previo')).includes('60 × 8'), 'no dice qué hizo la última vez');
    cierto((await page.locator('li.serie.hecha').count()) === 0, 'las series copiadas vienen marcadas como hechas');
    await kg.nth(0).fill('65'); await kg.nth(0).press('Tab');
    await page.locator('input[data-accion="ent-hecha"]').nth(0).check();
    await page.click('#btn-guardar-rutina');
    await page.fill('#c-titulo', 'Empuje');
    await guardar();
    await page.click('#btn-terminar-sesion');
    await page.waitForSelector('#h-plan');
    cierto(limpio(await page.textContent('#progreso-texto')).includes('+5 kg'), 'el progreso no enseña la subida');
    cierto(limpio(await page.textContent('section[aria-labelledby="h-rutinas"]')).includes('Empuje'), 'falta la rutina guardada');

    // Empezar con la rutina trae sus ejercicios; una sesión vacía no cuenta como entreno.
    await page.click('button[aria-label="Empezar la rutina Empuje"]');
    await page.waitForSelector('#descanso');
    cierto(await page.isVisible('h2:has-text("Press banca")'), 'la rutina no trae su ejercicio');
    await page.click('button[aria-label^="Quitar el ejercicio"]');
    await page.click('#btn-terminar-sesion');
    await page.waitForSelector('#h-plan');
    cierto((await page.textContent('#tostada')).includes('descartada'), 'una sesión sin ejercicios cuenta como entreno');
    await reiniciar();   // deja los datos de ejemplo intactos para las pruebas siguientes
  });

  await prueba('Entreno: se reordenan los ejercicios de la sesión con subir y bajar', async () => {
    await reiniciar('#/salud');
    await page.click('#btn-empezar-sesion');
    await page.waitForSelector('#descanso');
    for (const nombre of ['Press banca', 'Remo', 'Curl']) {
      await page.click('#btn-anadir');
      await page.click('#btn-anadir-propio');
      await page.fill('#c-titulo', nombre);
      await guardar();
      await page.waitForSelector('#descanso');
    }
    const orden = () => page.$$eval('.ejercicio-nombre', (n) => n.map((x) => x.textContent.trim()).join(','));
    igual(await orden(), 'Press banca,Remo,Curl', 'orden inicial');
    cierto(await page.locator('button[aria-label^="Subir el ejercicio Press"]').isDisabled(), 'el primero se puede subir');
    cierto(await page.locator('button[aria-label^="Bajar el ejercicio Curl"]').isDisabled(), 'el último se puede bajar');
    await page.click('button[aria-label^="Subir el ejercicio Curl"]');
    await page.click('button[aria-label^="Subir el ejercicio Curl"]');   // el foco sigue en el mismo botón
    igual(await orden(), 'Curl,Press banca,Remo', 'tras subir Curl dos veces');
    await page.click('button[aria-label^="Bajar el ejercicio Press"]');
    igual(await orden(), 'Curl,Remo,Press banca', 'tras bajar Press banca');
    await page.reload();
    await page.waitForSelector('#descanso');
    igual(await orden(), 'Curl,Remo,Press banca', 'el orden no se guarda');
    await reiniciar();
  });

  await prueba('Biblioteca de ejercicios: búsqueda, filtros, ficha con dibujos, añadir a la sesión y miniatura', async () => {
    const limpio = (t) => t.replace(/\s+/g, ' ');
    await reiniciar('#/salud');
    await page.click('#ir-ejercicios');
    await page.waitForSelector('#ej-buscar');
    const total = await page.locator('.ej-boton').count();
    cierto(total >= 100, `pocos ejercicios: ${total}`);
    await page.fill('#ej-buscar', 'curl');
    const curl = await page.locator('.ej-boton').count();
    cierto(curl > 0 && curl < total, 'la búsqueda no filtra');
    await page.fill('#ej-buscar', 'zzzz-nada');
    cierto(limpio(await page.textContent('#ej-resultados')).length > 0, 'sin resultados no dice nada');
    await page.fill('#ej-buscar', '');
    await page.click('[data-accion="ej-musculo"][id="ej-m-pecho"]');
    const pecho = await page.locator('.ej-boton').count();
    cierto(pecho > 0 && pecho < total, 'el filtro de músculo no filtra');
    await page.click('[data-accion="ej-musculo"][id="ej-m-pecho"]');

    // Ficha: dos dibujos (inicio y final), pasos y consejo.
    await page.fill('#ej-buscar', 'banca plano');
    await page.click('.ej-boton');
    await page.waitForSelector('.ej-dos svg');
    igual(await page.locator('.ej-dos svg').count(), 2, 'la ficha no tiene los dos dibujos');
    igual(await page.locator('.ej-pasos li').count(), 3, 'la ficha no tiene tres pasos');

    // Añadir a la sesión desde la ficha: abre la sesión con el ejercicio y su miniatura.
    await page.click('#ej-anadir');
    await page.waitForSelector('#descanso');
    cierto(await page.isVisible('h2:has-text("Banca Plano")'), 'el ejercicio no llega a la sesión');
    cierto(await page.isVisible('.ej-mini-boton svg'), 'falta la miniatura del ejercicio');
    await page.click('.ej-mini-boton');
    await page.waitForSelector('.ej-dos svg');
    cierto(!(await page.isVisible('#ej-anadir')), 'la ficha de la sesión ofrece añadirlo otra vez');
    await page.keyboard.press('Escape');
    await page.click('#btn-terminar-sesion');
    await reiniciar();
  });

  await prueba('Recordatorios diarios: tres de partida, tick con barra de progreso, atrasados, nuevo, otro día y avisos', async () => {
    const limpio = (t) => t.replace(/\s+/g, ' ');
    await reiniciar('#/inicio');
    const agenda = limpio(await page.textContent('section[aria-labelledby="h-agenda"]'));
    cierto(agenda.includes('Medicación de la mañana') && agenda.includes('Suplementos') && agenda.includes('Medicación de la noche'), `faltan los recordatorios de partida: ${agenda}`);
    cierto(agenda.includes('Nada más despertar') && agenda.includes('Por la noche'), 'faltan las notas de los recordatorios');
    const barra = () => page.getAttribute('section[aria-labelledby="h-agenda"] [role="progressbar"]', 'aria-valuenow').then(Number);
    const antes = await barra();

    await page.check('#chk-rec-rec-despertar');
    await page.waitForTimeout(400);
    cierto((await barra()) > antes, 'la barra no sube al marcar');
    cierto(await page.isChecked('#chk-rec-rec-despertar'), 'la marca no se queda');
    await page.reload();
    await page.waitForSelector('#chk-rec-rec-despertar');
    cierto(await page.isChecked('#chk-rec-rec-despertar'), 'la marca no sobrevive a recargar');
    await page.uncheck('#chk-rec-rec-despertar');
    await page.waitForTimeout(400);
    igual(await barra(), antes, 'la barra no baja al desmarcar');

    // Uno nuevo con una hora ya pasada sale como atrasado, también en «Hoy».
    await page.click('#btn-anadir-recordatorio');
    await page.fill('#c-titulo', 'Beber agua');
    await page.fill('#c-hora', '00:01');
    await guardar();
    cierto(limpio(await page.textContent('section[aria-labelledby="h-agenda"] li:has-text("Beber agua")')).includes('Atrasado'), 'no marca el atrasado');
    cierto(limpio(await page.textContent('section[aria-labelledby="h-hoy"]')).includes('Atrasado desde las 00:01'), 'el atrasado no sale en Hoy');
    await page.click('#hoy-chk-rec-' + (await page.evaluate(() => MVOEstado().recordatorios.find((r) => r.titulo === 'Beber agua').id)));
    await page.waitForTimeout(400);
    cierto(!limpio(await page.textContent('section[aria-labelledby="h-agenda"] li:has-text("Beber agua")')).includes('Atrasado'), 'sigue atrasado tras marcarlo en Hoy');

    // Mañana: se ven pero no se pueden marcar; ayer no hecho.
    await page.click('#btn-dia-siguiente');
    cierto(await page.isDisabled('#chk-rec-rec-despertar'), 'se pueden marcar los de mañana');
    await page.click('#btn-dia-anterior');
    await page.click('#btn-dia-anterior');
    cierto(limpio(await page.textContent('section[aria-labelledby="h-agenda"]')).includes('No hecho'), 'ayer no dice qué no se hizo');
    await page.click('#btn-dia-hoy');

    // Borrar uno.
    await page.click('section[aria-labelledby="h-agenda"] li:has-text("Beber agua") [data-accion="borrar"]');
    igual(await page.locator('section[aria-labelledby="h-agenda"] li:has-text("Beber agua")').count(), 0, 'no se borra el recordatorio');

    // Avisos con la app abierta (sin PC): a su hora avisa, repite cada hora y media mientras no tenga el tick; hecho, no avisa.
    const avisos = await page.evaluate(() => {
      const salidas = [];
      window.Notification = class { static get permission() { return 'granted'; } constructor(t, o) { salidas.push(o.body); } };
      localStorage.removeItem('mvo:rec-avisos:v2');
      const mk = (hecho, hhmm) => () => ({ hoy: '2026-12-01', hhmm, estado: { recordatorios: [{ id: 'a', titulo: 'Pastilla', hora: '08:00', activo: true }], recordatoriosHechos: hecho ? [{ id: 'a|2026-12-01', rec: 'a', fecha: '2026-12-01' }] : [] } });
      Recordatorios.comprobar(mk(false, '07:59'));   // aún no es la hora: nada
      Recordatorios.comprobar(mk(false, '08:00'));   // primer aviso, a su hora
      Recordatorios.comprobar(mk(false, '08:30'));   // demasiado pronto (antes repetía a la media hora)
      Recordatorios.comprobar(mk(false, '09:29'));   // aún no ha pasado hora y media
      Recordatorios.comprobar(mk(false, '09:30'));   // segundo, a la hora y media
      Recordatorios.comprobar(mk(true, '11:00'));    // hecho: nada
      Recordatorios.comprobar(mk(false, '11:00'));   // tercero
      Recordatorios.comprobar(mk(false, '12:00'));   // demasiado pronto
      Recordatorios.comprobar(mk(false, '16:00'));   // cuarto: no hay límite mientras siga sin tick
      localStorage.removeItem('mvo:rec-avisos:v2');
      return salidas;
    });
    igual(avisos.length, 4, `avisos enviados: ${JSON.stringify(avisos)}`);
    cierto(avisos[0].includes('Pastilla') && avisos[0].includes('08:00'), 'el aviso no dice qué falta');
    await reiniciar();
  });

  await prueba('Recordatorios con la app cerrada: el PC avisa a su hora, repite cada hora y media y para con el tick', async () => {
    await reiniciar('#/inicio');
    await page.request.delete(URL + 'api/avisos', { headers: { 'X-MVO': '1' } });
    const ctx = await nuevoContexto({ viewport: { width: 390, height: 844 } });
    await ctx.grantPermissions(['notifications'], { origin: RAIZ.replace(/\/$/, '') });
    // Chromium de pruebas no tiene servicio push: se simula la suscripción (con una clave P-256 de verdad).
    await ctx.addInitScript(() => {
      window.MVO_AVISOS_NUBE = '';   // esta prueba es la de los avisos desde el PC, no desde la nube
      if (!window.PushManager) return;
      let sub = null;
      const falsa = async () => {
        const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
        const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const p256dh = b64u(await crypto.subtle.exportKey('raw', par.publicKey));
        const auth = b64u(crypto.getRandomValues(new Uint8Array(16)));
        const endpoint = 'https://web.push.apple.com/prueba-movil';
        return { endpoint, options: {}, toJSON: () => ({ endpoint, keys: { p256dh, auth } }), unsubscribe: async () => { sub = null; return true; } };
      };
      PushManager.prototype.subscribe = async function () { sub = sub || (await falsa()); return sub; };
      PushManager.prototype.getSubscription = async function () { return sub; };
    });
    const movil = await ctx.newPage();
    const enviar = async (cuando) => (await (await page.request.post(URL + 'api/avisos/comprobar', {
      headers: { 'X-MVO': '1' }, data: { ahora: cuando / 1000 } })).json()).enviados;
    try {
      await movil.goto(URL + '#/inicio');
      await movil.waitForSelector('h1');
      await sincronizado(movil);
      // Con el permiso ya dado, la app se apunta sola en el PC y lo dice.
      await movil.waitForSelector('#rec-probar-aviso', { timeout: 15000 });
      igual(await movil.evaluate(() => Recordatorios.modoAvisos()), 'push', 'modo de avisos');
      // A las 20:30 ya han pasado su hora la medicación de la mañana y los suplementos (la de la noche es a las 22:30).
      // Se empieza a esta hora para que las repeticiones (cada hora y media) no se pasen al día siguiente.
      const tarde = await movil.evaluate(() => { const d = new Date(); d.setHours(20, 30, 0, 0); return d.getTime(); });
      const titulos = (env) => env.flatMap((x) => (x.datos.items || []).map((r) => r.titulo));
      let salida = await enviar(tarde);
      igual(salida.length, 1, 'avisos enviados');
      igual(salida[0].endpoint, 'https://web.push.apple.com/prueba-movil', 'a qué dispositivo');
      cierto(titulos(salida).includes('Medicación de la mañana'), `no avisa de lo pendiente: ${titulos(salida)}`);
      igual((await enviar(tarde)).length, 0, 'repite al momento');
      igual((await enviar(tarde + 31 * 60000)).length, 0, 'repite a la media hora');
      // Con el tick puesto en el móvil, el PC se entera y deja de avisar de ese.
      await movil.check('#chk-rec-rec-despertar');
      await movil.waitForTimeout(1500);
      salida = await enviar(tarde + 91 * 60000);
      cierto(salida.length === 1 && !titulos(salida).includes('Medicación de la mañana'), `sigue avisando del marcado: ${titulos(salida)}`);
      cierto(titulos(salida).includes('Suplementos'), 'deja de avisar de los que siguen sin marcar');
      // Lo que se marca en OTRO dispositivo (el PC) también lo para: el plan es de los datos, no del móvil.
      await page.reload();
      await page.waitForSelector('#chk-rec-rec-despertar');
      for (const id of await page.evaluate(() => MVOEstado().recordatorios.map((r) => r.id))) {
        if (!(await page.isChecked(`#chk-rec-${id}`))) await page.check(`#chk-rec-${id}`);
      }
      await sincronizado();
      await movil.waitForFunction(() => MVOEstado().recordatorios.every((r) => Recordatorios.delDia(MVOEstado(), Util.ahoraEn(MVOEstado().ajustes.zona).iso).find((x) => x.id === r.id).hecho), null, { timeout: 15000 });
      await page.evaluate(() => new Promise((ok) => setTimeout(ok, 1200)));
      igual((await enviar(tarde + 182 * 60000)).length, 0, 'avisa aunque todo está marcado');
      // «Probar aviso» manda uno al momento.
      await movil.click('#rec-probar-aviso');
      await movil.waitForSelector('.tostada:has-text("Aviso de prueba enviado")', { timeout: 5000 });
      // El service worker enseña el aviso que llega del PC aunque la app no lo pida.
      const cdp = await ctx.newCDPSession(movil);
      const registro = new Promise((ok) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => {
        const r = e.registrations.find((x) => x.scopeURL.endsWith('/organizacion/') && !x.isDeleted);
        if (r) ok(r.registrationId);
      }));
      await cdp.send('ServiceWorker.enable');
      await cdp.send('ServiceWorker.deliverPushMessage', { origin: RAIZ.replace(/\/$/, ''), registrationId: await registro,
        data: JSON.stringify({ tipo: 'recordatorios', fecha: '2000-01-01', items: [{ id: 'x', titulo: 'Pastilla de prueba', hora: '08:00' }] }) });
      await movil.waitForFunction(async () => {
        const n = await (await navigator.serviceWorker.ready).getNotifications({ tag: 'mvo-recordatorios' });
        return n.some((x) => x.title === 'Pastilla de prueba' && x.body.includes('08:00'));
      }, null, { timeout: 10000 });
    } finally { await ctx.close(); }
    await page.request.delete(URL + 'api/avisos', { headers: { 'X-MVO': '1' } });
    await reiniciar();
  });

  await prueba('Recordatorios con la app cerrada desde la nube: sin títulos, con código propio, y el aviso pone el nombre', async () => {
    await reiniciar('#/inicio');
    // La dirección de verdad (la que permite la CSP), pero el servicio está imitado: nada sale a internet.
    const NUBE = await page.evaluate(() => document.querySelector('meta[name="mvo-avisos"]').content);
    cierto(NUBE.startsWith('https://'), 'falta la dirección del servicio de avisos en index.html');
    const vapid = await page.evaluate(async () => {   // clave pública VAPID de verdad, creada en el navegador
      const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
      return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    });
    const ctx = await nuevoContexto({ viewport: { width: 390, height: 844 } });
    await ctx.grantPermissions(['notifications'], { origin: RAIZ.replace(/\/$/, '') });
    await ctx.addInitScript(() => {
      if (!window.PushManager) return;
      let sub = null;
      PushManager.prototype.subscribe = async function (op) {
        const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
        const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const endpoint = 'https://web.push.apple.com/prueba-nube';
        const keys = { p256dh: b64u(await crypto.subtle.exportKey('raw', k.publicKey)), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) };
        sub = { endpoint, options: { applicationServerKey: op.applicationServerKey.buffer }, toJSON: () => ({ endpoint, keys }), unsubscribe: async () => { sub = null; return true; } };
        return sub;
      };
      PushManager.prototype.getSubscription = async function () { return sub; };
    });
    // El servicio de la nube, imitado: apunta lo que le llega.
    const llegadas = [];
    const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-MVO-Avisos', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
    await ctx.route(NUBE + '/**', async (route) => {
      const r = route.request();
      if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const ruta = r.url().slice(NUBE.length).split('?')[0];
      if (ruta !== '/clave') llegadas.push({ ruta, codigo: r.headers()['x-mvo-avisos'], cuerpo: r.postDataJSON() });
      const respuesta = { '/clave': { clave: vapid }, '/suscribir': { ok: true }, '/plan': { guardado: true }, '/probar': { entregado: true, codigo: 201 } }[ruta] || {};
      return route.fulfill({ status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify(respuesta) });
    });
    const movil = await ctx.newPage();
    try {
      await movil.goto(URL + '#/inicio');
      await movil.waitForSelector('h1');
      await movil.waitForSelector('#rec-probar-aviso', { timeout: 15000 });
      igual(await movil.evaluate(() => Recordatorios.origen()), 'nube', 'quién avisa');
      cierto((await movil.textContent('.agenda-pie')).includes('solo guarda las horas'), 'no explica qué guarda la nube');
      const alta = llegadas.find((x) => x.ruta === '/suscribir');
      cierto(alta, 'no se apunta en la nube');
      const codigo = await movil.evaluate(() => MVOEstado().ajustes.avisosCodigo);
      cierto(/^[A-Za-z0-9_-]{43}$/.test(codigo || ''), `código del espacio: ${codigo}`);
      igual(alta.codigo, codigo, 'cabecera X-MVO-Avisos');
      igual(alta.cuerpo.suscripcion.endpoint, 'https://web.push.apple.com/prueba-nube', 'suscripción enviada');
      cierto(alta.cuerpo.plan.recordatorios.length === 3 && alta.cuerpo.plan.recordatorios.every((r) => r.id && r.hora && !('titulo' in r)), `el plan lleva títulos: ${JSON.stringify(alta.cuerpo.plan)}`);
      // Un tick se le cuenta a la nube, también sin títulos.
      await movil.check('#chk-rec-rec-despertar');
      const hoy = await movil.evaluate(() => Util.ahoraEn(MVOEstado().ajustes.zona).iso);
      await movil.waitForTimeout(1500);
      const ultimo = llegadas.filter((x) => x.ruta === '/plan').pop();
      cierto(ultimo && ultimo.cuerpo.plan.hechos[hoy].includes('rec-despertar'), 'el tick no llega a la nube');
      cierto(!JSON.stringify(llegadas).includes('Medicación'), 'algún título ha salido hacia la nube');
      // El aviso de la nube solo trae ids: el service worker pone el nombre que guardó la app.
      const cdp = await ctx.newCDPSession(movil);
      const registro = new Promise((ok) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => {
        const r = e.registrations.find((x) => x.scopeURL.endsWith('/organizacion/') && !x.isDeleted);
        if (r) ok(r.registrationId);
      }));
      await cdp.send('ServiceWorker.enable');
      await cdp.send('ServiceWorker.deliverPushMessage', { origin: RAIZ.replace(/\/$/, ''), registrationId: await registro,
        data: JSON.stringify({ tipo: 'recordatorios', fecha: hoy, items: [{ id: 'rec-noche', hora: '22:30' }] }) });
      await movil.waitForFunction(async () => {
        const n = await (await navigator.serviceWorker.ready).getNotifications({ tag: 'mvo-recordatorios' });
        return n.some((x) => x.title === 'Medicación de la noche' && x.body.includes('22:30'));
      }, null, { timeout: 10000 });
      // Y si ya estaba marcado en este móvil, no lo vuelve a pedir.
      await cdp.send('ServiceWorker.deliverPushMessage', { origin: RAIZ.replace(/\/$/, ''), registrationId: await registro,
        data: JSON.stringify({ tipo: 'recordatorios', fecha: hoy, items: [{ id: 'rec-despertar', hora: '08:00' }] }) });
      await movil.waitForFunction(async () => {
        const n = await (await navigator.serviceWorker.ready).getNotifications({ tag: 'mvo-recordatorios' });
        return n.some((x) => x.title === 'Ya está marcado');
      }, null, { timeout: 10000 });
      await movil.click('#rec-probar-aviso');
      await movil.waitForSelector('.tostada:has-text("Aviso de prueba enviado")', { timeout: 5000 });
      igual(llegadas.filter((x) => x.ruta === '/probar').length, 1, 'probar aviso');
    } finally { await ctx.close(); }
    await reiniciar();
  });

  await prueba('Entrenador IA: botón redondo, sin clave pide la clave, chat directo con el proveedor y sin nombres de importación', async () => {
    await reiniciar('#/gimnasio');
    cierto(await page.isVisible('#ia-boton'), 'falta el botón del entrenador');
    for (const ruta of ['#/hoy', '#/comida', '#/recetas']) {
      await page.evaluate((r) => { location.hash = r; }, ruta);
      await page.waitForTimeout(150);
      cierto(!(await page.isVisible('#ia-boton')), `el botón sale en ${ruta}`);
    }
    await page.evaluate(() => { location.hash = '#/gimnasio'; });
    await page.waitForSelector('#ia-boton', { state: 'visible' });
    const caja = await page.locator('#ia-boton').boundingBox();
    const ancho = await page.evaluate(() => innerWidth);
    cierto(Math.abs(caja.width - caja.height) < 1 && caja.x + caja.width > ancho - 60 && caja.y < 40, `el botón no es redondo arriba a la derecha: ${JSON.stringify(caja)}`);

    // El servidor ya no hace de intermediario: la ruta vieja no existe.
    igual((await page.request.post(RAIZ + 'fitness/api/entrenador', { headers: { 'X-MVO': '1' }, data: {} })).status(), 404, 'el servidor sigue teniendo /api/entrenador');

    // Sin clave: enseña el formulario para ponerla (no un error), y el botón de la llave está siempre a mano.
    await page.click('#ia-boton');
    await page.waitForSelector('#ia-lista .ia-aviso');
    cierto(await page.isVisible('#ia-clave'), 'no ofrece poner la clave');
    cierto(await page.isVisible('#ia-clave-boton'), 'falta el botón «Clave de la IA»');
    await page.fill('#ia-clave', 'corta');
    await page.click('#ia-clave-form button');
    cierto(await page.isVisible('#ia-clave'), 'acepta una clave incompleta');
    await page.keyboard.press('Escape');
    cierto(!(await page.isVisible('#entrenador')), 'Escape no cierra el entrenador');

    // Clave propia en el dispositivo: habla directamente con Anthropic. Respuesta con negrita y lista, sin HTML
    // ajeno; la petición lleva la pregunta y los datos de entrenamiento.
    let directa = null;
    await page.route('https://api.anthropic.com/**', (ruta) => {
      directa = { cabeceras: ruta.request().headers(), cuerpo: ruta.request().postDataJSON() };
      return ruta.fulfill({ json: { content: [{ type: 'text', text: ['Respuesta directa:', '- **Press con mancuernas**', '- <b>Aperturas</b>'].join('\n') }] } });
    });
    await page.click('#ia-boton');
    await page.fill('#ia-clave', 'sk-ant-clave-de-prueba-0123456789');
    await page.click('#ia-clave-form button');
    await page.click('[data-ia="sugerencia"][data-i="0"]');
    await page.keyboard.type('press de banca');
    cierto(!(await page.isDisabled('#ia-enviar')), 'no deja enviar');
    await page.click('#ia-enviar');
    await page.waitForSelector('.ia-ia:has-text("Respuesta directa") strong');
    igual(await page.locator('.ia-ia li').count(), 2, 'la lista de la respuesta');
    igual(await page.locator('.ia-ia b').count(), 0, 'la respuesta no se escapa');
    cierto(directa && directa.cabeceras['x-api-key'] === 'sk-ant-clave-de-prueba-0123456789' && directa.cabeceras['anthropic-dangerous-direct-browser-access'] === 'true', 'no llama directo con la clave');
    cierto(directa.cuerpo.system.includes('no te inventes nada') && directa.cuerpo.system.includes('Hoy es') && directa.cuerpo.messages.at(-1).content.includes('press de banca'), 'faltan las instrucciones, el contexto o la pregunta');
    cierto(await page.isVisible('#ia-clave-boton'), 'el botón «Clave de la IA» desaparece con el chat empezado');
    cierto(!(await page.evaluate(() => JSON.stringify(localStorage.getItem(Datos.CLAVE))).then((s) => s.includes('sk-ant'))), 'la clave se mezcla con los datos de la app');
    await sinDesborde();
    await page.keyboard.press('Escape');
    await page.unroute('https://api.anthropic.com/**');

    // Gemini (gratis): se comprueba la clave, se elige el «flash-lite» más nuevo (contesta rápido) y se pregunta con ella.
    let gemini = null;
    await page.route('https://generativelanguage.googleapis.com/**', (ruta) => {
      const url = ruta.request().url();
      if (ruta.request().method() === 'GET') return ruta.fulfill({ json: { models: [
        { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.1-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.1-flash-lite', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.5-pro', supportedGenerationMethods: ['generateContent'] },
      ] } });
      gemini = { url, cabeceras: ruta.request().headers(), cuerpo: ruta.request().postDataJSON() };
      return ruta.fulfill({ json: { candidates: [{ content: { parts: [{ text: 'Respuesta de Gemini' }] } }] } });
    });
    await page.click('#ia-boton');
    await page.click('#ia-nueva');
    await page.click('[data-ia="clave"]');
    await page.fill('#ia-clave', 'AIzaSyClaveDePrueba0123456789abcdefghij');
    await page.click('#ia-clave-form button');
    await page.waitForSelector('#ia-clave', { state: 'detached' });
    await page.fill('#ia-texto', 'y esto');
    await page.click('#ia-enviar');
    await page.waitForSelector('.ia-ia:has-text("Respuesta de Gemini")');
    cierto(gemini.url.includes('/models/gemini-3.1-flash-lite:generateContent'), `modelo elegido: ${gemini.url}`);
    igual(gemini.cabeceras['x-goog-api-key'], 'AIzaSyClaveDePrueba0123456789abcdefghij', 'clave de Gemini');
    cierto(gemini.cuerpo.systemInstruction.parts[0].text.includes('no te inventes nada') && gemini.cuerpo.contents.at(-1).parts[0].text === 'y esto', 'faltan instrucciones o pregunta en Gemini');
    await page.fill('#ia-texto', 'otra duda');
    await page.click('#ia-enviar');
    await page.waitForFunction(() => document.querySelectorAll('.ia-ia').length >= 2);
    cierto(gemini.cuerpo.contents.some((c) => c.role === 'model') && gemini.cuerpo.contents.at(-1).role === 'user', 'la respuesta anterior no viaja como «model»');
    // Saturado (503): reintenta y, si sigue, prueba con otro modelo.
    const intentos = [];
    await page.unroute('https://generativelanguage.googleapis.com/**');
    await page.route('https://generativelanguage.googleapis.com/**', (ruta) => {
      const url = ruta.request().url();
      intentos.push(url.match(/models\/([^:]+):/)?.[1]);
      return /gemini-3\.1-flash-lite:/.test(url)
        ? ruta.fulfill({ status: 503, json: { error: { message: 'The model is overloaded.' } } })
        : ruta.fulfill({ json: { candidates: [{ content: { parts: [{ text: 'Respuesta de reserva' }] } }] } });
    });
    await page.fill('#ia-texto', 'con el modelo saturado');
    await page.click('#ia-enviar');
    await page.waitForSelector('.ia-ia:has-text("Respuesta de reserva")', { timeout: 15000 });
    cierto(intentos[0] === 'gemini-3.1-flash-lite' && intentos[1] === 'gemini-3.1-flash-lite' && intentos.at(-1) !== 'gemini-3.1-flash-lite', `reintentos: ${intentos.join(',')}`);
    await page.keyboard.press('Escape');
    await page.unroute('https://generativelanguage.googleapis.com/**');
    await page.evaluate(() => { localStorage.removeItem('mvo:entrenador:clave'); localStorage.removeItem('mvo:entrenador:v1'); localStorage.removeItem('mvo:entrenador:charlas'); });

    // Entrenamientos guardados: solo el título, sin nota de importación.
    await page.evaluate(() => { const e = JSON.parse(localStorage.getItem(Datos.CLAVE)); (e.rutinas = e.rutinas || []).push({ id: 'x1', nombre: 'Lunes de prueba', dia: 0, nota: 'Importado de Symmetry (7 ejercicios)', ejercicios: [] }); localStorage.setItem(Datos.CLAVE, JSON.stringify(e)); });
    await page.reload();
    await page.waitForSelector('#h-rutinas');
    cierto(!(await page.textContent('section[aria-labelledby="h-rutinas"]')).includes('Importado'), 'sigue saliendo la nota de importación');
    await reiniciar();
  });

  await prueba('Salud: macros en las comidas, objetivos de macros, repetir ayer y comidas habituales', async () => {
    const limpio = (t) => t.replace(/\s+/g, ' ');
    await reiniciar('#/comida');
    const comidaHoy = limpio(await page.textContent('section[aria-labelledby="h-comidas"]'));
    cierto(comidaHoy.includes('Proteínas') && comidaHoy.includes('/ 138 g') && comidaHoy.includes('/ 275 g') && comidaHoy.includes('/ 61 g'), `objetivo de macros por defecto: ${comidaHoy}`);
    cierto(comidaHoy.includes('Aún no hay macros hoy'), 'no avisa de que no hay macros apuntados');

    // La fecha de hoy y la de ayer, tal como las ve la app.
    await page.click('#btn-anadir-comida');
    const hoy = await page.inputValue('#c-fecha');
    await page.keyboard.press('Escape');
    const dia = (n) => page.evaluate(([h, d]) => Util.sumarDias(h, d), [hoy, n]);
    const ayer = await dia(-1), anteayer = await dia(-2);

    const apuntar = async (titulo, momento, kcal, fecha, p, h, g) => {
      await page.click('#btn-anadir-comida');
      await page.fill('#c-titulo', titulo);
      await page.selectOption('#c-momento', momento);
      if (kcal) await page.fill('#c-kcal', String(kcal));
      if (p) await page.fill('#c-proteina', String(p));
      if (h) await page.fill('#c-hidratos', String(h));
      if (g) await page.fill('#c-grasa', String(g));
      await page.fill('#c-fecha', fecha);
      await guardar();
    };

    // Sin calorías y con macros: se calculan (4·20 + 4·30 + 9·10 = 290).
    await apuntar('Tortilla con pan', 'cena', '', hoy, 20, 30, 10);
    const tortilla = limpio(await page.innerText('li.fila:has-text("Tortilla con pan")'));
    cierto(tortilla.includes('290 kcal') && tortilla.includes('P 20 g') && tortilla.includes('H 30 g') && tortilla.includes('G 10 g'), `comida con macros: ${tortilla}`);
    cierto(limpio(await page.innerText('#macros-hoy')).includes('20 / 138 g'), 'las barras de macros no suman la comida');

    // Ni calorías ni macros: no se guarda.
    await page.click('#btn-anadir-comida');
    await page.fill('#c-titulo', 'Nada');
    await guardar();
    cierto(await page.isVisible('#dialogo[open]'), 'guarda una comida sin calorías ni macros');
    await page.keyboard.press('Escape');

    // Objetivo de macros propio.
    await page.click('#ir-objetivos');
    await page.fill('#c-macroP', '150');
    await guardar();
    cierto(limpio(await page.innerText('#macros-hoy')).includes('20 / 150 g'), 'el objetivo de proteínas no cambia');

    // Repetir ayer: solo copia los momentos que hoy están libres (el snack; el desayuno ya está apuntado hoy).
    await apuntar('Fruta y frutos secos', 'snack', 180, ayer, 5, 22, 9);
    await apuntar('Café con leche y tostada', 'desayuno', '', ayer, 12, 40, 8);
    await page.click('#btn-repetir-ayer');
    cierto(await page.isVisible('li.fila:has-text("Fruta y frutos secos")'), 'repetir ayer no copia el snack');
    igual(await page.locator('li.fila:has-text("Café con leche y tostada")').count(), 0, 'repetir ayer duplica un momento ya apuntado');

    // Habituales: lo que se apuntó dos veces en días anteriores y hoy no está.
    await apuntar('Café con leche y tostada', 'desayuno', '', anteayer, 12, 40, 8);
    await page.click('button[data-accion="com-habitual"]:has-text("Café con leche y tostada")');
    cierto(await page.isVisible('li.fila:has-text("Café con leche y tostada")'), 'la comida habitual no se apunta hoy');
    igual(await page.locator('button[data-accion="com-habitual"]:has-text("Café con leche y tostada")').count(), 0, 'sigue ofreciendo un habitual que ya está apuntado');
    await reiniciar();   // deja los datos de ejemplo intactos para las pruebas siguientes
  });

  await prueba('Salud: entrenamiento guardado con día fijo, plan de la semana, Empezar desde el Inicio y constancia', async () => {
    const limpio = (t) => t.replace(/\s+/g, ' ');
    await reiniciar('#/salud');
    const indice = await page.evaluate(() => { const e = JSON.parse(localStorage.getItem(Datos.CLAVE)); const h = Util.ahoraEn(e.ajustes.zona).iso; return Util.diasEntre(Util.inicioSemana(h), h); });

    // Se quita el entreno de hoy del ejemplo para que «hoy toca» no salga ya hecho.
    await page.click('li.fila:has-text("Carrera suave") [data-accion="borrar"]');
    await page.click('#btn-anadir-entrenoGuardado');
    await page.fill('#c-titulo', 'Lunes de Empuje 😤');
    await page.selectOption('#c-dia', `d${indice}`);
    await page.fill('#c-ejercicios', 'Press banca inclinado | 3x7\nExtensión de tríceps | 3x12\nPress de hombros | 3x');
    await guardar();
    const guardados = limpio(await page.textContent('section[aria-labelledby="h-rutinas"]'));
    cierto(guardados.includes('Lunes de Empuje') && guardados.includes('3 ejercicios'), `entrenamiento guardado: ${guardados}`);
    cierto(limpio(await page.textContent('section[aria-labelledby="h-plan"]')).includes('Empuje'), 'el plan de la semana no enseña la rutina de ese día');
    const plan = limpio(await page.textContent('section[aria-labelledby="h-plan"]'));
    cierto(plan.includes('Hoy toca empuje'), `el plan no dice que hoy toca empuje: ${plan}`);

    // Al editar vuelven los ejercicios tal como se escribieron, también los que no tienen repeticiones.
    await page.click('li.fila-rutina [data-accion="editar"]');
    const lineas = (await page.inputValue('#c-ejercicios')).split('\n');
    igual(lineas.length, 3, 'el editor no recupera los ejercicios');
    cierto(lineas[2] === 'Press de hombros | 3x', `ejercicio sin repeticiones: ${lineas[2]}`);
    await page.keyboard.press('Escape');

    // Inicio: lo que toca hoy y «Empezar» arranca la sesión con los ejercicios de la rutina.
    await page.goto(URL + '#/hoy');
    await page.waitForSelector('#hoy-empezar-rutina');
    cierto(limpio(await page.textContent('#h-hoy')) !== '', 'falta el bloque Hoy');
    cierto(limpio(await page.textContent('section[aria-labelledby="h-hoy"]')).includes('Hoy toca empuje'), 'Hoy no dice que toca empuje');
    await page.click('#hoy-empezar-rutina');
    await page.waitForSelector('#descanso');
    igual(await page.locator('section.ejercicio').count(), 3, 'la rutina no trae sus ejercicios');
    await page.click('#btn-terminar-sesion');
    await page.waitForSelector('#h-plan');

    // Constancia: los días de esta semana y de este mes salen de los entrenos apuntados.
    const esperado = await page.evaluate(() => {
      const e = JSON.parse(localStorage.getItem(Datos.CLAVE));
      const hoy = Util.ahoraEn(e.ajustes.zona).iso;
      const lunes = Util.inicioSemana(hoy);
      const dias = (f) => new Set(e.entrenos.filter(f).map((x) => x.fecha)).size;
      return [dias((x) => x.fecha >= lunes && x.fecha <= Util.sumarDias(lunes, 6)), dias((x) => x.fecha.startsWith(hoy.slice(0, 7)))];
    });
    igual(Number(await page.textContent('[data-const="semana"] b')), esperado[0], 'días de esta semana');
    igual(Number(await page.textContent('[data-const="mes"] b')), esperado[1], 'días de este mes');
    igual(await page.locator('#mes-entrenos .dia-mes.fue').count(), esperado[1], 'días marcados en el calendario del mes');
    igual(await page.locator('#semanas-entrenos .sem').count(), 8, 'barras de las últimas semanas');
    cierto(await page.isDisabled('#btn-mes-ent-sig'), 'se puede mirar el mes que viene');
    await page.click('#btn-mes-ent-ant');
    cierto(await page.isEnabled('#btn-mes-ent-sig'), 'no se puede volver al mes actual');
    await page.click('#btn-mes-ent-hoy');
    cierto(await page.isDisabled('#btn-mes-ent-sig'), 'no vuelve al mes actual');
    await reiniciar();   // deja los datos de ejemplo intactos para las pruebas siguientes
  });

  await prueba('Documentos: una pregunta por fecha responde con el vencimiento', async () => {
    await reiniciar('#/documentos');
    await page.fill('#doc-buscar', '¿cuándo vence mi seguro?');
    cierto((await page.textContent('.respuesta')).includes('Póliza del seguro del coche'), 'la respuesta no es la póliza');
    igual(await page.evaluate(() => document.activeElement.id), 'doc-buscar', 'el campo conserva el foco al escribir');
    await page.fill('#doc-buscar', 'garantias');
    igual(await page.$$eval('.fila-doc', (n) => n.length), 1, 'resultados para «garantias»');
    cierto(await page.isVisible('mark'), 'no se resalta la coincidencia');
    await page.fill('#doc-buscar', 'zzzz');
    cierto(await page.isVisible('text=No hay nada que coincida'), 'falta el estado sin resultados');
    await page.click('#ejemplo-1');
    igual(await page.inputValue('#doc-buscar'), 'contrato de alquiler', 'el ejemplo rellena la búsqueda');
  });

  await prueba('Documentos: al guardar se detecta la fecha de vencimiento del texto', async () => {
    await page.fill('#doc-buscar', '');
    await page.click('#btn-anadir');
    await page.fill('#c-titulo', 'Seguro del hogar');
    await page.selectOption('#c-tipo', 'seguro');
    await page.fill('#c-texto', 'Póliza contratada el 01/02/2020. La cobertura es válida hasta el 14 de marzo de 2031 y cubre daños por agua.');
    await guardar();
    cierto((await page.textContent('#tostada')).includes('14 de marzo de 2031'), 'el aviso no menciona la fecha detectada');
    const doc = await page.evaluate(() => JSON.parse(localStorage.getItem(Datos.CLAVE)).documentos.find((d) => d.titulo === 'Seguro del hogar'));
    igual(doc.vence, '2031-03-14', 'fecha detectada');
    // Un documento escrito en la app se ve entero y se descarga como .txt.
    await page.click('li.fila-doc:has-text("Seguro del hogar") .doc-titulo');
    cierto((await page.textContent('#dialogo .doc-texto')).includes('daños por agua'), 'la vista no enseña el texto');
    const [txt] = await Promise.all([page.waitForEvent('download'), page.click('#doc-ver-descargar')]);
    igual(txt.suggestedFilename(), 'seguro-del-hogar.txt', 'nombre del .txt');
    await page.keyboard.press('Escape');
    await page.click('li.fila-doc:has-text("Seguro del hogar") .borrar');
    cierto(!(await page.isVisible('li.fila-doc:has-text("Seguro del hogar")')), 'no se borró el documento');
    igual(await page.$$eval('#doc-conexion, .fila-obsidian', (n) => n.length), 0, 'queda rastro de Obsidian');
  });

  // ---------- Documentos: archivos adjuntos ----------
  // Archivos de prueba: un PDF mínimo, un Word (solo los bytes del principio de un .docx: para la app es un archivo
  // cualquiera) y un .txt con una fecha de vencimiento.
  const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
  const WORD = Buffer.from('PK\u0003\u0004 contenido de prueba de un documento de Word');
  const TXT = Buffer.from('Garantía de la lavadora. Válida hasta el 14/03/2031. Guardar el ticket.');
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const archivosDePrueba = [
    { name: 'Póliza hogar.pdf', mimeType: 'application/pdf', buffer: PDF },
    { name: 'Contrato alquiler.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: WORD },
    { name: 'garantia-lavadora.txt', mimeType: 'text/plain', buffer: TXT },
  ];
  // Claves de los archivos guardados en IndexedDB en una página (ámbito|app|id).
  const clavesArchivos = (p = page) => p.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open('mvo-archivos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('archivos');
    r.onsuccess = () => { const q = r.result.transaction('archivos').objectStore('archivos').getAllKeys(); q.onsuccess = () => { r.result.close(); ok(q.result); }; };
  }));
  const contenidoDe = async (descarga) => {
    const trozos = [];
    for await (const t of await descarga.createReadStream()) trozos.push(t);
    return Buffer.concat(trozos);
  };

  await prueba('Documentos: adjuntar PDF, Word y .txt; se buscan, se abren directamente y siguen ahí al recargar', async () => {
    await reiniciar('#/documentos');
    cierto(await page.isVisible('#btn-adjuntar'), 'falta el botón de adjuntar');
    await page.setInputFiles('#doc-archivos', archivosDePrueba);
    await page.waitForSelector('#tostada:has-text("3 archivos añadidos")');
    igual(await page.$$eval('li.fila-archivo', (n) => n.length), 3, 'filas de archivos');
    cierto((await page.textContent('li.fila-archivo:has-text("Póliza hogar")')).includes('PDF'), 'no dice que es un PDF');
    cierto((await page.textContent('li.fila-archivo:has-text("Contrato alquiler")')).includes('Word'), 'no dice que es un Word');
    // En el estado solo va la ficha; el contenido está en IndexedDB.
    const estado = await page.evaluate(() => localStorage.getItem(Datos.CLAVE));
    cierto(!estado.includes('%PDF') && !estado.includes('contenido de prueba'), 'el contenido de los archivos va en el estado');
    const pdf = await page.evaluate(() => MVOEstado().documentos.find((d) => d.archivo && d.archivo.nombre === 'Póliza hogar.pdf'));
    igual(pdf.archivo.mime, 'application/pdf', 'tipo del PDF');
    igual(pdf.archivo.tamano, PDF.length, 'tamaño del PDF');
    igual((await clavesArchivos()).filter((k) => k.startsWith('invitado|organizacion|')).length, 3, 'archivos en IndexedDB');
    // El .txt se busca por lo que dice y se le detecta el vencimiento.
    const txt = await page.evaluate(() => MVOEstado().documentos.find((d) => d.archivo && d.archivo.nombre.endsWith('.txt')));
    igual(txt.vence, '2031-03-14', 'vencimiento del .txt');
    await page.fill('#doc-buscar', 'lavadora ticket');
    igual(await page.$$eval('.fila-doc', (n) => n.length), 1, 'búsqueda por el texto del .txt');
    await page.fill('#doc-buscar', 'pdf');
    cierto((await page.textContent('#doc-resultados')).includes('Póliza hogar'), 'no se busca por la clase de archivo');
    await page.fill('#doc-buscar', '');
    // Abrir: el PDF se abre en una pestaña; el Word se descarga y lo abre Word (o la vista previa del móvil).
    await page.evaluate(() => { const abrir = window.open; window.abiertos = []; window.open = (u, ...r) => { window.abiertos.push(u); return abrir.call(window, u, ...r); }; });
    const [pestana] = await Promise.all([page.waitForEvent('popup'), page.click(`#abrir-${pdf.id}`)]);
    const enPestana = await page.evaluate(async () => { const u = window.abiertos[0]; return { u, n: u.startsWith('blob:') ? (await (await fetch(u)).arrayBuffer()).byteLength : 0 }; });
    cierto(enPestana.u.startsWith('blob:'), `el PDF no se abre en una pestaña (${enPestana.u})`);
    igual(enPestana.n, PDF.length, 'lo que se abre no es el PDF');
    await pestana.close();
    const word = await page.evaluate(() => MVOEstado().documentos.find((d) => d.archivo && d.archivo.nombre.endsWith('.docx')));
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.click(`#abrir-${word.id}`)]);
    igual(descarga.suggestedFilename(), 'Contrato alquiler.docx', 'nombre del Word');
    igual((await contenidoDe(descarga)).equals(WORD), true, 'el Word descargado no es el mismo');
    // La ficha se edita (título, tipo, vencimiento) sin perder el archivo.
    await page.click(`#ed-documento-${word.id}`);
    cierto((await page.textContent('#dialogo .doc-adjunto')).includes('Contrato alquiler.docx'), 'el formulario no dice qué archivo es');
    await page.fill('#c-titulo', 'Contrato del piso');
    await page.selectOption('#c-tipo', 'contrato');
    await guardar();
    await page.waitForSelector('li.fila-archivo:has-text("Contrato del piso")');
    // Al recargar sigue todo, y se abre desde la ficha.
    await page.reload();
    await page.waitForSelector(`#abrir-${word.id}`);
    await page.click(`#ver-${word.id}`);
    const [otra] = await Promise.all([page.waitForEvent('download'), page.click('#doc-ver-descargar')]);
    igual((await contenidoDe(otra)).equals(WORD), true, 'tras recargar el archivo no es el mismo');
    await page.keyboard.press('Escape');
    // Borrar: se puede deshacer; al recargar, el archivo de lo borrado desaparece también de IndexedDB.
    await page.click(`li.fila-archivo:has-text("Contrato del piso") .borrar`);
    await page.click('#tostada button');
    await page.waitForSelector(`#abrir-${word.id}`);
    await page.click(`li.fila-archivo:has-text("Contrato del piso") .borrar`);
    await page.reload();
    await page.waitForSelector(`#abrir-${pdf.id}`);
    await page.waitForFunction(async () => (await new Promise((ok) => { const r = indexedDB.open('mvo-archivos', 1); r.onsuccess = () => { const q = r.result.transaction('archivos').objectStore('archivos').count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; })) === 2);
  });

  await prueba('Documentos: los archivos van en «Descargar datos» y vuelven con «Cargar datos»; otro dispositivo ve que le faltan', async () => {
    await reiniciar('#/documentos');
    await page.setInputFiles('#doc-archivos', archivosDePrueba.slice(0, 1));
    await page.waitForSelector('li.fila-archivo');
    await sincronizado();
    const id = await page.evaluate(() => MVOEstado().documentos.find((d) => d.archivo).id);
    // Otro dispositivo recibe la ficha (sincronizada) pero no el archivo, que solo está donde se adjuntó.
    const ctx = await nuevoContexto({ acceptDownloads: true });
    ctx.addInitScript(() => { window.confirm = () => true; });
    const otro = await ctx.newPage();
    try {
      await otro.goto(URL + '#/documentos');
      await otro.waitForSelector('li.fila-archivo:has-text("Póliza hogar") >> text=En otro dispositivo');
      igual(await otro.$$eval(`#abrir-${id}`, (n) => n.length), 0, 'ofrece abrir un archivo que no está');
      await otro.click(`#ver-${id}`);
      cierto((await otro.textContent('#dialogo')).includes('se adjuntó en otro dispositivo'), 'la ficha no explica dónde está el archivo');
      await otro.keyboard.press('Escape');
      // Copia con archivos en el primero...
      await page.click('#btn-ajustes');
      const [copia] = await Promise.all([page.waitForEvent('download'), page.click('#btn-descargar-datos')]);
      const json = JSON.parse((await contenidoDe(copia)).toString('utf8'));
      igual(Buffer.from(json.archivos[id], 'base64').equals(PDF), true, 'la copia no lleva el PDF');
      await page.keyboard.press('Escape');
      // ... y cargada en el otro: ya lo tiene y lo abre.
      await otro.click('#btn-ajustes');
      await otro.setInputFiles('#archivo-importar', await copia.path());
      await otro.waitForSelector(`#abrir-${id}`);
      await otro.click(`#ver-${id}`);
      const [bajado] = await Promise.all([otro.waitForEvent('download'), otro.click('#doc-ver-descargar')]);
      igual((await contenidoDe(bajado)).equals(PDF), true, 'el PDF cargado no es el mismo');
    } finally { await ctx.close(); }
  });

  await prueba('Servidor: rechaza escrituras sin la cabecera propia y no sirve su código ni archivos ocultos', async () => {
    igual((await page.request.put(URL + 'api/datos', { data: { base: 0, estado: { tareas: [] } } })).status(), 403, 'escritura sin cabecera');
    for (const base of [RAIZ, URL]) igual((await page.request.get(base + 'servidor.py')).status(), 404, 'servidor.py');
    igual((await page.request.get(RAIZ + '.git/config')).status(), 404, 'archivo oculto');
    igual((await page.request.get(URL + 'api/boveda/notas')).status(), 404, 'la ruta de Obsidian sigue viva');
  });

  await prueba('Seguridad: Host ajeno, id con HTML, adjuntos que ejecutan código y usuarios con punto final', async () => {
    // DNS rebinding: una web que se hace pasar por este PC llega con su propio nombre en Host.
    igual((await page.request.get(URL + 'api/datos', { headers: { Host: 'atacante.example:5174' } })).status(), 421, 'acepta un Host ajeno');
    igual((await page.request.put(URL + 'api/datos', { headers: { Host: 'atacante.example:5174', 'X-MVO': '1' }, data: { base: 0, estado: { tareas: [] } } })).status(), 421, 'escribe con un Host ajeno');
    igual((await page.request.head(RAIZ + 'servidor.py')).status(), 405, 'HEAD se salta los filtros');
    // Un id con comillas y etiquetas (de otro dispositivo o de una copia) no se pinta tal cual.
    await reiniciar();
    const { version } = await (await page.request.get(URL + 'api/datos/version')).json();
    const malo = 'x"><img src=x onerror="window.__xss=1">';
    const estado = await page.evaluate(() => JSON.parse(localStorage.getItem('mvo:organizacion:estado')));
    estado.tareas.push({ id: malo, origen: 'manual', titulo: 'Tarea con id raro', hecha: false, area: 'personal', prioridad: 'alta' });
    igual((await page.request.put(URL + 'api/datos', { headers: { 'X-MVO': '1' }, data: { base: version, estado } })).status(), 200, 'guardar en el PC');
    await page.waitForFunction(() => document.body.innerText.includes('Tarea con id raro'), null, { timeout: 15000 });
    await page.reload();
    await page.waitForSelector('text=Tarea con id raro');
    igual(await page.evaluate(() => window.__xss || 0), 0, 'el id ejecutó código');
    igual(await page.locator('img[onerror]').count(), 0, 'el id metió una etiqueta');
    cierto(await page.evaluate((m) => !JSON.parse(localStorage.getItem('mvo:organizacion:estado')).tareas.some((t) => t.id === m), malo), 'el id raro sigue en el estado');
    // Un .html o un .svg adjunto se descarga: abierto en una pestaña correría con los permisos de la app.
    await page.goto(URL + '#/documentos');
    await page.waitForSelector('#doc-archivos', { state: 'attached' });
    await page.setInputFiles('#doc-archivos', [
      { name: 'factura.html', mimeType: 'text/html', buffer: Buffer.from('<script>document.title = "XSS"</script>') },
      { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>document.title = "XSS"</script></svg>') }]);
    for (const nombre of ['factura', 'logo']) {
      const boton = page.locator(`[data-accion="doc-abrir"][aria-label*="${nombre}"]`).first();
      await boton.waitFor();
      const [descarga] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), boton.click()]);
      cierto(/\.(html|svg)$/.test(descarga.suggestedFilename()), `${nombre} no se descargó`);
    }
    igual(page.context().pages().length, 1, 'se abrió una pestaña con un archivo que ejecuta código');
    // Windows quita el punto final de las carpetas: «abc.» sería la carpeta de «abc».
    for (const usuario of ['abc.', 'con', '.abc'])
      igual((await page.request.post(URL + 'api/cuentas/sal', { headers: { 'X-MVO': '1' }, data: { usuario } })).status(), 400, `acepta el usuario ${usuario}`);
  });

  await prueba('Servidor: la versión de la caché de sw.js se calcula sola a partir de los archivos', async () => {
    for (const app of ['organizacion', 'fitness']) {   // cada app con su caché: una no borra la de la otra
      const sw = await (await page.request.get(RAIZ + app + '/sw.js')).text();
      cierto(new RegExp(`const CACHE = 'mvo-${app}-[0-9a-f]{10}';`).test(sw), `el sw.js de ${app} no lleva una versión calculada`);
      igual(await (await page.request.get(RAIZ + app + '/sw.js')).text(), sw, 'sin cambios en los archivos, la versión no cambia');
    }
  });

  await prueba('Separación: la raíz enseña las dos apps, cada una tiene sus datos y la app de antes ya no escribe', async () => {
    await page.goto(RAIZ);
    igual(await page.textContent('h1'), 'Tus apps', 'página de inicio');
    for (const [app, nombre] of [['organizacion', 'MhVida'], ['fitness', 'MhFitness']]) {
      cierto(await page.isVisible(`a[href="/${app}/"]:has-text("${nombre}")`), `falta el botón de ${nombre}`);
      const m = await (await page.request.get(RAIZ + app + '/manifest.webmanifest')).json();
      igual(m.name, nombre, `nombre de la app ${app}`);
      igual(m.id, `/${app}/`, `id de la app ${app}`);
    }
    // La app única de antes guardaba en /api/datos: ahora se le dice que ya no existe (410), sin tocar nada.
    igual((await page.request.put(RAIZ + 'api/datos', { headers: { 'X-MVO': '1' }, data: { base: 0, estado: { tareas: [] } } })).status(), 410, 'la API vieja sigue escribiendo');
    igual((await page.request.get(RAIZ + 'api/datos')).status(), 410, 'la API vieja sigue leyendo');
    // Cada app guarda lo suyo: lo de una no aparece en la otra.
    await reiniciar();
    usar('fitness');
    await page.goto(URL);
    await page.waitForSelector('h1');
    await sincronizado();
    const vida = (await (await page.request.get(RAIZ + 'organizacion/api/datos')).json()).estado;
    const fit = (await (await page.request.get(RAIZ + 'fitness/api/datos')).json()).estado;
    cierto(Array.isArray(vida.tareas) && !('entrenos' in vida) && !('recetas' in vida), 'MhVida guarda datos de MhFitness');
    cierto(Array.isArray(fit.entrenos) && !('tareas' in fit) && !('gastos' in fit), 'MhFitness guarda datos de MhVida');
    usar('organizacion');
  });

  // ---------- Sincronización entre dispositivos ----------
  await prueba('Sincronización: lo apuntado en el móvil aparece en el PC sin recargar, y al revés', async () => {
    await reiniciar();
    const movilCtx = await nuevoContexto({ viewport: { width: 375, height: 812 } });
    const movil = await movilCtx.newPage();
    try {
      await movil.goto(URL);
      await movil.waitForSelector('h1');
      await sincronizado(movil);
      // Mismo punto de partida: el móvil adopta los datos del PC, no los suyos de ejemplo.
      igual(await movil.evaluate(() => JSON.parse(localStorage.getItem(Datos.CLAVE)).tareas.map((t) => t.id).join()),
        await page.evaluate(() => JSON.parse(localStorage.getItem(Datos.CLAVE)).tareas.map((t) => t.id).join()), 'tareas iniciales iguales');

      await movil.fill('#tarea-rapida', 'Apuntada desde el móvil');
      await movil.press('#tarea-rapida', 'Enter');
      await page.waitForSelector('li.fila:has-text("Apuntada desde el móvil")', { timeout: 8000 });
      igual((await hoyDatos()).split('|')[1], '7', 'el contador del PC se actualiza');

      await movil.click('#btn-anadir-evento');
      await movil.fill('#c-titulo', 'Evento del móvil');
      await movil.click('#dialogo button[type="submit"]');
      await page.waitForSelector('li.fila:has-text("Evento del móvil")', { timeout: 8000 });

      await page.check('li.fila:has-text("Apuntada desde el móvil") .casilla');
      await movil.waitForFunction(() => JSON.parse(localStorage.getItem(Datos.CLAVE)).tareas.some((t) => t.titulo === 'Apuntada desde el móvil' && t.hecha), null, { timeout: 8000 });

      await movil.goto(URL + '#/finanzas');
      await movil.click('#btn-anadir-gasto');
      await movil.fill('#c-titulo', 'Gasto del móvil');
      await movil.fill('#c-importe', '9.90');
      await movil.click('#dialogo button[type="submit"]');
      await sincronizado(movil);
      const enDisco = (await (await page.request.get(URL + 'api/datos')).json()).estado;
      cierto(enDisco.gastos.some((g) => g.concepto === 'Gasto del móvil'), 'el gasto no llegó al archivo del PC');
      cierto(enDisco.eventos.some((e) => e.titulo === 'Evento del móvil'), 'el evento no llegó al archivo del PC');
    } finally { await movilCtx.close(); }
  });

  await prueba('Sincronización: lo apuntado sin conexión se fusiona con lo que cambió el otro dispositivo', async () => {
    await reiniciar();
    const movilCtx = await nuevoContexto();
    const movil = await movilCtx.newPage();
    try {
      await movil.goto(URL);
      await movil.waitForSelector('h1');
      await sincronizado(movil);
      await movilCtx.setOffline(true);
      await movil.fill('#tarea-rapida', 'Sin conexión en el móvil');
      await movil.press('#tarea-rapida', 'Enter');
      await movil.click('li.fila:has-text("Comparar tarifas de luz") .borrar');
      await movil.waitForSelector('.aviso-conexion', { timeout: 8000 });

      await page.fill('#tarea-rapida', 'Mientras tanto en el PC');
      await page.press('#tarea-rapida', 'Enter');
      await page.check('li.fila:has-text("Llamar a la abuela") .casilla');
      await sincronizado();

      await movilCtx.setOffline(false);
      await page.waitForSelector('li.fila:has-text("Sin conexión en el móvil")', { timeout: 10000 });
      await movil.waitForSelector('li.fila:has-text("Mientras tanto en el PC")', { timeout: 10000 });
      for (const [nombre, pag] of [['PC', page], ['móvil', movil]]) {
        const tareas = await pag.evaluate(() => JSON.parse(localStorage.getItem(Datos.CLAVE)).tareas);
        cierto(tareas.some((t) => t.titulo === 'Sin conexión en el móvil'), `${nombre}: falta la tarea creada sin conexión`);
        cierto(tareas.some((t) => t.titulo === 'Mientras tanto en el PC'), `${nombre}: falta la tarea del PC`);
        cierto(!tareas.some((t) => t.titulo === 'Comparar tarifas de luz'), `${nombre}: reaparece la tarea borrada sin conexión`);
        cierto(tareas.find((t) => t.titulo === 'Llamar a la abuela').hecha, `${nombre}: se perdió la tarea completada en el PC`);
      }
      cierto(!(await movil.isVisible('.aviso-conexion')), 'el aviso de conexión sigue visible');
    } finally { await movilCtx.close(); }
  });

  await prueba('Sincronización: el servidor rechaza guardados sobre una versión antigua y no sirve la carpeta de datos', async () => {
    const cab = { 'X-MVO': '1' };
    const { version, estado } = await (await page.request.get(URL + 'api/datos')).json();
    igual((await page.request.put(URL + 'api/datos', { headers: cab, data: { base: version - 1, estado } })).status(), 409, 'versión antigua');
    igual((await page.request.put(URL + 'api/datos', { headers: cab, data: { base: version, estado: { cualquier: 'cosa' } } })).status(), 400, 'datos sin forma');
    igual((await page.request.put(URL + 'api/datos', { data: { base: version, estado } })).status(), 403, 'sin cabecera');
    for (const f of ['datos/estado.json', 'datos/organizacion.json', 'datos/fitness.json', 'datos/clave.txt'])
      igual((await page.request.get(RAIZ + f)).status(), 404, `carpeta de datos: ${f}`);
    igual((await (await page.request.get(URL + 'api/datos/version')).json()).version, version, 'la versión no cambió');
  });

  // ---------- App instalada (sin el PC) ----------
  await prueba('App instalada: se abre sin conexión con el PC, deja apuntar y sincroniza al volver', async () => {
    await reiniciar();
    const ctx = await nuevoContexto({ viewport: { width: 390, height: 844 } });
    const movil = await ctx.newPage();
    try {
      await movil.goto(URL);
      await movil.waitForSelector('h1');
      await sincronizado(movil);
      await movil.waitForFunction(async () => {
        const reg = await navigator.serviceWorker.ready;
        const nombre = (await caches.keys()).find((k) => k.startsWith('mvo-organizacion-'));
        const guardados = nombre ? await (await caches.open(nombre)).keys() : [];
        return !!reg.active && !!navigator.serviceWorker.controller && guardados.length >= 15;
      }, null, { timeout: 15000 });

      await ctx.setOffline(true);
      await movil.reload();                                   // con el PC inalcanzable, la app tiene que abrirse igual
      await movil.waitForSelector('h1');
      await movil.waitForSelector('.aviso-conexion', { timeout: 15000 });
      for (const r of ['finanzas', 'documentos', 'inicio']) {
        await movil.click(`#nav-inferior a[href="#/${r}"]`);
        await movil.waitForSelector(`#nav-inferior a[href="#/${r}"][aria-current="page"]`, { timeout: 5000 });
      }
      await movil.fill('#tarea-rapida', 'Apuntada con el PC apagado');
      await movil.press('#tarea-rapida', 'Enter');
      await movil.reload();
      await movil.waitForSelector('li.fila:has-text("Apuntada con el PC apagado")');

      await ctx.setOffline(false);
      await page.waitForSelector('li.fila:has-text("Apuntada con el PC apagado")', { timeout: 15000 });
      const enDisco = (await (await page.request.get(URL + 'api/datos')).json()).estado;
      cierto(enDisco.tareas.some((t) => t.titulo === 'Apuntada con el PC apagado'), 'la tarea no llegó al archivo del PC');

      const manifiesto = await page.request.get(URL + 'manifest.webmanifest');
      igual(manifiesto.headers()['content-type'], 'application/manifest+json', 'tipo del manifiesto');
      igual((await manifiesto.json()).display, 'standalone', 'pantalla completa');
      igual((await page.request.get(URL + 'iconos/icono-180.png')).status(), 200, 'icono para iPhone');
    } finally { await ctx.close(); }
  });

  // ---------- Copia, datos antiguos y ejemplo ----------
  await prueba('Ajustes: descargar copia, restaurarla y restablecer los datos de ejemplo', async () => {
    await page.goto(URL + '#/inicio');
    await page.fill('#tarea-rapida', 'Antes de la copia');
    await page.press('#tarea-rapida', 'Enter');
    await page.click('#btn-ajustes');
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('[data-accion="exportar"]')]);
    cierto(/^mhvida-\d{4}-\d{2}-\d{2}\.json$/.test(descarga.suggestedFilename()), 'nombre del archivo de copia');
    const ruta = await descarga.path();
    await page.click('[data-accion="restablecer"]');
    cierto(!(await page.isVisible('text=Antes de la copia')), 'restablecer no borró la tarea');
    await page.click('#btn-ajustes');
    // Los botones se ven con su nombre: «Descargar datos» y «Cargar datos», en el apartado «Tus datos».
    cierto(await page.isVisible('#zona-datos >> text=Cargar datos') && await page.isVisible('#zona-datos >> text=Descargar datos'), 'faltan los botones de descargar y cargar datos');
    // Un archivo que no es de esta app se rechaza con un aviso que dice por qué.
    await page.setInputFiles('#archivo-importar', { name: 'fitness.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ajustes: {}, entrenos: [] })) });
    await page.waitForFunction(() => document.querySelector('#tostada').textContent.includes('de la otra app'));
    await page.setInputFiles('#archivo-importar', ruta);
    await page.waitForSelector('text=Antes de la copia');
    cierto((await page.textContent('#tostada')).includes('Datos cargados'), 'no avisa de que se han cargado');
  });

  await prueba('Datos de la versión 1 se actualizan sin perder nada, y la clave de antes de separar se borra', async () => {
    await page.evaluate(() => localStorage.setItem('mvo:estado:v1', '{"version":2,"tareas":[]}'));
    await page.evaluate(() => localStorage.setItem(Datos.CLAVE, JSON.stringify({
      version: 1, ajustes: { nombre: 'Ana', zona: 'Europe/Madrid', tema: 'claro' }, fuentes: { calendario: true, correo: true, tareas: true },
      eventos: [], avisos: [], correos: [], tareas: [{ id: 'a', titulo: 'Tarea antigua', prioridad: 'media', limite: '', area: 'personal', hecha: false, completadaEl: null, origen: 'manual' }],
      gastos: [{ id: 'g', concepto: 'Gasto antiguo', importe: 5, fecha: new Date().toISOString().slice(0, 10) }], notas: [{ id: 'n', texto: 'Nota antigua', fecha: '2026-01-01' }],
    })));
    await page.reload();
    await page.waitForSelector('h1');
    igual(await page.evaluate(() => localStorage.getItem('mvo:estado:v1')), null, 'sigue la clave de la app de antes');
    cierto(await page.isVisible('text=Tarea antigua'), 'se perdió la tarea');
    await page.goto(URL + '#/finanzas');
    cierto(await page.isVisible('li.fila:has-text("Gasto antiguo") >> text=Otros'), 'el gasto antiguo no pasó a «Otros»');
    await page.goto(URL + '#/documentos');
    cierto(await page.isVisible('text=Nota antigua'), 'la nota antigua no pasó a Documentos');
  });

  await prueba('Primer uso: la app empieza vacía, da la bienvenida, pide el nombre y no trae datos de ejemplo', async () => {
    for (const app of ['organizacion', 'fitness']) await page.request.delete(RAIZ + app + '/api/datos', { headers: { 'X-MVO': '1' } });
    const ctx = await page.context().browser().newContext();   // sin «mvo:ejemplo»: como quien la instala
    const nuevo = await ctx.newPage();
    nuevo.on('pageerror', (e) => errores.push(`primer uso: ${e}`));
    try {
      await nuevo.goto(RAIZ + 'organizacion/');
      // Lo primero es la pantalla de acceso: iniciar sesión, crear cuenta, importarla o seguir sin cuenta.
      await nuevo.waitForSelector('#h-acceso');
      cierto(await nuevo.isVisible('#btn-entrar') && await nuevo.isVisible('#btn-sin-cuenta'), 'faltan las opciones de acceso');
      await nuevo.click('#btn-sin-cuenta');
      await nuevo.waitForSelector('#h-bienvenida');
      igual(await nuevo.textContent('#h-bienvenida'), 'Te damos la bienvenida a MhVida', 'título de la bienvenida');
      cierto(await nuevo.isVisible('#btn-bienvenida-copia >> text=Cargar mis datos'), 'la bienvenida no ofrece cargar datos');
      cierto((await nuevo.textContent('.bienvenida')).includes('sin cuenta'), 'la bienvenida no dice que va sin cuenta');
      await nuevo.fill('#bienvenida-nombre', 'Alex');
      await nuevo.click('#btn-empezar');
      await nuevo.waitForSelector('#h-hoy');
      cierto((await nuevo.textContent('h1')).includes('Alex'), 'el saludo no lleva el nombre');
      const v = await nuevo.evaluate(() => MVOEstado());
      igual([v.tareas, v.eventos, v.gastos, v.recordatorios, v.documentos, v.viajes].map((x) => x.length).join(), '0,0,0,0,0,0', 'MhVida nueva trae datos');
      await nuevo.reload();
      await nuevo.waitForSelector('h1');
      cierto(!(await nuevo.isVisible('#h-bienvenida')), 'la bienvenida sale otra vez');

      await nuevo.goto(RAIZ + 'fitness/');
      await nuevo.waitForSelector('#h-bienvenida');
      await nuevo.click('#btn-empezar');
      await nuevo.waitForSelector('#h-hoy');
      const f = await nuevo.evaluate(() => MVOEstado());
      igual([f.entrenos, f.comidas, f.pesos, f.rutinas, f.recetas].map((x) => x.length).join(), '0,0,0,0,0', 'MhFitness nueva trae datos');
      for (const r of ['gimnasio', 'comida', 'recetas', 'entreno', 'ejercicios']) {
        await nuevo.goto(RAIZ + 'fitness/#/' + r);
        await nuevo.waitForSelector('h1');
      }
    } finally { await ctx.close(); }
    await reiniciar();
  });

  // ---------- Cuentas ----------
  // Un dispositivo nuevo: un contexto de navegador sin «mvo:ejemplo», como quien instala la app.
  const dispositivo = async () => {
    const ctx = await page.context().browser().newContext({ acceptDownloads: true });
    await ctx.addInitScript(() => { window.confirm = () => true; });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(`cuentas: ${e}`));
    return { ctx, p };
  };
  const borrarCuentas = () => page.request.delete(RAIZ + 'organizacion/api/cuentas', { headers: { 'X-MVO': '1' } });
  // Todo lo que hay en el almacenamiento del navegador, junto, para buscar texto en claro.
  const todoElAlmacen = (p) => p.evaluate(() => Object.keys(localStorage).map((k) => `${k}=${localStorage.getItem(k)}`).join('\n'));
  const crearCuenta = async (p, usuario, contrasena, { llevar = null } = {}) => {
    await p.waitForSelector('#h-acceso');
    await p.check('input[name="acceso-modo"][value="crear"]');
    await p.fill('#crear-usuario', usuario);
    await p.fill('#crear-contrasena', contrasena);
    await p.fill('#crear-repetir', contrasena);
    if (llevar !== null) await (llevar ? p.check('#crear-llevar') : p.uncheck('#crear-llevar'));
    await p.click('#btn-crear-cuenta');
  };
  const entrarEn = async (p, usuario, contrasena) => {
    await p.waitForSelector('#h-acceso');
    await p.check('input[name="acceso-modo"][value="entrar"]');
    await p.fill('#acceso-usuario', usuario);
    await p.fill('#acceso-contrasena', contrasena);
    await p.click('#btn-entrar');
  };
  // Con cuenta, la memoria de sincronización también va cifrada: se pregunta al PC directamente.
  const versionEnElPC = (p, app = 'organizacion') => p.evaluate(async (a) => {
    const r = await fetch(`/${a}/api/cuenta/datos/version`, { headers: Servidor.cabeceras() });
    return r.ok ? (await r.json()).version : -r.status;
  }, app);
  const nuevaTarea = async (p, titulo) => {
    await p.fill('#tarea-rapida', titulo);
    await p.press('#tarea-rapida', 'Enter');
    await p.waitForSelector(`li.fila:has-text("${titulo}")`);
  };

  await prueba('Cuentas: crear cuenta con el PC, datos cifrados en el navegador y en el PC, y entrar desde otro dispositivo', async () => {
    await borrarCuentas();
    const a = await dispositivo();
    const b = await dispositivo();
    try {
      await a.p.goto(RAIZ + 'organizacion/');
      // Validaciones antes de crear nada.
      await crearCuenta(a.p, 'Con espacios', 'contraseña-larga');
      await a.p.waitForFunction(() => document.querySelector('#acceso-error').textContent.includes('3 a 32'));
      await a.p.fill('#crear-usuario', 'prueba.uno');
      await a.p.fill('#crear-contrasena', 'corta');
      await a.p.fill('#crear-repetir', 'corta');
      await a.p.click('#btn-crear-cuenta');
      await a.p.waitForFunction(() => document.querySelector('#acceso-error').textContent.includes('al menos 8'));
      await a.p.fill('#crear-contrasena', 'contraseña-larga');
      await a.p.fill('#crear-repetir', 'otra-distinta');
      await a.p.click('#btn-crear-cuenta');
      await a.p.waitForFunction(() => document.querySelector('#acceso-error').textContent.includes('no coinciden'));
      await a.p.fill('#crear-repetir', 'contraseña-larga');
      await a.p.click('#btn-crear-cuenta');

      // Cuenta nueva: empieza vacía con la bienvenida, que ya dice dónde se guarda.
      await a.p.waitForSelector('#h-bienvenida');
      cierto((await a.p.textContent('.bienvenida')).includes('cuenta «prueba.uno»'), 'la bienvenida no nombra la cuenta');
      await a.p.fill('#bienvenida-nombre', 'Ane');
      await a.p.click('#btn-empezar');
      await a.p.waitForSelector('#h-hoy');
      await nuevaTarea(a.p, 'Tarea secreta de Ane');
      await a.p.waitForFunction(async () => (await (await fetch('/organizacion/api/cuenta/datos/version', { headers: Servidor.cabeceras() })).json()).version > 0);

      // Nada en claro: ni en el navegador ni en el PC. Y la contraseña no se guarda en ningún sitio.
      const almacen = await todoElAlmacen(a.p);
      cierto(!almacen.includes('Tarea secreta') && !almacen.includes('Ane'), 'hay datos en claro en el navegador');
      cierto(!almacen.includes('contraseña-larga'), 'la contraseña está guardada');
      cierto(!almacen.includes('mvo:organizacion:estado'), 'la cuenta guarda en la clave de «sin cuenta»');
      const enElPC = await a.p.evaluate(async () => (await fetch('/organizacion/api/cuenta/datos', { headers: Servidor.cabeceras() })).json());
      cierto(enElPC.estado && enElPC.estado.iv && enElPC.estado.datos, 'el PC no guarda un sobre cifrado');
      cierto(!JSON.stringify(enElPC).includes('Tarea secreta'), 'el PC tiene los datos en claro');
      // Sin cuenta, el PC sigue con sus datos de siempre, sin mezclar.
      const sinCuenta = await page.request.get(RAIZ + 'organizacion/api/datos');
      cierto(!JSON.stringify(await sinCuenta.json()).includes('Tarea secreta'), 'la cuenta escribe en los datos sin cuenta');

      // Al recargar sigue dentro (sesión recordada) y MhFitness comparte la sesión con sus propios datos.
      await a.p.reload();
      await a.p.waitForSelector('#h-hoy');
      cierto((await a.p.textContent('h1')).includes('Ane'), 'tras recargar no está en la cuenta');
      await a.p.goto(RAIZ + 'fitness/');
      await a.p.waitForSelector('#h-bienvenida');
      cierto((await a.p.textContent('.bienvenida')).includes('prueba.uno'), 'MhFitness no está en la cuenta');
      await a.p.click('#btn-empezar');
      await a.p.waitForSelector('#h-hoy');
      await a.p.goto(RAIZ + 'organizacion/');
      await a.p.waitForSelector('#h-hoy');

      // Otro dispositivo: contraseña mal, luego bien; ve lo de la cuenta y lo que apunta llega al primero sin recargar.
      await b.p.goto(RAIZ + 'organizacion/');
      await entrarEn(b.p, 'prueba.uno', 'contraseña-mala');
      await b.p.waitForFunction(() => document.querySelector('#acceso-error').textContent.includes('incorrectos'));
      await entrarEn(b.p, 'Prueba.Uno', 'contraseña-larga');   // el usuario no distingue mayúsculas
      await b.p.waitForSelector('li.fila:has-text("Tarea secreta de Ane")');
      await nuevaTarea(b.p, 'Apuntada en el móvil');
      await a.p.waitForSelector('li.fila:has-text("Apuntada en el móvil")', { timeout: 15000 });

      // Cerrar sesión: vuelve a la pantalla de acceso, la cuenta sigue en la lista y su sesión del PC ya no vale.
      const token = await a.p.evaluate(() => JSON.parse(localStorage.getItem('mvo:cuentas'))['prueba.uno'].token);
      await a.p.click('#btn-ajustes');
      await a.p.click('#btn-cuenta-salir');
      await a.p.waitForSelector('#h-acceso');
      cierto(await a.p.isVisible('button[data-usuario="prueba.uno"]'), 'la cuenta no sale entre las de este dispositivo');
      igual(await a.p.inputValue('#acceso-usuario'), 'prueba.uno', 'usuario propuesto');
      const conVieja = await page.request.get(RAIZ + 'organizacion/api/cuenta/datos', { headers: { 'X-MVO-Sesion': token } });
      igual(conVieja.status(), 403, 'la sesión cerrada sigue valiendo en el PC');
      cierto(!(await todoElAlmacen(a.p)).includes('Tarea secreta'), 'tras cerrar sesión hay datos en claro');

      // Mismo usuario otra vez: en este dispositivo ya existe; en el otro, el PC lo rechaza.
      await crearCuenta(a.p, 'prueba.uno', 'contraseña-larga');
      await a.p.waitForFunction(() => document.querySelector('#acceso-error').textContent.includes('Ya hay una cuenta'));
      // Y se vuelve a entrar (sin conexión haría falta lo mismo: se comprueba aquí, con el verificador).
      await entrarEn(a.p, 'prueba.uno', 'contraseña-larga');
      await a.p.waitForSelector('li.fila:has-text("Apuntada en el móvil")');
      igual(await versionEnElPC(a.p) > 0, true, 'tras volver a entrar no hay sesión en el PC');
    } finally { await a.ctx.close(); await b.ctx.close(); }
  });

  await prueba('Cuentas: varias cuentas no se ven entre sí, llevar los datos sin cuenta, exportar e importar la cuenta cifrada', async () => {
    await borrarCuentas();
    for (const app of ['organizacion', 'fitness']) await page.request.delete(RAIZ + app + '/api/datos', { headers: { 'X-MVO': '1' } });
    const a = await dispositivo();
    const c = await dispositivo();
    try {
      // Primero sin cuenta, como hasta ahora.
      await a.p.goto(RAIZ + 'organizacion/');
      await a.p.waitForSelector('#h-acceso');
      await a.p.click('#btn-sin-cuenta');
      await a.p.click('#btn-empezar');
      await a.p.waitForSelector('#h-hoy');
      await nuevaTarea(a.p, 'Apuntada sin cuenta');
      await a.p.click('#btn-ajustes');
      cierto((await a.p.textContent('#estado-cuenta')).includes('sin cuenta'), 'Ajustes no dice que va sin cuenta');

      // Crear una cuenta llevándose lo que había: lo de antes pasa a la cuenta y deja de estar en claro.
      await a.p.click('#btn-cuenta-acceso');
      await crearCuenta(a.p, 'prueba.dos', 'segunda-clave', { llevar: true });
      await a.p.waitForSelector('li.fila:has-text("Apuntada sin cuenta")');
      cierto(!(await todoElAlmacen(a.p)).includes('Apuntada sin cuenta'), 'los datos llevados siguen en claro');

      // Otra cuenta en el mismo dispositivo: empieza vacía y no ve nada de la primera.
      await a.p.click('#btn-ajustes');
      await a.p.click('#btn-cuenta-salir');
      await crearCuenta(a.p, 'prueba.tres', 'tercera-clave');
      cierto(!(await a.p.isVisible('#crear-llevar')), 'ofrece llevar datos que ya no hay');
      await a.p.waitForSelector('#h-bienvenida');
      await a.p.click('#btn-empezar');
      await a.p.waitForSelector('#h-hoy');
      cierto(!(await a.p.textContent('main')).includes('Apuntada sin cuenta'), 'una cuenta ve los datos de otra');
      igual(await a.p.evaluate(() => MVOEstado().tareas.length), 0, 'tareas de la cuenta nueva');

      // Volver a la primera y exportarla.
      await a.p.click('#btn-ajustes');
      await a.p.click('#btn-cuenta-salir');
      await entrarEn(a.p, 'prueba.dos', 'segunda-clave');
      await a.p.waitForSelector('li.fila:has-text("Apuntada sin cuenta")');
      await a.p.click('#btn-ajustes');
      const [descarga] = await Promise.all([a.p.waitForEvent('download'), a.p.click('#btn-cuenta-exportar')]);
      igual(/^cuenta-prueba\.dos-\d{4}-\d{2}-\d{2}\.json$/.test(descarga.suggestedFilename()), true, `nombre del archivo (${descarga.suggestedFilename()})`);
      const ruta = await descarga.path();
      const contenido = await a.p.evaluate(() => JSON.stringify(Cuentas.exportar()));
      cierto(!contenido.includes('Apuntada sin cuenta') && !contenido.includes('segunda-clave'), 'el archivo exportado no va cifrado');

      // Importarla en otro dispositivo: con la contraseña mala no; con la buena, ahí está todo.
      await c.p.goto(RAIZ + 'organizacion/');
      await c.p.waitForSelector('#h-acceso');
      await c.p.check('input[name="acceso-modo"][value="importar"]');
      await c.p.setInputFiles('#importar-archivo', ruta);
      await c.p.fill('#importar-contrasena', 'no-es-esta');
      await c.p.click('#btn-importar-cuenta');
      await c.p.waitForFunction(() => document.querySelector('#acceso-error').textContent.includes('no es la de esa cuenta'));
      await c.p.fill('#importar-contrasena', 'segunda-clave');
      await c.p.click('#btn-importar-cuenta');
      await c.p.waitForSelector('li.fila:has-text("Apuntada sin cuenta")');

      // Quitar la cuenta de un dispositivo borra sus datos de ahí; «Seguir sin cuenta» vuelve al modo de siempre.
      await c.p.click('#btn-ajustes');
      await c.p.click('#btn-cuenta-quitar');
      await c.p.waitForSelector('#h-acceso');
      igual(await c.p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mvo:cuenta:prueba.dos:')).length), 0, 'quedan datos de la cuenta quitada');
      cierto(!(await c.p.isVisible('button[data-usuario="prueba.dos"]')), 'la cuenta quitada sigue en la lista');
      await c.p.click('#btn-sin-cuenta');
      await c.p.waitForSelector('#h-bienvenida');
    } finally { await a.ctx.close(); await c.ctx.close(); }
  });

  await prueba('Cuentas (servidor): sin contraseñas guardadas, sesiones falsas rechazadas, intentos limitados y usuarios que no se delatan', async () => {
    await borrarCuentas();
    const cab = { 'X-MVO': '1', 'Content-Type': 'application/json' };
    const post = (ruta, datos, extra = {}) => page.request.post(RAIZ + 'organizacion/api/' + ruta, { headers: { ...cab, ...extra }, data: datos });
    // Preguntar la sal de un usuario que no existe da una, y siempre la misma: no se sabe si existe.
    const s1 = await (await post('cuentas/sal', { usuario: 'nadie.aqui' })).json();
    const s2 = await (await post('cuentas/sal', { usuario: 'nadie.aqui' })).json();
    cierto(s1.sal && s1.sal === s2.sal && s1.iteraciones === 600000, 'la sal inventada cambia o falta');
    // Una sesión inventada no vale, ni para leer ni para escribir.
    igual((await page.request.get(RAIZ + 'organizacion/api/cuenta/datos', { headers: { 'X-MVO-Sesion': 'inventada' } })).status(), 403, 'leer con sesión falsa');
    igual((await page.request.put(RAIZ + 'organizacion/api/cuenta/datos', { headers: { ...cab, 'X-MVO-Sesion': 'inventada' }, data: { base: 0, estado: { iv: 'aaaaaaaaaaaaaaaa', datos: 'xx' } } })).status(), 403, 'escribir con sesión falsa');
    // Crear una cuenta «a mano» y comprobar: sin datos en claro, 5 fallos bloquean, y la sesión buena funciona.
    const a = await dispositivo();
    try {
      await a.p.goto(RAIZ + 'organizacion/');
      await crearCuenta(a.p, 'prueba.cuatro', 'cuarta-clave-larga');
      await a.p.waitForSelector('#h-bienvenida');
      const token = await a.p.evaluate(() => JSON.parse(localStorage.getItem('mvo:cuentas'))['prueba.cuatro'].token);
      // Con cuenta, el PC solo acepta datos cifrados.
      const enClaro = await page.request.put(RAIZ + 'organizacion/api/cuenta/datos', { headers: { ...cab, 'X-MVO-Sesion': token }, data: { base: 0, estado: { tareas: [] } } });
      igual(enClaro.status(), 400, 'acepta un estado sin cifrar');
      for (let i = 0; i < 5; i++) igual((await post('cuentas/entrar', { usuario: 'prueba.cuatro', autenticador: btoa('x'.repeat(32)) })).status(), 403, `intento ${i + 1}`);
      igual((await post('cuentas/entrar', { usuario: 'prueba.cuatro', autenticador: btoa('x'.repeat(32)) })).status(), 429, 'no bloquea tras 5 fallos');
      igual((await post('cuentas/crear', { usuario: 'prueba.cuatro', sal: btoa('s'.repeat(16)), iteraciones: 600000, verificador: { iv: 'aaaaaaaaaaaaaaaa', datos: 'xx' }, autenticador: btoa('x'.repeat(32)) })).status(), 409, 'deja crear un usuario repetido');
      igual((await post('cuentas/crear', { usuario: 'ma', sal: btoa('s'.repeat(16)), iteraciones: 600000, verificador: { iv: 'aaaaaaaaaaaaaaaa', datos: 'xx' }, autenticador: btoa('x'.repeat(32)) })).status(), 400, 'acepta un usuario no válido');
      igual((await page.request.get(RAIZ + 'organizacion/api/cuenta/datos/version', { headers: { 'X-MVO-Sesion': token } })).status(), 200, 'la sesión buena no vale');
      // El archivo de cuentas no se sirve.
      igual((await page.request.get(RAIZ + 'datos/cuentas/cuentas.json')).status(), 404, 'se sirve el archivo de cuentas');
    } finally { await a.ctx.close(); }
    await borrarCuentas();
  });

  // ---------- Móvil, teclado y accesibilidad ----------
  await prueba('Móvil 375 px: sin scroll horizontal y navegación inferior usable en las secciones de las dos apps', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [app, secciones] of [['fitness', ['hoy', 'gimnasio', 'comida']], ['organizacion', ['inicio', 'finanzas', 'documentos']]]) {
    usar(app);
    await reiniciar();
    for (const r of secciones) {
      await page.click(`#nav-inferior a[href="#/${r}"]`);
      await page.waitForTimeout(200);
      igual(await page.getAttribute(`#nav-inferior a[href="#/${r}"]`, 'aria-current'), 'page', `sección ${r} activa`);
      await sinDesborde();
      // Las tiras del calendario y de los billetes de «Hoy» se desplazan a propósito: lo que hay dentro no cuenta.
      const fuera = await page.$$eval('main *', (n) => n.filter((x) => !x.closest('.cal-tira, .billetes') && x.getBoundingClientRect().right > innerWidth + 1).length);
      igual(fuera, 0, `elementos que se salen en ${r}`);
    }
    }
    const tam = await page.$$eval('#nav-inferior a', (n) => n.map((a) => a.getBoundingClientRect()).every((r) => r.width >= 44 && r.height >= 44));
    cierto(tam, 'los enlaces de la barra inferior miden menos de 44 px');
    await page.click('#nav-inferior a[href="#/inicio"]');
    await page.click('#btn-anadir');
    const d = await page.$eval('#dialogo', (x) => x.getBoundingClientRect());
    cierto(d.left >= 0 && d.right <= 375, 'el diálogo se sale de la pantalla');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 900 });
  });

  await prueba('Gestos: la línea del día y las gráficas se recorren con teclado y ratón, y vuelven a su sitio al salir', async () => {
    usar('organizacion');
    await reiniciar();
    const lectura = () => page.innerText('#lectura-hoy');
    const inicial = await lectura();
    await page.focus('#linea-dia');
    await page.keyboard.press('Home');
    const primera = await lectura();
    await page.keyboard.press('End');
    const ultima = await lectura();
    cierto(primera !== ultima, 'Inicio y Fin dan la misma lectura');
    cierto(ultima.includes((await page.getAttribute('#linea-dia', 'aria-valuetext')).split(', ')[1]), 'el texto accesible no dice lo mismo que la lectura');
    await page.focus('#btn-anadir');
    igual(await lectura(), inicial, 'al salir no vuelve la lectura inicial');
    await page.click('#nav-lateral a[href="#/finanzas"]');
    const antes = await page.innerText('#lectura-mes');
    const barra = page.locator('#mes-dias [data-x]').first();
    await barra.hover({ force: true });
    cierto((await page.innerText('#lectura-mes')) !== antes, 'recorrer las barras del mes no cambia la lectura');
  });

  await prueba('Gestos: en táctil, Editar y Borrar se abren con «⋯» y la hoja se cierra arrastrándola', async () => {
    const ctx = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid', serviceWorkers: 'block' });
    try {
      await ctx.addInitScript(() => localStorage.setItem('mvo:ejemplo', '1'));
      const movil = await ctx.newPage();
      await movil.goto(URL);
      const fila = movil.locator('section[aria-labelledby="h-tareas"] .fila:has(.mas-opciones)').first();
      cierto(!(await fila.locator('.borrar').isVisible()), 'Borrar se ve sin abrir la fila');
      await fila.locator('.mas-opciones').tap();
      cierto(await fila.locator('.borrar').isVisible(), '«⋯» no enseña Borrar');
      igual(await fila.locator('.mas-opciones').getAttribute('aria-expanded'), 'true', 'aria-expanded');

      await movil.tap('#btn-anadir');
      await movil.waitForSelector('#dialogo[open]');
      await movil.waitForTimeout(500);
      const y = (await movil.locator('#dialogo').boundingBox()).y + 14;
      const cdp = await ctx.newCDPSession(movil);
      const toque = (type, dy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y: y + dy }] });
      await toque('touchStart', 0);
      for (let i = 1; i <= 8; i++) await toque('touchMove', i * 25);
      await toque('touchEnd');
      await movil.waitForSelector('#dialogo', { state: 'hidden' });
    } finally { await ctx.close(); }
  });

  await prueba('Teclado: Escape cierra el diálogo y devuelve el foco; los controles tienen nombre', async () => {
    await reiniciar();
    await page.focus('#btn-anadir-aviso');
    await page.keyboard.press('Enter');
    cierto(await page.isVisible('#dialogo[open]'), 'Intro no abre el diálogo');
    await page.keyboard.press('Escape');
    igual(await page.evaluate(() => document.activeElement.id), 'btn-anadir-aviso', 'foco tras Escape');
    for (const [app, r] of [['organizacion', 'inicio'], ['organizacion', 'finanzas'], ['organizacion', 'documentos'], ['organizacion', 'viajes'],
      ['fitness', 'hoy'], ['fitness', 'gimnasio'], ['fitness', 'comida'], ['fitness', 'recetas'], ['fitness', 'dietas']]) {
      usar(app);
      await page.goto(URL + '#/' + r);
      await page.waitForTimeout(300);
      const sinNombre = await page.$$eval('button, a, input, select, textarea', (n) => n.filter((x) => {
        if (x.type === 'hidden' || x.hidden) return false;
        const etiqueta = x.getAttribute('aria-label') || x.textContent.trim() || (x.labels && x.labels.length ? x.labels[0].textContent.trim() : '');
        return !etiqueta;
      }).map((x) => x.id || x.className));
      igual(sinNombre.join(','), '', `controles sin nombre en ${r}`);
    }
  });

  // ---------- MhFitness: su propio Hoy y las recetas ----------
  await prueba('MhFitness: su Hoy enseña el entreno y la comida del día y lleva a cada sección', async () => {
    await reiniciar();
    cierto(await page.isVisible('#h-hoy'), 'falta el bloque «Hoy»');
    cierto(await page.isVisible('#hoy-registrar-entreno, #hoy-empezar-rutina'), 'Hoy no ofrece registrar o empezar el entreno');
    for (const ruta of ['gimnasio', 'comida']) cierto(await page.isVisible(`#sec-${ruta}`), `falta la fila de ${ruta}`);
    for (const ruta of ['finanzas', 'documentos']) cierto(!(await page.isVisible(`#sec-${ruta}`)), `la fila de ${ruta} sale en MhFitness`);
    cierto(/\d de \d entrenos/.test(await page.textContent('#sec-gimnasio')), 'Gimnasio no trae sus entrenos');
    cierto(/kcal hoy/.test(await page.textContent('#sec-comida')), 'Comida no trae sus kcal');
    igual(await page.$$eval('#nav-lateral a', (n) => n.length), 4, 'MhFitness tiene cuatro apartados (con Documentos)');
    await page.click('#sec-comida');
    await page.waitForFunction(() => document.querySelector('h1').textContent.trim() === 'Comida');
  });

  await prueba('Recetas: se entra desde Comida, se crea con su vídeo, se busca y «Apuntar hoy» la pasa a las comidas', async () => {
    await reiniciar('#/comida');
    await page.click('#ir-recetas');
    await page.waitForFunction(() => document.querySelector('h1').textContent.trim() === 'Recetas');
    igual(await page.getAttribute('#nav-lateral a[href="#/comida"]', 'aria-current'), 'page', 'Comida sigue marcada en la navegación');
    const nueva = async (nombre, origen, proteina) => {
      await page.click('#btn-anadir');
      await page.fill('#c-titulo', nombre);
      await page.fill('#c-proteina', String(proteina));
      await page.fill('#c-hidratos', '10');
      await page.fill('#c-grasa', '10');
      await page.fill('#c-ingredientes', '2 huevos\n100 g patata');
      await page.fill('#c-origen', origen);
      await guardar();
      await page.waitForSelector(`li.fila:has-text("${nombre}")`);
    };
    await nueva('Tortilla de prueba', 'https://www.tiktok.com/@alguien/video/123', 20);   // sin kcal: 4·20 + 4·10 + 9·10 = 210
    const fila = 'li.fila:has-text("Tortilla de prueba")';
    cierto((await page.textContent(fila)).includes('210 kcal'), 'no calcula las kcal con los macros');
    igual(await page.getAttribute(`${fila} a:has-text("Ver el vídeo")`, 'href'), 'https://www.tiktok.com/@alguien/video/123', 'enlace al vídeo');
    await nueva('Receta con enlace raro', 'javascript:alert(1)', 5);
    igual(await page.locator('li.fila:has-text("Receta con enlace raro") a:has-text("Ver el vídeo")').count(), 0, 'un enlace que no es web acaba en la página');
    for (const n of ['Tercera de prueba', 'Cuarta de prueba']) await nueva(n, '', 5);   // con más de tres sale el buscador
    await page.fill('#receta-buscar', 'patata');
    await page.waitForTimeout(200);
    cierto(await page.isVisible(fila), 'el buscador no encuentra por ingrediente');
    await page.fill('#receta-buscar', 'tortilla');
    await page.waitForFunction(() => document.querySelectorAll('#receta-resultados li.fila').length === 1);
    await page.click(`${fila} [data-accion="rec-apuntar"]`);
    cierto((await page.textContent('#tostada')).includes('apuntada para hoy'), 'no avisa de que se apuntó');
    await page.click('#volver-comida');
    await page.waitForSelector('section[aria-labelledby="h-comidas"]');
    cierto((await page.textContent('section[aria-labelledby="h-comidas"]')).includes('Tortilla de prueba'), 'la receta no pasa a las comidas de hoy');
    const enDisco = async () => (await (await page.request.get(URL + 'api/datos')).json()).estado;
    await sincronizado();
    await page.waitForFunction(async (u) => (await (await fetch(u, { headers: { 'X-MVO': '1' } })).json()).estado.recetas.length === 4, URL + 'api/datos');
    cierto((await enDisco()).recetas.some((r) => r.origen.includes('tiktok.com')), 'la receta no se guarda con su vídeo en el PC');
    await reiniciar();
  });

  // ---------- Dietas: el plan es un dato del estado ----------
  await prueba('Dietas: el plan se siembra en el estado, se edita, se copia a otro día, se sincroniza y se restaura', async () => {
    await reiniciar('#/dietas');
    // Dietas es una extensión privada (privado/fitness/): sin ella, en una copia descargada de GitHub, no hay nada que probar.
    if (!(await page.evaluate(() => !!Modulos.dietas))) return;
    await page.goto(URL + '#/dietas');
    await page.waitForSelector('#h-dieta-menu');
    const cuenta = await page.evaluate(() => { const e = MVOEstado(); return [e.dietaAlimentos.length, e.dietaDias.length, e.dietaComidas.length].join('|'); });
    igual(cuenta, '20|9|47', 'alimentos|días|comidas sembrados');
    // Un lunes de la tira de 14 días: su desayuno es cm-lunes-1.
    await page.click('.dieta-fecha[aria-label^="Lunes"]');
    await page.click('#ed-dietaComida-cm-lunes-1');
    cierto((await page.inputValue('#c-items')).startsWith('150 Pan de barra | 4 tostadas'), 'el formulario no trae los alimentos en texto');
    await page.fill('#c-items', '100 pollo | 1 filete');
    await page.check('#c-copiar-martes');
    await guardar();
    await page.waitForSelector('#dialogo:not([open])', { state: 'attached' });
    const items = await page.evaluate(() => ['cm-lunes-1', 'cm-martes-1'].map((id) => JSON.stringify(MVOEstado().dietaComidas.find((c) => c.id === id).items)));
    igual(items[0], '[{"a":"pollo","g":100,"m":"1 filete"}]', 'desayuno del lunes editado');
    igual(items[1], items[0], 'copiado al martes (mismo momento y hora)');
    // Un alimento desconocido no se guarda: el diálogo sigue abierto.
    await page.click('#btn-anadir-dietaComida');
    await page.fill('#c-titulo', 'Prueba'); await page.fill('#c-hora', '18:00'); await page.fill('#c-items', '100 caviar');
    await guardar();
    cierto(await page.isVisible('#dialogo[open]'), 'guardó una comida con un alimento que no existe');
    await page.keyboard.press('Escape');
    // Los alimentos en uso no tienen papelera; uno nuevo, sí.
    igual(await page.$$eval('[id^="del-dietaAlimentos-"]', (n) => n.length), 0, 'papeleras en alimentos en uso');
    await page.click('#btn-anadir-dietaAlimento');
    await page.fill('#c-titulo', 'Garbanzos cocidos'); await page.fill('#c-k', '120'); await page.fill('#c-p', '7'); await page.fill('#c-h', '15'); await page.fill('#c-g', '2');
    await guardar();
    await page.waitForSelector('#dialogo:not([open])', { state: 'attached' });
    igual(await page.$$eval('[id^="del-dietaAlimentos-"]', (n) => n.length), 1, 'papelera del alimento nuevo');
    // Llega al servidor como datos.
    await sincronizado();
    const servidor = await (await page.request.get(URL + 'api/datos', { headers: { 'X-MVO': '1' } })).json();
    const enServidor = (servidor.estado || servidor).dietaComidas.find((c) => c.id === 'cm-lunes-1');
    igual(enServidor && enServidor.items[0].a, 'pollo', 'el cambio en el servidor');
    // Restaurar vuelve a la semilla.
    await page.click('#btn-dieta-restaurar');
    const tras = await page.evaluate(() => [MVOEstado().dietaComidas.find((c) => c.id === 'cm-lunes-1').items.length, MVOEstado().dietaAlimentos.length].join('|'));
    igual(tras, '4|20', 'desayuno y tabla restaurados');
  });

  await prueba('MhFitness: también tiene Documentos, con sus tipos, vista previa de fotos y archivos aparte de MhVida', async () => {
    await reiniciar();
    await page.click('.nav-lateral a[href="#/documentos"]');
    await page.waitForSelector('h1:has-text("Documentos")');
    await page.setInputFiles('#doc-archivos', [{ name: 'Rutina pierna.png', mimeType: 'image/png', buffer: PNG }]);
    await page.waitForSelector('li.fila-archivo:has-text("Rutina pierna")');
    const id = await page.evaluate(() => MVOEstado().documentos[0].id);
    await page.click(`#ed-documento-${id}`);
    cierto(await page.$('#c-tipo option[value="rutina"]'), 'faltan los tipos de MhFitness');
    await page.selectOption('#c-tipo', 'rutina');
    await guardar();
    await page.click(`#ver-${id}`);
    await page.waitForSelector('#doc-vista img');
    await page.keyboard.press('Escape');
    // Escribir un documento en la app, como una receta.
    await page.click('#btn-anadir');
    await page.fill('#c-titulo', 'Plan de pretemporada');
    await page.fill('#c-texto', 'Tres días de fuerza y dos de carrera.');
    await guardar();
    await page.waitForSelector('li.fila-doc:has-text("Plan de pretemporada")');
    igual((await clavesArchivos()).filter((k) => k.startsWith('invitado|fitness|')).length, 1, 'archivo de MhFitness en IndexedDB');
    await sincronizado();
    const fit = (await (await page.request.get(RAIZ + 'fitness/api/datos')).json()).estado;
    igual(fit.documentos.length, 2, 'documentos de MhFitness en el PC');
    const vida = (await (await page.request.get(RAIZ + 'organizacion/api/datos')).json()).estado;
    cierto(!JSON.stringify(vida || {}).includes('Rutina pierna'), 'el documento de MhFitness aparece en MhVida');
  });

  await prueba('Cuentas: los archivos adjuntos de una cuenta se guardan cifrados y otra cuenta no los ve', async () => {
    await borrarCuentas();
    const a = await dispositivo();
    try {
      await a.p.goto(RAIZ + 'organizacion/');
      await crearCuenta(a.p, 'prueba.archivos', 'clave-de-archivos');
      await a.p.waitForSelector('#h-bienvenida');
      await a.p.click('#btn-empezar');
      await a.p.goto(RAIZ + 'organizacion/#/documentos');
      await a.p.waitForSelector('#btn-adjuntar');
      await a.p.setInputFiles('#doc-archivos', archivosDePrueba.slice(2));
      await a.p.waitForSelector('li.fila-archivo');
      const registro = await a.p.evaluate(() => new Promise((ok) => {
        const r = indexedDB.open('mvo-archivos', 1);
        r.onsuccess = () => {
          const t = r.result.transaction('archivos').objectStore('archivos');
          const q = t.getAllKeys();
          q.onsuccess = () => { const g = t.get(q.result[0]); g.onsuccess = () => ok({ clave: q.result[0], cifrado: g.result.cifrado, texto: new TextDecoder().decode(g.result.datos) }); };
        };
      }));
      cierto(registro.clave.startsWith('c:prueba.archivos|organizacion|'), `clave del archivo (${registro.clave})`);
      cierto(registro.cifrado && !registro.texto.includes('lavadora'), 'el archivo de la cuenta está en claro');
      // Se abre igual (se descifra al vuelo).
      const id = await a.p.evaluate(() => MVOEstado().documentos[0].id);
      await a.p.click(`#ver-${id}`);
      const [d] = await Promise.all([a.p.waitForEvent('download'), a.p.click('#doc-ver-descargar')]);
      igual((await contenidoDe(d)).equals(TXT), true, 'el archivo descifrado no es el mismo');
      await a.p.keyboard.press('Escape');
      // Otra cuenta en el mismo dispositivo no lo tiene.
      await a.p.click('#btn-ajustes');
      await a.p.click('#btn-cuenta-salir');
      await crearCuenta(a.p, 'prueba.otra', 'otra-clave-larga');
      await a.p.waitForSelector('#h-bienvenida');
      await a.p.click('#btn-empezar');
      await a.p.goto(RAIZ + 'organizacion/#/documentos');
      await a.p.waitForSelector('#btn-adjuntar');
      igual(await a.p.$$eval('li.fila-archivo', (n) => n.length), 0, 'otra cuenta ve los archivos');
      // Quitar la primera cuenta del dispositivo borra también sus archivos.
      await a.p.click('#btn-ajustes');
      await a.p.click('#btn-cuenta-salir');
      await entrarEn(a.p, 'prueba.archivos', 'clave-de-archivos');
      await a.p.waitForSelector('li.fila-archivo');
      await a.p.click('#btn-ajustes');
      await a.p.click('#btn-cuenta-quitar');
      await a.p.waitForSelector('#h-acceso');
      igual((await clavesArchivos(a.p)).filter((k) => k.startsWith('c:prueba.archivos|')).length, 0, 'quedan archivos de la cuenta quitada');
    } finally { await a.ctx.close(); }
  });

  await prueba('Sin errores en la consola', async () => igual(errores.join(' | '), '', 'errores'));

  return resultados.join('\n');
}
