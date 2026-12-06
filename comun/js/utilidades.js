// Utilidades de fecha, texto y formato. Sin estado.
// Las fechas se manejan como cadenas ISO "AAAA-MM-DD" para que no dependan de la zona del navegador.
const Util = (() => {
  const escapar = (texto) =>
    String(texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // Los id se pintan dentro de atributos HTML (data-id="…"). Los datos pueden venir de otro dispositivo (el PC) o de
  // una copia .json, así que un id con comillas o < > podría colar código en la página (XSS). Al cargar el estado,
  // cualquier «id» (también los de dentro de listas, como las personas de un viaje) que no sea un texto o número
  // sencillo se sustituye por uno nuevo.
  const ID_SEGURO = /^[^\s"'<>&`\\]{1,120}$/u;   // sin espacios, comillas, < > & ni barras invertidas
  const idSeguro = (id) => (typeof id === 'number' && Number.isFinite(id)) || (typeof id === 'string' && ID_SEGURO.test(id));
  function limpiarIds(valor, profundidad = 0) {
    if (!valor || typeof valor !== 'object' || profundidad > 12) return valor;
    if (Array.isArray(valor)) { valor.forEach((x) => limpiarIds(x, profundidad + 1)); return valor; }
    for (const [k, v] of Object.entries(valor)) {
      if ((k === 'id' || /Id$/.test(k)) && v != null && v !== '' && !idSeguro(v)) valor[k] = nuevoId();
      else if (v && typeof v === 'object') limpiarIds(v, profundidad + 1);
    }
    return valor;
  }
  const dos = (n) => String(n).padStart(2, '0');

  // ----- Zonas horarias -----
  function zonaValida(zona) {
    try { new Intl.DateTimeFormat('es-ES', { timeZone: zona }); return true; } catch { return false; }
  }
  function zonaDelNavegador() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid'; } catch { return 'Europe/Madrid'; }
  }
  function zonasDisponibles() {
    try { return Intl.supportedValuesOf('timeZone'); } catch {
      return ['Europe/Madrid', 'Atlantic/Canary', 'Europe/London', 'Europe/Paris', 'America/Mexico_City', 'America/Bogota', 'America/Argentina/Buenos_Aires', 'America/New_York', 'UTC'];
    }
  }
  // Fecha y hora actuales en la zona indicada.
  function ahoraEn(zona, instante = new Date()) {
    const p = {};
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(instante).forEach((x) => { p[x.type] = x.value; });
    return { iso: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), hhmm: `${p.hour}:${p.minute}` };
  }

  // ----- Aritmética de fechas -----
  const aFecha = (iso) => new Date(iso + 'T12:00:00Z');
  function sumarDias(iso, dias) {
    const f = aFecha(iso);
    f.setUTCDate(f.getUTCDate() + dias);
    return f.toISOString().slice(0, 10);
  }
  const diasEntre = (desde, hasta) => Math.round((aFecha(hasta) - aFecha(desde)) / 86400000);
  const inicioSemana = (iso) => sumarDias(iso, -((aFecha(iso).getUTCDay() + 6) % 7)); // lunes
  const mesDe = (iso) => iso.slice(0, 7);
  function sumarMeses(mes, n) {
    const [a, m] = mes.split('-').map(Number);
    const f = new Date(Date.UTC(a, m - 1 + n, 1));
    return `${f.getUTCFullYear()}-${dos(f.getUTCMonth() + 1)}`;
  }
  function diasDelMes(mes) {
    const [a, m] = mes.split('-').map(Number);
    return new Date(Date.UTC(a, m, 0)).getUTCDate();
  }
  // Próxima fecha en la que cae un día del mes (hoy incluido).
  function proximoDia(dia, hoy) {
    const mes = Number(hoy.slice(8)) <= dia ? mesDe(hoy) : sumarMeses(mesDe(hoy), 1);
    return `${mes}-${dos(Math.min(dia, diasDelMes(mes)))}`;
  }

  // ----- Formato -----
  const formato = (opciones) => new Intl.DateTimeFormat('es-ES', { ...opciones, timeZone: 'UTC' });
  const fmtLarga = formato({ weekday: 'long', day: 'numeric', month: 'long' });
  const fmtCompleta = formato({ day: 'numeric', month: 'long', year: 'numeric' });
  const fmtCorta = formato({ day: 'numeric', month: 'short' });
  const fmtDia = formato({ weekday: 'long' });
  const fmtMes = formato({ month: 'long', year: 'numeric' });

  const fechaLarga = (iso) => fmtLarga.format(aFecha(iso));
  const fechaCompleta = (iso) => fmtCompleta.format(aFecha(iso));
  const fechaCorta = (iso) => fmtCorta.format(aFecha(iso));
  const nombreMes = (mes) => fmtMes.format(aFecha(mes + '-01'));

  // "hoy", "mañana", "el jueves", "hace 2 días", "el 24 nov".
  function relativa(iso, hoy) {
    const n = diasEntre(hoy, iso);
    if (n === 0) return 'hoy';
    if (n === 1) return 'mañana';
    if (n === -1) return 'ayer';
    if (n < 0) return `hace ${-n} días`;
    if (n <= 6) return `el ${fmtDia.format(aFecha(iso))}`;
    return `el ${fechaCorta(iso)}`;
  }
  // "Hoy", "Mañana", "En 4 días", "Hace 2 días".
  function plazo(iso, hoy) {
    const n = diasEntre(hoy, iso);
    if (n === 0) return 'Hoy';
    if (n === 1) return 'Mañana';
    if (n === -1) return 'Ayer';
    return n > 0 ? `En ${n} días` : `Hace ${-n} días`;
  }

  function saludo(hora) {
    if (hora >= 6 && hora < 14) return 'Buenos días';
    if (hora >= 14 && hora < 21) return 'Buenas tardes';
    return 'Buenas noches';
  }

  const fmtEuros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  const fmtEurosEnteros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const euros = (importe) => (Number.isInteger(importe) ? fmtEurosEnteros : fmtEuros).format(importe);
  const numero = (n, decimales = 0) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: decimales, minimumFractionDigits: decimales }).format(n);
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  // Tamaño de un archivo para leerlo de un vistazo: «820 KB», «2,4 MB».
  const tamano = (bytes) => (bytes < 1024 ? `${bytes} B`
    : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB`
      : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);
  const limitar = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n || 0));

  // ----- Texto -----
  const normalizar = (texto) => String(texto ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  // Busca en un texto la fecha que más parece un vencimiento.
  // Prefiere la que va tras palabras como "vence", "caduca" o "válido hasta"; si no, la única fecha futura.
  function detectarVencimiento(texto, hoy) {
    const plano = normalizar(texto);
    const halladas = [];
    const valida = (a, m, d) => a > 1990 && a < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= diasDelMes(`${a}-${dos(m)}`);
    for (const c of plano.matchAll(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\b/g)) {
      const [d, m, a] = [Number(c[1]), Number(c[2]), Number(c[3])];
      if (valida(a, m, d)) halladas.push({ iso: `${a}-${dos(m)}-${dos(d)}`, pos: c.index });
    }
    for (const c of plano.matchAll(new RegExp(`\\b(\\d{1,2}) de (${MESES.join('|')})(?: del?)? (\\d{4})\\b`, 'g'))) {
      const [d, m, a] = [Number(c[1]), MESES.indexOf(c[2]) + 1, Number(c[3])];
      if (valida(a, m, d)) halladas.push({ iso: `${a}-${dos(m)}-${dos(d)}`, pos: c.index });
    }
    if (!halladas.length) return '';
    const conPista = halladas.find((f) => /(venc|caduc|valid[oa]|expira|hasta el|renovaci|fin de)/.test(plano.slice(Math.max(0, f.pos - 60), f.pos)));
    if (conPista) return conPista.iso;
    const futuras = halladas.filter((f) => f.iso >= hoy);
    return futuras.length === 1 ? futuras[0].iso : '';
  }

  // Las apps empiezan vacías. Con «mvo:ejemplo» = '1' en este navegador (lo ponen las pruebas) arrancan, y se
  // restablecen, con datos de ejemplo para ver cómo funcionan.
  const conEjemplo = () => { try { return localStorage.getItem('mvo:ejemplo') === '1'; } catch { return false; } };

  return {
    escapar, nuevoId, idSeguro, limpiarIds, zonaValida, zonaDelNavegador, zonasDisponibles, ahoraEn,
    sumarDias, diasEntre, inicioSemana, mesDe, sumarMeses, diasDelMes, proximoDia,
    fechaLarga, fechaCompleta, fechaCorta, nombreMes, relativa, plazo, saludo,
    euros, numero, plural, tamano, limitar, normalizar, detectarVencimiento, conEjemplo,
  };
})();
