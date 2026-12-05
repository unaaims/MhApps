// Figuras: ilustraciones propias de cómo se hace un ejercicio, dibujadas en SVG con un muñeco articulado.
// No hay imágenes de nadie: cada ejercicio es un patrón de movimiento (dos posturas, inicio y final) más el material
// (barra, mancuerna, polea, máquina…). Si hay una foto tuya del ejercicio (imagenes/ejercicios/), se enseña esa en su lugar.
//
// El muñeco mira a la derecha. Cada postura dice dónde está la cadera (o el hombro), cómo se inclina el tronco y a dónde van
// las manos y los pies; los codos y las rodillas salen solos (cinemática inversa de dos segmentos).
// Ángulos: 0° apunta abajo, 90° a la derecha, 180° arriba.
const Figuras = (() => {
  const W = 200, H = 150, SUELO = 136;
  const L = { torso: 40, cuello: 5, cabeza: 8.5, sup: 24, ant: 22, mus: 33, pier: 31, pie: 12 };
  const rad = (a) => (a * Math.PI) / 180;
  const mas = (p, a, l) => [p[0] + Math.sin(rad(a)) * l, p[1] + Math.cos(rad(a)) * l];
  const sum = (p, q) => [p[0] + q[0], p[1] + q[1]];
  const r1 = (n) => Math.round(n * 10) / 10;
  const marco = (torso) => { const u = [Math.sin(rad(torso)), Math.cos(rad(torso))]; return { u, n: [-u[1], u[0]] }; };   // u: hacia la cabeza; n: hacia delante
  const enMarco = (o, torso, a, b) => { const m = marco(torso); return [o[0] + m.u[0] * a + m.n[0] * b, o[1] + m.u[1] * a + m.n[1] * b]; };

  // Articulación intermedia de dos segmentos que van de a hasta b; «signo» elige hacia qué lado se dobla.
  function ik(a, b, l1, l2, signo) {
    const d = Math.min(l1 + l2 - 0.05, Math.max(Math.abs(l1 - l2) + 0.05, Math.hypot(b[0] - a[0], b[1] - a[1])));
    const base = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const ang = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const t = base + signo * ang;
    return { medio: [a[0] + Math.cos(t) * l1, a[1] + Math.sin(t) * l1], fin: [a[0] + Math.cos(base) * d, a[1] + Math.sin(base) * d] };
  }

  // Todas las articulaciones de una postura. «lejos» calcula el lado que queda detrás.
  function articular(p, lejos) {
    const { u, n } = marco(p.torso);
    const dx = lejos ? -5 : 0;
    let cadera = p.hombro ? [p.hombro[0] - u[0] * L.torso, p.hombro[1] - u[1] * L.torso] : p.cadera;
    cadera = [cadera[0] + dx * 0.4, cadera[1]];
    let hombro = [cadera[0] + u[0] * L.torso, cadera[1] + u[1] * L.torso];
    if (p.alzar) hombro = [hombro[0], hombro[1] - p.alzar];
    const cabeza = [hombro[0] + Math.sin(rad(p.torso + (p.cab || 0))) * (L.cuello + L.cabeza), hombro[1] + Math.cos(rad(p.torso + (p.cab || 0))) * (L.cuello + L.cabeza)];
    const brazo = (lejos && p.br2) || p.br;
    const pierna = (lejos && p.pn2) || p.pn;
    let codo, mano, rodilla, tobillo;
    if (brazo.ba) {
      codo = mas(hombro, brazo.ba[0], L.sup);
      mano = mas(codo, brazo.ba[1], L.ant);
    } else {
      const objetivo = brazo.mano ? [brazo.mano[0] + dx, brazo.mano[1]] : [hombro[0] + brazo.rel[0], hombro[1] + brazo.rel[1]];
      const r = ik(hombro, objetivo, L.sup, L.ant, brazo.codo || 1);
      codo = r.medio; mano = r.fin;
    }
    if (pierna.pa) {
      rodilla = mas(cadera, pierna.pa[0], L.mus);
      tobillo = mas(rodilla, pierna.pa[1], L.pier);
    } else {
      const r = ik(cadera, [pierna.pie[0] + dx, pierna.pie[1]], L.mus, L.pier, pierna.rod || -1);
      rodilla = r.medio; tobillo = r.fin;
    }
    const punta = mas(tobillo, p.pieAng === undefined ? 90 : p.pieAng, L.pie);
    return { cadera, hombro, cabeza, codo, mano, rodilla, tobillo, punta, u, n };
  }

  // ----- Material -----
  const c = (p, r, clase) => `<circle class="${clase}" cx="${r1(p[0])}" cy="${r1(p[1])}" r="${r}"/>`;
  const plato = (p, r = 10) => c(p, r, 'fig-equipo') + c(p, 2.4, 'fig-equipo-centro');
  const mancuerna = (p) => c(p, 6, 'fig-equipo') + c(p, 1.8, 'fig-equipo-centro');
  const kettlebell = (p) => `<path class="fig-equipo" d="M${r1(p[0] - 4)},${r1(p[1] + 1)} q4,-9 8,0" fill="none"/>${c([p[0], p[1] + 9], 8, 'fig-equipo')}`;
  const linea = (a, b, clase = 'fig-cable', ancho = '') => `<line class="${clase}" x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}"${ancho ? ` stroke-width="${ancho}"` : ''}/>`;
  const polea = (p) => c(p, 4.5, 'fig-equipo');
  const pila = (x, y, alto) => {
    const n = Math.floor((alto - 4) / 7);
    return `<rect class="fig-pila" x="${x}" y="${y}" width="14" height="${alto}" rx="2"/>${Array.from({ length: n }, (_, i) => linea([x + 2, y + 6 + i * 7], [x + 12, y + 6 + i * 7], 'fig-pila-linea')).join('')}`;
  };
  const pad = (a, b, ancho = 9) => linea(a, b, 'fig-banco', ancho);
  const pata = (x, y) => linea([x, y], [x, SUELO], 'fig-pata');
  const rail = (x) => linea([x, 4], [x, SUELO - 1], 'fig-rail', 2);
  const barra = (y, x1 = 20, x2 = 180) => linea([x1, y], [x2, y], 'fig-rail', 3);

  // Lo que se sujeta con la mano, según el material del ejercicio.
  function agarre(o, p) {
    if (o.equipo === 'mancuerna') return mancuerna(p);
    if (o.equipo === 'barra' || o.equipo === 'smith') return plato(p, 10);
    if (o.equipo === 'ez') return plato(p, 8);
    if (o.equipo === 'kettlebell') return kettlebell(p);
    if (o.equipo === 'maquina') return c(p, 3.4, 'fig-asa');
    return '';
  }
  // Asiento y respaldo de una máquina o banco con respaldo.
  function asiento(j, o = {}) {
    const { cadera: cd, hombro: h, u, n } = j;
    const fondo = [-n[0] * 11, -n[1] * 11];
    const baja = [cd[0] + fondo[0], cd[1] + fondo[1]];
    const alta = [h[0] + fondo[0] + u[0] * 8, h[1] + fondo[1] + u[1] * 8];
    return pad(baja, alta) + pad([cd[0] - 8, cd[1] + 11], [cd[0] + (o.largo || 20), cd[1] + 11]) + pata(cd[0] + 8, cd[1] + 11) + pata(baja[0] - 3, baja[1] + 6);
  }
  // Banco plano o inclinado en el que se tumba el muñeco.
  function banco(j, extra = 0) {
    const { cadera: cd, hombro: h, u, n } = j;
    const fondo = [-n[0] * 12, -n[1] * 12];
    const alto = [h[0] + fondo[0] + u[0] * (14 + extra), h[1] + fondo[1] + u[1] * (14 + extra)];
    const baja = [cd[0] + fondo[0], cd[1] + fondo[1]];
    return pad(baja, alto) + pad([cd[0] - 6, cd[1] + 12], [cd[0] + 26, cd[1] + 12]) + pata(cd[0] + 22, cd[1] + 12) + pata(alto[0] + 4, alto[1] + 5);
  }

  // ----- Patrones de movimiento -----
  // fases(o) → [inicio, final].  decora(o, j, fase, js) → { antes, despues }: material por detrás y por delante del muñeco.
  // lleva: qué articulación sigue la flecha del movimiento.
  const pies = (x, rod = -1) => ({ pie: [x, SUELO - 3], rod });
  const DEPIE = (x = 96) => ({ cadera: [x, 71], torso: 180, pn: pies(x + 4) });
  const SENTADO = (x = 92) => ({ cadera: [x, 102], torso: 178, pn: pies(x + 33) });
  const PATRONES = {};

  // Press en banco: plano, inclinado o declinado (o.inc = grados del respaldo; negativo = declinado) o en máquina sentado.
  PATRONES.press_banco = {
    lleva: 'mano',
    fases(o) {
      const inc = o.inc || 0;
      const torso = 270 - inc;
      const cadera = [124 + inc * 0.3, 100];
      const base = { cadera, torso, pn: pies(cadera[0] + 40) };
      return [
        { ...base, br: { rel: enMarco([0, 0], torso, -10, 15), codo: 1 } },
        { ...base, br: { rel: [0, -(L.sup + L.ant)] } },
      ];
    },
    decora: (o, j) => ({ antes: banco(j), despues: agarre(o, j.mano) }),
  };

  // Press de pecho en máquina o con agarre neutro, sentado y recto.
  PATRONES.press_pecho_sentado = {
    lleva: 'mano',
    fases() {
      const b = SENTADO(80);
      return [{ ...b, br: { rel: [8, 8], codo: 1 } }, { ...b, br: { rel: [L.sup + L.ant - 2, 5] } }];
    },
    decora: (o, j) => ({ antes: asiento(j) + c(j.mano, 3.6, 'fig-asa'), despues: '' }),
  };

  // Press por encima de la cabeza, sentado (por defecto) o de pie (o.depie).
  PATRONES.press_vertical = {
    lleva: 'mano',
    fases(o) {
      const b = o.depie ? DEPIE(96) : SENTADO(92);
      return [{ ...b, br: { rel: [8, -3], codo: 1 } }, { ...b, br: { rel: [3, -(L.sup + L.ant)] } }];
    },
    decora: (o, j) => ({ antes: o.equipo === 'maquina' && !o.depie ? asiento(j) : (o.depie ? '' : pad([j.cadera[0] - 8, j.cadera[1] + 11], [j.cadera[0] + 20, j.cadera[1] + 11]) + pata(j.cadera[0] + 8, j.cadera[1] + 11) + pad([j.cadera[0] - 12, j.cadera[1] - 4], [j.hombro[0] - 12, j.hombro[1] + 6]) + pata(j.cadera[0] - 12, j.cadera[1] - 4)), despues: o.equipo === 'smith' ? agarre(o, j.mano) : agarre(o, j.mano) }),
  };

  // Curl de bíceps de pie: codos pegados al cuerpo (barra, mancuernas, polea).
  PATRONES.curl_pie = {
    lleva: 'mano',
    fases() {
      const b = DEPIE(96);
      return [{ ...b, br: { ba: [4, 8] } }, { ...b, br: { ba: [4, 150] } }];
    },
    decora(o, j) {
      if (o.equipo === 'polea') return { antes: pila(176, 40, 90) + linea([176, 122], [172, 128]), despues: polea([172, 130]) + linea([172, 130], j.mano) };
      return { antes: '', despues: agarre(o, j.mano) };
    },
  };

  // Curl predicador sentado con el brazo apoyado en un cojín inclinado.
  PATRONES.curl_predicador = {
    lleva: 'mano',
    fases() {
      const b = { cadera: [86, 102], torso: 168, pn: pies(118) };
      return [{ ...b, br: { ba: [40, 34] } }, { ...b, br: { ba: [40, 168] } }];
    },
    decora(o, j) {
      const a = sum(j.hombro, [8, 4]);
      const b = sum(j.hombro, [30, 38]);
      return { antes: pad(a, b, 8) + pata(b[0] - 2, b[1]) + pad([j.cadera[0] - 8, j.cadera[1] + 11], [j.cadera[0] + 14, j.cadera[1] + 11]) + pata(j.cadera[0] + 4, j.cadera[1] + 11), despues: agarre(o, j.mano) };
    },
  };

  // Curl tumbado hacia atrás en banco inclinado, brazos colgando.
  PATRONES.curl_inclinado = {
    lleva: 'mano',
    fases() {
      const b = { cadera: [112, 102], torso: 235, pn: pies(146) };
      return [{ ...b, br: { ba: [4, 2] } }, { ...b, br: { ba: [4, 150] } }];
    },
    decora: (o, j) => ({ antes: banco(j), despues: agarre(o, j.mano) }),
  };

  // Extensión de tríceps en polea alta: codos pegados, antebrazos de arriba a abajo.
  PATRONES.triceps_polea = {
    lleva: 'mano',
    fases() {
      const b = DEPIE(92);
      return [{ ...b, br: { ba: [6, 112] } }, { ...b, br: { ba: [6, 4] } }];
    },
    decora(o, j) {
      return { antes: pila(172, 22, 100) + linea([179, 22], [179, 12]) + polea([160, 12]), despues: linea([160, 12], j.mano) + (o.cuerda ? c(j.mano, 3, 'fig-asa') : linea([j.mano[0] - 6, j.mano[1]], [j.mano[0] + 6, j.mano[1]], 'fig-rail', 3)) };
    },
  };

  // Extensión de tríceps por encima / tras la nuca: brazos arriba, antebrazos bajan detrás de la cabeza.
  PATRONES.triceps_nuca = {
    lleva: 'mano',
    fases(o) {
      const b = o.sentado ? SENTADO(92) : DEPIE(96);
      return [{ ...b, br: { ba: [188, 8] } }, { ...b, br: { ba: [188, 186] } }];
    },
    decora(o, j) {
      if (o.equipo === 'polea') return { antes: pila(10, 30, 96) + polea([26, 128]), despues: linea([26, 128], j.mano) };
      return { antes: '', despues: agarre(o, j.mano) };
    },
  };

  // Press francés tumbado: antebrazos bajan hacia la frente y suben.
  PATRONES.press_frances = {
    lleva: 'mano',
    fases() {
      const cadera = [124, 100];
      const b = { cadera, torso: 270, pn: pies(164) };
      return [{ ...b, br: { ba: [188, 262] } }, { ...b, br: { ba: [188, 186] } }];
    },
    decora: (o, j) => ({ antes: banco(j), despues: agarre(o, j.mano) }),
  };

  // Sentadilla con barra, goblet o en Smith (o.goblet, o.equipo).
  PATRONES.sentadilla = {
    lleva: 'cadera',
    fases(o) {
      const brazo = () => (o.goblet ? { rel: [12, 12], codo: 1 } : { rel: [-5, -2], codo: -1 });
      return [
        { cadera: [96, 70], torso: 178, pn: pies(100), br: brazo() },
        { cadera: [80, 98], torso: 142, pn: pies(102), br: brazo() },
      ];
    },
    decora(o, j) {
      if (o.goblet) return { antes: '', despues: o.equipo === 'kettlebell' ? kettlebell(j.mano) : mancuerna([j.mano[0], j.mano[1] - 2]) };
      const sobre = [j.hombro[0] - 3, j.hombro[1] - 2];
      if (o.equipo === 'maquina') return { antes: linea([48, 132], [76, 6], 'fig-rail', 3), despues: pad(sum(sobre, [-5, 0]), sum(sobre, [4, 3]), 10) };
      return { antes: o.equipo === 'smith' ? rail(sobre[0]) : '', despues: plato(sobre, 10) };
    },
  };

  // Peso muerto convencional y sumo (barra, kettlebell): de la barra en el suelo a estar de pie.
  PATRONES.peso_muerto = {
    lleva: 'cadera',
    fases(o) {
      const barraSuelo = [104, SUELO - 11];
      return [
        { cadera: [64, 100], torso: 117, pn: pies(96), br: { mano: barraSuelo, codo: 1 } },
        { cadera: [92, 72], torso: 178, pn: pies(100), br: { rel: [2, L.sup + L.ant], codo: 1 } },
      ];
    },
    decora: (o, j) => ({ antes: '', despues: o.equipo === 'kettlebell' ? kettlebell([j.mano[0], j.mano[1] - 8]) : plato(j.mano, 11) }),
  };

  // Peso muerto rumano / buenos días: la cadera va atrás con las piernas casi rectas.
  PATRONES.rumano = {
    lleva: 'cadera',
    fases(o) {
      return [
        { cadera: [92, 72], torso: 178, pn: pies(100), br: { rel: [2, L.sup + L.ant - 2], codo: 1 } },
        { cadera: [70, 78], torso: 100, pn: pies(96), br: { rel: [-2, L.sup + L.ant - 2], codo: 1 } },
      ];
    },
    decora: (o, j) => ({ antes: '', despues: agarre(o, j.mano) }),
  };

  // Remo inclinado (barra o mancuernas): el tronco inclinado, los codos suben hacia atrás.
  PATRONES.remo_inclinado = {
    lleva: 'mano',
    fases() {
      const b = { cadera: [68, 78], torso: 128, pn: pies(94) };
      return [{ ...b, br: { rel: [3, L.sup + L.ant - 2], codo: 1 } }, { ...b, br: { rel: [-9, 24], codo: -1 } }];
    },
    decora: (o, j) => ({ antes: '', despues: agarre(o, j.mano) }),
  };

  // Extensión de rodilla sentado en máquina (cuádriceps).
  PATRONES.extension_cuadriceps = {
    lleva: 'tobillo',
    fases() {
      const b = { cadera: [88, 96], torso: 172, br: { ba: [30, 100] } };
      return [{ ...b, pn: { pa: [87, 2] } }, { ...b, pn: { pa: [87, 84] } }];
    },
    decora: (o, j) => ({ antes: asiento(j, { largo: 34 }), despues: c(sum(j.tobillo, [-1, -5]), 4.5, 'fig-equipo') }),
  };


  // ----- Más patrones de movimiento -----
  const cama = (cadera, torso) => ({ cadera, torso, pn: pies(cadera[0] + 40) });

  // Aperturas tumbado en banco (mancuernas): de los brazos abiertos a juntarlos arriba.
  PATRONES.aperturas_banco = {
    lleva: 'mano',
    fases(o) {
      const inc = o.inc || 0;
      const b = cama([124 + inc * 0.3, 100], 270 - inc);
      return [{ ...b, br: { rel: enMarco([0, 0], 270 - inc, 4, 10), codo: 1 } }, { ...b, br: { rel: [0, -(L.sup + L.ant)] } }];
    },
    decora: (o, j) => ({ antes: banco(j), despues: agarre(o, j.mano) }),
  };

  // Aperturas en máquina (pec deck), sentado: los brazos se juntan delante del pecho.
  PATRONES.aperturas_maquina = {
    lleva: 'mano',
    fases() {
      const b = SENTADO(80);
      return [{ ...b, br: { rel: [2, 4], codo: 1 } }, { ...b, br: { rel: [L.sup + L.ant - 2, 8] } }];
    },
    decora: (o, j) => ({ antes: asiento(j) + c(j.mano, 3.6, 'fig-asa'), despues: '' }),
  };

  // Pullover tumbado: del brazo estirado por detrás de la cabeza a encima del pecho.
  PATRONES.pullover = {
    lleva: 'mano',
    fases(o) {
      if (o.equipo === 'maquina') {
        const s = { cadera: [88, 102], torso: 170, pn: pies(121) };
        return [{ ...s, br: { rel: [12, -(L.sup + L.ant - 2)] } }, { ...s, br: { rel: [20, 12], codo: 1 } }];
      }
      const b = cama([124, 100], 270);
      return [{ ...b, br: { rel: [-(L.sup + L.ant - 2), -8] } }, { ...b, br: { rel: [0, -(L.sup + L.ant)] } }];
    },
    decora: (o, j) => (o.equipo === 'maquina' ? { antes: asiento(j), despues: agarre(o, j.mano) } : { antes: banco(j, 20), despues: agarre(o, j.mano) }),
  };

  // Flexiones: manos en el suelo y cuerpo en línea recta.
  PATRONES.flexiones = {
    lleva: 'hombro',
    fases() {
      const manos = [132, SUELO - 3];
      const pose = (hy, torso) => ({ hombro: [132, hy], torso, br: { mano: manos, codo: 1 }, pn: { pa: [torso + 180, torso + 180] }, pieAng: 45 });
      return [pose(90, 108), pose(116, 96)];
    },
    decora: () => ({ antes: '', despues: '' }),
  };

  // Fondos en paralelas (o.inclinado para pecho): brazos estirados arriba, flexionados abajo.
  PATRONES.fondos = {
    lleva: 'hombro',
    fases(o) {
      const manos = [104, 76];
      const torso = o.inclinado ? 156 : 172;
      const pn = { pa: [12, -105] };
      return [
        { hombro: [104, 76 - (L.sup + L.ant) + 2], torso, br: { mano: manos, codo: 1 }, pn },
        { hombro: [104, 76 - 25], torso, br: { mano: manos, codo: 1 }, pn },
      ];
    },
    decora: () => ({ antes: linea([112, 76], [112, SUELO], 'fig-pata') + linea([92, 76], [116, 76], 'fig-rail', 3), despues: '' }),
  };

  // Elevaciones frontales: los brazos suben delante hasta la altura de los hombros.
  PATRONES.elevacion_frontal = {
    lleva: 'mano',
    fases() {
      const b = DEPIE(96);
      return [{ ...b, br: { rel: [5, L.sup + L.ant - 2], codo: -1 } }, { ...b, br: { rel: [L.sup + L.ant - 2, -3], codo: -1 } }];
    },
    decora: (o, j) => ({ antes: '', despues: agarre(o, j.mano) }),
  };

  // Face pull: de los brazos estirados hacia la polea a llevar las manos a la cara con los codos altos.
  PATRONES.face_pull = {
    lleva: 'mano',
    fases() {
      const b = DEPIE(78);
      return [{ ...b, br: { rel: [L.sup + L.ant - 2, -4], codo: 1 } }, { ...b, br: { rel: [14, -8], codo: -1 } }];
    },
    decora: (o, j) => ({ antes: pila(172, 24, 100) + polea([156, 40]), despues: linea([156, 40], j.mano) + c(j.mano, 3, 'fig-asa') }),
  };

  // Encogimientos de hombros: con los brazos colgando, los hombros suben hacia las orejas.
  PATRONES.encogimientos = {
    lleva: 'hombro',
    fases() {
      const b = DEPIE(96);
      return [{ ...b, br: { rel: [2, L.sup + L.ant - 2], codo: 1 } }, { ...b, alzar: 9, br: { rel: [2, L.sup + L.ant - 2], codo: 1 } }];
    },
    decora: (o, j) => ({ antes: '', despues: agarre(o, j.mano) }),
  };

  // Remo al mentón: de las manos en los muslos a los codos altos.
  PATRONES.remo_menton = {
    lleva: 'mano',
    fases() {
      const b = DEPIE(96);
      return [{ ...b, br: { rel: [5, L.sup + L.ant - 3], codo: 1 } }, { ...b, br: { rel: [12, -2], codo: -1 } }];
    },
    decora: (o, j) => ({ antes: '', despues: agarre(o, j.mano) }),
  };

  // Jalón al pecho sentado: de los brazos arriba a la barra en el pecho.
  PATRONES.jalon = {
    lleva: 'mano',
    fases() {
      const b = { cadera: [84, 102], torso: 168, pn: pies(116) };
      return [{ ...b, br: { rel: [16, -(L.sup + L.ant - 1)], codo: 1 } }, { ...b, br: { rel: [18, 6], codo: 1 } }];
    },
    decora(o, j) {
      const m = j.mano;
      return {
        antes: pad([j.cadera[0] + 4, j.cadera[1] - 12], [j.cadera[0] + 30, j.cadera[1] - 12]) + pad([j.cadera[0] - 8, j.cadera[1] + 11], [j.cadera[0] + 16, j.cadera[1] + 11]) + pata(j.cadera[0] + 4, j.cadera[1] + 11) + pila(20, 24, 100) + polea([118, 10]),
        despues: linea([118, 10], m) + linea([m[0] - 8, m[1]], [m[0] + 8, m[1]], 'fig-rail', 3),
      };
    },
  };

  // Dominadas: colgado de la barra, el cuerpo sube hasta que la barbilla pasa la barra.
  PATRONES.dominadas = {
    lleva: 'hombro',
    fases() {
      const manos = [114, 4];
      const pn = { pa: [6, -60] };
      return [
        { hombro: [104, 4 + L.sup + L.ant - 1], torso: 178, br: { mano: manos, codo: 1 }, pn, sinSuelo: true },
        { hombro: [104, 16], torso: 178, br: { mano: manos, codo: 1 }, pn, sinSuelo: true },
      ];
    },
    decora: () => ({ antes: barra(4, 40, 168), despues: '' }),
  };

  // Remo sentado en polea o máquina: de los brazos estirados a llevar los codos atrás.
  PATRONES.remo_sentado = {
    lleva: 'mano',
    fases() {
      const b = { cadera: [64, 102], torso: 178, pn: { pie: [124, SUELO - 3], rod: -1 } };
      return [{ ...b, br: { rel: [L.sup + L.ant - 2, 8], codo: 1 } }, { ...b, br: { rel: [6, 14], codo: 1 } }];
    },
    decora(o, j) {
      const y = j.hombro[1] + 10;
      const base = pad([j.cadera[0] - 8, j.cadera[1] + 11], [j.cadera[0] + 26, j.cadera[1] + 11]) + pata(j.cadera[0] + 8, j.cadera[1] + 11) + linea([134, 104], [134, 128], 'fig-rail', 3);
      if (o.equipo === 'maquina') return { antes: base, despues: c(j.mano, 3.6, 'fig-asa') };
      return { antes: base + pila(176, 30, 96) + polea([150, y]), despues: linea([150, y], j.mano) + linea([j.mano[0], j.mano[1] - 4], [j.mano[0], j.mano[1] + 4], 'fig-rail', 3) };
    },
  };

  // Remo con el pecho apoyado en un cojín (máquina o barra T).
  PATRONES.remo_apoyado = {
    lleva: 'mano',
    fases() {
      const b = { cadera: [70, 100], torso: 158, pn: pies(100) };
      return [{ ...b, br: { rel: [L.sup + L.ant - 8, 12], codo: 1 } }, { ...b, br: { rel: [4, 14], codo: 1 } }];
    },
    decora(o, j) {
      const a = enMarco(j.hombro, 158, -6, 11);
      const b = enMarco(j.hombro, 158, -26, 11);
      return { antes: pad(a, b, 8) + pata(b[0], b[1]) + pad([j.cadera[0] - 8, j.cadera[1] + 11], [j.cadera[0] + 12, j.cadera[1] + 11]) + pata(j.cadera[0], j.cadera[1] + 11), despues: agarre(o, j.mano) };
    },
  };

  // Curl femoral tumbado boca abajo: los talones suben hacia los glúteos.
  PATRONES.curl_femoral_tumbado = {
    lleva: 'tobillo',
    fases() {
      const b = { cadera: [100, 96], torso: 90, br: { rel: [16, 10], codo: 1 }, cab: -10 };
      return [{ ...b, pn: { pa: [272, 270] } }, { ...b, pn: { pa: [272, 196] } }];
    },
    decora: (o, j) => ({ antes: pad([34, 109], [158, 109]) + pata(44, 109) + pata(148, 109), despues: c(sum(j.tobillo, [2, -6]), 4.5, 'fig-equipo') }),
  };

  // Curl femoral sentado: las piernas bajan doblando la rodilla.
  PATRONES.curl_femoral_sentado = {
    lleva: 'tobillo',
    fases() {
      const b = { cadera: [76, 100], torso: 174, br: { rel: [14, 12], codo: 1 } };
      return [{ ...b, pn: { pa: [88, 84] } }, { ...b, pn: { pa: [88, 6] } }];
    },
    decora: (o, j) => ({ antes: asiento(j, { largo: 36 }), despues: c(sum(j.tobillo, [0, -6]), 4.5, 'fig-equipo') }),
  };

  // Elevación de gemelos de pie: de talón abajo a puntillas.
  PATRONES.gemelos = {
    lleva: 'tobillo',
    fases() {
      const b = DEPIE(96);
      const br = { rel: [2, L.sup + L.ant - 2], codo: 1 };
      return [
        { ...b, br, pn: { pie: [100, SUELO - 3], rod: -1 }, pieAng: 90 },
        { ...b, cadera: [96, 63], br, pn: { pie: [100, SUELO - 12], rod: -1 }, pieAng: 52 },
      ];
    },
    decora: (o, j) => ({ antes: o.escalon ? `<rect class="fig-pila" x="88" y="${SUELO - 8}" width="40" height="8" rx="2"/>` : '', despues: agarre(o, j.mano) }),
  };

  // Prensa de piernas en máquina: el asiento reclinado y la plataforma que se empuja.
  PATRONES.prensa = {
    lleva: 'tobillo',
    fases() {
      const b = { cadera: [68, 104], torso: 222, br: { rel: [12, 12], codo: 1 } };
      const dir = [Math.cos(rad(46)), -Math.sin(rad(46))];
      const pie = (l) => [b.cadera[0] + dir[0] * l, b.cadera[1] + dir[1] * l];
      return [{ ...b, pn: { pie: pie(40), rod: -1 }, pieAng: 138 }, { ...b, pn: { pie: pie(62), rod: -1 }, pieAng: 138 }];
    },
    decora(o, j) {
      const q = [Math.sin(rad(46)), Math.cos(rad(46))];
      const a = [j.tobillo[0] + 7, j.tobillo[1] - 3];
      const e = [a[0] - q[0] * 18, a[1] - q[1] * 18], f = [a[0] + q[0] * 18, a[1] + q[1] * 18];
      return { antes: linea([48, 128], [150, 14], 'fig-rail', 3) + pad(sum(j.cadera, [-6, 13]), enMarco(j.hombro, 222, 8, -12), 9) + pad(e, f, 6), despues: '' };
    },
  };

  // Zancada y sentadilla búlgara (o.banco): pierna delantera flexionada, la trasera atrás.
  PATRONES.zancada = {
    lleva: 'cadera',
    fases(o) {
      const brazo = { rel: [2, L.sup + L.ant - 2], codo: 1 };
      const atras = o.banco ? [52, SUELO - 3 - 30] : [58, SUELO - 3];
      const mk = (y, x) => ({ cadera: [x, y], torso: 178, br: brazo, pn: { pie: [124, SUELO - 3], rod: -1 }, pn2: { pie: atras, rod: -1 }, pieAng: 90 });
      return [mk(78, 92), mk(100, 92)];
    },
    decora: (o, j) => ({ antes: o.banco ? pad([28, SUELO - 3 - 22], [64, SUELO - 3 - 22], 9) + pata(34, SUELO - 3 - 22) + pata(58, SUELO - 3 - 22) : '', despues: agarre(o, j.mano) }),
  };

  // Puente de glúteo con la espalda en un banco (hip thrust) o en el suelo (o.suelo).
  PATRONES.puente_cadera = {
    lleva: 'cadera',
    fases(o) {
      const h = o.suelo ? [58, SUELO - 10] : [60, 98];
      const br = { rel: [8, 12], codo: 1 };
      const pn = { pie: [o.suelo ? 112 : 124, SUELO - 3], rod: -1 };
      return [{ hombro: h, torso: 246, br, pn }, { hombro: h, torso: o.suelo ? 288 : 280, br, pn }];
    },
    decora(o, j) {
      const encima = [j.cadera[0], j.cadera[1] - 9];
      const lastre = o.equipo === 'barra' ? plato(encima, 10) : o.equipo === 'mancuerna' ? mancuerna(encima) : o.equipo === 'kettlebell' ? kettlebell([encima[0] - 3, encima[1] - 7]) : '';
      return { antes: o.suelo ? '' : pad([36, 111], [78, 111], 9) + pata(42, 111) + pata(72, 111), despues: lastre };
    },
  };

  // Crunch en el suelo: el tronco se enrolla hacia las rodillas.
  PATRONES.crunch = {
    lleva: 'hombro',
    fases() {
      const pn = { pie: [152, SUELO - 3], rod: -1 };
      const br = { rel: [-12, -6], codo: -1 };
      return [{ cadera: [116, SUELO - 12], torso: 270, pn, br }, { cadera: [116, SUELO - 12], torso: 236, pn, br }];
    },
    decora: () => ({ antes: '', despues: '' }),
  };

  // Crunch en máquina sentado: el tronco se flexiona hacia delante contra la resistencia.
  PATRONES.crunch_maquina = {
    lleva: 'hombro',
    fases() {
      const b = { cadera: [90, 102], pn: pies(123), br: { rel: [10, 12], codo: 1 } };
      return [{ ...b, torso: 176 }, { ...b, torso: 140 }];
    },
    decora: (o, j) => ({ antes: asiento({ ...j, hombro: [j.cadera[0], j.cadera[1] - L.torso], u: [0, -1], n: [1, 0] }), despues: c(j.mano, 3.4, 'fig-asa') }),
  };

  // Elevación de piernas colgado de la barra: las piernas suben hasta la horizontal.
  PATRONES.elevacion_piernas = {
    lleva: 'tobillo',
    fases() {
      const br = { mano: [104, 4], codo: 1 };
      return [
        { hombro: [104, 4 + L.sup + L.ant - 1], torso: 178, br, pn: { pa: [4, 2] }, sinSuelo: true },
        { hombro: [104, 4 + L.sup + L.ant - 1], torso: 168, br, pn: { pa: [86, 82] }, sinSuelo: true },
      ];
    },
    decora: () => ({ antes: barra(4, 40, 168), despues: '' }),
  };

  // Plancha: cuerpo recto apoyado en antebrazos y puntas de los pies (una sola postura).
  PATRONES.plancha = {
    lleva: null,
    fases() {
      return [{ hombro: [128, SUELO - 22], torso: 98, br: { ba: [4, 88] }, pn: { pa: [281, 281] }, pieAng: 40 }];
    },
    decora: () => ({ antes: '', despues: '' }),
  };

  // Hiperextensiones en banco de 45°: el tronco baja y sube alineándose con las piernas.
  PATRONES.hiperextension = {
    lleva: 'hombro',
    fases() {
      const br = { rel: [8, 10], codo: 1 };
      const pn = { pie: [48, SUELO - 20], rod: -1 };
      return [{ cadera: [92, 76], torso: 62, br, pn, pieAng: 120 }, { cadera: [92, 76], torso: 112, br, pn, pieAng: 120 }];
    },
    decora: () => ({ antes: pad([82, 90], [102, 90], 9) + pata(92, 90) + linea([36, SUELO - 16], [64, SUELO - 16], 'fig-rail', 3) + pata(40, SUELO - 16), despues: '' }),
  };

  // Balanceo de kettlebell (swing): de entre las piernas a la altura de los hombros.
  PATRONES.swing = {
    lleva: 'mano',
    fases() {
      return [
        { cadera: [70, 84], torso: 124, pn: pies(96), br: { mano: [98, 100], codo: 1 } },
        { cadera: [96, 71], torso: 180, pn: pies(100), br: { rel: [L.sup + L.ant - 2, 2], codo: 1 } },
      ];
    },
    decora: (o, j) => ({ antes: '', despues: kettlebell(sum(j.mano, [0, 2])) }),
  };

  // Pájaros en máquina (pec deck inverso): de los brazos al frente a llevarlos hacia atrás.
  PATRONES.pajaros_maquina = {
    lleva: 'mano',
    fases() {
      const b = { cadera: [88, 102], torso: 184, pn: pies(121) };
      return [{ ...b, br: { rel: [L.sup + L.ant - 2, 6] } }, { ...b, br: { rel: [-6, 12], codo: -1 } }];
    },
    decora(o, j) {
      const a = enMarco(j.hombro, 184, -2, 12), b = enMarco(j.hombro, 184, -30, 12);
      return { antes: pad(a, b, 8) + pata(b[0], b[1]) + pad([j.cadera[0] - 8, j.cadera[1] + 11], [j.cadera[0] + 14, j.cadera[1] + 11]) + pata(j.cadera[0], j.cadera[1] + 11), despues: c(j.mano, 3.6, 'fig-asa') };
    },
  };

  // Crunch en polea de rodillas: el tronco se enrolla tirando de la cuerda.
  PATRONES.crunch_polea = {
    lleva: 'hombro',
    fases() {
      const pn = { pa: [0, 272] };
      const br = { rel: [12, -8], codo: -1 };
      const cadera = [92, SUELO - 33];
      return [{ cadera, torso: 176, pn, br }, { cadera, torso: 126, pn, br }];
    },
    decora: (o, j) => ({ antes: pila(172, 10, 100) + polea([138, 6]), despues: linea([138, 6], j.mano) + c(j.mano, 3, 'fig-asa') }),
  };

  // Rueda abdominal: de rodillas, la rueda rueda hacia delante y el cuerpo se estira.
  PATRONES.rueda_abdominal = {
    lleva: 'mano',
    fases() {
      const pn = { pa: [0, 272] };
      const cadera = [94, SUELO - 33];
      return [{ cadera, torso: 122, pn, br: { mano: [132, SUELO - 7], codo: 1 } }, { cadera, torso: 97, pn, br: { mano: [168, SUELO - 7], codo: 1 } }];
    },
    decora: (o, j) => ({ antes: '', despues: c(j.mano, 7, 'fig-equipo') }),
  };

  // Curl concentrado sentado: el codo apoyado en el muslo.
  PATRONES.curl_concentrado = {
    lleva: 'mano',
    fases() {
      const b = { cadera: [82, 102], torso: 138, pn: pies(116) };
      return [{ ...b, br: { ba: [20, 12] } }, { ...b, br: { ba: [20, 160] } }];
    },
    decora: (o, j) => ({ antes: pad([j.cadera[0] - 8, j.cadera[1] + 11], [j.cadera[0] + 14, j.cadera[1] + 11]) + pata(j.cadera[0] + 4, j.cadera[1] + 11), despues: agarre(o, j.mano) }),
  };

  // ----- Dibujo -----
  const seg = (a, b, w, clase) => `<line class="${clase}" x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke-width="${w}"/>`;
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // Flecha curva de a hasta b: lo que se mueve entre el inicio y el final.
  function flechaSvg(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const largo = Math.hypot(dx, dy);
    if (largo < 8) return '';
    const ctrl = [(a[0] + b[0]) / 2 - (dy / largo) * largo * 0.18, (a[1] + b[1]) / 2 + (dx / largo) * largo * 0.18];
    const tx = b[0] - ctrl[0], ty = b[1] - ctrl[1];
    const tl = Math.hypot(tx, ty) || 1;
    const d = [tx / tl, ty / tl];
    const q = [-d[1], d[0]];
    const punta = [b, [b[0] - d[0] * 7 + q[0] * 3.6, b[1] - d[1] * 7 + q[1] * 3.6], [b[0] - d[0] * 7 - q[0] * 3.6, b[1] - d[1] * 7 - q[1] * 3.6]];
    return `<path class="fig-flecha" d="M${r1(a[0])},${r1(a[1])} Q${r1(ctrl[0])},${r1(ctrl[1])} ${r1(b[0])},${r1(b[1])}" fill="none"/><polygon class="fig-flecha-punta" points="${punta.map((p) => `${r1(p[0])},${r1(p[1])}`).join(' ')}"/>`;
  }

  function dibujar(p, o, deco, flecha) {
    const m = new Set(o.musculos || []);
    const j = articular(p, false), k = articular(p, true);
    const t = (cond) => (cond ? 'fig-musculo' : 'fig-cuerpo');
    const muslo = ['cuadriceps', 'isquios', 'aductores', 'abductores'].some((x) => m.has(x));
    const lejos = seg(k.cadera, k.rodilla, 12, 'fig-lejos') + seg(k.rodilla, k.tobillo, 9.5, 'fig-lejos') + seg(k.tobillo, k.punta, 6, 'fig-lejos')
      + seg(k.hombro, k.codo, 8.5, 'fig-lejos') + seg(k.codo, k.mano, 7.5, 'fig-lejos');
    const pierna = seg(j.cadera, j.rodilla, 12, t(muslo)) + seg(j.rodilla, j.tobillo, 9.5, t(m.has('gemelos'))) + seg(j.tobillo, j.punta, 6, 'fig-cuerpo');
    const arriba = ['pecho', 'espalda', 'trapecio'].some((x) => m.has(x));
    const abajo = ['abdomen', 'lumbar'].some((x) => m.has(x));
    const torso = seg(j.cadera, j.hombro, 15, 'fig-cuerpo')
      + (arriba ? seg(lerp(j.cadera, j.hombro, 0.42), lerp(j.cadera, j.hombro, 1), 15, 'fig-musculo') : '')
      + (abajo ? seg(lerp(j.cadera, j.hombro, 0), lerp(j.cadera, j.hombro, 0.58), 15, 'fig-musculo') : '');
    const cabeza = seg(j.hombro, lerp(j.hombro, j.cabeza, 0.6), 6, 'fig-cuerpo') + c(j.cabeza, L.cabeza, 'fig-cuerpo');
    const brazo = seg(j.hombro, j.codo, 8.5, t(m.has('biceps') || m.has('triceps'))) + seg(j.codo, j.mano, 7.5, t(m.has('antebrazo'))) + c(j.mano, 3.6, 'fig-cuerpo');
    const resalte = (m.has('hombros') ? c(j.hombro, 8.6, 'fig-musculo') : '') + (m.has('gluteos') ? c(j.cadera, 9, 'fig-musculo') : '');
    return { dentro: `${deco.antes || ''}${lejos}${pierna}${torso}${cabeza}${brazo}${resalte}${deco.despues || ''}${flecha}`, suelo: !p.sinSuelo };
  }

  // ----- Figuras de frente: brazos y piernas que se abren a los lados -----
  // brazo: grados desde la vertical (0 abajo, 90 horizontal, 180 arriba), uno o dos (izquierdo, derecho).
  // sep: abertura de las piernas (grados de pie; píxeles sentado). sentado: muslos hacia el espectador.
  function articularFrente(p) {
    const cy = p.cy || 74;
    const hy = cy - 38;
    const de = (v, i) => (Array.isArray(v) ? v[i] : v);
    const lado = (s, i) => {
      const hombro = [100 + s * 15, hy];
      const ang = de(p.brazo, i);
      const codo = [hombro[0] + s * Math.sin(rad(ang)) * L.sup, hombro[1] + Math.cos(rad(ang)) * L.sup];
      const af = p.antebrazo === undefined ? ang : de(p.antebrazo, i);
      const mano = [codo[0] + s * Math.sin(rad(af)) * L.ant, codo[1] + Math.cos(rad(af)) * L.ant];
      const cad = [100 + s * 7, cy];
      let rod, tob;
      if (p.sentado) {
        rod = [100 + s * (13 + p.sep), cy + 6];
        tob = [rod[0] + s * 3, SUELO - 3];
      } else {
        rod = [cad[0] + s * Math.sin(rad(p.sep)) * L.mus, cad[1] + Math.cos(rad(p.sep)) * L.mus];
        tob = [rod[0] + s * Math.sin(rad(p.sep)) * L.pier, rod[1] + Math.cos(rad(p.sep)) * L.pier];
      }
      return { hombro, codo, mano, cad, rod, tob };
    };
    return { cy, hy, I: lado(-1, 0), D: lado(1, 1), cabeza: [100, hy - L.cuello - L.cabeza] };
  }

  function dibujarFrente(p, o, deco, flecha) {
    const j = articularFrente(p);
    const m = new Set(o.musculos || []);
    const t = (cond) => (cond ? 'fig-musculo' : 'fig-cuerpo');
    const muslo = ['cuadriceps', 'isquios', 'aductores', 'abductores', 'gluteos'].some((x) => m.has(x));
    const piernas = ['I', 'D'].map((k) => seg(j[k].cad, j[k].rod, 12, t(muslo)) + seg(j[k].rod, j[k].tob, 9.5, t(m.has('gemelos'))) + seg(j[k].tob, [j[k].tob[0] + (k === 'I' ? -8 : 8), j[k].tob[1]], 5, 'fig-cuerpo')).join('');
    const cm = [100, j.cy], ch = [100, j.hy];
    const arriba = ['pecho', 'espalda', 'trapecio'].some((x) => m.has(x));
    const abajo = ['abdomen', 'lumbar'].some((x) => m.has(x));
    const torso = seg(cm, ch, 26, 'fig-cuerpo') + (arriba ? seg(lerp(cm, ch, 0.45), ch, 26, 'fig-musculo') : '') + (abajo ? seg(cm, lerp(cm, ch, 0.55), 26, 'fig-musculo') : '');
    const cabeza = seg(ch, lerp(ch, j.cabeza, 0.6), 6, 'fig-cuerpo') + c(j.cabeza, L.cabeza, 'fig-cuerpo');
    const brazos = ['I', 'D'].map((k) => seg(j[k].hombro, j[k].codo, 8.5, t(m.has('biceps') || m.has('triceps'))) + seg(j[k].codo, j[k].mano, 7.5, t(m.has('antebrazo'))) + c(j[k].mano, 3.6, 'fig-cuerpo')).join('');
    const hombros = m.has('hombros') ? c(j.I.hombro, 8.6, 'fig-musculo') + c(j.D.hombro, 8.6, 'fig-musculo') : '';
    return { dentro: `${deco.antes || ''}${piernas}${torso}${cabeza}${brazos}${hombros}${deco.despues || ''}${flecha}`, suelo: true };
  }

  // Elevaciones laterales (mancuernas o una mano en polea): los brazos suben hasta la horizontal.
  PATRONES.elevacion_lateral = {
    vista: 'frente',
    lleva: 'D',
    fases() {
      const b = { cy: 74, sep: 3 };
      return [{ ...b, brazo: 5 }, { ...b, brazo: 86, antebrazo: 80 }];
    },
    decora(o, j) {
      if (o.equipo === 'polea') return { antes: polea([102, SUELO - 6]), despues: linea([102, SUELO - 6], j.D.mano) + c(j.D.mano, 3, 'fig-asa') };
      return { antes: '', despues: agarre(o, j.I.mano) + agarre(o, j.D.mano) };
    },
  };

  // Cruce de poleas: de los brazos abiertos y altos a juntar las manos delante, abajo.
  PATRONES.cruce_poleas = {
    vista: 'frente',
    lleva: 'D',
    fases() {
      const b = { cy: 76, sep: 6 };
      return [{ ...b, brazo: 128, antebrazo: 112 }, { ...b, brazo: 28, antebrazo: -10 }];
    },
    decora: (o, j) => ({ antes: pila(6, 22, 100) + pila(180, 22, 100) + polea([24, 10]) + polea([176, 10]), despues: linea([24, 10], j.I.mano) + linea([176, 10], j.D.mano) + c(j.I.mano, 3, 'fig-asa') + c(j.D.mano, 3, 'fig-asa') }),
  };

  // Abducción / aducción de cadera en máquina, sentado: las piernas se abren (o se cierran, con o.aduccion).
  PATRONES.abduccion_maquina = {
    vista: 'frente',
    lleva: 'D',
    fases(o) {
      const b = { cy: 100, sentado: true, brazo: [10, 10], antebrazo: [34, 34] };
      const [a, z] = o.aduccion ? [20, 1] : [1, 20];
      return [{ ...b, sep: a }, { ...b, sep: z }];
    },
    decora(o, j) {
      const almohada = (k) => { const s = k === 'I' ? -1 : 1; return pad([j[k].rod[0] + s * 7, j[k].rod[1] - 10], [j[k].rod[0] + s * 7, j[k].rod[1] + 14], 6); };
      return { antes: pad([80, 111], [120, 111], 9) + pata(100, 111) + almohada('I') + almohada('D'), despues: '' };
    },
  };

  // Cuánto ocupa lo dibujado (para encuadrarlo): recorre los elementos del SVG y recoge sus extremos.
  function limites(texto) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const punto = (x, y, m = 0) => { x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m); };
    for (const [, tipo, attrs] of texto.matchAll(/<(line|circle|rect|polygon|path)\b([^>]*?)\/?>/g)) {
      const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
      const n = (k) => parseFloat(a[k]);
      if (tipo === 'line') { const m = (parseFloat(a['stroke-width']) || 1) / 2; punto(n('x1'), n('y1'), m); punto(n('x2'), n('y2'), m); }
      else if (tipo === 'circle') punto(n('cx'), n('cy'), n('r') + 1);
      else if (tipo === 'rect') { punto(n('x'), n('y')); punto(n('x') + n('width'), n('y') + n('height')); }
      else if (tipo === 'polygon') for (const p of a.points.split(' ')) { const [px, py] = p.split(',').map(Number); punto(px, py, 1); }
      else if (tipo === 'path' && /^M[\d.,-]+ Q/.test(a.d || '')) { const nums = a.d.match(/-?[\d.]+/g).map(Number); for (let i = 0; i + 1 < nums.length; i += 2) punto(nums[i], nums[i + 1], 1); }
    }
    return { x0, y0, x1, y1 };
  }

  // Encuadre común a las dos posturas, con la misma proporción en todos los ejercicios.
  function encuadre(dibujos) {
    const b = dibujos.map((d) => limites(d.dentro)).reduce((a, c) => ({ x0: Math.min(a.x0, c.x0), y0: Math.min(a.y0, c.y0), x1: Math.max(a.x1, c.x1), y1: Math.max(a.y1, c.y1) }));
    if (dibujos.some((d) => d.suelo)) b.y1 = Math.max(b.y1, SUELO + 3);
    const margen = 9;
    let w = Math.max(b.x1 - b.x0 + 2 * margen, 120), h = Math.max(b.y1 - b.y0 + 2 * margen, 108);
    const razon = 200 / 184;
    if (w / h > razon) h = w / razon; else w = h * razon;
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    return { x: r1(cx - w / 2), y: r1(cy - h / 2), w: r1(w), h: r1(h) };
  }

  // Una de las dos posturas (0 = inicio, 1 = final) de un patrón, con el material y los músculos de ese ejercicio.
  function svg(patron, fase, o = {}, nombre = 'Cómo se hace el ejercicio') {
    const P = PATRONES[patron];
    if (!P) return '';
    const fases = P.fases(o);
    const dibujos = fases.map((f, k) => {
      const frente = P.vista === 'frente';
      const j = frente ? articularFrente(f) : articular(f, false);
      const deco = P.decora ? P.decora(o, j, k) : {};
      let flecha = '';
      if (k === 1 && P.lleva) {
        const antes = frente ? articularFrente(fases[0])[P.lleva].mano : articular(fases[0], false)[P.lleva];
        flecha = flechaSvg(antes, frente ? j[P.lleva].mano : j[P.lleva]);
      }
      return frente ? dibujarFrente(f, o, deco, flecha) : dibujar(f, o, deco, flecha);
    });
    const i = Math.min(fase, fases.length - 1);
    const caja = encuadre(dibujos);
    const suelo = dibujos[i].suelo ? `<line class="fig-suelo" x1="${caja.x}" y1="${SUELO}" x2="${r1(caja.x + caja.w)}" y2="${SUELO}"/>` : '';
    return `<svg class="fig" viewBox="${caja.x} ${caja.y} ${caja.w} ${caja.h}" role="img" aria-label="${nombre}: ${i === 0 ? 'posición inicial' : 'posición final'}" xmlns="http://www.w3.org/2000/svg">${suelo}${dibujos[i].dentro}</svg>`;
  }

  const fases = (patron, o = {}) => (PATRONES[patron] ? PATRONES[patron].fases(o) : []);
  const existe = (patron) => !!PATRONES[patron];
  const patrones = () => Object.keys(PATRONES);

  return { svg, fases, existe, patrones, PATRONES, L, W, H, SUELO, articular, ik, plato, mancuerna, kettlebell, linea, pila, pad, pata, rail, barra, agarre, asiento, banco, c, mas, sum, r1, marco, enMarco, pies, DEPIE, SENTADO };
})();
