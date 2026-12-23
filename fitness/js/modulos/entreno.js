// Entreno: una sesión de fuerza ejercicio por ejercicio y serie por serie, con descanso entre series.
// Es una pantalla «escondida»: se entra desde Salud y no ocupa sitio en la navegación.
//
// Un entreno de fuerza puede llevar «ejercicios»: [{ id, nombre, series: [{ kg, reps, hecha }] }].
// Las rutinas (estado.rutinas) son sesiones guardadas como plantilla, sin marcas de «hecha».
Modulos.entreno = (() => {
  const { e, icono } = UI;
  const mismo = (a, b) => Util.normalizar(a) === Util.normalizar(b);
  let reloj = null;   // temporizador del descanso en marcha

  // La sesión abierta; si no se ha elegido ninguna, la última que sigue en curso.
  const actual = ({ estado, ui }) => estado.entrenos.find((x) => x.id === ui.entrenoId)
    || [...estado.entrenos].reverse().find((x) => x.abierta) || null;

  const num = (v) => (v === '' || v === null || v === undefined ? 0 : Number(v) || 0);
  const fmt = (n) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 });
  const hechas = (ej) => ej.series.filter((s) => s.hecha);
  const volumenEj = (ej) => hechas(ej).reduce((t, s) => t + num(s.kg) * num(s.reps), 0);
  const textoSeries = (ej) => ej.series.map((s) => `${fmt(num(s.kg))} × ${num(s.reps)}`).join(' · ');

  // Totales de una sesión: solo cuentan las series marcadas como hechas.
  function resumenSesion(x) {
    const ejs = x.ejercicios || [];
    return {
      ejercicios: ejs.length,
      series: ejs.reduce((t, ej) => t + hechas(ej).length, 0),
      volumen: ejs.reduce((t, ej) => t + volumenEj(ej), 0),
    };
  }

  // Veces anteriores que se hizo un ejercicio, de la más reciente a la más antigua.
  function historial(estado, nombre, exceptoId) {
    return estado.entrenos
      .map((x, i) => ({ x, i }))
      .filter(({ x }) => x.id !== exceptoId && x.ejercicios)
      .sort((a, b) => b.x.fecha.localeCompare(a.x.fecha) || b.i - a.i)
      .map(({ x }) => ({ fecha: x.fecha, ej: x.ejercicios.find((ej) => mismo(ej.nombre, nombre)) }))
      .filter((h) => h.ej && h.ej.series.length);
  }

  function nombresConocidos(estado) {
    const vistos = new Map();
    for (const nombre of [...estado.entrenos.flatMap((x) => (x.ejercicios || []).map((ej) => ej.nombre)), ...Ejercicios.LISTA.map((x) => x.nombre)]) {
      const k = Util.normalizar(nombre);
      if (!vistos.has(k)) vistos.set(k, nombre);
    }
    return [...vistos.values()];
  }

  // Mejor peso levantado en cada sesión para cada ejercicio, del más hecho al menos.
  function progreso(estado) {
    const porNombre = new Map();
    const ordenados = estado.entrenos.map((x, i) => ({ x, i })).sort((a, b) => a.x.fecha.localeCompare(b.x.fecha) || a.i - b.i);
    for (const { x } of ordenados) {
      for (const ej of x.ejercicios || []) {
        const buenas = hechas(ej).filter((s) => num(s.kg) > 0);
        if (!buenas.length) continue;
        const mejor = buenas.reduce((m, s) => (num(s.kg) > num(m.kg) || (num(s.kg) === num(m.kg) && num(s.reps) > num(m.reps)) ? s : m));
        const k = Util.normalizar(ej.nombre);
        if (!porNombre.has(k)) porNombre.set(k, { nombre: ej.nombre, puntos: [] });
        porNombre.get(k).puntos.push({ fecha: x.fecha, kg: num(mejor.kg), reps: num(mejor.reps) });
      }
    }
    return [...porNombre.values()].sort((a, b) => b.puntos.length - a.puntos.length);
  }

  // ----- Descanso entre series -----
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function descanso(ui) {
    const activo = ui.descansoFin > Date.now();
    const quedan = activo ? Math.ceil((ui.descansoFin - Date.now()) / 1000) : ui.descansoSeg;
    return `
      <section class="descanso ${activo ? 'activo' : ''}" id="descanso" aria-label="Descanso entre series">
        <div class="descanso-reloj">
          <span class="descanso-tiempo" id="descanso-tiempo" role="timer">${mmss(quedan)}</span>
          <span class="descanso-texto" id="descanso-texto">${activo ? 'Descansando' : 'Marca una serie y empieza el descanso'}</span>
        </div>
        <div class="descanso-botones">
          <button class="boton-texto" id="btn-descanso-menos" data-accion="ent-descanso" data-delta="-15" aria-label="Quitar 15 segundos de descanso">−15 s</button>
          <button class="boton-texto" id="btn-descanso-mas" data-accion="ent-descanso" data-delta="15" aria-label="Añadir 15 segundos de descanso">+15 s</button>
          <button class="boton-texto" id="btn-descanso-saltar" data-accion="ent-descanso" data-delta="0">Saltar</button>
        </div>
        ${esIOS() ? `
        <div class="descanso-atajo">
          <button class="boton-texto" id="btn-atajo" data-accion="ent-atajo">Temporizador de iOS · ${mmss(ui.descansoSeg)}</button>
          <button class="boton-texto" id="btn-atajo-auto" data-accion="ent-atajo-auto" role="switch" aria-checked="${atajoAutomatico()}">Al marcar una serie: ${atajoAutomatico() ? 'lo abre solo' : 'no lo abre'}</button>
        </div>` : ''}
      </section>`;
  }

  // ----- Atajo de iOS: el temporizador del propio iPhone avisa aunque suene Spotify -----
  // Una web que reproduce audio pausa la música. El temporizador del reloj de iOS, en cambio, suena por encima de
  // Spotify (baja un poco la música) y vibra con el móvil bloqueado. Se lanza con un atajo de la app Atajos
  // llamado «Descanso» que recibe los segundos (guía en GUIA-IPHONE.md). Con esta opción la app no toca el audio.
  const CLAVE_ATAJO = 'mvo:atajo-descanso:v1';
  const NOMBRE_ATAJO = 'Descanso';
  const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const atajoAutomatico = () => { try { return localStorage.getItem(CLAVE_ATAJO) === '1'; } catch { return false; } };
  const modoAtajo = () => esIOS() && atajoAutomatico();
  function ejecutarAtajo(segundos) {
    try {
      const enlace = document.createElement('a');
      enlace.href = `shortcuts://run-shortcut?name=${encodeURIComponent(NOMBRE_ATAJO)}&input=text&text=${segundos}`;
      document.body.appendChild(enlace); enlace.click(); enlace.remove();
    } catch { /* sin atajos */ }
  }

  // ----- Aviso del dispositivo cuando acaba el descanso -----
  // iOS congela una web en cuanto sale de pantalla, y con ella se paran el contador y el aviso. Un navegador solo
  // sigue vivo en segundo plano si está reproduciendo audio, igual que un reproductor de música. Por eso, durante
  // el descanso suena un audio inaudible en bucle: mantiene viva la app, enseña el contador en la pantalla de
  // bloqueo (controles multimedia) y, al llegar a 0, se sustituye por el pitido. Además se mantiene la pantalla
  // encendida si la app está a la vista, vibra (Android) y, con la app en segundo plano, sale UNA notificación.
  const VIBRACION = [400, 150, 400, 150, 800];
  let pantalla = null;        // bloqueo de pantalla encendida
  let temporizadorFin = null; // salta a la hora exacta
  let contador = null;        // refresca el contador de la pantalla de bloqueo
  let sonido = null;          // el único elemento de audio (silencio en bucle y luego pitido)
  let urlSilencio = null;
  let urlPitido = null;
  let uiActual = null;

  const hora = (ms) => new Date(ms).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const avisosActivados = () => 'Notification' in window && Notification.permission === 'granted';
  const registroSW = async () => { try { return navigator.serviceWorker ? await navigator.serviceWorker.getRegistration() : null; } catch { return null; } };

  async function notificar(titulo, cuerpo, extra = {}) {
    if (!avisosActivados()) return;
    const opciones = { body: cuerpo, tag: 'mvo-descanso', icon: 'iconos/icono-192.png', badge: 'iconos/icono-192.png', ...extra };
    try { const r = await registroSW(); if (r) return await r.showNotification(titulo, opciones); } catch { /* se prueba el aviso normal */ }
    try { new Notification(titulo, opciones); } catch { /* sin avisos */ }
  }
  async function quitarNotificacion() {
    try { const r = await registroSW(); if (r) for (const n of await r.getNotifications({ tag: 'mvo-descanso' })) n.close(); } catch { /* nada que quitar */ }
  }

  // Un archivo WAV (audio sin comprimir) generado aquí mismo: no hay que descargar nada.
  function crearWav(muestras, frecuencia) {
    const datos = new DataView(new ArrayBuffer(44 + muestras.length * 2));
    const texto = (pos, t) => { for (let i = 0; i < t.length; i++) datos.setUint8(pos + i, t.charCodeAt(i)); };
    texto(0, 'RIFF'); datos.setUint32(4, 36 + muestras.length * 2, true); texto(8, 'WAVEfmt ');
    datos.setUint32(16, 16, true); datos.setUint16(20, 1, true); datos.setUint16(22, 1, true);
    datos.setUint32(24, frecuencia, true); datos.setUint32(28, frecuencia * 2, true); datos.setUint16(32, 2, true); datos.setUint16(34, 16, true);
    texto(36, 'data'); datos.setUint32(40, muestras.length * 2, true);
    muestras.forEach((m, i) => datos.setInt16(44 + i * 2, Math.max(-1, Math.min(1, m)) * 32767, true));
    return new Blob([datos], { type: 'audio/wav' });
  }
  function wavSilencio() {   // un segundo casi inaudible (±1 de 32767): no es silencio absoluto para que el móvil lo trate como audio
    const f = 8000; const m = new Float32Array(f);
    for (let i = 0; i < f; i++) m[i] = i % 2 ? 1 / 32767 : -1 / 32767;
    return crearWav(m, f);
  }
  function wavPitido() {     // tres notas seguidas
    const f = 22050; const m = new Float32Array(f);
    [[0, 880], [0.28, 880], [0.56, 1175]].forEach(([t, hz]) => {
      for (let i = 0; i < f * 0.24; i++) {
        const x = i / f; const env = Math.min(1, x / 0.015) * Math.exp(-x * 7);
        const k = Math.round(t * f) + i; if (k < m.length) m[k] += 0.85 * env * Math.sin(2 * Math.PI * hz * x);
      }
    });
    return crearWav(m, f);
  }

  // Se llama con un toque del usuario (marcar la serie): sin él iOS no deja reproducir audio.
  function prepararAudio() {
    if (modoAtajo()) return;   // el aviso lo da el temporizador de iOS
    try {
      if (!sonido) {
        urlSilencio = URL.createObjectURL(wavSilencio()); urlPitido = URL.createObjectURL(wavPitido());
        sonido = new Audio(); sonido.setAttribute('playsinline', '');
      }
      sonido.loop = true; sonido.src = urlSilencio; sonido.volume = 1;
      sonido.play().catch(() => { /* sin audio: seguirán la notificación y la vibración */ });
    } catch { sonido = null; }
  }
  function pitido() {
    if (!sonido || modoAtajo()) return;
    try { sonido.loop = false; sonido.src = urlPitido; sonido.currentTime = 0; sonido.play().catch(() => { /* sin audio */ }); } catch { /* sin audio */ }
  }
  function pararSonido() {
    try { sonido?.pause(); } catch { /* ya parado */ }
    try { if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } } catch { /* sin controles multimedia */ }
  }
  // Contador en la pantalla de bloqueo y en el centro de control.
  function ponerContador(ui) {
    clearInterval(contador);
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const pintarContador = () => {
      const quedan = Math.ceil((ui.descansoFin - Date.now()) / 1000);
      if (quedan <= 0) { clearInterval(contador); contador = null; return; }
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: `Descanso · ${mmss(quedan)}`, artist: `Termina a las ${hora(ui.descansoFin)}`, album: 'Mi Vida Organizada' });
        navigator.mediaSession.playbackState = 'playing';
      } catch { /* sin controles multimedia */ }
    };
    pintarContador();
    contador = setInterval(pintarContador, 1000);
  }

  async function mantenerPantalla() {
    try {
      if (pantalla || !navigator.wakeLock) return;
      pantalla = await navigator.wakeLock.request('screen');
      pantalla.addEventListener('release', () => { pantalla = null; });
    } catch { pantalla = null; }
  }
  function soltarPantalla() { try { pantalla?.release(); } catch { /* ya soltada */ } pantalla = null; }

  // Quita todo lo que dejó un descanso: temporizador, audio, pantalla encendida y notificación.
  function cancelarAviso() {
    clearTimeout(temporizadorFin); temporizadorFin = null;
    clearInterval(contador); contador = null;
    pararSonido();
    soltarPantalla();
    quitarNotificacion();
  }

  // Arranca (o reprograma) el aviso para el descanso que acaba en ui.descansoFin.
  function programarAviso(ui) {
    uiActual = ui;
    clearTimeout(temporizadorFin);
    const fin = ui.descansoFin;
    temporizadorFin = setTimeout(() => { if (ui.descansoFin === fin) terminar(ui); }, Math.max(0, fin - Date.now()) + 30);
    mantenerPantalla();
    ponerContador(ui);
  }

  // Acaba el descanso: pitido, vibración y, con la app en segundo plano, una notificación.
  function terminar(ui) {
    clearTimeout(temporizadorFin); temporizadorFin = null;
    clearInterval(contador); contador = null;
    ui.descansoFin = 0;
    const caja = document.getElementById('descanso');
    if (caja) {
      caja.classList.remove('activo');
      document.getElementById('descanso-tiempo').textContent = mmss(ui.descansoSeg);
      document.getElementById('descanso-texto').textContent = 'Listo para la siguiente serie';
    }
    try { navigator.vibrate?.(VIBRACION); } catch { /* sin vibración */ }
    pitido();
    soltarPantalla();
    try {
      if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({ title: 'Descanso terminado', artist: 'Siguiente serie', album: 'Mi Vida Organizada' });
      }
    } catch { /* sin controles multimedia */ }
    if (document.hidden) notificar('Descanso terminado', 'Toca para volver a la siguiente serie.', { vibrate: VIBRACION, renotify: true, requireInteraction: true, silent: false });
    else quitarNotificacion();
    // El audio y la ficha de la pantalla de bloqueo se retiran cuando acaba el pitido.
    if (sonido) sonido.onended = () => { pararSonido(); sonido.onended = null; };
  }

  document.addEventListener('visibilitychange', () => {
    const ui = uiActual;
    if (!ui || !(ui.descansoFin > Date.now())) return;
    if (!document.hidden) mantenerPantalla();
  });

  // Latido del temporizador: solo cambia el texto, no repinta la pantalla.
  function latido(ui) {
    const caja = document.getElementById('descanso');
    if (!caja) { clearInterval(reloj); reloj = null; return; }
    const quedan = Math.ceil((ui.descansoFin - Date.now()) / 1000);
    const tiempo = document.getElementById('descanso-tiempo');
    if (quedan > 0) { tiempo.textContent = mmss(quedan); return; }
    clearInterval(reloj); reloj = null;
    if (ui.descansoFin) terminar(ui);   // si ya saltó el aviso a su hora, no se repite
  }

  // Lo llama app.js después de pintar la pantalla: arranca el temporizador si hay un descanso en marcha.
  function alMostrar(ctx) {
    Ejercicios.cargarFotos().then((hay) => { if (hay) ctx.repintar(); });   // fotos propias de los ejercicios, si las hay
    clearInterval(reloj); reloj = null;
    if (!document.getElementById('descanso')) return;
    if (ctx.ui.descansoFin > Date.now()) reloj = setInterval(() => latido(ctx.ui), 250);
  }

  // ----- Pantalla de la sesión -----
  const cifrasSesion = (x) => {
    const r = resumenSesion(x);
    return `
      <span><b>${r.ejercicios}</b> ${r.ejercicios === 1 ? 'ejercicio' : 'ejercicios'}</span>
      <span><b>${r.series}</b> ${r.series === 1 ? 'serie hecha' : 'series hechas'}</span>
      <span><b>${fmt(r.volumen)}</b> kg de volumen</span>`;
  };

  function actualizarResumen(ctx) {
    const x = actual(ctx);
    const caja = document.getElementById('sesion-resumen');
    if (x && caja) caja.innerHTML = cifrasSesion(x);
  }

  function tarjetaEjercicio(ej, x, ctx, pos, total) {
    const previo = historial(ctx.estado, ej.nombre, x.id)[0];
    const cat = Ejercicios.porNombre(ej.nombre);
    const miniatura = cat ? `<button type="button" class="ej-mini ej-mini-boton" id="ver-${ej.id}" data-accion="ej-ver" data-id="${cat.id}" data-ver="1" aria-label="Cómo se hace: ${e(ej.nombre)}">${Modulos.ejercicios.imagen(cat, 0)}</button>` : '';
    const filas = ej.series.map((s, i) => `
      <li class="serie ${s.hecha ? 'hecha' : ''}">
        <span class="serie-n" aria-hidden="true">${i + 1}</span>
        <label><span class="oculto-visual">Peso en kg, serie ${i + 1}</span>
          <input id="s-${ej.id}-${i}-kg" type="number" inputmode="decimal" min="0" step="0.5" placeholder="kg" value="${e(s.kg)}" data-accion="ent-valor" data-ej="${ej.id}" data-i="${i}" data-campo="kg"></label>
        <span class="serie-x" aria-hidden="true">×</span>
        <label><span class="oculto-visual">Repeticiones, serie ${i + 1}</span>
          <input id="s-${ej.id}-${i}-reps" type="number" inputmode="numeric" min="0" step="1" placeholder="reps" value="${e(s.reps)}" data-accion="ent-valor" data-ej="${ej.id}" data-i="${i}" data-campo="reps"></label>
        <label class="toque"><input type="checkbox" class="casilla" id="s-${ej.id}-${i}-ok" data-accion="ent-hecha" data-ej="${ej.id}" data-i="${i}" ${s.hecha ? 'checked' : ''} aria-label="Serie ${i + 1} hecha"></label>
        <button class="boton-mini borrar" id="s-${ej.id}-${i}-del" data-accion="ent-serie-menos" data-ej="${ej.id}" data-i="${i}" aria-label="Quitar la serie ${i + 1}">${icono('borrar')}</button>
      </li>`).join('');
    return `
      <section class="tarjeta ejercicio" aria-labelledby="h-ej-${ej.id}">
        <div class="tarjeta-cabecera">
          <div class="ej-cab">${miniatura}<h2 class="ejercicio-nombre" id="h-ej-${ej.id}">${e(ej.nombre)}</h2></div>
          <div class="ej-orden">
            <button class="boton-mini" id="sube-ej-${ej.id}" data-accion="ent-mover" data-ej="${ej.id}" data-dir="-1" ${pos === 0 ? 'disabled' : ''} aria-label="Subir el ejercicio ${e(ej.nombre)}">${icono('subir')}</button>
            <button class="boton-mini" id="baja-ej-${ej.id}" data-accion="ent-mover" data-ej="${ej.id}" data-dir="1" ${pos === total - 1 ? 'disabled' : ''} aria-label="Bajar el ejercicio ${e(ej.nombre)}">${icono('bajar')}</button>
          <button class="boton-mini borrar" id="del-ej-${ej.id}" data-accion="ent-quitar-ejercicio" data-ej="${ej.id}" aria-label="Quitar el ejercicio ${e(ej.nombre)}">${icono('borrar')}</button>
          </div>
        </div>
        <p class="ayuda ej-previo">${previo ? `La última vez (${Util.fechaCorta(previo.fecha)}): ${textoSeries(previo.ej)}` : 'Primera vez con este ejercicio.'}</p>
        <ol class="series">
          <li class="serie serie-cabecera" aria-hidden="true"><span></span><span>kg</span><span></span><span>reps</span><span></span><span></span></li>
          ${filas}
        </ol>
        <div class="fila-botones"><button class="boton-texto" id="mas-${ej.id}" data-accion="ent-serie-mas" data-ej="${ej.id}">${icono('mas')}Añadir serie</button></div>
      </section>`;
  }

  function pintar(ctx) {
    const { estado, ui } = ctx;
    const volver = '<p><a class="enlace-volver" id="volver-gimnasio" href="#/gimnasio">← Volver a Gimnasio</a></p>';
    const x = actual(ctx);
    if (!x) {
      return `
        ${UI.cabecera({ titulo: 'Sesión de fuerza', subtitulo: 'Ejercicios y series', extra: volver })}
        <section class="tarjeta">${UI.vacio('No hay ninguna sesión en curso. Empieza una y apunta aquí tus series: el descanso se cronometra solo.')}<button class="boton boton-primario" id="btn-empezar-aqui" data-accion="ent-empezar">Empezar sesión</button></section>`;
    }
    const ejs = x.ejercicios || [];
    const anterior = [...estado.entrenos].reverse().find((q) => q.id !== x.id && q.ejercicios && q.ejercicios.length);
    const rutinas = estado.rutinas || [];

    const vacia = !ejs.length ? `
      <section class="tarjeta ancho">
        ${UI.vacio('Aún no hay ejercicios. Añade el primero con «Ejercicio», copia la última sesión o empieza con una rutina.')}
        <div class="fila-botones">
          ${anterior ? `<button class="boton" id="btn-copiar-ultima" data-accion="ent-copiar-ultima">Copiar la última sesión</button>` : ''}
          ${rutinas.map((r) => `<button class="boton" id="btn-aplicar-${r.id}" data-accion="ent-aplicar-rutina" data-id="${r.id}">Rutina: ${e(r.nombre)}</button>`).join('')}
        </div>
      </section>` : '';

    return `
      ${UI.cabecera({
        titulo: `Sesión de ${(Datos.TIPOS_ENTRENO[x.tipo] || x.tipo).toLowerCase()}`,
        subtitulo: `${Util.fechaLarga(x.fecha)}${x.nota ? ` · ${e(x.nota)}` : ''}`,
        extra: volver,
        accion: `<button class="boton boton-primario boton-anadir" id="btn-anadir" data-accion="ent-elegir" aria-label="Añadir ejercicio">${icono('mas')}<span>Ejercicio</span></button>`,
      })}
      ${descanso(ui)}
      <p class="hoy-cifras sesion-cifras" id="sesion-resumen" aria-label="Resumen de la sesión">${cifrasSesion(x)}</p>
      <div class="rejilla sesion">
        ${ejs.map((ej, i) => tarjetaEjercicio(ej, x, ctx, i, ejs.length)).join('')}
        ${vacia}
        <div class="ancho fila-botones">
          ${ejs.length ? `<button class="boton" id="btn-anadir-ejercicio" data-accion="ent-elegir">${icono('mas')}Añadir ejercicio</button>` : ''}
          ${ejs.length ? `<button class="boton" id="btn-guardar-rutina" data-accion="anadir" data-tipo="rutina">Guardar como rutina</button>` : ''}
          <button class="boton" id="ed-entreno-${x.id}" data-accion="editar" data-form="entreno" data-id="${x.id}">Editar datos</button>
          <button class="boton boton-primario" id="btn-terminar-sesion" data-accion="ent-terminar">Terminar sesión</button>
        </div>
      </div>`;
  }

  // ----- Acciones: las pantallas las piden con data-accion="ent-…" y app.js se las pasa a esta función -----
  const serieNueva = (s) => ({ kg: s ? s.kg : '', reps: s ? s.reps : 10, hecha: false });
  const copiarEjercicios = (lista) => lista.map((ej) => ({ id: Util.nuevoId(), nombre: ej.nombre, series: ej.series.map((s) => serieNueva(s)) }));

  function empezar(ctx, ejercicios) {
    const nuevo = { id: Util.nuevoId(), fecha: ctx.hoy, tipo: 'fuerza', minutos: 45, nota: '', ejercicios, abierta: true, inicio: Date.now() };
    ctx.estado.entrenos.push(nuevo);
    ctx.ui.entrenoId = nuevo.id;
    ctx.ui.descansoFin = 0;
    cancelarAviso();
    return nuevo;
  }

  const asegurarSesion = (ctx) => actual(ctx) || empezar(ctx, []);

  function anadirNombre(ctx, x, nombre) {
    if (!x.ejercicios) x.ejercicios = [];
    if (x.ejercicios.some((ej) => mismo(ej.nombre, nombre))) return { ok: false, texto: `«${nombre}» ya está en esta sesión.` };
    const previo = historial(ctx.estado, nombre, x.id)[0];
    const series = previo
      ? previo.ej.series.map((s) => ({ kg: s.kg, reps: s.reps, hecha: false }))
      : [0, 1, 2].map(() => ({ kg: '', reps: 10, hecha: false }));
    // Se conserva el nombre con el que se escribió antes, para no tener «press banca» y «Press banca».
    const conocido = nombresConocidos(ctx.estado).find((n) => mismo(n, nombre)) || nombre;
    x.ejercicios.push({ id: Util.nuevoId(), nombre: conocido, series });
    return { ok: true, texto: previo ? `«${conocido}» añadido con las series de la última vez.` : `«${conocido}» añadido.` };
  }

  function accion(nombre, d, el, ctx, app) {
    const { estado, ui } = ctx;
    const x = actual(ctx);
    const ej = x && d.ej ? (x.ejercicios || []).find((q) => q.id === d.ej) : null;
    const serie = ej ? ej.series[Number(d.i)] : null;

    switch (nombre) {
      case 'ent-empezar':
        empezar(ctx, []);
        app.guardar();
        location.hash = '#/entreno';
        break;
      case 'ent-empezar-rutina': {
        const r = (estado.rutinas || []).find((q) => q.id === d.id);
        if (!r) break;
        const nuevo = empezar(ctx, copiarEjercicios(r.ejercicios));
        nuevo.nota = r.nombre;
        app.guardar();
        location.hash = '#/entreno';
        break;
      }
      case 'ent-abrir': {
        const sesion = estado.entrenos.find((q) => q.id === d.id);
        if (!sesion) break;
        if (!sesion.ejercicios) sesion.ejercicios = [];
        ui.entrenoId = sesion.id;
        ui.descansoFin = 0;
        cancelarAviso();
        location.hash = '#/entreno';
        break;
      }
      case 'ent-aplicar-rutina': {
        const r = (estado.rutinas || []).find((q) => q.id === d.id);
        if (!x || !r) break;
        x.ejercicios = copiarEjercicios(r.ejercicios);
        if (!x.nota) x.nota = r.nombre;
        app.guardar(); app.pintar({ foco: 'btn-anadir' });
        break;
      }
      case 'ent-copiar-ultima': {
        const anterior = [...estado.entrenos].reverse().find((q) => q.id !== x?.id && q.ejercicios && q.ejercicios.length);
        if (!x || !anterior) break;
        x.ejercicios = copiarEjercicios(anterior.ejercicios);
        app.guardar(); app.pintar({ foco: 'btn-anadir' });
        app.tostada('Copiada la última sesión. Ajusta los pesos y marca cada serie al hacerla.');
        break;
      }
      case 'ent-serie-mas':
        if (!ej) break;
        ej.series.push(serieNueva(ej.series[ej.series.length - 1]));
        app.guardar(); app.pintar({ foco: `mas-${ej.id}` });
        break;
      case 'ent-serie-menos':
        if (!ej || !serie) break;
        ej.series.splice(Number(d.i), 1);
        app.guardar(); app.pintar({ foco: `mas-${ej.id}` });
        break;
      case 'ent-mover': {   // sube o baja un ejercicio para cambiar el orden de la sesión
        if (!x || !ej) break;
        const de = x.ejercicios.indexOf(ej);
        const a = de + Number(d.dir);
        if (a < 0 || a >= x.ejercicios.length) break;
        x.ejercicios.splice(de, 1);
        x.ejercicios.splice(a, 0, ej);
        app.guardar();
        const arriba = Number(d.dir) < 0;
        const sigue = (arriba ? a > 0 : a < x.ejercicios.length - 1);
        app.pintar({ foco: `${(arriba === sigue) ? 'sube' : 'baja'}-ej-${ej.id}` });
        break;
      }
      case 'ent-quitar-ejercicio':
        if (!x || !ej) break;
        app.borrarDe(() => x.ejercicios, ej.id, `«${ej.nombre}» quitado de la sesión.`, 'btn-anadir');
        break;
      case 'ent-valor': {   // cambia el peso o las repeticiones de una serie
        if (!serie) break;
        const v = el.value === '' ? '' : Math.max(0, Number(el.value) || 0);
        serie[d.campo] = v;
        app.guardar();
        actualizarResumen(ctx);
        break;
      }
      case 'ent-hecha':   // marca una serie y arranca el descanso
        if (!serie) break;
        serie.hecha = el.checked;
        app.guardar();
        el.closest('.serie')?.classList.toggle('hecha', el.checked);
        actualizarResumen(ctx);
        if (el.checked) {
          ui.descansoFin = Date.now() + ui.descansoSeg * 1000;
          prepararAudio();
          programarAviso(ui);
          if (modoAtajo()) ejecutarAtajo(ui.descansoSeg);
          document.getElementById('descanso')?.classList.add('activo');
          const texto = document.getElementById('descanso-texto');
          if (texto) texto.textContent = 'Descansando';
          alMostrar(ctx);
          latido(ui);
        }
        break;
      case 'ent-atajo':   // lanza el temporizador de iOS con los segundos de descanso
        ejecutarAtajo(ui.descansoSeg);
        break;
      case 'ent-atajo-auto':
        try { localStorage.setItem(CLAVE_ATAJO, atajoAutomatico() ? '0' : '1'); } catch { /* sin almacenamiento */ }
        app.pintar({ foco: 'btn-atajo-auto' });
        break;
      case 'ent-descanso': {
        const delta = Number(d.delta);
        if (!delta) { ui.descansoFin = 0; cancelarAviso(); }
        else {
          ui.descansoSeg = Util.limitar(ui.descansoSeg + delta, 15, 600);
          if (ui.descansoFin > Date.now()) { ui.descansoFin += delta * 1000; programarAviso(ui); }
        }
        app.pintar({ foco: el.id });
        break;
      }
      case 'ent-terminar': {
        if (!x) break;
        const r = resumenSesion(x);
        ui.descansoFin = 0;
        cancelarAviso();
        ui.entrenoId = null;
        if (!(x.ejercicios || []).length && x.abierta) {
          // Una sesión que no llegó a tener ejercicios no cuenta como entreno.
          estado.entrenos.splice(estado.entrenos.indexOf(x), 1);
          app.guardar();
          app.tostada('Sesión vacía descartada.');
        } else {
          if (x.inicio) x.minutos = Util.limitar(Math.round((Date.now() - x.inicio) / 60000), 1, 600);
          x.abierta = false;
          app.guardar();
          app.tostada(`Sesión guardada: ${Util.plural(r.series, 'serie hecha', 'series hechas')} y ${fmt(r.volumen)} kg de volumen.`);
        }
        location.hash = '#/gimnasio';
        break;
      }
      case 'ent-elegir':   // a la biblioteca de ejercicios, en modo «elegir para la sesión»
        ui.ejModo = 'sesion';
        location.hash = '#/ejercicios';
        break;
      case 'ent-anadir-catalogo': {
        const cat = Ejercicios.porId(d.id);
        if (!cat) break;
        const sesion = asegurarSesion(ctx);
        const r = anadirNombre(ctx, sesion, cat.nombre);
        if (!r.ok) { app.tostada(r.texto); break; }
        app.cerrarDialogo();
        ui.ejModo = null;
        app.guardar();
        app.tostada(r.texto);
        location.hash = '#/entreno';
        break;
      }
      case 'ent-elegir-ejercicio':
        ui.progresoEj = d.nombre;
        app.pintar({ foco: el.id });
        break;
    }
  }

  return { pintar, alMostrar, accion, actual, resumenSesion, historial, nombresConocidos, progreso, fmt, mismo, copiarEjercicios, anadirNombre, asegurarSesion };
})();

