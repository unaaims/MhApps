// Viajes: presupuesto de un viaje, gastos por concepto y cuentas entre quienes viajan.
// Es una sección "escondida": se entra desde Finanzas y no ocupa sitio en la navegación.
Modulos.viajes = (() => {
  const { e, icono } = UI;
  const CONCEPTOS = { alojamiento: 'Alojamiento', transportes: 'Transportes', comida: 'Comida', compras: 'Compras' };
  const A_MEDIAS = 'medias';
  // Cómo se reparte un gasto entre quienes lo comparten.
  const MODOS = { iguales: 'Partes iguales', partes: 'Por partes (uno puede llevar más)', importes: 'Importes distintos' };
  // Monedas de un gasto. El viaje lleva sus cuentas en euros; un gasto en otra moneda se pasa con el cambio que pone el usuario.
  const DIVISAS = { EUR: '€', USD: '$', GBP: '£', MXN: 'MXN', JPY: '¥' };
  const NOMBRE_DIVISA = { EUR: 'Euros (€)', USD: 'Dólares (USD)', GBP: 'Libras (£)', MXN: 'Pesos mexicanos (MXN)', JPY: 'Yenes (¥)' };

  // El viaje abierto; si no hay ninguno, el último que no esté archivado.
  const viajeAbierto = ({ estado, ui }) => estado.viajes.find((v) => v.id === ui.viajeId) || null;
  const actual = (ctx) => viajeAbierto(ctx) || ctx.estado.viajes.filter((v) => !v.archivado).pop() || null;

  const cent = (n) => Math.round((Number(n) || 0) * 100);
  const euros = (centimos) => Util.euros(centimos / 100);
  const numero = (n) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 });
  const nombreDe = (viaje, id) => viaje.personas.find((p) => p.id === id)?.nombre;
  const modoDe = (g) => g.modo || (g.reparto ? 'importes' : 'iguales');

  // Reparte c céntimos en partes iguales; los que sobran van a los primeros.
  const repartirIguales = (c, n) => Array.from({ length: n }, (_, i) => Math.floor(c / n) + (i < c % n ? 1 : 0));

  // Reparte c céntimos en proporción a los pesos; el resto va a quien tenga la fracción mayor.
  function porPesos(c, pesos) {
    const W = pesos.reduce((a, b) => a + b, 0);
    if (!W) return repartirIguales(c, pesos.length);
    const exactas = pesos.map((w) => (c * w) / W);
    const base = exactas.map(Math.floor);
    const resto = c - base.reduce((a, b) => a + b, 0);
    exactas.map((x, i) => [x - base[i], i]).sort((a, b) => b[0] - a[0]).slice(0, resto).forEach(([, i]) => { base[i] += 1; });
    return base;
  }

  // Cuota de cada persona que comparte un gasto, en céntimos, según su modo de reparto.
  function cuotasDe(g, entre, c) {
    const modo = modoDe(g);
    if (modo === 'importes' && g.reparto && entre.every((id) => g.reparto[id] !== undefined)) return entre.map((id) => cent(g.reparto[id]));
    if (modo === 'partes' && g.pesos) return porPesos(c, entre.map((id) => Number(g.pesos[id]) || 0));
    return repartirIguales(c, entre.length);
  }

  // Todas las cuentas del viaje, en céntimos para no arrastrar decimales.
  //  - Quien paga un gasto lo adelanta para quienes lo comparten; cada cuota es lo que le toca.
  //  - Un gasto «a medias» ya lo pagó cada uno su cuota: no genera deudas.
  //  - Un pago registrado («pagos») mueve la deuda entre dos personas sin tocar los gastos.
  //  - «debe» guarda, par a par, lo que cada persona debe a cada otra; de ahí salen las deudas directas.
  //  - Los pagos simplificados son el mínimo de transferencias para quedar en paz.
  function cuentas(viaje) {
    const ids = viaje.personas.map((p) => p.id);
    const nombre = Object.fromEntries(viaje.personas.map((p) => [p.id, p.nombre]));
    const porConcepto = Object.fromEntries(Object.keys(CONCEPTOS).map((k) => [k, 0]));
    const pagado = Object.fromEntries(ids.map((id) => [id, 0]));
    const parte = Object.fromEntries(ids.map((id) => [id, 0]));
    const ajuste = Object.fromEntries(ids.map((id) => [id, 0]));
    const movs = Object.fromEntries(ids.map((id) => [id, []]));
    const debe = Object.fromEntries(ids.map((q) => [q, Object.fromEntries(ids.map((p) => [p, 0]))]));
    let total = 0;

    for (const g of viaje.gastos) {
      const c = cent(g.importe);
      total += c;
      if (g.concepto in porConcepto) porConcepto[g.concepto] += c;
      const entre = (g.entre || ids).filter((id) => ids.includes(id));
      if (!entre.length) continue;
      const cuotas = cuotasDe(g, entre, c);
      entre.forEach((id, i) => { parte[id] += cuotas[i]; movs[id].push({ tipo: 'parte', texto: g.detalle, importe: cuotas[i] }); });
      if (ids.includes(g.pago)) {
        pagado[g.pago] += c;
        movs[g.pago].push({ tipo: 'pago', texto: g.detalle, importe: c });
        entre.forEach((id, i) => { if (id !== g.pago) debe[id][g.pago] += cuotas[i]; });
      } else {
        entre.forEach((id, i) => { pagado[id] += cuotas[i]; movs[id].push({ tipo: 'medias', texto: g.detalle, importe: cuotas[i] }); });
      }
    }

    for (const pg of viaje.pagos || []) {
      if (!ids.includes(pg.de) || !ids.includes(pg.a)) continue;
      const c = cent(pg.importe);
      ajuste[pg.de] += c;   // quien pagó, debe menos
      ajuste[pg.a] -= c;    // quien cobró, le deben menos
      debe[pg.de][pg.a] -= c;
      movs[pg.de].push({ tipo: 'hecho', texto: `Pagó a ${nombre[pg.a]}`, importe: c });
      movs[pg.a].push({ tipo: 'hecho', texto: `Le pagó ${nombre[pg.de]}`, importe: c });
    }

    const personas = viaje.personas.map((p) => ({ ...p, pagado: pagado[p.id], parte: parte[p.id], saldo: pagado[p.id] - parte[p.id] + ajuste[p.id], movs: movs[p.id] }));
    const persona = (id) => personas.find((p) => p.id === id);

    // Pagos simplificados: quien más debe paga a quien más tiene que cobrar, hasta saldar.
    const deben = personas.filter((p) => p.saldo < 0).map((p) => ({ p, falta: -p.saldo })).sort((a, b) => b.falta - a.falta);
    const cobran = personas.filter((p) => p.saldo > 0).map((p) => ({ p, falta: p.saldo })).sort((a, b) => b.falta - a.falta);
    const pagos = [];
    let i = 0, j = 0;
    while (i < deben.length && j < cobran.length) {
      const importe = Math.min(deben[i].falta, cobran[j].falta);
      pagos.push({ de: deben[i].p, a: cobran[j].p, importe });
      deben[i].falta -= importe; cobran[j].falta -= importe;
      if (!deben[i].falta) i += 1;
      if (!cobran[j].falta) j += 1;
    }

    // Deudas directas: lo que cada par de personas se debe, tal como sale de los gastos, sin juntar nada.
    const directas = [];
    for (let x = 0; x < ids.length; x++) {
      for (let y = x + 1; y < ids.length; y++) {
        const a = ids[x], b = ids[y];
        const neto = debe[a][b] - debe[b][a];
        if (neto > 0) directas.push({ de: persona(a), a: persona(b), importe: neto });
        else if (neto < 0) directas.push({ de: persona(b), a: persona(a), importe: -neto });
      }
    }
    directas.sort((p, q) => q.importe - p.importe);

    const mayor = personas.length ? [...personas].sort((a, b) => b.pagado - a.pagado)[0] : null;
    return { total, porConcepto, personas, pagos, directas, mayor };
  }

  // Quién comparte un gasto y cómo, en una frase corta. Vacío si lo comparte todo el grupo por igual.
  function textoReparto(viaje, g) {
    const todos = viaje.personas.map((p) => p.id);
    const entre = (g.entre || todos).filter((id) => todos.includes(id));
    const modo = modoDe(g);
    if (!entre.length || (modo === 'iguales' && entre.length === todos.length)) return '';
    const nombres = entre.map((id) => nombreDe(viaje, id)).filter(Boolean);
    const como = modo === 'iguales' ? '' : modo === 'partes' ? ' (por partes)' : ' (importes distintos)';
    return `<span>·</span><span>Entre ${e(nombres.join(', '))}${como}</span>`;
  }

  // Motivo por el que no se puede borrar algo del viaje, o cadena vacía si se puede.
  function impedimento(viaje, lista, id) {
    if (lista === 'personas') {
      if (viaje.gastos.some((g) => g.pago === id)) {
        return `${nombreDe(viaje, id)} tiene gastos pagados. Cambia quién los pagó antes de quitarle del viaje.`;
      }
      if (viaje.gastos.some((g) => (g.entre || []).includes(id) || (g.reparto && id in g.reparto) || (g.pesos && id in g.pesos))) {
        return `${nombreDe(viaje, id)} comparte algún gasto. Quítale de ese gasto antes de quitarle del viaje.`;
      }
      if ((viaje.pagos || []).some((pg) => pg.de === id || pg.a === id)) {
        return `${nombreDe(viaje, id)} tiene pagos registrados. Bórralos antes de quitarle del viaje.`;
      }
    }
    return '';
  }

  const botonBorrar = (lista, id, nombre, mensaje, foco) =>
    `<button class="boton-mini borrar" id="del-${lista}-${id}" data-accion="borrar-anidado" data-lista="${lista}" data-id="${id}" data-msg="${e(mensaje)}" data-foco="${foco}" aria-label="Borrar: ${e(nombre)}">${icono('borrar')}</button>`;

  // Selector de viajes (los archivados también, marcados). Con un solo viaje no hace falta.
  function selector(estado, viaje) {
    if (estado.viajes.length < (viaje ? 2 : 1)) return '';
    return `
      <div class="ejemplos" role="group" aria-label="Elegir viaje">
        ${estado.viajes.map((v) => `<button class="pastilla" id="viaje-${v.id}" data-accion="elegir-viaje" data-id="${v.id}" aria-pressed="${!!viaje && v.id === viaje.id}">${e(v.nombre)}${v.archivado ? ' · archivado' : ''}</button>`).join('')}
      </div>`;
  }

  // Gráfico global: una sola barra repartida por conceptos, cada uno con su color.
  function resumen(viaje, c) {
    const presupuesto = cent(viaje.presupuesto);
    const base = Math.max(presupuesto, c.total) || 1;
    const claves = Object.keys(CONCEPTOS);
    const mayor = claves.filter((k) => c.porConcepto[k]).sort((a, b) => c.porConcepto[b] - c.porConcepto[a])[0];
    const frases = [];
    if (!c.total) frases.push('Aún no hay gastos. Apunta el primero con «Gasto».');
    else if (!presupuesto) frases.push('Este viaje no tiene presupuesto. Ponle uno en «Presupuesto» para ver cuánto te queda.');
    else if (c.total > presupuesto) frases.push(`Habéis superado el presupuesto en ${euros(c.total - presupuesto)}.`);
    else frases.push(`Quedan ${euros(presupuesto - c.total)} del presupuesto.`);
    if (mayor) frases.push(`Donde más se ha gastado es en ${CONCEPTOS[mayor].toLowerCase()}: ${euros(c.porConcepto[mayor])}.`);
    const descripcion = claves.map((k) => `${CONCEPTOS[k]} ${euros(c.porConcepto[k])}`).join(', ');
    return `
      <section class="tarjeta ancho" aria-labelledby="h-viaje-total">
        <div class="tarjeta-cabecera">
          <h2 id="h-viaje-total">Gastado en el viaje</h2>
          <button class="boton-texto" id="ed-viaje-${viaje.id}" data-accion="editar" data-form="viaje" data-id="${viaje.id}">${icono('editar')}Presupuesto</button>
        </div>
        <p class="cifra ${presupuesto && c.total > presupuesto ? 'vencida' : ''}">${euros(c.total)} ${presupuesto ? `<span class="cifra-nota">de ${euros(presupuesto)} presupuestados</span>` : ''}</p>
        <div class="barra-apilada" id="barra-viaje" role="img" aria-label="Reparto del gasto: ${e(descripcion)}">
          ${claves.map((k) => (c.porConcepto[k] ? `<span class="v-${k}" data-concepto="${k}" style="width:${((c.porConcepto[k] / base) * 100).toFixed(2)}%"></span>` : '')).join('')}
        </div>
        <ul class="leyenda-viaje">
          ${claves.map((k) => `
            <li class="v-${k}">
              <span class="punto-color" aria-hidden="true"></span>
              <span class="leyenda-nombre">${CONCEPTOS[k]}</span>
              <span class="importe">${euros(c.porConcepto[k])}</span>
              <span class="tenue">${c.total ? Math.round((c.porConcepto[k] / c.total) * 100) : 0} %</span>
            </li>`).join('')}
        </ul>
        <p class="consejo">${frases.join(' ')}</p>
      </section>`;
  }

  // Filtro por quien pagó y orden de la lista de gastos. Los totales por concepto no cambian.
  function gastosFiltrados(viaje, ui) {
    const f = ui.viajeFiltro || {};
    const lista = viaje.gastos.filter((g) => !f.persona || g.pago === f.persona);
    return [...lista].sort(f.orden === 'importe' ? (a, b) => b.importe - a.importe : (a, b) => b.fecha.localeCompare(a.fecha));
  }

  function controlesGastos(viaje, ui) {
    if (!viaje.gastos.length) return '';
    const f = ui.viajeFiltro || {};
    return `
      <div class="controles-viaje">
        <div class="ejemplos" role="group" aria-label="Ver los gastos de">
          <button class="pastilla" id="filtro-todos" data-accion="filtrar-viaje" aria-pressed="${!f.persona}">Todos</button>
          ${viaje.personas.map((p) => `<button class="pastilla" id="filtro-${p.id}" data-accion="filtrar-viaje" data-id="${p.id}" aria-pressed="${f.persona === p.id}">Pagó ${e(p.nombre)}</button>`).join('')}
        </div>
        <div class="ejemplos" role="group" aria-label="Ordenar gastos">
          <button class="pastilla" id="orden-fecha" data-accion="ordenar-viaje" data-orden="fecha" aria-pressed="${f.orden !== 'importe'}">Por fecha</button>
          <button class="pastilla" id="orden-importe" data-accion="ordenar-viaje" data-orden="importe" aria-pressed="${f.orden === 'importe'}">Por importe</button>
        </div>
      </div>`;
  }

  // Cada concepto con su barra (frente a su límite, si lo tiene) y, debajo, en qué se ha gastado.
  function porConcepto(viaje, c, ctx) {
    const lista = gastosFiltrados(viaje, ctx.ui);
    const bloques = Object.keys(CONCEPTOS).map((k) => {
      const gastado = c.porConcepto[k];
      const limite = cent(viaje.limites?.[k]);
      const exceso = limite > 0 && gastado > limite;
      const gastos = lista.filter((g) => g.concepto === k);
      const filas = gastos.map((g) => `
        <li class="fila">
          <div class="fila-cuerpo">
            <p class="fila-titulo"><span>${e(g.detalle)}</span><span class="importe">${Util.euros(Number(g.importe))}</span></p>
            <p class="fila-meta"><span>${nombreDe(viaje, g.pago) ? `Pagó ${e(nombreDe(viaje, g.pago))}` : viaje.personas.length > 1 ? 'A medias' : 'Sin repartir'}</span><span>·</span><span>${Util.fechaCorta(g.fecha)}${g.fecha === ctx.hoy ? ' · hoy' : ''}</span>${textoReparto(viaje, g)}${g.original ? `<span>·</span><span>${numero(g.original.importe)} ${DIVISAS[g.divisa] || g.divisa} (1 € = ${numero(g.original.cambio)})</span>` : ''}</p>
            ${g.nota ? `<p class="fila-nota">${e(g.nota)}</p>` : ''}
          </div>
          <div class="fila-acciones">
            ${UI.botonEditar('gastoViaje', g.id, g.detalle)}
            ${botonBorrar('gastos', g.id, g.detalle, 'Gasto eliminado.', 'btn-anadir')}
          </div>
        </li>`).join('');
      return `
        <div class="concepto v-${k}" id="concepto-${k}">
          <div class="concepto-cabecera">
            <h3><span class="punto-color" aria-hidden="true"></span>${CONCEPTOS[k]}</h3>
            <span class="importe ${exceso ? 'vencida' : ''}">${euros(gastado)}${limite ? ` <span class="tenue">/ ${euros(limite)}</span>` : ''}</span>
          </div>
          ${UI.barra(limite ? gastado / limite : (c.total ? gastado / c.total : 0), exceso)}
          ${filas ? `<ul class="lista">${filas}</ul>` : `<p class="ayuda concepto-vacio">${ctx.ui.viajeFiltro?.persona ? 'Nada de esta persona' : `Nada apuntado en ${CONCEPTOS[k].toLowerCase()}`}.</p>`}
        </div>`;
    }).join('');
    return UI.tarjeta({ id: 'viaje-conceptos', titulo: 'Gastos por concepto', accion: UI.botonAnadir('gastoViaje', 'Gasto'), cuerpo: controlesGastos(viaje, ctx.ui) + bloques });
  }

  const TEXTO_MOV = {
    pago: (m) => `Pagó «${e(m.texto)}»`,
    parte: (m) => `Le toca de «${e(m.texto)}»`,
    medias: (m) => `Pagó su parte de «${e(m.texto)}»`,
    hecho: (m) => e(m.texto),
  };

  function personas(viaje, c, ui) {
    const lista = c.personas.map((p) => `
      <li class="fila">
        <div class="fila-cuerpo">
          <p class="fila-titulo"><span>${e(p.nombre)}</span><span class="importe ${p.saldo < 0 ? 'vencida' : ''}">${p.saldo > 0 ? `Le deben ${euros(p.saldo)}` : p.saldo < 0 ? `Debe ${euros(-p.saldo)}` : 'En paz'}</span></p>
          <p class="fila-meta"><span>Ha pagado ${euros(p.pagado)}</span><span>·</span><span>Le toca ${euros(p.parte)}</span></p>
          ${p.movs.length ? `
            <details class="desplegable">
              <summary>Cómo sale su cuenta</summary>
              <ul class="movs">${p.movs.map((m) => `<li><span>${TEXTO_MOV[m.tipo](m)}</span><span class="importe">${euros(m.importe)}</span></li>`).join('')}</ul>
            </details>` : ''}
        </div>
        <div class="fila-acciones">
          ${UI.botonEditar('persona', p.id, p.nombre)}
          ${botonBorrar('personas', p.id, p.nombre, `${p.nombre} ya no está en el viaje.`, 'btn-anadir-persona')}
        </div>
      </li>`).join('');

    let cuerpo;
    if (!c.personas.length) {
      cuerpo = UI.vacio('Añade a quienes vais de viaje. Después podrás decir quién paga cada gasto y la app calcula cuánto os debéis.');
    } else if (c.personas.length === 1) {
      cuerpo = `<ul class="lista">${lista}</ul><p class="ayuda pie-tarjeta">Añade al menos otra persona para repartir los gastos.</p>`;
    } else {
      const directas = !!ui.viajeDirectas;
      const deudas = directas ? c.directas : c.pagos;
      const filas = deudas.map((x) => `
        <li>
          <span><b>${e(x.de.nombre)}</b> paga a <b>${e(x.a.nombre)}</b></span>
          <span class="importe">${euros(x.importe)}</span>
          <span class="acciones-pago">
            <button class="boton-pagar" id="pagado-${x.de.id}-${x.a.id}" data-accion="marcar-pagado" data-de="${x.de.id}" data-a="${x.a.id}" data-centimos="${x.importe}" aria-label="Marcar como pagado: ${e(x.de.nombre)} paga a ${e(x.a.nombre)}">Marcar pagado</button>
            <button class="boton-texto" data-accion="anadir" data-tipo="pagoViaje" data-de="${x.de.id}" data-a="${x.a.id}" data-importe="${(x.importe / 100).toFixed(2)}" aria-label="Pagar otro importe: ${e(x.de.nombre)} a ${e(x.a.nombre)}">Otro importe</button>
          </span>
        </li>`).join('');
      const registrados = (viaje.pagos || []).map((pg) => `
        <li class="fila">
          <div class="fila-cuerpo">
            <p class="fila-titulo"><span>${e(nombreDe(viaje, pg.de) || 'Alguien')} pagó a ${e(nombreDe(viaje, pg.a) || 'alguien')}</span><span class="importe">${Util.euros(Number(pg.importe))}</span></p>
            <p class="fila-meta"><span>${Util.fechaCorta(pg.fecha)}</span></p>
          </div>
          <div class="fila-acciones">${botonBorrar('pagos', pg.id, 'este pago', 'Pago deshecho.', 'btn-anadir-persona')}</div>
        </li>`).join('');
      cuerpo = `
        <ul class="lista">${lista}</ul>
        ${c.total ? `<p class="consejo" id="viaje-mayor">Quien más ha pagado: <b>${e(c.mayor.nombre)}</b>, ${euros(c.mayor.pagado)}.</p>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <h3 class="titulo-seccion subtitulo">${directas ? 'Deudas directas' : 'Para quedar en paz'}</h3>
          <button class="boton-texto" id="alternar-directas" data-accion="alternar-directas" aria-pressed="${directas}">${directas ? 'Ver pagos simplificados' : 'Ver deudas directas'}</button>
        </div>
        ${filas ? `<ul class="pagos" id="viaje-pagos">${filas}</ul>` : '<p class="ayuda" id="viaje-pagos">Nadie debe nada: estáis en paz.</p>'}
        <p class="ayuda pie-tarjeta">${directas ? 'Cada deuda sale de los gastos tal cual: nada se junta, así que puede haber más pagos.' : 'El mínimo de pagos para quedar en paz. Si quieres ver de dónde sale cada cifra, pulsa «Ver deudas directas».'}</p>
        ${registrados ? `<h3 class="titulo-seccion subtitulo">Pagos hechos</h3><ul class="lista" id="viaje-hechos">${registrados}</ul>` : ''}
        <p class="ayuda pie-tarjeta">Un gasto tiene a quien pagó y a quienes lo comparten. Si lo pagó una persona, cuenta como adelantado para quienes lo comparten. Si es «a medias», cada uno pagó ya su parte. Cuando hagáis un pago, márcalo: las cuentas se recalculan.</p>`;
    }
    return UI.tarjeta({ id: 'viaje-personas', titulo: 'Personas y cuentas', accion: UI.botonAnadir('persona', 'Persona'), cuerpo });
  }

  // ----- Texto para copiar y CSV para descargar -----
  function textoResumen(viaje, c) {
    const cabecera = `${viaje.nombre}: gastado ${euros(c.total)}${viaje.presupuesto ? ` de ${Util.euros(viaje.presupuesto)} presupuestados` : ''}.`;
    if (!c.pagos.length) return `${cabecera}\nNadie debe nada: estáis en paz.`;
    return [cabecera, 'Para quedar en paz:', ...c.pagos.map((x) => `- ${x.de.nombre} paga a ${x.a.nombre} ${euros(x.importe)}`)].join('\n');
  }

  async function copiarResumen(ctx) {
    const viaje = actual(ctx);
    if (!viaje) return;
    try {
      await navigator.clipboard.writeText(textoResumen(viaje, cuentas(viaje)));
      ctx.avisar('Resumen copiado. Pégalo donde os escribáis.');
    } catch {
      ctx.avisar('No se pudo copiar. Selecciona el texto a mano.');
    }
  }

  // Un CSV con separador «;» y decimales con coma (se abre bien en Excel en español).
  function exportarCsv(ctx) {
    const viaje = actual(ctx);
    if (!viaje) return;
    const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const fila = (arr) => arr.map(celda).join(';');
    const dec = (n) => (n === null || n === undefined || n === '' ? '' : Number(n).toFixed(2).replace('.', ','));
    const nombre = (id) => nombreDe(viaje, id) || '';
    const todos = viaje.personas.map((p) => p.id);
    const lineas = [fila(['fecha', 'detalle', 'concepto', 'pagó', 'comparte', 'cómo se reparte', 'importe (€)', 'moneda original', 'importe original', 'cambio (1 € =)', 'nota'])];
    for (const g of [...viaje.gastos].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
      const entre = (g.entre || todos).filter((id) => todos.includes(id));
      lineas.push(fila([
        g.fecha, g.detalle, CONCEPTOS[g.concepto] || g.concepto, nombre(g.pago) || 'A medias',
        entre.map(nombre).join(', '), MODOS[modoDe(g)] || '', dec(g.importe),
        g.original ? g.divisa : 'EUR', g.original ? dec(g.original.importe) : '', g.original ? dec(g.original.cambio) : '', g.nota || '',
      ]));
    }
    lineas.push('');
    lineas.push(fila(['fecha del pago', 'de', 'a', 'importe (€)']));
    for (const pg of viaje.pagos || []) lineas.push(fila([pg.fecha, nombre(pg.de), nombre(pg.a), dec(pg.importe)]));

    const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `viaje-${viaje.nombre.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}-${ctx.hoy}.csv`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    ctx.avisar('Gastos descargados en CSV.');
  }

  const volver = '<p><a class="enlace-volver" id="volver-finanzas" href="#/finanzas">← Volver a Finanzas</a></p>';

  function pintar(ctx) {
    const viaje = actual(ctx);
    if (!viaje) {
      return `
        ${UI.cabecera({ titulo: 'Viajes', subtitulo: 'Presupuesto y gastos compartidos', extra: volver, accion: UI.botonPrincipal('viaje', 'Viaje') })}
        ${selector(ctx.estado, null)}
        <section class="tarjeta">${UI.vacio(ctx.estado.viajes.length ? 'Todos tus viajes están archivados. Elige uno de la lista para verlo o restaurarlo.' : 'Aún no hay ningún viaje. Crea uno con «Viaje», ponle un presupuesto y empieza a apuntar gastos.')}</section>`;
    }
    const c = cuentas(viaje);
    return `
      ${UI.cabecera({ titulo: e(viaje.nombre), subtitulo: 'Viaje · presupuesto y gastos compartidos', extra: volver, accion: UI.botonPrincipal('gastoViaje', 'Gasto') })}
      ${selector(ctx.estado, viaje)}
      ${viaje.archivado ? `<p class="consejo">Este viaje está archivado. <button class="boton" id="restaurar-viaje" data-accion="archivar-viaje" data-archivar="0">Restaurar</button></p>` : ''}
      <div class="rejilla">
        ${resumen(viaje, c)}
        ${porConcepto(viaje, c, ctx)}
        ${personas(viaje, c, ctx.ui)}
        <div class="ancho fila-botones">
          <button class="boton" id="btn-anadir-viaje" data-accion="anadir" data-tipo="viaje">${icono('mas')}Nuevo viaje</button>
          <button class="boton" id="copiar-resumen" data-accion="copiar-resumen">Copiar resumen</button>
          <button class="boton" id="exportar-viaje" data-accion="exportar-viaje">Descargar gastos (CSV)</button>
          ${viaje.archivado ? '' : `<button class="boton" id="archivar-viaje" data-accion="archivar-viaje" data-archivar="1">Archivar viaje</button>`}
          <button class="boton boton-peligro" id="del-viajes-${viaje.id}" data-accion="borrar" data-col="viajes" data-id="${viaje.id}" data-msg="Viaje eliminado." data-foco="btn-anadir">Borrar este viaje</button>
        </div>
      </div>`;
  }

  return { pintar, actual, cuentas, impedimento, copiarResumen, exportarCsv, CONCEPTOS, MODOS, A_MEDIAS };
})();

// ----- Formularios de Viajes -----
Formularios.viaje = {
  nombre: 'viaje', coleccion: 'viajes',
  campos(d) {
    const limites = d.limites || {};
    return `
      ${UI.texto('titulo', 'Nombre del viaje', d.nombre, { marcador: 'Por ejemplo: Lisboa en mayo', max: 60 })}
      ${UI.cantidad('presupuesto', 'Presupuesto total (€)', d.presupuesto, { min: 0, paso: 1, requerido: false })}
      <p class="ayuda">Límite por concepto, si quieres ponerlo. Déjalo vacío para no limitarlo.</p>
      <div class="campos-2">
        ${Object.entries(Modulos.viajes.CONCEPTOS).map(([k, nombre]) => UI.cantidad(`lim-${k}`, `${nombre} (€)`, limites[k] || '', { min: 0, paso: 1, requerido: false })).join('')}
      </div>`;
  },
  guardar(d, existente, { estado, ui }) {
    const campos = {
      nombre: d.titulo,
      presupuesto: Math.max(0, Number(d.presupuesto) || 0),
      limites: Object.fromEntries(Object.keys(Modulos.viajes.CONCEPTOS).map((k) => [k, Math.max(0, Number(d[`lim-${k}`]) || 0)])),
    };
    if (existente) { Object.assign(existente, campos); return 'Viaje actualizado.'; }
    const viaje = { id: Util.nuevoId(), ...campos, personas: [], gastos: [], pagos: [] };
    estado.viajes.push(viaje);
    ui.viajeId = viaje.id;
    return `Viaje «${campos.nombre}» creado.`;
  },
};

Formularios.gastoViaje = {
  nombre: 'gasto del viaje',
  buscar: (id, ctx) => Modulos.viajes.actual(ctx)?.gastos.find((g) => g.id === id) || null,
  campos(d, ctx) {
    const viaje = Modulos.viajes.actual(ctx);
    const varios = viaje.personas.length > 1;
    const quien = { [Modulos.viajes.A_MEDIAS]: 'A medias (cada uno su parte)', ...Object.fromEntries(viaje.personas.map((p) => [p.id, `Pagó ${p.nombre}`])) };
    const todos = viaje.personas.map((p) => p.id);
    const entre = d.entre || todos;   // gasto nuevo: lo comparten todos; si ya existía, lo que tuviera
    const modo = d.modo || (d.reparto ? 'importes' : 'iguales');
    const divisa = d.divisa || 'EUR';
    const valor = (id) => (modo === 'importes' ? d.reparto?.[id] : d.pesos?.[id]) ?? '';
    const casillas = viaje.personas.map((p) => `
      <label class="marca-persona"><input class="casilla" type="checkbox" name="entre-${p.id}" value="1" ${entre.includes(p.id) ? 'checked' : ''}> <span>${Util.escapar(p.nombre)}</span></label>`).join('');
    const partes = viaje.personas.map((p) => UI.cantidad(`parte-${p.id}`, `${UI.e(p.nombre)} (${modo === 'importes' ? '€' : 'partes'})`, valor(p.id), { min: 0, paso: modo === 'importes' ? 0.01 : 1, requerido: false })).join('');
    const reparto = varios ? `
      <fieldset class="campo">
        <legend>Quién lo comparte</legend>
        <div class="marcas-personas">${casillas}</div>
      </fieldset>
      ${UI.selector('modo', 'Cómo se reparte', Modulos.viajes.MODOS, modo)}
      <details class="desplegable" ${modo !== 'iguales' ? 'open' : ''}>
        <summary>Partes o importes por persona</summary>
        <p class="ayuda">Partes: 2 partes significa el doble que 1. Importes: lo que le toca en euros, y deben sumar el importe del gasto. Con «Partes iguales» no hace falta rellenar nada.</p>
        <div class="campos-2">${partes}</div>
      </details>` : '';
    return `
      ${UI.texto('titulo', 'Para qué', d.detalle, { marcador: 'Por ejemplo: crema de sol', max: 80 })}
      ${UI.dosColumnas(
        UI.selector('concepto', 'Concepto', Modulos.viajes.CONCEPTOS, d.concepto || 'comida'),
        UI.cantidad('importe', 'Importe (€)', d.importe, { min: 0.01, paso: 0.01, requerido: false }))}
      ${UI.dosColumnas(
        UI.fecha('fecha', 'Fecha', d.fecha || ctx.hoy),
        varios ? UI.selector('pago', 'Quién pagó', quien, d.pago || Modulos.viajes.A_MEDIAS) : '')}
      ${UI.dosColumnas(
        UI.selector('divisa', 'Moneda del gasto', NOMBRE_DIVISA_FORM, divisa),
        UI.cantidad('importeOrig', 'Importe en esa moneda', d.original?.importe ?? '', { min: 0, paso: 0.01, requerido: false }))}
      ${UI.campo('c-cambio', 'Cambio: 1 € equivale a…', `<input id="c-cambio" name="cambio" type="number" inputmode="decimal" min="0" step="0.0001" value="${d.original?.cambio ?? ''}">`, 'Solo si el gasto es en otra moneda. Ejemplo: si 1 € son 1,10 dólares, escribe 1,10.')}
      ${UI.campo('c-nota', 'Nota (opcional)', `<textarea id="c-nota" name="nota" maxlength="300" rows="2">${Util.escapar(d.nota || '')}</textarea>`)}
      ${reparto}
      ${varios ? '' : '<p class="ayuda">Añade personas al viaje para indicar quién paga cada gasto y con quién se reparte.</p>'}`;
  },
  guardar(d, existente, ctx) {
    const viaje = Modulos.viajes.actual(ctx);
    const todos = viaje.personas.map((p) => p.id);
    const entre = viaje.personas.length > 1 ? todos.filter((id) => d[`entre-${id}`]) : todos;
    if (!entre.length) { ctx.avisar('Marca al menos a una persona que comparta el gasto.'); return false; }

    // El importe se apunta en euros, o en otra moneda con su cambio (1 € = X unidades).
    const divisa = d.divisa || 'EUR';
    let importe, original = null;
    if (divisa === 'EUR') importe = Number(d.importe);
    else {
      const orig = Number(d.importeOrig), cambio = Number(d.cambio);
      if (!(orig > 0 && cambio > 0)) { ctx.avisar(`Pon el importe en ${divisa} y cuántas unidades equivalen a 1 €.`); return false; }
      importe = orig / cambio;
      original = { importe: Math.round(orig * 100) / 100, cambio: Math.round(cambio * 10000) / 10000 };
    }
    const centimos = Math.round(importe * 100);
    if (!(centimos > 0)) { ctx.avisar('Pon un importe mayor que cero.'); return false; }

    // Cómo se reparte entre quienes lo comparten.
    const modo = viaje.personas.length > 1 ? (d.modo || 'iguales') : 'iguales';
    let reparto = null, pesos = null;
    if (modo === 'partes') {
      const valores = entre.map((id) => Number(d[`parte-${id}`]));
      if (valores.some((v) => !(v > 0))) { ctx.avisar('Pon las partes de cada persona que comparte el gasto (un número mayor que 0).'); return false; }
      pesos = Object.fromEntries(entre.map((id, i) => [id, valores[i]]));
    }
    if (modo === 'importes') {
      const rellenos = entre.filter((id) => d[`parte-${id}`] !== undefined && d[`parte-${id}`] !== '');
      if (rellenos.length !== entre.length) { ctx.avisar('Pon el importe de cada persona que comparte el gasto.'); return false; }
      const suma = entre.reduce((acc, id) => acc + Math.round(Number(d[`parte-${id}`]) * 100), 0);
      if (suma !== centimos) { ctx.avisar(`Los importes suman ${Util.euros(suma / 100)} y el gasto es de ${Util.euros(centimos / 100)}.`); return false; }
      reparto = Object.fromEntries(entre.map((id) => [id, Math.round(Number(d[`parte-${id}`]) * 100) / 100]));
    }

    const campos = {
      detalle: d.titulo, concepto: d.concepto, fecha: d.fecha,
      importe: centimos / 100,
      pago: d.pago || (existente ? existente.pago : Modulos.viajes.A_MEDIAS),
      entre, modo, reparto, pesos,
      nota: (d.nota || '').trim(),
      divisa, original,
    };
    if (existente) { Object.assign(existente, campos); return 'Gasto actualizado.'; }
    viaje.gastos.push({ id: Util.nuevoId(), ...campos });
    return `${Util.euros(campos.importe)} apuntados en ${Modulos.viajes.CONCEPTOS[campos.concepto].toLowerCase()}.`;
  },
};

const NOMBRE_DIVISA_FORM = { EUR: 'Euros (€)', USD: 'Dólares (USD)', GBP: 'Libras (£)', MXN: 'Pesos mexicanos (MXN)', JPY: 'Yenes (¥)' };

// Un pago entre dos personas: total o parcial. Lo abre «Otro importe» con quién paga y a quién prefilled.
Formularios.pagoViaje = {
  nombre: 'pago entre personas',
  campos(d, ctx) {
    const viaje = Modulos.viajes.actual(ctx);
    const nombres = Object.fromEntries(viaje.personas.map((p) => [p.id, p.nombre]));
    const ids = viaje.personas.map((p) => p.id);
    const previo = ctx.previo || {};
    const de = previo.de || ids[0];
    const a = previo.a || ids[1] || ids[0];
    return `
      <p class="ayuda">Un pago total o parcial entre dos personas. Las cuentas se recalculan y aparece en «Pagos hechos».</p>
      ${UI.dosColumnas(UI.selector('de', 'Quién paga', nombres, de), UI.selector('a', 'A quién', nombres, a))}
      ${UI.cantidad('importe', 'Importe (€)', previo.importe ?? '', { min: 0.01, paso: 0.01 })}`;
  },
  guardar(d, existente, ctx) {
    const viaje = Modulos.viajes.actual(ctx);
    if (d.de === d.a) { ctx.avisar('Elige a dos personas distintas.'); return false; }
    const centimos = Math.round(Number(d.importe) * 100);
    if (!(centimos > 0)) { ctx.avisar('Pon un importe mayor que cero.'); return false; }
    viaje.pagos = viaje.pagos || [];
    viaje.pagos.push({ id: Util.nuevoId(), de: d.de, a: d.a, importe: centimos / 100, fecha: ctx.hoy });
    return `Pago de ${Util.euros(centimos / 100)} registrado.`;
  },
};

Formularios.persona = {
  nombre: 'persona',
  buscar: (id, ctx) => Modulos.viajes.actual(ctx)?.personas.find((p) => p.id === id) || null,
  campos(d) {
    return UI.texto('titulo', 'Nombre', d.nombre, { marcador: 'Por ejemplo: Ana', max: 30 });
  },
  guardar(d, existente, ctx) {
    const viaje = Modulos.viajes.actual(ctx);
    const repetido = viaje.personas.some((p) => p !== existente && Util.normalizar(p.nombre) === Util.normalizar(d.titulo));
    if (repetido) { ctx.avisar(`Ya hay alguien llamado ${d.titulo} en este viaje.`); return false; }
    if (existente) { existente.nombre = d.titulo; return 'Nombre cambiado.'; }
    viaje.personas.push({ id: Util.nuevoId(), nombre: d.titulo });
    return `${d.titulo} se une al viaje.`;
  },
};
