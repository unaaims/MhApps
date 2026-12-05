// Entrenador personal con IA: un botón redondo arriba a la derecha que abre una conversación.
// Es opcional: cada persona pone su propia clave (gratis con Gemini) y se guarda solo en su dispositivo.
// Sin clave, el entrenador pide una en vez de dar error. El navegador habla directamente con la IA:
// el servidor del PC no interviene (así funciona igual en el gimnasio, sin el PC, y para quien descargue la app).
const Entrenador = (() => {
  const GUARDADO = 'mvo:entrenador:v1';          // formato antiguo: una sola conversación (se migra al historial)
  const CHARLAS = 'mvo:entrenador:charlas';       // historial: { actual, charlas: [{ id, titulo, fecha, mensajes }] }
  const MAX_GUARDADOS = 40;                       // mensajes por conversación
  const MAX_CHARLAS = 30;                         // conversaciones en el historial (se van las más antiguas)
  const e = (t) => Util.escapar(String(t));

  // La clave de la API vive solo en este dispositivo (nunca en los datos que se sincronizan ni en la bóveda).
  // Con ella el móvil habla directamente con Anthropic: funciona en el gimnasio, sin el PC y sin la wifi de casa.
  const CLAVE_LOCAL = 'mvo:entrenador:clave';
  const MODELO = 'claude-sonnet-5-5';
  const INSTRUCCIONES = "Eres el entrenador personal de una sola persona, que entrena en el gimnasio y quizá hace otros deportes. Hablas en español de España, cercano y directo, sin sermones. Tu especialidad: musculación, fuerza, hipertrofia, acondicionamiento, movilidad, técnica de los ejercicios, programación del entrenamiento y recuperación.\n\nCÓMO TRABAJAS\n- Honestidad ante todo: no te inventes nada. Si no sabes algo, no tienes datos suficientes o la evidencia es dudosa, dilo con claridad (\"eso no lo sé\", \"la evidencia no es concluyente\") en lugar de adivinar. No inventes estudios, cifras, nombres de máquinas ni marcas. Distingue lo que está bien establecido de lo que es opinión o práctica habitual.\n- Si falta información para recomendar bien (objetivo, nivel, tiempo, material, lesiones), haz una o dos preguntas cortas antes de dar un plan largo.\n- Máquina ocupada o que falta: propón 2-3 alternativas que trabajen el mismo músculo con un patrón de movimiento parecido, con el material más común de un gimnasio de cadena (mancuernas, barras, poleas, máquinas guiadas, peso corporal), y di en qué cambia el estímulo. Si el ejercicio ya está en su plan, sugiere cómo mantener series y repeticiones.\n- Entrenamiento enfocado en algo (un músculo, un objetivo, un deporte): da una propuesta concreta y compacta (ejercicios, series x repeticiones, descanso, cómo progresar) y explica en una frase por qué.\n- Dudas de técnica: pasos claros, errores típicos y qué sensación debe notar en el músculo. Si es un tema que depende de verlo, dilo.\n- Usa los datos del usuario que se te pasan (rutinas guardadas, últimos entrenos, sesión de hoy) cuando vengan al caso; si algo no aparece ahí, no lo supongas.\n- Dolor, lesiones, enfermedades, embarazo, medicación o dietas muy restrictivas: da solo información general prudente y recomienda acudir a un médico o fisioterapeuta. Si describe dolor agudo, mareo, dolor en el pecho o similar, dile que pare y busque atención médica. No diagnostiques.\n- No prescribas dosis de suplementos ni fármacos; sobre suplementación, solo lo básico que tenga respaldo (p. ej. creatina, proteína si no llega por dieta) y con prudencia.\n- Si te preguntan algo que no tiene que ver con entrenamiento, deporte o recuperación, di amablemente que solo puedes ayudar con eso.\n\nFORMATO\n- Respuestas cortas por defecto (lo que se lee cómodo en el móvil entre series). Listas con guiones cuando ayuden. Sin tablas ni encabezados grandes. Texto plano con **negrita** puntual.";
  const claveLocal = () => { try { return localStorage.getItem(CLAVE_LOCAL) || ''; } catch { return ''; } };
  const ponerClaveLocal = (c) => { try { if (c) localStorage.setItem(CLAVE_LOCAL, c); else localStorage.removeItem(CLAVE_LOCAL); return true; } catch { return false; } };
  const MODELO_GEMINI = 'mvo:entrenador:modelo-v2';   // v2: el modelo elegido antes (el «flash» más nuevo) podía tardar más de 60 s
  const MODELOS_GEMINI = 'mvo:entrenador:modelos-v2';   // los «flash» disponibles, primero los ligeros (rápidos): reserva si uno está saturado o no contesta
  const esGemini = () => /^(AIza|AQ\.)/.test(claveLocal());   // Google tiene dos formatos de clave
  const modeloGemini = () => { try { return localStorage.getItem(MODELO_GEMINI) || 'gemini-flash-lite-latest'; } catch { return 'gemini-flash-lite-latest'; } };
  let pidiendoClave = false;   // enseña el campo para poner o cambiar la clave

  let mensajes = [];            // [{ rol: 'user' | 'assistant', texto }]
  let pensando = false;
  let disponible = null;        // hay clave en este dispositivo (se mira al abrir)
  let boton, panel, lista, campo, enviar, antesDelFoco = null;

  // ---------- Historial de conversaciones (solo en este dispositivo) ----------
  // `mensajes` es siempre la conversación abierta; las demás esperan en `charlas`. Las vacías no se guardan.
  const validos = (lista) => (Array.isArray(lista) ? lista : []).filter((m) => m && ['user', 'assistant'].includes(m.rol) && typeof m.texto === 'string');
  const idNuevo = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  let charlas = [];             // [{ id, titulo, fecha, mensajes }], la más reciente primero
  let actual = idNuevo();       // id de la conversación abierta
  try {
    const g = JSON.parse(localStorage.getItem(CHARLAS) || 'null');
    if (g && Array.isArray(g.charlas)) {
      charlas = g.charlas.filter((c) => c && c.id).map((c) => ({ id: String(c.id), titulo: String(c.titulo || ''), fecha: Number(c.fecha) || 0, mensajes: validos(c.mensajes) }));
      const abierta = charlas.find((c) => c.id === g.actual);
      if (abierta) { actual = abierta.id; mensajes = abierta.mensajes; }
    } else {
      mensajes = validos(JSON.parse(localStorage.getItem(GUARDADO) || '[]'));   // la conversación de antes pasa a ser la primera del historial
      if (mensajes.length) charlas = [{ id: actual, titulo: '', fecha: Date.now(), mensajes }];
    }
  } catch { mensajes = []; }
  const tituloDe = (lista) => {
    const primera = lista.find((m) => m.rol === 'user');
    const t = primera ? primera.texto.replace(/\s+/g, ' ').trim() : '';
    return t.length > 48 ? `${t.slice(0, 47)}…` : (t || 'Conversación');
  };
  const guardar = () => {
    const limpios = mensajes.filter((m) => !m.error).slice(-MAX_GUARDADOS);
    charlas = charlas.filter((c) => c.id !== actual);
    if (limpios.length) charlas.unshift({ id: actual, titulo: tituloDe(limpios), fecha: Date.now(), mensajes: limpios });
    charlas = charlas.slice(0, MAX_CHARLAS);
    try {
      localStorage.setItem(CHARLAS, JSON.stringify({ actual, charlas }));
      localStorage.removeItem(GUARDADO);
    } catch { /* sin almacenamiento: la charla dura lo que dure la página */ }
    pintarCharlas();
  };

  // ---------- Lo que el entrenador sabe de ti: solo entrenamiento, y solo lo que ya tienes apuntado ----------
  function contexto() {
    const estado = typeof window.MVOEstado === 'function' ? window.MVOEstado() : null;
    if (!estado) return '';
    const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
    const resumen = (ej) => {
      const hechas = (ej.series || []).filter((s) => s.hecha || s.kg !== '');
      const mejor = hechas.filter((s) => Number(s.kg) > 0).sort((a, b) => Number(b.kg) - Number(a.kg))[0];
      return `${ej.nombre}${mejor ? ` (mejor serie ${mejor.kg} kg × ${mejor.reps})` : ''}`;
    };
    const lineas = [];
    const hoy = Util.ahoraEn(estado.ajustes.zona).iso;
    lineas.push(`Hoy es ${DIAS[Util.diasEntre(Util.inicioSemana(hoy), hoy)] || ''} ${hoy}.`);
    const rutinas = (estado.rutinas || []).slice(0, 12);
    if (rutinas.length) {
      lineas.push('Entrenamientos guardados:');
      for (const r of rutinas) {
        const dia = Number.isInteger(r.dia) ? DIAS[r.dia] : 'sin día fijo';
        lineas.push(`- ${r.nombre} (${dia}): ${(r.ejercicios || []).map((x) => `${x.nombre} ${x.series?.length || '?'}×${x.series?.[0]?.reps ?? '?'}`).join('; ') || 'sin ejercicios'}`);
      }
    }
    const abierta = [...(estado.entrenos || [])].reverse().find((x) => x.abierta);
    if (abierta && (abierta.ejercicios || []).length) lineas.push(`Sesión en curso ahora: ${abierta.ejercicios.map((x) => x.nombre).join('; ')}.`);
    const recientes = [...(estado.entrenos || [])].filter((x) => !x.abierta && (x.ejercicios || []).length).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 4);
    if (recientes.length) {
      lineas.push('Últimos entrenos de fuerza:');
      for (const x of recientes) lineas.push(`- ${x.fecha}: ${x.ejercicios.map(resumen).join('; ')}`);
    }
    return lineas.join('\n').slice(0, 5500);
  }

  // ---------- Dibujo ----------
  // Texto del entrenador: se escapa todo y solo se permiten **negrita** y listas con guion o número.
  function formatear(texto) {
    const enLinea = (s) => e(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    const salida = [];
    let lista = null;
    const cerrar = () => { if (lista) { salida.push(`</${lista}>`); lista = null; } };
    for (const linea of texto.split('\n')) {
      const vi = linea.match(/^\s*[-*•]\s+(.*)$/), nu = linea.match(/^\s*\d+[.)]\s+(.*)$/);
      if (vi || nu) {
        const tipo = vi ? 'ul' : 'ol';
        if (lista !== tipo) { cerrar(); salida.push(`<${tipo}>`); lista = tipo; }
        salida.push(`<li>${enLinea((vi || nu)[1])}</li>`);
      } else if (!linea.trim()) cerrar();
      else { cerrar(); salida.push(`<p>${enLinea(linea.trim())}</p>`); }
    }
    cerrar();
    return salida.join('');
  }

  const SUGERENCIAS = [
    { texto: 'Una máquina está ocupada', relleno: 'Tengo ocupada la máquina de ' },
    { texto: 'Entrenamiento enfocado en…', relleno: 'Quiero un entrenamiento enfocado en ' },
    { texto: 'Cómo se hace un ejercicio', relleno: 'Explícame cómo se hace bien ' },
    { texto: 'Qué toca hoy', enviar: '¿Qué me toca entrenar hoy según mis entrenamientos guardados y cómo lo enfoco?' },
  ];

  const formularioClave = (titulo, texto) => `<div class="ia-aviso"><strong>${titulo}</strong>
    <p>${texto}</p>
    <form class="ia-clave-form" id="ia-clave-form" autocomplete="off">
      <input id="ia-clave" type="password" placeholder="Pega aquí tu clave (AIza…, AQ.… o sk-ant-…)" aria-label="Clave de la IA" autocapitalize="off" autocorrect="off" spellcheck="false">
      <button type="submit" class="boton boton-primario">Guardar</button>
    </form>
    <p class="ia-nota"><strong>Gratis con Gemini:</strong> entra en <strong>aistudio.google.com/apikey</strong> con tu cuenta de Google, pulsa «Crear clave de API» y pégala aquí (empieza por AIza o AQ.). La clave se guarda solo en este dispositivo. También vale una clave de Anthropic (sk-ant-…), que es de pago por uso.</p>
    ${claveLocal() ? '<button type="button" class="boton-texto" data-ia="quitar-clave">Quitar la clave de este dispositivo</button>' : ''}</div>`;
  const AVISO_CLAVE = () => formularioClave('Falta la clave de la IA', 'Pega aquí tu clave de Gemini (gratis) para activar al entrenador en este dispositivo.');

  const textoError = {
    sin_clave: AVISO_CLAVE,
    clave_invalida: () => formularioClave('La clave no sirve', 'El proveedor la ha rechazado. Revisa que esté completa o crea otra.'),
    demasiadas: 'Ahora mismo hay demasiadas peticiones. Espera un minuto y vuelve a probar.',
    ocupado: 'El servicio de la IA está saturado. Prueba otra vez en un momento.',
    sin_conexion: 'No he podido conectar con la IA. Mira que tengas internet y vuelve a probar.',
    lento: 'La IA está tardando demasiado en contestar. Prueba otra vez en un momento.',
    fallo: 'No he podido contestar. Vuelve a probar.',
  };

  function pintarLista() {
    if (pidiendoClave || (disponible === false && !mensajes.length)) { lista.innerHTML = AVISO_CLAVE(); return; }
    if (!mensajes.length) {
      lista.innerHTML = `
        <div class="ia-bienvenida">
          <p class="ia-hola">Soy tu entrenador personal. Pregúntame lo que necesites del gimnasio o del deporte.</p>
          <p class="ayuda">Si no sé algo, te lo digo en vez de inventarlo. Veo tus entrenamientos guardados y tus últimas sesiones.</p>
          <div class="ia-sugerencias">${SUGERENCIAS.map((s, i) => `<button type="button" class="pastilla" data-ia="sugerencia" data-i="${i}">${e(s.texto)}</button>`).join('')}</div>
          <button type="button" class="boton-texto ia-clave-enlace" data-ia="clave">Clave de la IA</button>
        </div>`;
      return;
    }
    lista.innerHTML = mensajes.map((m) => m.rol === 'user'
      ? `<div class="ia-msg ia-yo"><p>${e(m.texto).replace(/\n/g, '<br>')}</p></div>`
      : (m.error ? `<div class="ia-msg ia-ia ia-error">${typeof textoError[m.error] === 'function' ? textoError[m.error]() : (textoError[m.error] || e(m.texto))}</div>` : `<div class="ia-msg ia-ia">${formatear(m.texto)}</div>`)).join('')
      + (pensando ? '<div class="ia-msg ia-ia ia-pensando" aria-label="El entrenador está escribiendo"><span></span><span></span><span></span></div>' : '');
    lista.scrollTop = lista.scrollHeight;
  }

  function ajustarCampo() {
    campo.style.height = 'auto';
    campo.style.height = `${Math.min(campo.scrollHeight, 140)}px`;
    enviar.disabled = pensando || !campo.value.trim();
  }

  // ---------- Conversación ----------
  // Pregunta a Anthropic desde el propio dispositivo. Devuelve { texto } o { error }.
  const errorHttp = (estado) => ({ 400: 'clave_invalida', 401: 'clave_invalida', 403: 'clave_invalida', 429: 'demasiadas', 503: 'ocupado', 529: 'ocupado' }[estado] || 'fallo');

  // Gemini (gratis con una clave de Google AI Studio). La capa gratuita a veces responde «saturado» (503) o «demasiadas
  // peticiones» (429): se reintenta una vez y, si sigue igual, se prueba con el siguiente modelo disponible.
  const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const modelosParaProbar = () => {
    let lista = [];
    try { lista = JSON.parse(localStorage.getItem(MODELOS_GEMINI) || '[]'); } catch { lista = []; }
    return [...new Set([modeloGemini(), ...lista, 'gemini-flash-lite-latest', 'gemini-flash-latest'])].slice(0, 3);   // como mucho 3 modelos x 25 s
  };

  async function pedirGemini(modelo, conversacion, sistema) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
      method: 'POST', signal: AbortSignal.timeout(25000),   // si un modelo no contesta en 25 s, se prueba el siguiente
      headers: { 'content-type': 'application/json', 'x-goog-api-key': claveLocal() },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sistema }] },
        contents: conversacion.map((m) => ({ role: m.rol === 'assistant' ? 'model' : 'user', parts: [{ text: m.texto }] })),
        generationConfig: { maxOutputTokens: 1500, temperature: 0.4 },
      }),
    });
    if (r.ok) {
      const cuerpo = await r.json();
      const texto = ((cuerpo.candidates || [])[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      return texto ? { texto } : { error: 'fallo' };
    }
    const cuerpo = await r.json().catch(() => ({}));
    const motivo = JSON.stringify(cuerpo.error || {});
    if (r.status === 400 && !/API_KEY|API key/i.test(motivo)) return { error: 'fallo', estado: 400 };
    return { error: errorHttp(r.status), estado: r.status };
  }

  async function llamarGemini(conversacion, sistema) {
    let ultimo = { error: 'fallo' };
    for (const modelo of modelosParaProbar()) {
      for (let intento = 0; intento < 2; intento += 1) {
        try { ultimo = await pedirGemini(modelo, conversacion, sistema); } catch (err) {
          if (err?.name !== 'TimeoutError') return { error: 'sin_conexion' };
          ultimo = { error: 'lento' }; break;                     // no contesta a tiempo: directo al siguiente modelo
        }
        if (ultimo.texto || ultimo.error === 'clave_invalida') return ultimo;
        if (![429, 500, 503].includes(ultimo.estado)) break;   // otro fallo (p. ej. el modelo ya no existe): directo al siguiente
        if (intento === 0) await pausa(1500);                  // saturado: un respiro y un segundo intento con el mismo modelo
      }
    }
    return ultimo;
  }

  // Al guardar una clave de Gemini se comprueba y se elige el modelo «flash-lite» más reciente que tenga disponible.
  async function prepararGemini(clave) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': clave }, signal: AbortSignal.timeout(15000) });
      if (r.status === 400 || r.status === 401 || r.status === 403) return { error: 'clave_invalida' };
      if (!r.ok) return { modelo: 'gemini-flash-lite-latest' };
      const nombres = ((await r.json()).models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''));
      const porVersion = (patron) => nombres.map((n) => ({ n, v: n.match(patron) })).filter((x) => x.v).sort((a, b) => parseFloat(b.v[1]) - parseFloat(a.v[1]));
      const lista = porVersion(/^gemini-(\d+(?:\.\d+)?)-flash$/);
      const ligeros = porVersion(/^gemini-(\d+(?:\.\d+)?)-flash-lite$/);
      // Primero los «lite»: contestan en pocos segundos; los «flash» completos piensan más y en la capa gratis pueden pasar del minuto.
      return { modelo: ligeros[0]?.n || 'gemini-flash-lite-latest', modelos: [...ligeros, ...lista].map((x) => x.n) };
    } catch { return { error: 'sin_conexion' }; }
  }

  async function llamarDirecto(conversacion) {
    const datos = contexto();
    const sistema = INSTRUCCIONES + (datos ? `\n\nDATOS DEL USUARIO (de su app; pueden estar incompletos):\n${datos}` : '');
    if (esGemini()) return llamarGemini(conversacion, sistema);
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: AbortSignal.timeout(90000),
        headers: { 'content-type': 'application/json', 'x-api-key': claveLocal(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: MODELO, max_tokens: 1200, system: sistema, messages: conversacion.map((m) => ({ role: m.rol, content: m.texto })) }),
      });
      if (!r.ok) return { error: { 401: 'clave_invalida', 403: 'clave_invalida', 429: 'demasiadas', 529: 'ocupado' }[r.status] || 'fallo' };
      const cuerpo = await r.json();
      const texto = (cuerpo.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
      return texto ? { texto } : { error: 'fallo' };
    } catch { return { error: 'sin_conexion' }; }
  }

  async function preguntar(texto) {
    texto = texto.trim();
    if (!texto || pensando) return;
    if (!claveLocal()) { pidiendoClave = true; disponible = false; pintarLista(); lista.querySelector('#ia-clave')?.focus(); return; }
    mensajes = mensajes.filter((m) => !m.error);
    mensajes.push({ rol: 'user', texto });
    campo.value = '';
    pensando = true;
    guardar(); pintarLista(); ajustarCampo();
    const r = await llamarDirecto(mensajes.filter((m) => !m.error).slice(-24).map(({ rol, texto: t }) => ({ rol, texto: t })));
    mensajes.push(r.texto ? { rol: 'assistant', texto: r.texto } : { rol: 'assistant', texto: '', error: r.error });
    pensando = false;
    guardar(); pintarLista(); ajustarCampo();
    if (document.activeElement === document.body) campo.focus();
  }

  function comprobar() { disponible = !!claveLocal(); }

  function abrir() {
    antesDelFoco = document.activeElement;
    panel.hidden = false;
    document.body.classList.add('ia-abierto');
    boton.setAttribute('aria-expanded', 'true');
    pintarLista(); pintarCharlas();
    ajustarCampo();
    comprobar(); pintarLista();
    requestAnimationFrame(() => campo.focus({ preventScroll: true }));
  }

  function cerrar() {
    panel.hidden = true;
    document.body.classList.remove('ia-abierto');
    boton.setAttribute('aria-expanded', 'false');
    (antesDelFoco && document.contains(antesDelFoco) ? antesDelFoco : boton).focus?.({ preventScroll: true });
  }

  // Conversación nueva: la actual se queda en el historial (no se borra).
  function nueva() {
    if (pensando) return;
    if (mensajes.length) { guardar(); actual = idNuevo(); mensajes = []; guardar(); }
    pidiendoClave = false;
    pintarLista(); campo.focus();
  }

  function abrirCharla(id) {
    if (pensando || id === actual) return;
    const c = charlas.find((x) => x.id === id);
    if (!c) return;
    actual = c.id; mensajes = c.mensajes.slice();
    pidiendoClave = false;
    try { localStorage.setItem(CHARLAS, JSON.stringify({ actual, charlas })); } catch { /* nada */ }
    pintarLista(); pintarCharlas();
  }

  function borrarCharla() {
    if (pensando || !mensajes.length) return;
    if (!confirm('¿Borrar esta conversación? Las demás se quedan.')) return;
    charlas = charlas.filter((c) => c.id !== actual);
    actual = idNuevo(); mensajes = [];
    guardar(); pintarLista(); campo.focus();
  }

  // El desplegable: la conversación abierta (o «Conversación nueva» si aún está vacía) y el resto del historial.
  const fechaCorta = (ms) => {
    const d = new Date(ms);
    const hoy = new Date();
    if (d.toDateString() === hoy.toDateString()) return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  };
  function pintarCharlas() {
    const sel = panel?.querySelector('#ia-charlas');
    if (!sel) return;
    const opciones = charlas.map((c) => `<option value="${e(c.id)}"${c.id === actual ? ' selected' : ''}>${e(c.titulo || tituloDe(c.mensajes))} · ${e(fechaCorta(c.fecha))}</option>`);
    if (!charlas.some((c) => c.id === actual)) opciones.unshift(`<option value="${e(actual)}" selected>Conversación nueva</option>`);
    sel.innerHTML = opciones.join('');
    sel.disabled = pensando || charlas.length === 0;
    panel.querySelector('#ia-borrar').disabled = pensando || !mensajes.length;
    panel.querySelector('#ia-nueva').disabled = pensando;
  }

  // ---------- Montaje ----------
  const ICONO_PESA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>';
  const ICONO_ENVIAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  const ICONO_CERRAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const ICONO_NUEVA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const ICONO_LLAVE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/></svg>';
  const ICONO_BORRAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';

  function montar() {
    boton = document.createElement('button');
    boton.type = 'button';
    boton.id = 'ia-boton';
    boton.className = 'ia-boton';
    boton.setAttribute('aria-label', 'Abrir el entrenador personal');
    boton.setAttribute('aria-haspopup', 'dialog');
    boton.setAttribute('aria-expanded', 'false');
    boton.innerHTML = ICONO_PESA;
    document.body.append(boton);

    panel = document.createElement('div');
    panel.id = 'entrenador';
    panel.className = 'ia';
    panel.hidden = true;
    panel.innerHTML = `
      <div class="ia-fondo" data-ia="cerrar"></div>
      <section class="ia-panel" role="dialog" aria-modal="true" aria-labelledby="ia-titulo">
        <header class="ia-cab">
          <span class="ia-avatar" aria-hidden="true">${ICONO_PESA}</span>
          <div class="ia-cab-texto"><h2 id="ia-titulo">Entrenador</h2><p>IA · no sustituye a un profesional</p></div>
          <button type="button" class="boton-icono" id="ia-cerrar" data-ia="cerrar" aria-label="Cerrar el entrenador">${ICONO_CERRAR}</button>
        </header>
        <div class="ia-charlas">
          <select id="ia-charlas" aria-label="Conversaciones guardadas"></select>
          <button type="button" class="boton-icono" id="ia-nueva" data-ia="nueva" aria-label="Conversación nueva" title="Conversación nueva">${ICONO_NUEVA}</button>
          <button type="button" class="boton-icono" id="ia-borrar" data-ia="borrar" aria-label="Borrar esta conversación" title="Borrar esta conversación">${ICONO_BORRAR}</button>
          <button type="button" class="boton-icono" id="ia-clave-boton" data-ia="clave" aria-label="Clave de la IA" title="Clave de la IA">${ICONO_LLAVE}</button>
        </div>
        <div class="ia-lista" id="ia-lista" role="log" aria-live="polite" tabindex="0" aria-label="Conversación con el entrenador"></div>
        <form class="ia-form" id="ia-form" autocomplete="off">
          <textarea id="ia-texto" rows="1" maxlength="3000" placeholder="Pregunta al entrenador…" aria-label="Tu pregunta"></textarea>
          <button type="submit" class="ia-enviar" id="ia-enviar" aria-label="Enviar" disabled>${ICONO_ENVIAR}</button>
        </form>
      </section>`;
    document.body.append(panel);
    lista = panel.querySelector('#ia-lista');
    panel.querySelector('#ia-charlas').addEventListener('change', (ev) => abrirCharla(ev.target.value));
    campo = panel.querySelector('#ia-texto');
    enviar = panel.querySelector('#ia-enviar');

    boton.addEventListener('click', () => (panel.hidden ? abrir() : cerrar()));
    panel.addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-ia]');
      if (!el) return;
      if (el.dataset.ia === 'cerrar') cerrar();
      else if (el.dataset.ia === 'nueva') nueva();
      else if (el.dataset.ia === 'borrar') borrarCharla();
      else if (el.dataset.ia === 'clave') { pidiendoClave = true; pintarLista(); lista.querySelector('#ia-clave')?.focus(); }
      else if (el.dataset.ia === 'quitar-clave') { ponerClaveLocal(''); pidiendoClave = false; comprobar(); pintarLista(); }
      else if (el.dataset.ia === 'sugerencia') {
        const s = SUGERENCIAS[Number(el.dataset.i)];
        if (s.enviar) preguntar(s.enviar);
        else { campo.value = s.relleno; ajustarCampo(); campo.focus(); campo.setSelectionRange(campo.value.length, campo.value.length); }
      }
    });
    panel.addEventListener('submit', async (ev) => {
      if (ev.target.id !== 'ia-clave-form') return;
      ev.preventDefault();
      const campoClave = ev.target.querySelector('#ia-clave');
      const clave = campoClave.value.trim();
      if (!/^(sk-[\w-]{20,}|AIza[\w-]{30,}|AQ\.[\w-]{30,})$/.test(clave)) { campoClave.setCustomValidity('Esa clave no parece completa'); ev.target.reportValidity(); campoClave.setCustomValidity(''); return; }
      const boton = ev.target.querySelector('button');
      boton.disabled = true; boton.textContent = 'Comprobando…';
      if (/^(AIza|AQ\.)/.test(clave)) {
        const r = await prepararGemini(clave);
        if (r.error === 'clave_invalida') { boton.disabled = false; boton.textContent = 'Guardar'; campoClave.setCustomValidity('Google no acepta esa clave'); ev.target.reportValidity(); campoClave.setCustomValidity(''); return; }
        try { localStorage.setItem(MODELO_GEMINI, r.modelo || 'gemini-flash-lite-latest'); localStorage.setItem(MODELOS_GEMINI, JSON.stringify(r.modelos || [])); } catch { /* se usará el modelo por defecto */ }
      }
      if (!ponerClaveLocal(clave)) return;
      pidiendoClave = false; disponible = true;
      mensajes = mensajes.filter((m) => !m.error);
      guardar(); pintarLista(); campo.focus();
    });
    panel.querySelector('#ia-form').addEventListener('submit', (ev) => { ev.preventDefault(); preguntar(campo.value); });
    campo.addEventListener('input', ajustarCampo);
    campo.addEventListener('keydown', (ev) => {
      // En el móvil Intro es salto de línea; en el PC envía (Mayús + Intro, salto).
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && !matchMedia('(pointer: coarse)').matches) { ev.preventDefault(); preguntar(campo.value); }
    });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !panel.hidden) { ev.preventDefault(); cerrar(); } });
  }

  // El entrenador solo aparece en Gimnasio (y en sus pantallas de Entreno y Ejercicios).
  const RUTAS_CON_ENTRENADOR = ['gimnasio', 'entreno', 'ejercicios'];
  function segunRuta() {
    const ruta = (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]) || 'inicio';
    const visible = RUTAS_CON_ENTRENADOR.includes(ruta);
    boton.hidden = !visible;
    document.body.classList.toggle('con-ia', visible);
    if (!visible && !panel.hidden) cerrar();
  }

  function iniciar() { montar(); segunRuta(); window.addEventListener('hashchange', segunRuta); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  return { abrir, cerrar, contexto, formatear };
})();
