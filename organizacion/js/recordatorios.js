// Recordatorios diarios (medicación, hábitos…): se repiten cada día y se marcan como hechos día a día.
// Los avisos al dispositivo solo salen mientras la app está abierta o se acaba de usar: un navegador no puede
// despertarse solo a la hora que toca sin un servidor que le envíe el aviso.
const Recordatorios = (() => {
  const GRACIA = 15;        // minutos que se dejan pasar de la hora antes de avisar
  const REPETIR = 30;       // minutos entre un aviso y el siguiente
  const MAX_AVISOS = 3;     // por día
  const CLAVE_AVISOS = 'mvo:rec-avisos:v1';

  const minutos = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  const idHecho = (id, fecha) => `${id}|${fecha}`;

  // Los de un día, por hora, con si están hechos.
  function delDia(estado, fecha) {
    return (estado.recordatorios || [])
      .filter((r) => r.activo !== false)
      .map((r) => ({ ...r, hecho: (estado.recordatoriosHechos || []).some((h) => h.id === idHecho(r.id, fecha)) }))
      .sort((a, b) => a.hora.localeCompare(b.hora) || a.titulo.localeCompare(b.titulo));
  }

  function marcar(estado, id, fecha, hecho) {
    if (!Array.isArray(estado.recordatoriosHechos)) estado.recordatoriosHechos = [];
    const clave = idHecho(id, fecha);
    const i = estado.recordatoriosHechos.findIndex((h) => h.id === clave);
    if (hecho && i < 0) { estado.recordatoriosHechos.push({ id: clave, rec: id, fecha }); retirar(); }
    if (!hecho && i >= 0) estado.recordatoriosHechos.splice(i, 1);
  }

  // Los de hoy cuya hora ya pasó y siguen sin hacerse.
  const atrasados = (estado, hoy, ahora) => delDia(estado, hoy).filter((r) => !r.hecho && r.hora < ahora);

  // ----- Avisos del dispositivo -----
  const permiso = () => ('Notification' in window ? Notification.permission : 'no-disponible');
  const estadoAvisos = () => ({ granted: 'activados', denied: 'bloqueados', default: 'pendiente' }[permiso()] || 'no-disponible');

  async function activarAvisos() {
    if (!('Notification' in window)) return 'no-disponible';
    try { await Notification.requestPermission(); } catch { /* el navegador no deja preguntar */ }
    return estadoAvisos();
  }

  // Retira de la pantalla de avisos el recordatorio que ya no hace falta (porque se marcó, aquí o en otro dispositivo).
  async function retirar() {
    try {
      const registro = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
      if (!registro) return;
      for (const n of await registro.getNotifications({ tag: 'mvo-recordatorios' })) n.close();
    } catch { /* sin avisos que retirar */ }
  }

  async function mostrar(titulo, cuerpo) {
    const opciones = { body: cuerpo, tag: 'mvo-recordatorios', renotify: true, icon: 'iconos/icono-192.png', badge: 'iconos/icono-192.png' };
    try {
      const registro = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
      if (registro) return registro.showNotification(titulo, opciones);
    } catch { /* se prueba el aviso normal */ }
    try { new Notification(titulo, opciones); } catch { /* sin avisos */ }
  }

  function leerAvisos(hoy) {
    try { const a = JSON.parse(localStorage.getItem(CLAVE_AVISOS) || '{}'); return a.fecha === hoy ? a : { fecha: hoy, n: 0, ultimo: -999 }; } catch { return { fecha: hoy, n: 0, ultimo: -999 }; }
  }

  // Avisa de lo que sigue sin hacerse pasada la hora (con margen), hasta tres veces al día.
  function comprobar(obtenerContexto) {
    if (estadoAvisos() !== 'activados') return;
    const { estado, hoy, hhmm } = obtenerContexto();
    const ahora = minutos(hhmm);
    const tarde = atrasados(estado, hoy, hhmm).filter((r) => ahora - minutos(r.hora) >= GRACIA);
    if (!tarde.length) { retirar(); return; }   // nada pendiente: si quedaba un aviso a la vista, se quita
    const registro = leerAvisos(hoy);
    if (registro.n >= MAX_AVISOS || (registro.n > 0 && ahora - registro.ultimo < REPETIR)) return;
    registro.n += 1; registro.ultimo = ahora;
    try { localStorage.setItem(CLAVE_AVISOS, JSON.stringify(registro)); } catch { /* sin almacenamiento: puede repetir el aviso */ }
    mostrar('Recordatorio pendiente', tarde.map((r) => `${r.titulo} (${r.hora})`).join(' · '));
  }

  function iniciar(obtenerContexto) {
    const mirar = () => comprobar(obtenerContexto);
    setInterval(mirar, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) mirar(); });
    mirar();
  }

  return { delDia, marcar, atrasados, estadoAvisos, activarAvisos, iniciar, comprobar, minutos };
})();