// ----- Formularios de Entreno -----
Formularios.ejercicio = {
  nombre: 'ejercicio',
  titulo: 'Ejercicio propio',
  campos(d, ctx) {
    const conocidos = Modulos.entreno.nombresConocidos(ctx.estado);
    return `
      ${UI.campo('c-titulo', 'Ejercicio', `<input id="c-titulo" name="titulo" required maxlength="60" autocomplete="off" list="lista-ejercicios" placeholder="Por ejemplo: press banca">`)}
      <datalist id="lista-ejercicios">${conocidos.map((n) => `<option value="${UI.e(n)}"></option>`).join('')}</datalist>
      <p class="ayuda">Si ya lo hiciste otro día, se copian sus series de la última vez y solo ajustas lo que cambie.</p>`;
  },
  guardar(d, existente, ctx) {
    const x = Modulos.entreno.asegurarSesion(ctx);
    const r = Modulos.entreno.anadirNombre(ctx, x, d.titulo.trim());
    if (!r.ok) { ctx.avisar(r.texto); return false; }
    if (location.hash === '#/ejercicios') setTimeout(() => { location.hash = '#/entreno'; }, 0);   // desde la biblioteca, a la sesión
    return r.texto;
  },
};

Formularios.rutina = {
  nombre: 'rutina',
  titulo: 'Guardar como rutina',
  campos(d, ctx) {
    const x = Modulos.entreno.actual(ctx);
    return `
      ${UI.texto('titulo', 'Nombre de la rutina', d.nombre || (x && x.nota) || '', { marcador: 'Por ejemplo: empuje', max: 40 })}
      <p class="ayuda">Guarda los ejercicios y las series de esta sesión para empezar otra igual con un toque.</p>`;
  },
  guardar(d, existente, ctx) {
    const x = Modulos.entreno.actual(ctx);
    if (!x || !(x.ejercicios || []).length) { ctx.avisar('Añade algún ejercicio antes de guardar la rutina.'); return false; }
    if (!Array.isArray(ctx.estado.rutinas)) ctx.estado.rutinas = [];
    ctx.estado.rutinas.push({
      id: Util.nuevoId(), nombre: d.titulo.trim(),
      ejercicios: x.ejercicios.map((ej) => ({ nombre: ej.nombre, series: ej.series.map((s) => ({ kg: s.kg, reps: s.reps })) })),
    });
    return `Rutina «${d.titulo.trim()}» guardada.`;
  },
};
