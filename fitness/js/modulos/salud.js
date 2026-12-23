// Salud: objetivos, entrenos, comidas y peso, con un plan semanal generado por plantilla.
Modulos.salud = (() => {
  const { e, icono } = UI;
  const { TIPOS_ENTRENO, MOMENTOS } = Datos;
  const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const NOMBRES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

  // Qué días se entrena según el objetivo semanal (0 = lunes) y qué toca cada día.
  const PATRONES = { 1: [2], 2: [1, 4], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
  const ROTACION = ['fuerza', 'cardio', 'fuerza', 'movilidad', 'fuerza', 'cardio', 'deporte'];

  // Reparto de calorías del día e ideas de plato, que rotan según el día de la semana.
  const REPARTO = { desayuno: 0.25, comida: 0.35, cena: 0.3, snack: 0.1 };
  const IDEAS = {
    desayuno: ['Avena con fruta y nueces', 'Tostadas integrales con huevo', 'Yogur con granola y plátano'],
    comida: ['Pollo con arroz y verduras', 'Lentejas estofadas y ensalada', 'Pasta integral con atún y tomate'],
    cena: ['Merluza al horno con patata', 'Tortilla francesa y ensalada', 'Crema de verduras y pavo a la plancha'],
    snack: ['Fruta y un puñado de frutos secos', 'Queso fresco con membrillo', 'Hummus con zanahoria'],
  };

  // «Lunes de Empuje 😤» → «Empuje»: el nombre de una rutina sin el día, sin emojis y sin el «(2)» de una copia.
  const corto = (nombre) => {
    const limpio = String(nombre)
      .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '')
      .replace(/\(\d+\)/g, '')
      .replace(/^\s*(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s+(de\s+)?/i, '')
      .replace(/\s+/g, ' ').trim();
    return limpio || String(nombre).trim();
  };
  const DIA_RUTINA = { ninguno: 'Sin día fijo', d0: 'Lunes', d1: 'Martes', d2: 'Miércoles', d3: 'Jueves', d4: 'Viernes', d5: 'Sábado', d6: 'Domingo' };
  const NOMBRE_DIA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

  // Macros: proteínas, hidratos y grasas, en gramos. Cada comida puede llevarlos (proteina, hidratos, grasa).
  const MACROS = [['p', 'Proteínas', '--area-trabajo'], ['c', 'Hidratos', '--area-dinero'], ['g', 'Grasas', '--area-hogar']];
  const tieneMacros = (c) => [c.proteina, c.hidratos, c.grasa].some((x) => x !== null && x !== undefined && x !== '');
  const g0 = (n) => Math.round(Number(n) || 0);

  // Objetivo de macros del día: el que pone el usuario o, si no, un reparto de las kcal (25 % proteínas, 50 % hidratos, 25 % grasas).
  function macrosObjetivo(o) {
    const k = Number(o.kcalDia) || 0;
    const m = o.macros || {};
    return {
      p: Number(m.p) > 0 ? Math.round(Number(m.p)) : Math.round((k * 0.25) / 4),
      c: Number(m.c) > 0 ? Math.round(Number(m.c)) : Math.round((k * 0.5) / 4),
      g: Number(m.g) > 0 ? Math.round(Number(m.g)) : Math.round((k * 0.25) / 9),
    };
  }

  // Comidas que se repiten: las de los últimos 60 días que se apuntaron al menos dos veces y hoy aún no están.
  function habituales(estado, hoy) {
    const desde = Util.sumarDias(hoy, -60);
    const hoyYa = new Set(estado.comidas.filter((c) => c.fecha === hoy).map((c) => Util.normalizar(c.descripcion)));
    const grupos = new Map();
    for (const c of estado.comidas) {
      if (c.fecha >= hoy || c.fecha < desde) continue;
      const clave = Util.normalizar(c.descripcion);
      const g = grupos.get(clave) || { clave, veces: 0, ultima: c };
      g.veces += 1;
      if (c.fecha >= g.ultima.fecha) g.ultima = c;
      grupos.set(clave, g);
    }
    return [...grupos.values()]
      .filter((g) => g.veces >= 2 && !hoyYa.has(g.clave))
      .sort((a, b) => b.veces - a.veces || b.ultima.fecha.localeCompare(a.ultima.fecha))
      .slice(0, 5);
  }

  function vista({ estado, hoy }) {
    const o = estado.objetivos;
    const lunes = Util.inicioSemana(hoy);
    const indiceHoy = Util.diasEntre(lunes, hoy);
    const semana = LETRAS.map((_, i) => Util.sumarDias(lunes, i));
    const entrenosSemana = estado.entrenos.filter((x) => x.fecha >= lunes && x.fecha <= semana[6]);
    const diasPlan = PATRONES[Math.round(Util.limitar(o.entrenosSemana, 1, 7))];
    // Rutinas guardadas con día fijo (0 = lunes): mandan sobre el reparto automático.
    const conDia = (estado.rutinas || []).filter((r) => Number.isInteger(r.dia) && r.dia >= 0 && r.dia <= 6);
    const plan = semana.map((fecha, i) => {
      const hecho = entrenosSemana.some((x) => x.fecha === fecha);
      if (conDia.length) {
        const rutina = conDia.find((r) => r.dia === i) || null;
        return { fecha, i, tipo: rutina ? 'fuerza' : null, rutina, hecho };
      }
      const orden = diasPlan.indexOf(i);
      return { fecha, i, tipo: orden >= 0 ? ROTACION[orden] : null, rutina: null, hecho };
    });
    const comidasHoy = estado.comidas.filter((c) => c.fecha === hoy);
    const pesos = [...estado.pesos].sort((a, b) => a.fecha.localeCompare(b.fecha));
    const suma = (campo) => comidasHoy.reduce((t, c) => t + (Number(c[campo]) || 0), 0);
    return {
      o, indiceHoy, plan, entrenosSemana, comidasHoy, pesos,
      objetivo: conDia.length ? new Set(conDia.map((r) => r.dia)).size : o.entrenosSemana,
      kcalHoy: comidasHoy.reduce((t, c) => t + (Number(c.kcal) || 0), 0),
      macrosHoy: { p: suma('proteina'), c: suma('hidratos'), g: suma('grasa') },
      macrosObj: macrosObjetivo(o),
      pesoActual: pesos.length ? pesos[pesos.length - 1].kg : null,
      pesoInicial: pesos.length ? pesos[0].kg : null,
    };
  }

  // Comida: calorías de hoy y peso.
  function filaDatosComida(v) {
    const fKcal = v.o.kcalDia ? v.kcalHoy / v.o.kcalDia : 0;
    let fPeso = 0, notaPeso = 'Registra tu peso para ver el progreso';
    if (v.pesoActual != null) {
      const falta = Math.abs(v.pesoActual - v.o.pesoObjetivo);
      const tramo = v.pesoInicial - v.o.pesoObjetivo;
      fPeso = tramo ? (v.pesoInicial - v.pesoActual) / tramo : 1;
      notaPeso = falta < 0.05 ? 'En tu objetivo' : `A ${Util.numero(falta, 1)} kg del objetivo`;
    }
    return `
      <section class="datos datos-2" aria-label="Resumen de comida y peso">
        ${UI.dato('kcal', '--area-hogar', fKcal, `${Math.round(Util.limitar(fKcal, 0, 9.99) * 100)}<small>%</small>`, 'Calorías de hoy', `${Util.numero(v.kcalHoy)} de ${Util.numero(v.o.kcalDia)} kcal`)}
        ${UI.dato('peso', '--area-personal', fPeso, v.pesoActual != null ? Util.numero(v.pesoActual, 1) : '–', 'Peso actual (kg)', notaPeso)}
      </section>`;
  }

  function planSemanal(v, { hoy }) {
    const hechos = v.entrenosSemana.length;
    const previstos = v.plan.filter((d) => d.tipo && d.i <= v.indiceHoy).length;
    const siguiente = v.plan.find((d) => d.tipo && d.i >= v.indiceHoy && !d.hecho);
    let mensaje;
    if (hechos >= v.objetivo) mensaje = 'Objetivo de la semana cumplido. Lo que hagas ahora es de regalo.';
    else if (hechos >= previstos) mensaje = `Vas al día: ${hechos} de ${v.objetivo}.`;
    else mensaje = `Vas ${Util.plural(previstos - hechos, 'sesión', 'sesiones')} por detrás del plan.`;
    // Si hoy toca una rutina y aún no está hecha, se dice aunque el objetivo de la semana ya esté cumplido.
    if (siguiente && (hechos < v.objetivo || siguiente.fecha === hoy)) {
      const que = siguiente.rutina ? corto(siguiente.rutina.nombre).toLowerCase() : TIPOS_ENTRENO[siguiente.tipo].toLowerCase();
      mensaje += siguiente.fecha === hoy ? ` Hoy toca ${que}.` : ` Lo siguiente: ${que} el ${NOMBRES[siguiente.i]}.`;
    }
    const dias = v.plan.map((d) => {
      const estadoDia = d.hecho ? 'hecho' : d.tipo ? (d.i < v.indiceHoy ? 'perdido' : 'previsto') : 'descanso';
      const nombreDia = d.rutina ? corto(d.rutina.nombre) : d.tipo ? TIPOS_ENTRENO[d.tipo] : 'Descanso';
      const descripcion = d.hecho ? 'entreno hecho' : d.tipo ? `${nombreDia}${d.i < v.indiceHoy ? ', sin hacer' : ''}` : 'descanso';
      return `
        <li class="dia dia-${estadoDia} ${d.fecha === hoy ? 'dia-hoy' : ''}" aria-label="${NOMBRES[d.i]}: ${descripcion}">
          <span class="dia-letra" aria-hidden="true">${LETRAS[d.i]}</span>
          <span class="dia-marca" aria-hidden="true">${d.hecho ? icono('check') : ''}</span>
          <span class="dia-tipo" aria-hidden="true">${nombreDia}</span>
        </li>`;
    }).join('');
    return UI.tarjeta({
      id: 'plan', titulo: 'Plan de la semana', clase: 'ancho lienzo',
      accion: `<button class="boton-texto" id="btn-anadir-objetivos" data-accion="anadir" data-tipo="objetivos">${icono('editar')}Objetivos</button>`,
      cuerpo: `<ol class="semana">${dias}</ol><p class="consejo">${mensaje}</p>`,
    });
  }

  function entrenos({ estado, hoy }) {
    const filas = [...estado.entrenos].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 8).map((x) => {
      const r = Modulos.entreno.resumenSesion(x);
      const conSeries = x.ejercicios && x.ejercicios.length;
      return `
      <li class="fila">
        ${UI.iconoFila('entreno', 'salud')}
        <div class="fila-cuerpo">
          <p class="fila-titulo"><span>${e(TIPOS_ENTRENO[x.tipo] || x.tipo)}${x.nota ? ` · ${e(x.nota)}` : ''}</span><span class="importe">${Number(x.minutos) || 0} min</span></p>
          <p class="fila-meta">
            <span class="mayuscula">${Util.relativa(x.fecha, hoy)}</span>
            ${x.abierta ? '<span class="etiqueta plana area-salud">En curso</span>' : ''}
            ${conSeries ? `<span>·</span><span>${Util.plural(r.ejercicios, 'ejercicio', 'ejercicios')} · ${Util.plural(r.series, 'serie', 'series')} · ${Modulos.entreno.fmt(r.volumen)} kg</span>` : ''}
            ${x.tipo === 'fuerza' ? `<button class="boton-texto enlace-sesion" id="ses-${x.id}" data-accion="ent-abrir" data-id="${x.id}" aria-label="${x.abierta ? 'Continuar' : 'Ver las series de'} ${e(TIPOS_ENTRENO[x.tipo])} del ${Util.fechaCorta(x.fecha)}">${x.abierta ? 'Continuar' : 'Series'}${icono('siguiente')}</button>` : ''}
          </p>
        </div>
        <div class="fila-acciones">
          ${UI.botonEditar('entreno', x.id, TIPOS_ENTRENO[x.tipo] || x.tipo)}
          ${UI.botonBorrar('entrenos', x.id, TIPOS_ENTRENO[x.tipo] || x.tipo, 'Entreno eliminado.', 'btn-anadir-entreno')}
        </div>
      </li>`;
    }).join('');
    return UI.tarjeta({
      id: 'entrenos', titulo: 'Entrenos recientes', clase: 'ancho',
      accion: `<div class="navegador"><button class="boton-texto" id="btn-empezar-sesion" data-accion="ent-empezar" aria-label="Empezar una sesión de fuerza">${icono('entreno')}Sesión</button>${UI.botonAnadir('entreno', 'Entreno')}</div>`,
      cuerpo: filas ? `<ul class="lista">${filas}</ul>` : UI.vacio('Aún no hay entrenos. Empieza una sesión de fuerza o apunta uno rápido, y se marcará en el plan de la semana.'),
    });
  }

  // Gráfica del mejor peso de un ejercicio en cada sesión.
  function graficaProgreso(puntos, nombre) {
    const ancho = 320, alto = 96, margen = 10;
    const kgs = puntos.map((p) => p.kg);
    const min = Math.min(...kgs), max = Math.max(...kgs);
    const rango = max - min || 1;
    const x = (i) => margen + (i * (ancho - 2 * margen)) / (puntos.length - 1);
    const y = (kg) => margen + (1 - (kg - min) / rango) * (alto - 2 * margen);
    return UI.explorar({
      id: 'grafica-progreso', lectura: 'lectura-progreso', etiqueta: `Mejor peso en ${e(nombre)}, sesión a sesión`, n: puntos.length, clase: 'explorar-grafica',
      cuerpo: `
      <svg class="grafica" viewBox="0 0 ${ancho} ${alto}" aria-hidden="true">
        <polyline class="grafica-linea" points="${puntos.map((p, i) => `${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ')}"/>
        ${puntos.map((p, i) => `<circle class="grafica-punto" cx="${x(i).toFixed(1)}" cy="${y(p.kg).toFixed(1)}" r="${i === puntos.length - 1 ? 4.5 : 3}" ${UI.marca({ x: x(i) / ancho, g: `${Modulos.entreno.fmt(p.kg)} kg`, t: `× ${p.reps}`, n: Util.fechaCorta(p.fecha) })}/>`).join('')}
      </svg>`,
    }) + `<p class="lectura lectura-linea" id="lectura-progreso"><span class="lec-n">De ${Modulos.entreno.fmt(puntos[0].kg)} a ${Modulos.entreno.fmt(puntos[puntos.length - 1].kg)} kg. Recorre la línea.</span></p>`;
  }

  function progreso({ estado, ui }) {
    const lista = Modulos.entreno.progreso(estado);
    if (!lista.length) {
      return UI.tarjeta({ id: 'progreso', titulo: 'Progreso por ejercicio', cuerpo: UI.vacio('Cuando termines sesiones con ejercicios verás aquí cómo sube tu peso en cada uno.') });
    }
    const elegido = lista.find((p) => Modulos.entreno.mismo(p.nombre, ui.progresoEj || '')) || lista[0];
    const pts = elegido.puntos;
    const ultimo = pts[pts.length - 1];
    const cambio = ultimo.kg - pts[0].kg;
    const evolucion = pts.length < 2 ? 'Primera marca registrada.'
      : Math.abs(cambio) < 0.05 ? 'Sin cambios desde la primera sesión.'
        : `${cambio > 0 ? '+' : '−'}${Modulos.entreno.fmt(Math.abs(cambio))} kg desde la primera sesión.`;
    return UI.tarjeta({
      id: 'progreso', titulo: 'Progreso por ejercicio',
      cuerpo: `
        <div class="ejemplos" role="group" aria-label="Elegir ejercicio">
          ${lista.slice(0, 6).map((p, i) => `<button class="pastilla" id="prog-${i}" data-accion="ent-elegir-ejercicio" data-nombre="${e(p.nombre)}" aria-pressed="${p === elegido}">${e(p.nombre)}</button>`).join('')}
        </div>
        ${pts.length > 1 ? graficaProgreso(pts, elegido.nombre) : ''}
        <p class="consejo" id="progreso-texto">Mejor marca: <b>${Modulos.entreno.fmt(ultimo.kg)} kg × ${ultimo.reps}</b> (${Util.fechaCorta(ultimo.fecha)}). ${evolucion}</p>`,
    });
  }

  function rutinas({ estado }) {
    const orden = (r) => (Number.isInteger(r.dia) ? r.dia : 9);
    const lista = [...(estado.rutinas || [])].sort((a, b) => orden(a) - orden(b));
    const serie = (ej) => `${ej.series.length} × ${ej.series[0] && ej.series[0].reps !== '' ? ej.series[0].reps : '?'}`;
    const filas = lista.map((r) => `
      <li class="fila fila-rutina">
        ${UI.iconoFila('entreno', 'salud')}
        <div class="fila-cuerpo">
          <p class="fila-titulo"><span>${e(r.nombre)}</span></p>
          <p class="fila-meta">
            ${Number.isInteger(r.dia) ? `<span class="etiqueta plana area-salud">${NOMBRE_DIA[r.dia]}</span>` : '<span>Sin día fijo</span>'}
            <span>·</span><span>${Util.plural(r.ejercicios.length, 'ejercicio', 'ejercicios')}</span>
            <button class="boton-texto enlace-sesion" id="rut-${r.id}" data-accion="ent-empezar-rutina" data-id="${r.id}" aria-label="Empezar la rutina ${e(r.nombre)}">Empezar${icono('siguiente')}</button>
          </p>
          ${r.ejercicios.length ? `
            <details class="desplegable">
              <summary>Ver ejercicios</summary>
              <ul class="movs">${r.ejercicios.map((ej) => `<li><span>${e(ej.nombre)}</span><span class="importe">${serie(ej)}</span></li>`).join('')}</ul>
            </details>` : ''}
        </div>
        <div class="fila-acciones">
          ${UI.botonEditar('entrenoGuardado', r.id, r.nombre)}
          ${UI.botonBorrar('rutinas', r.id, r.nombre, 'Entrenamiento guardado eliminado.', 'btn-empezar-sesion')}
        </div>
      </li>`).join('');
    return UI.tarjeta({
      id: 'rutinas', titulo: 'Entrenamientos guardados', accion: UI.botonAnadir('entrenoGuardado', 'Nuevo'),
      cuerpo: filas ? `<ul class="lista">${filas}</ul>` : UI.vacio('Aún no hay entrenamientos guardados. Crea uno con «Nuevo» o termina una sesión y pulsa «Guardar como rutina».'),
    });
  }

  // Constancia: días que has entrenado esta semana y este mes, el mes en un calendario y las últimas semanas en barras.
  function constancia(v, { estado, ui, hoy }) {
    const dias = new Set(estado.entrenos.map((x) => x.fecha));
    const lunesHoy = Util.inicioSemana(hoy);
    const enSemana = (lunes) => LETRAS.reduce((t, _, i) => t + (dias.has(Util.sumarDias(lunes, i)) ? 1 : 0), 0);
    const mesActual = Util.mesDe(hoy);
    const mes = ui.mesEntreno || mesActual;
    const esActual = mes === mesActual;
    const diasMes = [...dias].filter((f) => f.startsWith(mes)).length;
    const semanas = Array.from({ length: 8 }, (_, k) => {
      const lunes = Util.sumarDias(lunesHoy, -7 * (7 - k));
      return { lunes, n: enSemana(lunes) };
    });
    const objetivo = Math.max(1, Math.round(v.objetivo));
    // Semanas seguidas cumpliendo el objetivo; la de ahora cuenta solo si ya lo cumple.
    let racha = 0;
    for (let k = semanas.length - 1; k >= 0; k -= 1) {
      if (semanas[k].n >= objetivo) racha += 1;
      else if (k === semanas.length - 1) continue;
      else break;
    }

    const primero = `${mes}-01`;
    const hueco = Util.diasEntre(Util.inicioSemana(primero), primero);
    const celdas = [
      ...Array.from({ length: hueco }, () => '<span class="dia-mes vacio" aria-hidden="true"></span>'),
      ...Array.from({ length: Util.diasDelMes(mes) }, (_, i) => {
        const fecha = `${mes}-${String(i + 1).padStart(2, '0')}`;
        const fue = dias.has(fecha);
        return `<span class="dia-mes ${fue ? 'fue' : ''} ${fecha === hoy ? 'hoy' : ''}" ${fue ? `aria-label="${Util.fechaCorta(fecha)}: entrenaste"` : ''}>${i + 1}</span>`;
      }),
    ].join('');

    const barras = semanas.map((s, k) => `
      <li class="sem ${k === semanas.length - 1 ? 'actual' : ''}" style="--n:${s.n}" aria-label="Semana del ${Util.fechaCorta(s.lunes)}: ${Util.plural(s.n, 'día', 'días')}">
        <span class="sem-num">${s.n}</span>
        <span class="sem-barra ${s.n >= objetivo ? 'cumple' : ''}"></span>
        <span class="sem-fecha">${Number(s.lunes.slice(8))}/${Number(s.lunes.slice(5, 7))}</span>
      </li>`).join('');

    return UI.tarjeta({
      id: 'constancia', titulo: 'Constancia', clase: 'ancho',
      accion: `
        <div class="navegador">
          <button class="boton-mini" id="btn-mes-ent-ant" data-accion="sal-mes" data-delta="-1" aria-label="Mes anterior">${icono('anterior')}</button>
          ${esActual ? '' : '<button class="boton-texto" id="btn-mes-ent-hoy" data-accion="sal-mes" data-delta="0">Este mes</button>'}
          <button class="boton-mini" id="btn-mes-ent-sig" data-accion="sal-mes" data-delta="1" aria-label="Mes siguiente" ${esActual ? 'disabled' : ''}>${icono('siguiente')}</button>
        </div>`,
      cuerpo: `
        <p class="hoy-cifras constancia-cifras" aria-label="Días que has entrenado">
          <span data-const="semana"><b>${enSemana(lunesHoy)}</b> de ${objetivo} ${objetivo === 1 ? 'día' : 'días'} esta semana</span>
          <span data-const="mes"><b>${diasMes}</b> ${diasMes === 1 ? 'día' : 'días'} en ${Util.nombreMes(mes).replace(/ de \d{4}$/, mes.slice(0, 4) === hoy.slice(0, 4) ? '' : '$&')}</span>
          <span data-const="racha"><b>${racha}</b> ${racha === 1 ? 'semana seguida' : 'semanas seguidas'} cumpliendo</span>
        </p>
        <div class="dos-zonas constancia-zonas">
          <div>
            <p class="titulo-seccion">Días entrenados</p>
            <div class="mes-cab" aria-hidden="true">${LETRAS.map((l) => `<span>${l}</span>`).join('')}</div>
            <div class="mes-grid" id="mes-entrenos">${celdas}</div>
          </div>
          <div>
            <p class="titulo-seccion">Días por semana · últimas 8</p>
            <ol class="semanas-barras" id="semanas-entrenos" style="--obj:${objetivo}">${barras}</ol>
          </div>
        </div>
        <p class="ayuda pie-tarjeta">Cuenta los días con algún entreno apuntado, sea de fuerza, cardio o deporte. La línea de puntos es tu objetivo semanal.</p>`,
    });
  }

  function comidas(v, { estado, hoy }) {
    const rotacion = Util.diasEntre('2024-01-01', hoy);
    const filas = Object.keys(MOMENTOS).map((momento) => {
      const registradas = v.comidasHoy.filter((c) => c.momento === momento);
      if (registradas.length) {
        return registradas.map((c) => `
          <li class="fila">
            ${UI.iconoFila('comida', 'hogar')}
            <div class="fila-cuerpo">
              <p class="fila-titulo"><span>${e(c.descripcion)}</span><span class="importe">${Util.numero(c.kcal)} kcal</span></p>
              <p class="fila-meta"><span>${MOMENTOS[momento]}</span></p>
              ${tieneMacros(c) ? `<p class="fila-meta fila-macros"><span>P ${g0(c.proteina)} g</span><span>H ${g0(c.hidratos)} g</span><span>G ${g0(c.grasa)} g</span></p>` : ''}
            </div>
            <div class="fila-acciones">
              ${UI.botonEditar('comida', c.id, c.descripcion)}
              ${UI.botonBorrar('comidas', c.id, c.descripcion, 'Comida eliminada.', 'btn-anadir-comida')}
            </div>
          </li>`).join('');
      }
      const idea = IDEAS[momento][rotacion % IDEAS[momento].length];
      const kcal = Math.round((v.o.kcalDia * REPARTO[momento]) / 10) * 10;
      return `
        <li class="fila fila-sugerencia">
          ${UI.iconoFila('comida', 'neutra')}
          <div class="fila-cuerpo">
            <p class="fila-titulo"><span>${idea}</span><span class="importe">~${Util.numero(kcal)} kcal</span></p>
            <p class="fila-meta"><span>${MOMENTOS[momento]} · sugerencia</span></p>
          </div>
          <div class="fila-acciones">
            <button class="boton-mini" id="sug-${momento}" data-accion="anadir" data-tipo="comida" data-momento="${momento}" data-descripcion="${e(idea)}" data-kcal="${kcal}" aria-label="Apuntar ${MOMENTOS[momento].toLowerCase()}: ${e(idea)}">${icono('mas')}</button>
          </div>
        </li>`;
    }).join('');
    const quedan = v.o.kcalDia - v.kcalHoy;
    const ayer = Util.sumarDias(hoy, -1);
    const hayAyer = estado.comidas.some((c) => c.fecha === ayer);
    const habit = habituales(estado, hoy);
    const macros = MACROS.map(([k, nombre, color]) => {
      const total = g0(v.macrosHoy[k]);
      const obj = v.macrosObj[k];
      return `
        <li class="macro" style="--c: var(${color})">
          <p class="macro-linea"><span class="macro-nombre">${nombre}</span><span class="importe"><b>${total}</b> <span class="tenue">/ ${obj} g</span></span></p>
          ${UI.barra(obj ? total / obj : 0)}
        </li>`;
    }).join('');
    const sinMacros = !MACROS.some(([k]) => v.macrosHoy[k] > 0);
    return UI.tarjeta({
      id: 'comidas', titulo: 'Comidas de hoy', clase: 'ancho',
      accion: `<div class="navegador">${hayAyer ? `<button class="boton-texto" id="btn-repetir-ayer" data-accion="com-repetir-ayer" aria-label="Repetir las comidas de ayer">${icono('repetir')}Ayer</button>` : ''}${UI.botonAnadir('comida', 'Comida')}</div>`,
      cuerpo: `
        <ul class="macros" id="macros-hoy" aria-label="Macros de hoy">${macros}</ul>
        ${sinMacros ? '<p class="ayuda macros-ayuda">Aún no hay macros hoy. Puedes añadirlos al apuntar cada comida.</p>' : ''}
        ${habit.length ? `
          <div class="habituales" role="group" aria-label="Comidas habituales">
            <p class="titulo-seccion">Habituales</p>
            <div class="ejemplos">
              ${habit.map((h, i) => `<button class="pastilla" id="hab-${i}" data-accion="com-habitual" data-clave="${e(h.clave)}" aria-label="Apuntar hoy: ${e(h.ultima.descripcion)}">${icono('mas')}${e(h.ultima.descripcion)}</button>`).join('')}
            </div>
          </div>` : ''}
        <ul class="lista">${filas}</ul>
        <p class="ayuda pie-tarjeta">${quedan >= 0 ? `Te quedan ${Util.numero(quedan)} kcal para llegar a tu objetivo de hoy.` : `Llevas ${Util.numero(-quedan)} kcal por encima de tu objetivo de hoy.`} Las sugerencias reparten tus ${Util.numero(v.o.kcalDia)} kcal entre las comidas que faltan por apuntar.</p>`,
    });
  }

  // Gráfica de línea del peso con la línea del objetivo.
  function grafica(pesos, objetivo) {
    const ancho = 320, alto = 96, margen = 10;
    const valores = pesos.map((p) => p.kg).concat(objetivo);
    const min = Math.min(...valores), max = Math.max(...valores);
    const rango = max - min || 1;
    const x = (i) => margen + (i * (ancho - 2 * margen)) / (pesos.length - 1);
    const y = (kg) => margen + (1 - (kg - min) / rango) * (alto - 2 * margen);
    const puntos = pesos.map((p, i) => `${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`);
    return UI.explorar({
      id: 'grafica-peso', lectura: 'lectura-peso', etiqueta: 'Evolución del peso', n: pesos.length, clase: 'explorar-grafica',
      cuerpo: `
      <svg class="grafica" viewBox="0 0 ${ancho} ${alto}" aria-hidden="true">
        <line class="grafica-objetivo" x1="${margen}" x2="${ancho - margen}" y1="${y(objetivo).toFixed(1)}" y2="${y(objetivo).toFixed(1)}"/>
        <polyline class="grafica-linea" points="${puntos.join(' ')}"/>
        ${pesos.map((p, i) => `<circle class="grafica-punto" cx="${x(i).toFixed(1)}" cy="${y(p.kg).toFixed(1)}" r="${i === pesos.length - 1 ? 4.5 : 3}" ${UI.marca({ x: x(i) / ancho, g: `${Util.numero(p.kg, 1)} kg`, t: Util.fechaCorta(p.fecha), n: Math.abs(p.kg - objetivo) < 0.05 ? 'En tu objetivo' : `A ${Util.numero(Math.abs(p.kg - objetivo), 1)} kg del objetivo` })}/>`).join('')}
      </svg>`,
    }) + `<p class="lectura lectura-linea" id="lectura-peso"><span class="lec-n">De ${Util.numero(pesos[0].kg, 1)} a ${Util.numero(pesos[pesos.length - 1].kg, 1)} kg. Recorre la línea.</span></p>`;
  }

  function peso(v, { hoy }) {
    const filas = [...v.pesos].reverse().slice(0, 4).map((p, i, lista) => {
      const anterior = lista[i + 1];
      const cambio = anterior ? p.kg - anterior.kg : 0;
      return `
      <li class="fila">
        <div class="fila-cuerpo">
          <p class="fila-titulo"><span class="mayuscula">${Util.relativa(p.fecha, hoy)}</span><span class="importe">${Util.numero(p.kg, 1)} kg</span></p>
          <p class="fila-meta"><span>${anterior ? (Math.abs(cambio) < 0.05 ? 'Sin cambios' : `${cambio > 0 ? '+' : '−'}${Util.numero(Math.abs(cambio), 1)} kg desde el registro anterior`) : 'Primer registro'}</span></p>
        </div>
        <div class="fila-acciones">${UI.botonBorrar('pesos', p.id, `${Util.numero(p.kg, 1)} kg`, 'Registro de peso eliminado.', 'btn-anadir-peso')}</div>
      </li>`;
    }).join('');
    return UI.tarjeta({
      id: 'peso', titulo: 'Peso', accion: UI.botonAnadir('peso', 'Peso'), clase: 'ancho',
      cuerpo: v.pesos.length
        ? `<div class="dos-zonas">${v.pesos.length > 1 ? `<div>${grafica(v.pesos, v.o.pesoObjetivo)}<p class="ayuda leyenda"><span class="leyenda-linea"></span>Tu peso <span class="leyenda-objetivo"></span>Objetivo: ${Util.numero(v.o.pesoObjetivo, 1)} kg</p></div>` : ''}<ul class="lista">${filas}</ul></div>`
        : UI.vacio('Apunta tu peso de vez en cuando y verás aquí la evolución frente a tu objetivo.'),
    });
  }

  // Acceso a Recetas, en Comida: las recetas que has guardado (con su vídeo) viven en su propia pantalla.
  function botonRecetas({ estado }) {
    const n = (estado.recetas || []).length;
    return `
      <a class="boton-dietas ancho" id="ir-recetas" href="#/recetas" aria-label="Recetas: ${Util.plural(n, 'receta guardada', 'recetas guardadas')}">
        <span class="boton-dietas-icono" aria-hidden="true">${icono('receta')}</span>
        <span class="boton-dietas-texto"><b>Recetas</b><span>${n ? Util.plural(n, 'receta guardada', 'recetas guardadas') : 'Guarda las de tus vídeos'} · con sus macros y el vídeo</span></span>
        <span class="boton-dietas-flecha" aria-hidden="true">${icono('siguiente')}</span>
      </a>`;
  }

  // Acceso a Dietas, al inicio de Salud: botón ancho con el menú que toca hoy.
  function botonDietas({ hoy, estado }) {
    if (!Modulos.dietas) return '';   // la versión web no lleva Dietas
    const h = Modulos.dietas.resumenHoy(hoy, estado);
    return `
      <a class="boton-dietas ancho" id="ir-dietas" href="#/dietas" aria-label="Dietas: menú de hoy, ${e(h.nombre)}${h.variante ? ` opción ${e(h.variante)}` : ''}, ${Util.numero(h.kcal)} kilocalorías">
        <span class="boton-dietas-icono" aria-hidden="true">${icono('dieta')}</span>
        <span class="boton-dietas-texto"><b>Dietas</b><span>Hoy · ${e(h.nombre.toLowerCase())}${h.variante ? ` ${e(h.variante)}` : ''} · ${Util.numero(h.kcal)} kcal</span></span>
        <span class="boton-dietas-flecha" aria-hidden="true">${icono('siguiente')}</span>
      </a>`;
  }

  // Gimnasio: entrenos, rutinas, registro mensual, progreso y biblioteca de ejercicios (con el entrenador IA).
  function pintarGimnasio(ctx) {
    const v = vista(ctx);
    return `
      ${UI.cabecera({ titulo: 'Gimnasio', subtitulo: 'Entrenamiento', extra: '<p><button class="enlace-nombre" id="ir-ejercicios" data-accion="ej-abrir">Biblioteca de ejercicios →</button></p>', accion: UI.botonPrincipal('entreno', 'Entreno') })}
      <div class="rejilla">
        ${planSemanal(v, ctx)}
        ${rutinas(ctx)}
        ${progreso(ctx)}
        ${constancia(v, ctx)}
        ${entrenos(ctx)}
      </div>`;
  }

  // Comida: dietas, recetas, comidas de hoy, peso y objetivos de calorías y macros.
  function pintarComida(ctx) {
    const v = vista(ctx);
    return `
      ${UI.cabecera({ titulo: 'Comida', subtitulo: 'Alimentación y peso', extra: '<p><button class="enlace-nombre" id="ir-objetivos" data-accion="anadir" data-tipo="objetivos">Objetivos de calorías, macros y peso →</button></p>', accion: UI.botonPrincipal('comida', 'Comida') })}
      <div class="rejilla">
        ${botonDietas(ctx)}
        <div class="ancho">${filaDatosComida(v)}</div>
        ${comidas(v, ctx)}
        ${botonRecetas(ctx)}
        ${peso(v, ctx)}
      </div>`;
  }

  // Para el Inicio: entrenos de la semana, lo que toca hoy y las calorías del día.
  function resumenInicio({ estado, hoy }) {
    const v = vista({ estado, hoy });
    const dia = v.plan.find((d) => d.fecha === hoy);
    return {
      hechos: v.entrenosSemana.length, objetivo: v.objetivo,
      kcal: v.kcalHoy, kcalDia: v.o.kcalDia,
      toca: dia && dia.tipo ? (dia.rutina ? corto(dia.rutina.nombre) : TIPOS_ENTRENO[dia.tipo]) : null,
      rutinaId: dia && dia.rutina ? dia.rutina.id : null,
      hechoHoy: !!(dia && dia.hecho),
    };
  }

  const copiarComida = (c, hoy) => ({
    id: Util.nuevoId(), fecha: hoy, momento: c.momento, descripcion: c.descripcion, kcal: c.kcal,
    proteina: c.proteina ?? null, hidratos: c.hidratos ?? null, grasa: c.grasa ?? null,
  });

  function accion(nombre, d, el, ctx, app) {
    const { estado, hoy } = ctx;
    if (nombre === 'sal-mes') {
      const delta = Number(d.delta);
      const actual = Util.mesDe(hoy);
      if (!delta) ctx.ui.mesEntreno = null;
      else {
        const nuevo = Util.sumarMeses(ctx.ui.mesEntreno || actual, delta);
        ctx.ui.mesEntreno = nuevo >= actual ? null : nuevo;   // no se mira el futuro
      }
      return app.pintar({ foco: el.id });
    }
    if (nombre === 'com-repetir-ayer') {
      const deAyer = estado.comidas.filter((c) => c.fecha === Util.sumarDias(hoy, -1));
      const yaHoy = new Set(estado.comidas.filter((c) => c.fecha === hoy).map((c) => c.momento));
      const nuevas = deAyer.filter((c) => !yaHoy.has(c.momento));
      if (!deAyer.length) return app.tostada('Ayer no apuntaste ninguna comida.');
      if (!nuevas.length) return app.tostada('Hoy ya tienes algo apuntado en cada momento que apuntaste ayer.');
      estado.comidas.push(...nuevas.map((c) => copiarComida(c, hoy)));
      app.guardar();
      app.pintar({ foco: 'btn-repetir-ayer' });
      return app.tostada(`${Util.plural(nuevas.length, 'comida de ayer copiada', 'comidas de ayer copiadas')}.`);
    }
    if (nombre === 'com-habitual') {
      const h = habituales(estado, hoy).find((x) => x.clave === d.clave);
      if (!h) return undefined;
      estado.comidas.push(copiarComida(h.ultima, hoy));
      app.guardar();
      app.pintar({ foco: 'btn-anadir-comida' });
      return app.tostada(`«${h.ultima.descripcion}» apuntada.`);
    }
    return undefined;
  }

  return { pintarGimnasio, pintarComida, resumenInicio, accion };
})();

// Salud se separó en dos pantallas: Gimnasio y Comida. Modulos.salud sigue para el resumen de Hoy y las acciones.
Modulos.gimnasio = { pintar: (ctx) => Modulos.salud.pintarGimnasio(ctx) };
Modulos.comida = { pintar: (ctx) => Modulos.salud.pintarComida(ctx) };

// ----- Formularios de Salud -----
Formularios.entreno = {
  nombre: 'entreno', coleccion: 'entrenos',
  campos(d, { hoy }) {
    return `
      ${UI.dosColumnas(UI.selector('tipo', 'Tipo', Datos.TIPOS_ENTRENO, d.tipo || 'fuerza'), UI.cantidad('minutos', 'Duración (min)', d.minutos ?? 45, { min: 1, max: 600, paso: 1 }))}
      ${UI.fecha('fecha', 'Fecha', d.fecha || hoy)}
      ${UI.texto('nota', 'Nota (opcional)', d.nota, { marcador: 'Por ejemplo: pierna', max: 80, requerido: false })}`;
  },
  guardar(d, existente, { estado }) {
    const campos = { tipo: d.tipo, minutos: Number(d.minutos), fecha: d.fecha, nota: d.nota || '' };
    if (existente) { Object.assign(existente, campos); return 'Entreno actualizado.'; }
    estado.entrenos.push({ id: Util.nuevoId(), ...campos });
    return 'Entreno apuntado.';
  },
};

Formularios.comida = {
  nombre: 'comida', coleccion: 'comidas',
  campos(d, { hoy, previo }) {
    const p = d.id ? d : { ...previo, ...d };
    return `
      ${UI.texto('titulo', 'Qué has comido', p.descripcion, { marcador: 'Por ejemplo: ensalada de pasta' })}
      ${UI.dosColumnas(UI.selector('momento', 'Momento', Datos.MOMENTOS, p.momento || 'comida'), UI.cantidad('kcal', 'Calorías (kcal)', p.kcal, { min: 0, max: 5000, paso: 10, requerido: false }))}
      <div class="campos-3">
        ${UI.cantidad('proteina', 'Proteínas (g)', p.proteina ?? '', { min: 0, max: 500, paso: 1, requerido: false })}
        ${UI.cantidad('hidratos', 'Hidratos (g)', p.hidratos ?? '', { min: 0, max: 800, paso: 1, requerido: false })}
        ${UI.cantidad('grasa', 'Grasas (g)', p.grasa ?? '', { min: 0, max: 500, paso: 1, requerido: false })}
      </div>
      <p class="ayuda">Los macros son opcionales. Si los pones y dejas las calorías vacías, se calculan: 4 por gramo de proteína o de hidratos y 9 por gramo de grasa.</p>
      ${UI.fecha('fecha', 'Fecha', p.fecha || hoy)}`;
  },
  guardar(d, existente, { estado, avisar }) {
    const macro = (v) => (v === undefined || v === '' ? null : Math.max(0, Math.round(Number(v) || 0)));
    const proteina = macro(d.proteina), hidratos = macro(d.hidratos), grasa = macro(d.grasa);
    let kcal = d.kcal === undefined || d.kcal === '' ? null : Number(d.kcal);
    if (kcal === null) {
      if (proteina === null && hidratos === null && grasa === null) { avisar('Pon las calorías o, al menos, algún macro.'); return false; }
      kcal = Math.round(4 * (proteina || 0) + 4 * (hidratos || 0) + 9 * (grasa || 0));
    }
    const campos = { descripcion: d.titulo, momento: d.momento, kcal, fecha: d.fecha, proteina, hidratos, grasa };
    if (existente) { Object.assign(existente, campos); return 'Comida actualizada.'; }
    estado.comidas.push({ id: Util.nuevoId(), ...campos });
    return 'Comida apuntada.';
  },
};

// Un entrenamiento guardado (rutina): nombre, día fijo de la semana y sus ejercicios, uno por línea: «nombre | series×repeticiones».
Formularios.entrenoGuardado = {
  nombre: 'entrenamiento guardado', coleccion: 'rutinas',
  campos(d) {
    const dia = Number.isInteger(d.dia) ? `d${d.dia}` : 'ninguno';
    const lineas = (d.ejercicios || []).map((ej) => `${ej.nombre} | ${ej.series.length}x${ej.series[0] && ej.series[0].reps !== '' ? ej.series[0].reps : ''}`).join('\n');
    return `
      ${UI.texto('titulo', 'Nombre', d.nombre, { marcador: 'Por ejemplo: lunes de empuje', max: 60 })}
      ${UI.selector('dia', 'Día de la semana', { ninguno: 'Sin día fijo', d0: 'Lunes', d1: 'Martes', d2: 'Miércoles', d3: 'Jueves', d4: 'Viernes', d5: 'Sábado', d6: 'Domingo' }, dia)}
      ${UI.campo('c-ejercicios', 'Ejercicios', `<textarea id="c-ejercicios" name="ejercicios" rows="8" spellcheck="false" placeholder="Press banca | 3x8">${UI.e(lineas)}</textarea>`, 'Uno por línea: nombre | series x repeticiones. Ejemplo: Press banca | 3x8. Si las repeticiones no las sabes, déjalas vacías: Press banca | 3x.')}
      ${UI.texto('nota', 'Nota (opcional)', d.nota, { max: 200, requerido: false })}`;
  },
  guardar(d, existente, { estado }) {
    const mismo = (a, b) => Util.normalizar(a) === Util.normalizar(b);
    const previos = existente ? existente.ejercicios : [];
    const ejercicios = String(d.ejercicios || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((linea) => {
      const m = linea.match(/^(.*?)\s*\|\s*(\d+)\s*[x×]\s*(\d*)\s*$/i);
      const nombre = (m ? m[1] : linea.split('|')[0]).trim();
      const n = m ? Math.max(1, Math.min(10, Number(m[2]))) : 3;
      const reps = m && m[3] !== '' ? Number(m[3]) : '';
      const previo = previos.find((p) => mismo(p.nombre, nombre));
      // Si no cambia ni el número de series ni las repeticiones de la primera, se conservan los pesos y repeticiones de antes.
      if (previo && previo.series.length === n && String(previo.series[0].reps) === String(reps)) {
        return { nombre: previo.nombre, series: previo.series.map((s) => ({ kg: s.kg, reps: s.reps })) };
      }
      return { nombre, series: Array.from({ length: n }, (_, i) => ({ kg: previo && previo.series[i] ? previo.series[i].kg : '', reps })) };
    }).filter((ej) => ej.nombre);
    const campos = { nombre: d.titulo.trim(), dia: /^d[0-6]$/.test(d.dia) ? Number(d.dia[1]) : null, ejercicios, nota: (d.nota || '').trim() };
    if (existente) { Object.assign(existente, campos); return 'Entrenamiento guardado actualizado.'; }
    if (!Array.isArray(estado.rutinas)) estado.rutinas = [];
    estado.rutinas.push({ id: Util.nuevoId(), ...campos });
    return `«${campos.nombre}» guardado.`;
  },
};

Formularios.peso = {
  titulo: 'Registrar peso',
  campos(d, { hoy, estado }) {
    const ultimo = [...estado.pesos].sort((a, b) => a.fecha.localeCompare(b.fecha)).pop();
    return UI.dosColumnas(
      UI.cantidad('kg', 'Peso (kg)', ultimo ? ultimo.kg : '', { min: 20, max: 300, paso: 0.1 }),
      UI.fecha('fecha', 'Fecha', hoy));
  },
  guardar(d, existente, { estado }) {
    const kg = Math.round(Number(d.kg) * 10) / 10;
    const mismoDia = estado.pesos.find((p) => p.fecha === d.fecha);
    if (mismoDia) mismoDia.kg = kg;
    else estado.pesos.push({ id: Util.nuevoId(), fecha: d.fecha, kg });
    return `Peso de ${Util.numero(kg, 1)} kg registrado.`;
  },
};

Formularios.objetivos = {
  titulo: 'Tus objetivos',
  campos(d, { estado }) {
    const o = estado.objetivos;
    const m = o.macros || {};
    return `
      ${UI.cantidad('entrenosSemana', 'Entrenos por semana', o.entrenosSemana, { min: 1, max: 7, paso: 1 })}
      ${UI.dosColumnas(UI.cantidad('kcalDia', 'Calorías al día (kcal)', o.kcalDia, { min: 800, max: 6000, paso: 50 }), UI.cantidad('pesoObjetivo', 'Peso objetivo (kg)', o.pesoObjetivo, { min: 20, max: 300, paso: 0.1 }))}
      <div class="campos-3">
        ${UI.cantidad('macroP', 'Proteínas (g/día)', m.p || '', { min: 0, max: 600, paso: 5, requerido: false })}
        ${UI.cantidad('macroC', 'Hidratos (g/día)', m.c || '', { min: 0, max: 1000, paso: 5, requerido: false })}
        ${UI.cantidad('macroG', 'Grasas (g/día)', m.g || '', { min: 0, max: 600, paso: 5, requerido: false })}
      </div>
      <p class="ayuda">Los macros vacíos usan un reparto de tus calorías: 25 % proteínas, 50 % hidratos y 25 % grasas. El plan de la semana y las sugerencias de comida se recalculan con estos valores.</p>`;
  },
  guardar(d, existente, { estado }) {
    const g = (v) => Math.max(0, Math.round(Number(v) || 0));
    const macros = { p: g(d.macroP), c: g(d.macroC), g: g(d.macroG) };
    estado.objetivos = {
      entrenosSemana: Math.round(Number(d.entrenosSemana)), kcalDia: Math.round(Number(d.kcalDia)),
      pesoObjetivo: Math.round(Number(d.pesoObjetivo) * 10) / 10,
      macros: macros.p || macros.c || macros.g ? macros : null,
    };
    return 'Objetivos actualizados.';
  },
};
