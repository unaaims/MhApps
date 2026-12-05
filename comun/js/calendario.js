// Eventos del calendario (Notion Calendar). Llegan del PC, que guarda una foto del calendario en
// datos/calendario.json; cada navegador conserva la última para mostrarla sin conexión.
// Es común: MhVida lo enseña en el Inicio y MhFitness lo usa para elegir el menú de Dietas
// (clases y partidos). Las dos lo leen del PC, ninguna se lo pide a la otra.
const Calendario = (() => {
  const CLAVE = 'mvo:calendario:v1';
  const estado = { eventos: [], actualizado: '' };

  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    if (guardado && Array.isArray(guardado.eventos)) Object.assign(estado, guardado);
  } catch { /* se parte de cero */ }

  // Devuelve true si ha cambiado algo respecto a lo que había.
  async function cargar() {
    if (!Servidor.disponible) return false;
    try {
      const r = await Servidor.pedir('api/calendario');
      if (!r.ok) return false;
      const d = await r.json();
      if (!Array.isArray(d.eventos) || d.actualizado === estado.actualizado) return false;
      estado.eventos = d.eventos;
      estado.actualizado = d.actualizado || '';
      try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch { /* nada */ }
      return true;
    } catch {
      return false;
    }
  }

  // Convierte un evento creado en la app al formato del calendario. En la app solo tienen hora de
  // inicio: se les supone una hora de duración para saber cuándo dejar de mostrarlos.
  function deLaApp(ev) {
    const [h, m] = ev.hora.split(':').map(Number);
    const fin = h >= 23 ? '23:59' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    return {
      id: `app:${ev.id}`, titulo: ev.titulo, inicio: `${ev.fecha}T${ev.hora}`, fin: `${ev.fecha}T${fin}`,
      todoElDia: false, calendario: 'Mi agenda', color: ev.area, lugar: '', propio: true,
    };
  }

  // Próximos días con algo, cada uno con sus elementos en orden. Las clases de un día van juntas
  // en un solo elemento { clases: [...] }; el resto son { evento }.
  // "propios" son los eventos creados en la app, que se intercalan con los de Notion Calendar.
  function proximos(hoy, hhmm, dias, propios = []) {
    const ahora = `${hoy}T${hhmm}`;
    const limite = Util.sumarDias(hoy, dias);
    const porDia = new Map();
    const apuntar = (fecha, e) => { if (!porDia.has(fecha)) porDia.set(fecha, []); porDia.get(fecha).push(e); };

    for (const e of [...estado.eventos, ...propios.map(deLaApp)]) {
      if (e.todoElDia) {
        if (e.fin < hoy || e.inicio > limite) continue;
        apuntar(e.inicio < hoy ? hoy : e.inicio, e);          // lo que ya está en curso se enseña hoy
      } else {
        const fecha = e.inicio.slice(0, 10);
        if (e.fin <= ahora || fecha > limite) continue;        // lo terminado ya no sale
        apuntar(fecha, e);
      }
    }

    return [...porDia.keys()].sort().map((fecha) => {
      const delDia = porDia.get(fecha);
      const clases = delDia.filter((e) => e.clase).sort((a, b) => a.inicio.localeCompare(b.inicio));
      const elementos = delDia.filter((e) => !e.clase).map((e) => ({ evento: e, orden: e.todoElDia ? '' : e.inicio }));
      if (clases.length) elementos.push({ clases, orden: clases[0].inicio });
      elementos.sort((a, b) => a.orden.localeCompare(b.orden));
      return { fecha, elementos };
    });
  }

  const clasesDe = (fecha) => estado.eventos.filter((e) => e.clase && e.inicio.slice(0, 10) === fecha).sort((a, b) => a.inicio.localeCompare(b.inicio));

  return { estado, cargar, proximos, clasesDe };
})();
