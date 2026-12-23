// Lo que se toca y se arrastra, compartido por las dos apps. Nada de esto cambia los datos: solo cómo se ven.
//   Explorar  gráficas que se recorren con el dedo, el ratón o las flechas ([data-explorar])
//   Filas     en táctil, editar y borrar se esconden tras «⋯» o deslizando la fila a la izquierda
//   Hoja      en el móvil, el diálogo se cierra arrastrándolo hacia abajo
//   Listas    al completar o borrar algo, el resto se desliza a su sitio en vez de saltar
const Gestos = (() => {
  const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SALIDA = 'cubic-bezier(.23, 1, .32, 1)';

  // ----- Explorar -----
  // <div data-explorar="id-de-la-lectura" role="slider"> con marcas dentro: data-x (0 a 1), data-g (dato grande),
  // data-t (texto) y data-n (nota). La marca más cercana se resalta y sus textos pasan a la lectura.
  const marcasDe = (zona) => [...zona.querySelectorAll('[data-x]')].sort((a, b) => a.dataset.x - b.dataset.x);
  const originales = new WeakMap();   // lo que decía la lectura antes de tocar nada

  function elegir(zona, marca) {
    const lectura = document.getElementById(zona.dataset.explorar);
    if (!lectura) return;
    if (!originales.has(lectura)) originales.set(lectura, lectura.innerHTML);
    zona.querySelectorAll('.elegida').forEach((x) => x.classList.remove('elegida'));
    document.querySelectorAll(`[data-par="${zona.id}"] .elegida`).forEach((x) => x.classList.remove('elegida'));
    if (!marca) { lectura.innerHTML = originales.get(lectura); zona.classList.remove('explorando'); return; }
    marca.classList.add('elegida');
    zona.classList.add('explorando');
    zona.style.setProperty('--cursor', `${marca.dataset.x * 100}%`);
    // Con textContent: los títulos los escribe el usuario.
    const partes = [['g', 'lec-g'], ['t', 'lec-t'], ['n', 'lec-n']].map(([k, clase]) => {
      const s = document.createElement('span');
      s.className = clase;
      s.textContent = marca.dataset[k] || '';
      return s;
    });
    lectura.replaceChildren(...partes);
    const todas = marcasDe(zona);
    zona.setAttribute('aria-valuenow', String(todas.indexOf(marca) + 1));
    zona.setAttribute('aria-valuetext', [marca.dataset.g, marca.dataset.t, marca.dataset.n].filter(Boolean).join(', '));
    // La misma cosa en la lista de al lado (los billetes de «Hoy»), a la vista.
    const par = document.querySelector(`[data-par="${zona.id}"] [data-i="${marca.dataset.i}"]`);
    if (par && marca.dataset.i) {
      par.classList.add('elegida');
      const lista = par.parentElement;
      lista.scrollTo({ left: par.offsetLeft - lista.offsetLeft - 16, behavior: sinMovimiento() ? 'auto' : 'smooth' });
    }
  }

  function masCercana(zona, clientX) {
    const r = zona.getBoundingClientRect();
    const x = (clientX - r.left) / r.width;
    return marcasDe(zona).reduce((a, b) => (!a || Math.abs(b.dataset.x - x) < Math.abs(a.dataset.x - x) ? b : a), null);
  }

  let explorando = null;
  document.addEventListener('pointerdown', (ev) => {
    const zona = ev.target.closest?.('[data-explorar]');
    if (!zona) return;
    explorando = ev.pointerId;
    zona.setPointerCapture(ev.pointerId);
    elegir(zona, masCercana(zona, ev.clientX));
  });
  document.addEventListener('pointermove', (ev) => {
    const zona = ev.target.closest?.('[data-explorar]');
    if (!zona || (ev.pointerType !== 'mouse' && ev.pointerId !== explorando)) return;
    const marca = masCercana(zona, ev.clientX);
    if (marca && !marca.classList.contains('elegida')) elegir(zona, marca);
  });
  const soltar = () => { explorando = null; };
  document.addEventListener('pointerup', soltar);
  document.addEventListener('pointercancel', soltar);
  // Al salir con el ratón vuelve lo de antes; con el dedo se queda lo último que se tocó.
  document.addEventListener('pointerout', (ev) => {
    const zona = ev.pointerType === 'mouse' && ev.target.closest?.('[data-explorar]');
    if (zona && !zona.contains(ev.relatedTarget)) elegir(zona, null);
  });
  document.addEventListener('focusout', (ev) => { if (ev.target.dataset?.explorar) elegir(ev.target, null); });
  document.addEventListener('keydown', (ev) => {
    const zona = ev.target.dataset?.explorar ? ev.target : null;
    if (!zona) return;
    const marcas = marcasDe(zona);
    const i = marcas.findIndex((m) => m.classList.contains('elegida'));
    const destino = {
      ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i < 0 ? marcas.length - 1 : i - 1, ArrowDown: i < 0 ? marcas.length - 1 : i - 1,
      Home: 0, End: marcas.length - 1,
    }[ev.key];
    if (destino === undefined || !marcas.length) return;
    ev.preventDefault();
    elegir(zona, marcas[Math.min(marcas.length - 1, Math.max(0, destino))]);
  });
  // Tocar un billete de «Hoy» lo señala en la línea del día.
  document.addEventListener('click', (ev) => {
    const item = ev.target.closest?.('[data-par] [data-i]');
    if (!item) return;
    const zona = document.getElementById(item.closest('[data-par]').dataset.par);
    const marca = zona?.querySelector(`[data-i="${item.dataset.i}"]`);
    if (marca) elegir(zona, marca.classList.contains('elegida') ? null : marca);
  });

  // ----- Filas: «⋯» y deslizar -----
  const abrirFila = (fila, abrir) => {
    document.querySelectorAll('.fila.abierta').forEach((x) => { if (x !== fila) abrirFila(x, false); });
    fila.classList.toggle('abierta', abrir);
    fila.querySelector(':scope > .fila-acciones > .mas-opciones')?.setAttribute('aria-expanded', String(abrir));
  };

  // Tras cada pintado: cada fila que se puede editar o borrar recibe su botón «⋯» (el CSS solo lo enseña en táctil).
  function preparar(raiz) {
    // La tira de billetes de «Hoy» empieza en lo siguiente, no en lo que ya pasó.
    const siguiente = raiz.querySelector('[data-siguiente]');
    if (siguiente) siguiente.parentElement.scrollLeft = siguiente.offsetLeft - siguiente.parentElement.offsetLeft - 60;
    raiz.querySelectorAll('.fila > .fila-acciones').forEach((acciones) => {
      const boton = acciones.querySelector('.boton-mini.editar, .boton-mini.borrar');
      if (!boton || acciones.querySelector('.mas-opciones')) return;
      const nombre = (boton.getAttribute('aria-label') || '').replace(/^[^:]*:\s*/, '');
      const mas = document.createElement('button');
      mas.type = 'button';
      mas.className = 'boton-mini mas-opciones';
      mas.setAttribute('aria-label', `Opciones: ${nombre}`);
      mas.setAttribute('aria-expanded', 'false');
      mas.innerHTML = UI.icono('opciones');
      acciones.append(mas);
    });
  }

  document.addEventListener('click', (ev) => {
    const mas = ev.target.closest?.('.mas-opciones');
    const fila = mas?.closest('.fila');
    if (fila) abrirFila(fila, !fila.classList.contains('abierta'));
  });

  let arrastre = null;   // { fila, x, y, activo }
  document.addEventListener('touchstart', (ev) => {
    if (ev.touches.length > 1) { arrastre = null; return; }
    const fila = ev.target.closest?.('.fila');
    if (!fila || !fila.querySelector(':scope > .fila-acciones > .mas-opciones') || ev.target.closest('input, select, [data-explorar]')) return;
    arrastre = { fila, x: ev.touches[0].clientX, y: ev.touches[0].clientY, dx: 0, activo: false };
  }, { passive: true });
  document.addEventListener('touchmove', (ev) => {
    if (!arrastre) return;
    const dx = ev.touches[0].clientX - arrastre.x;
    const dy = ev.touches[0].clientY - arrastre.y;
    if (!arrastre.activo) {
      if (Math.abs(dy) > 10) { arrastre = null; return; }   // está haciendo scroll
      if (Math.abs(dx) < 12) return;
      arrastre.activo = true;
      arrastre.fila.style.transition = 'none';
    }
    arrastre.dx = dx;
    // Con resistencia: la fila cede, pero cuesta más cuanto más se tira.
    if (!sinMovimiento()) arrastre.fila.style.transform = `translateX(${Math.sign(dx) * Math.min(72, 9 * Math.sqrt(Math.abs(dx)))}px)`;
  }, { passive: true });
  const finArrastre = () => {
    if (!arrastre) return;
    const { fila, dx, activo } = arrastre;
    arrastre = null;
    if (!activo) return;
    fila.style.transition = '';
    fila.style.transform = '';
    if (Math.abs(dx) > 36) abrirFila(fila, dx < 0);
  };
  document.addEventListener('touchend', finArrastre);
  document.addEventListener('touchcancel', finArrastre);

  // ----- Hoja: cerrar el diálogo arrastrando desde su parte de arriba -----
  function hoja(dialogo) {
    let gesto = null;
    const esHoja = () => matchMedia('(max-width: 719px)').matches;
    dialogo.addEventListener('pointerdown', (ev) => {
      if (gesto || !esHoja() || dialogo.scrollTop > 0 || ev.clientY - dialogo.getBoundingClientRect().top > 56) return;
      if (ev.target === dialogo ? ev.clientY < dialogo.getBoundingClientRect().top : ev.target.closest('button, input, select, textarea, a, label')) return;
      gesto = { id: ev.pointerId, y: ev.clientY, t: performance.now(), dy: 0 };
      dialogo.setPointerCapture(ev.pointerId);
      dialogo.style.transition = 'none';
    });
    // En táctil el navegador se quedaría el gesto para hacer scroll y cortaría el arrastre.
    dialogo.addEventListener('touchmove', (ev) => { if (gesto && ev.cancelable) ev.preventDefault(); }, { passive: false });
    dialogo.addEventListener('pointermove', (ev) => {
      if (!gesto || ev.pointerId !== gesto.id) return;
      const dy = ev.clientY - gesto.y;
      gesto.dy = dy;
      dialogo.style.transform = `translateY(${dy > 0 ? dy : -3 * Math.sqrt(-dy)}px)`;
    });
    const fin = (ev) => {
      if (!gesto || ev.pointerId !== gesto.id) return;
      const { dy, t } = gesto;
      gesto = null;
      dialogo.style.transition = '';
      dialogo.style.transform = '';
      // Cuenta la velocidad además de la distancia: un gesto rápido y corto también cierra.
      if (ev.type === 'pointerup' && (dy > 110 || (dy > 24 && dy / (performance.now() - t) > 0.5))) dialogo.close();
    };
    dialogo.addEventListener('pointerup', fin);
    dialogo.addEventListener('pointercancel', fin);
  }

  // ----- Listas: las filas se deslizan a su sitio nuevo (técnica FLIP) -----
  const claveDe = (fila) => {
    const id = fila.querySelector('[id^="chk-"], [id^="hoy-chk-"], [id^="ed-"], [id^="del-"]')?.id;
    const seccion = fila.closest('section')?.getAttribute('aria-labelledby') || '';
    return id ? `${seccion}/${id}` : '';
  };
  function medir(raiz) {
    const sitios = new Map();
    if (sinMovimiento()) return sitios;
    raiz.querySelectorAll('.lista > .fila').forEach((f) => {
      const c = claveDe(f);
      const r = f.getBoundingClientRect();
      if (c && r.bottom > 0 && r.top < innerHeight) sitios.set(c, r.top);
    });
    return sitios;
  }
  function deslizar(raiz, antes) {
    if (!antes.size) return;
    raiz.querySelectorAll('.lista > .fila').forEach((f) => {
      const y = antes.get(claveDe(f));
      if (y === undefined) return;
      const delta = y - f.getBoundingClientRect().top;
      if (Math.abs(delta) < 2 || Math.abs(delta) > innerHeight) return;
      f.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: 260, easing: SALIDA });
    });
  }

  return { preparar, hoja, medir, deslizar };
})();
