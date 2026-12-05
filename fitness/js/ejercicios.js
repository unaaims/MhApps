// Ejercicios: la biblioteca de ejercicios, con sus músculos, el material y cómo se hace.
// Cada ejercicio usa un patrón de movimiento de js/figuras.js, que dibuja sus dos posturas (inicio y final) con un muñeco.
// Los nombres siguen el estilo de Symmetry («Press De Banca Inclinado (Mancuerna)»): así los entrenamientos importados
// encuentran su ficha sin tocar nada.
// Si hay fotos o gifs tuyos en imagenes/ejercicios/ (los pone herramientas/poner_imagen_ejercicio.py), se enseñan en lugar del dibujo.
const Ejercicios = (() => {
  const GRUPOS = {
    pecho: 'Pecho', espalda: 'Espalda', hombros: 'Hombros', biceps: 'Bíceps', triceps: 'Tríceps', antebrazo: 'Antebrazo',
    trapecio: 'Trapecio', abdomen: 'Abdomen', lumbar: 'Lumbar', gluteos: 'Glúteos', cuadriceps: 'Cuádriceps',
    isquios: 'Isquiotibiales', gemelos: 'Gemelos', aductores: 'Aductores', abductores: 'Abductores',
  };
  const AREA = {
    pecho: 'trabajo', espalda: 'personal', hombros: 'dinero', biceps: 'hogar', triceps: 'hogar', antebrazo: 'hogar', trapecio: 'personal',
    abdomen: 'salud', lumbar: 'salud', gluteos: 'hogar', cuadriceps: 'salud', isquios: 'salud', gemelos: 'salud', aductores: 'salud', abductores: 'salud',
  };
  const EQUIPOS = { barra: 'Barra', ez: 'Barra EZ', mancuerna: 'Mancuerna', maquina: 'Máquina', smith: 'Máquina Smith', polea: 'Polea', kettlebell: 'Kettlebell', peso: 'Peso corporal', rueda: 'Rueda abdominal' };

  // Filtros del buscador: cada uno agrupa varios músculos o materiales.
  const FILTRO_MUSCULO = {
    pecho: ['pecho'], espalda: ['espalda', 'lumbar', 'trapecio'], hombros: ['hombros'], biceps: ['biceps', 'antebrazo'], triceps: ['triceps'],
    piernas: ['cuadriceps', 'isquios', 'gemelos', 'aductores', 'abductores'], gluteos: ['gluteos'], abdomen: ['abdomen'],
  };
  const NOMBRE_FILTRO_MUSCULO = { pecho: 'Pecho', espalda: 'Espalda', hombros: 'Hombros', biceps: 'Bíceps', triceps: 'Tríceps', piernas: 'Piernas', gluteos: 'Glúteos', abdomen: 'Abdomen' };
  const FILTRO_EQUIPO = { barra: ['barra', 'ez'], mancuerna: ['mancuerna'], maquina: ['maquina', 'smith'], polea: ['polea'], peso: ['peso', 'rueda'], kettlebell: ['kettlebell'] };
  const NOMBRE_FILTRO_EQUIPO = { barra: 'Barra', mancuerna: 'Mancuerna', maquina: 'Máquina', polea: 'Polea', peso: 'Peso corporal', kettlebell: 'Kettlebell' };

  // Cómo se hace cada patrón de movimiento.
  const PASOS = {
    press_banco: { pasos: ['Túmbate en el banco con los pies firmes en el suelo y los omóplatos juntos.', 'Baja el peso de forma controlada hasta rozar el pecho, con los codos a unos 45° del cuerpo.', 'Empuja hacia arriba hasta estirar los brazos sin bloquear los codos.'], consejo: 'No levantes la espalda del banco ni rebotes el peso en el pecho.' },
    press_pecho_sentado: { pasos: ['Siéntate con la espalda pegada al respaldo y las asas a la altura del pecho.', 'Empuja hacia delante hasta estirar los brazos casi del todo.', 'Vuelve despacio notando el pecho estirado, sin soltar la tensión.'], consejo: 'Ajusta el asiento para que las asas queden a la altura del pecho.' },
    press_vertical: { pasos: ['Siéntate (o ponte de pie) con la espalda recta y el peso a la altura de los hombros.', 'Empuja hacia arriba hasta estirar los brazos sobre la cabeza.', 'Baja despacio hasta los hombros sin arquear la zona lumbar.'], consejo: 'Aprieta el abdomen para no arquear la espalda.' },
    curl_pie: { pasos: ['De pie, con los codos pegados al cuerpo y los brazos estirados.', 'Sube el peso doblando los codos, sin balancear el tronco.', 'Baja despacio hasta estirar los brazos del todo.'], consejo: 'Si necesitas balancearte para subirlo, baja el peso.' },
    curl_predicador: { pasos: ['Apoya la parte de atrás de los brazos en el cojín.', 'Sube el peso doblando los codos hasta contraer el bíceps.', 'Baja controlado, sin dejar caer el peso al final.'], consejo: 'No despegues los codos del cojín.' },
    curl_inclinado: { pasos: ['Túmbate hacia atrás en un banco inclinado con los brazos colgando.', 'Sube las mancuernas doblando los codos sin moverlos hacia delante.', 'Baja despacio hasta estirar el brazo.'], consejo: 'Así el bíceps trabaja más estirado.' },
    curl_concentrado: { pasos: ['Sentado, apoya el codo en la cara interior del muslo.', 'Sube la mancuerna hasta el hombro.', 'Baja despacio hasta estirar el brazo.'] },
    triceps_polea: { pasos: ['De pie frente a la polea alta, con los codos pegados a los costados.', 'Estira los brazos hacia abajo hasta bloquear suavemente el codo.', 'Sube despacio hasta que las manos lleguen a la altura del pecho.'], consejo: 'Solo se mueven los antebrazos; los codos quietos.' },
    triceps_nuca: { pasos: ['Con los brazos hacia arriba y los codos cerca de la cabeza, baja el peso por detrás de la nuca.', 'Estira los brazos hacia arriba sin abrir los codos.', 'Vuelve despacio a la posición inicial.'], consejo: 'Mantén los codos apuntando al techo.' },
    press_frances: { pasos: ['Tumbado, con los brazos estirados hacia arriba sujetando el peso.', 'Dobla solo los codos para bajar el peso hacia la frente.', 'Estira los brazos hasta arriba sin mover los codos.'], consejo: 'Baja con control: el peso pasa muy cerca de la cabeza.' },
    sentadilla: { pasos: ['Pies a la anchura de los hombros y la espalda recta.', 'Baja llevando la cadera atrás y abajo hasta que los muslos queden paralelos al suelo.', 'Sube empujando con todo el pie, sin que las rodillas se cierren hacia dentro.'], consejo: 'Mira al frente y mantén el pecho alto.' },
    peso_muerto: { pasos: ['Con la barra sobre el medio del pie, agáchate y agárrala con la espalda recta.', 'Empuja el suelo con las piernas y extiende la cadera hasta ponerte de pie.', 'Baja el peso pegado a las piernas, llevando la cadera atrás.'], consejo: 'La espalda no se redondea en ningún momento.' },
    rumano: { pasos: ['De pie, con las rodillas ligeramente flexionadas y el peso delante de los muslos.', 'Lleva la cadera hacia atrás y baja el peso pegado a las piernas, con la espalda recta.', 'Cuando notes tensión en la parte de atrás del muslo, sube empujando la cadera hacia delante.'], consejo: 'Baja hasta donde la espalda siga recta.' },
    remo_inclinado: { pasos: ['Inclina el tronco con la espalda recta y el peso colgando.', 'Tira del peso hacia el abdomen llevando los codos hacia atrás.', 'Baja despacio hasta estirar los brazos.'], consejo: 'Junta los omóplatos al final del movimiento.' },
    extension_cuadriceps: { pasos: ['Siéntate con la espalda apoyada y el rodillo sobre los tobillos.', 'Estira las rodillas hasta subir las piernas.', 'Baja despacio sin dejar caer el peso.'] },
    aperturas_banco: { pasos: ['Tumbado, con los brazos abiertos y los codos ligeramente flexionados.', 'Junta las mancuernas sobre el pecho dibujando un arco.', 'Abre despacio hasta notar el pecho estirado.'], consejo: 'Los codos se mantienen algo flexionados todo el rato.' },
    aperturas_maquina: { pasos: ['Siéntate con la espalda apoyada y los antebrazos en las almohadillas.', 'Junta los brazos delante del pecho.', 'Abre despacio sin pasar de la línea de los hombros.'] },
    pullover: { pasos: ['Con el peso sobre el pecho y los brazos casi estirados.', 'Baja el peso por detrás de la cabeza con los brazos casi rectos.', 'Vuelve por el mismo arco hasta encima del pecho.'] },
    flexiones: { pasos: ['Manos algo más abiertas que los hombros y el cuerpo recto de la cabeza a los pies.', 'Baja el pecho hasta casi tocar el suelo.', 'Empuja hasta estirar los brazos sin hundir la cadera.'], consejo: 'Si es muy duro, apoya las rodillas o las manos en un banco.' },
    fondos: { pasos: ['Sujeta las barras con los brazos estirados y el cuerpo ligeramente inclinado.', 'Baja doblando los codos hasta unos 90°.', 'Sube empujando hasta estirar los brazos.'], consejo: 'Inclínate hacia delante para cargar más el pecho; ve recto para el tríceps.' },
    elevacion_frontal: { pasos: ['De pie, con los pesos delante de los muslos.', 'Sube los brazos al frente hasta la altura de los hombros.', 'Baja despacio sin balancear el cuerpo.'] },
    face_pull: { pasos: ['De pie frente a la polea alta, con los brazos estirados.', 'Tira de la cuerda hacia la cara abriendo los codos.', 'Vuelve despacio con los brazos estirados.'], consejo: 'Los codos suben por encima de las manos.' },
    encogimientos: { pasos: ['De pie, con los pesos colgando a los lados.', 'Sube los hombros hacia las orejas.', 'Baja despacio.'], consejo: 'No gires los hombros; solo arriba y abajo.' },
    remo_menton: { pasos: ['De pie, con el peso delante de los muslos y las manos algo más cerradas que los hombros.', 'Sube el peso pegado al cuerpo llevando los codos por encima de las manos.', 'Baja despacio.'] },
    jalon: { pasos: ['Siéntate con los muslos bajo las almohadillas y agarra la barra algo más ancha que los hombros.', 'Tira de la barra hacia la parte alta del pecho llevando los codos abajo.', 'Sube despacio hasta estirar los brazos.'], consejo: 'Piensa en llevar los codos al suelo, no las manos.' },
    dominadas: { pasos: ['Cuélgate de la barra con los brazos estirados.', 'Sube hasta que la barbilla pase la barra llevando los codos abajo.', 'Baja despacio hasta estirar los brazos.'] },
    remo_sentado: { pasos: ['Siéntate con la espalda recta y los pies apoyados.', 'Tira del agarre hacia el abdomen llevando los codos hacia atrás.', 'Vuelve despacio estirando los brazos.'] },
    remo_apoyado: { pasos: ['Apoya el pecho en el cojín y agarra las asas con los brazos estirados.', 'Tira de los codos hacia atrás juntando los omóplatos.', 'Vuelve despacio.'] },
    curl_femoral_tumbado: { pasos: ['Túmbate boca abajo con el rodillo sobre los tobillos.', 'Dobla las rodillas llevando los talones hacia los glúteos.', 'Baja despacio.'] },
    curl_femoral_sentado: { pasos: ['Siéntate con el rodillo sobre los tobillos y el cojín sobre los muslos.', 'Dobla las rodillas llevando los talones hacia abajo y atrás.', 'Sube despacio.'] },
    gemelos: { pasos: ['De pie, con la parte delantera del pie apoyada (en el suelo o en un escalón).', 'Sube sobre las puntas de los pies lo más alto que puedas.', 'Baja despacio hasta estirar el gemelo.'], consejo: 'Haz el recorrido completo: abajo estirado, arriba al máximo.' },
    prensa: { pasos: ['Siéntate con la espalda apoyada y los pies en la plataforma a la anchura de los hombros.', 'Empuja la plataforma hasta estirar las piernas sin bloquear las rodillas.', 'Baja despacio hasta unos 90° de rodilla.'], consejo: 'No despegues la cadera del asiento al bajar.' },
    zancada: { pasos: ['De pie, da un paso largo hacia delante.', 'Baja la rodilla de atrás hacia el suelo, con el tronco recto.', 'Empuja con la pierna de delante para volver.'] },
    puente_cadera: { pasos: ['Apoya la parte alta de la espalda en el banco (o en el suelo) con los pies bien apoyados.', 'Sube la cadera apretando los glúteos hasta alinear tronco y muslos.', 'Baja despacio sin apoyar del todo.'], consejo: 'Arriba, aprieta los glúteos un segundo.' },
    crunch: { pasos: ['Tumbado, con las rodillas dobladas y las manos junto a la cabeza.', 'Sube los hombros del suelo enrollando el tronco.', 'Baja despacio.'], consejo: 'No tires del cuello con las manos.' },
    crunch_maquina: { pasos: ['Siéntate con el peso a la altura del pecho o de los hombros.', 'Flexiona el tronco hacia delante.', 'Vuelve despacio sin soltar la tensión.'] },
    elevacion_piernas: { pasos: ['Cuélgate de la barra con el cuerpo recto.', 'Sube las piernas hasta la horizontal (o más), sin balancearte.', 'Baja despacio.'] },
    plancha: { pasos: ['Apoya los antebrazos y las puntas de los pies en el suelo.', 'Mantén el cuerpo recto, con el abdomen y los glúteos apretados.', 'Respira con normalidad y aguanta el tiempo marcado.'], consejo: 'No hundas la cadera ni la subas demasiado.' },
    hiperextension: { pasos: ['Apoya las caderas en la almohadilla con los pies sujetos.', 'Sube el tronco hasta alinearlo con las piernas.', 'Baja despacio.'], consejo: 'No te pases de la línea recta al subir.' },
    swing: { pasos: ['Con el kettlebell entre las piernas y la espalda recta.', 'Empuja la cadera hacia delante con fuerza para lanzar el kettlebell a la altura del pecho.', 'Deja que baje y vuelve a llevar la cadera atrás.'], consejo: 'El movimiento sale de la cadera, no de los brazos.' },
    pajaros_maquina: { pasos: ['Siéntate con el pecho contra la almohadilla y los brazos estirados al frente.', 'Abre los brazos hacia atrás juntando los omóplatos.', 'Vuelve despacio.'] },
    crunch_polea: { pasos: ['De rodillas frente a la polea alta, con la cuerda junto a la cabeza.', 'Flexiona el tronco llevando los codos hacia las rodillas.', 'Sube despacio.'] },
    rueda_abdominal: { pasos: ['De rodillas, con las manos sobre la rueda bajo los hombros.', 'Rueda hacia delante estirando el cuerpo sin hundir la espalda.', 'Vuelve apretando el abdomen.'], consejo: 'Empieza con poco recorrido y ve ampliándolo.' },
    elevacion_lateral: { pasos: ['De pie, con los pesos a los lados y los codos ligeramente flexionados.', 'Sube los brazos hacia los lados hasta la altura de los hombros.', 'Baja despacio.'], consejo: 'No subas más allá de la altura de los hombros.' },
    cruce_poleas: { pasos: ['De pie entre las poleas altas, con los brazos abiertos y los codos algo flexionados.', 'Junta las manos delante del cuerpo, hacia abajo.', 'Abre despacio hasta notar el pecho estirado.'] },
    abduccion_maquina: { pasos: ['Siéntate con la espalda apoyada y las almohadillas por fuera de las rodillas.', 'Abre las piernas todo lo que puedas con control.', 'Vuelve despacio.'] },
  };
  const PASOS_ADUCCION = ['Siéntate con la espalda apoyada y las almohadillas por dentro de las rodillas.', 'Cierra las piernas juntando las rodillas con control.', 'Vuelve despacio.'];

  // [nombre, músculo principal, secundarios, material, patrón de movimiento, opciones del dibujo]
  const TABLA = [
    // Pecho
    ['Press De Banca Plano (Barra)', 'pecho', ['triceps', 'hombros'], 'barra', 'press_banco'],
    ['Press De Banca Plano (Mancuerna)', 'pecho', ['triceps', 'hombros'], 'mancuerna', 'press_banco'],
    ['Press De Banca Plano (Máquina Smith)', 'pecho', ['triceps', 'hombros'], 'smith', 'press_banco'],
    ['Press De Banca Inclinado (Barra)', 'pecho', ['hombros', 'triceps'], 'barra', 'press_banco', { inc: 30 }],
    ['Press De Banca Inclinado (Mancuerna)', 'pecho', ['hombros', 'triceps'], 'mancuerna', 'press_banco', { inc: 30 }],
    ['Press De Banca Inclinado (Máquina Smith)', 'pecho', ['hombros', 'triceps'], 'smith', 'press_banco', { inc: 30 }],
    ['Press De Banca Declinado (Barra)', 'pecho', ['triceps'], 'barra', 'press_banco', { inc: -20 }],
    ['Press De Banca Declinado (Mancuerna)', 'pecho', ['triceps'], 'mancuerna', 'press_banco', { inc: -20 }],
    ['Press De Banca Agarre Cerrado (Barra)', 'triceps', ['pecho', 'hombros'], 'barra', 'press_banco'],
    ['Press De Pecho (Máquina)', 'pecho', ['triceps', 'hombros'], 'maquina', 'press_pecho_sentado'],
    ['Press De Pecho Con Agarre Neutro (Máquina)', 'pecho', ['triceps', 'hombros'], 'maquina', 'press_pecho_sentado'],
    ['Press De Pecho Inclinado (Máquina)', 'pecho', ['hombros', 'triceps'], 'maquina', 'press_pecho_sentado'],
    ['Aperturas De Pecho (Mancuerna)', 'pecho', ['hombros'], 'mancuerna', 'aperturas_banco'],
    ['Aperturas Inclinadas (Mancuerna)', 'pecho', ['hombros'], 'mancuerna', 'aperturas_banco', { inc: 30 }],
    ['Aperturas De Pecho Pec Deck (Máquina)', 'pecho', ['hombros'], 'maquina', 'aperturas_maquina'],
    ['Cruce De Poleas (Cable)', 'pecho', ['hombros'], 'polea', 'cruce_poleas'],
    ['Pullover (Mancuerna)', 'espalda', ['pecho', 'triceps'], 'mancuerna', 'pullover'],
    ['Pullover (Máquina)', 'espalda', ['pecho', 'triceps'], 'maquina', 'pullover'],
    ['Flexiones', 'pecho', ['triceps', 'hombros', 'abdomen'], 'peso', 'flexiones'],
    ['Flexiones Diamante', 'triceps', ['pecho', 'hombros'], 'peso', 'flexiones'],
    ['Fondos En Paralelas (Pecho)', 'pecho', ['triceps', 'hombros'], 'peso', 'fondos', { inclinado: true }],
    ['Fondos En Paralelas (Tríceps)', 'triceps', ['pecho', 'hombros'], 'peso', 'fondos'],
    // Hombros
    ['Press Militar (Barra)', 'hombros', ['triceps', 'trapecio'], 'barra', 'press_vertical', { depie: true }],
    ['Press De Hombros (Mancuerna)', 'hombros', ['triceps'], 'mancuerna', 'press_vertical'],
    ['Press De Hombros (Máquina)', 'hombros', ['triceps'], 'maquina', 'press_vertical'],
    ['Press De Hombros (Máquina Smith)', 'hombros', ['triceps'], 'smith', 'press_vertical'],
    ['Press Arnold (Mancuerna)', 'hombros', ['triceps'], 'mancuerna', 'press_vertical'],
    ['Elevaciones Laterales (Mancuerna)', 'hombros', [], 'mancuerna', 'elevacion_lateral'],
    ['Elevaciones Laterales Unilaterales En Polea Baja (Cable)', 'hombros', [], 'polea', 'elevacion_lateral'],
    ['Elevaciones Laterales (Máquina)', 'hombros', [], 'maquina', 'elevacion_lateral'],
    ['Elevaciones Frontales (Mancuerna)', 'hombros', ['pecho'], 'mancuerna', 'elevacion_frontal'],
    ['Elevaciones Frontales (Barra)', 'hombros', ['pecho'], 'barra', 'elevacion_frontal'],
    ['Aperturas Inversas Pec Deck (Máquina)', 'hombros', ['espalda', 'trapecio'], 'maquina', 'pajaros_maquina'],
    ['Face Pull (Cuerda)', 'hombros', ['espalda', 'trapecio'], 'polea', 'face_pull'],
    ['Remo Al Mentón (Barra)', 'hombros', ['trapecio', 'biceps'], 'barra', 'remo_menton'],
    ['Remo Al Mentón (Mancuerna)', 'hombros', ['trapecio', 'biceps'], 'mancuerna', 'remo_menton'],
    ['Remo Al Mentón (Cable)', 'hombros', ['trapecio', 'biceps'], 'polea', 'remo_menton'],
    ['Encogimientos (Mancuerna)', 'trapecio', [], 'mancuerna', 'encogimientos'],
    ['Encogimientos (Barra)', 'trapecio', [], 'barra', 'encogimientos'],
    // Espalda
    ['Dominadas', 'espalda', ['biceps', 'antebrazo'], 'peso', 'dominadas'],
    ['Dominadas Agarre Supino', 'biceps', ['espalda'], 'peso', 'dominadas'],
    ['Jalón Al Pecho Agarre Prono (Máquina)', 'espalda', ['biceps'], 'maquina', 'jalon'],
    ['Jalón Al Pecho Agarre Cerrado (Máquina)', 'espalda', ['biceps'], 'maquina', 'jalon'],
    ['Jalón Al Pecho Agarre Neutro (Cable)', 'espalda', ['biceps'], 'polea', 'jalon'],
    ['Jalón Al Pecho Agarre Supino (Cable)', 'espalda', ['biceps'], 'polea', 'jalon'],
    ['Remo Inclinado (Barra)', 'espalda', ['biceps', 'lumbar'], 'barra', 'remo_inclinado'],
    ['Remo Con Mancuerna (Una Mano)', 'espalda', ['biceps'], 'mancuerna', 'remo_inclinado'],
    ['Remo En Barra T (Barra)', 'espalda', ['biceps'], 'barra', 'remo_inclinado'],
    ['Remo En Barra T (Máquina)', 'espalda', ['biceps'], 'maquina', 'remo_apoyado'],
    ['Remo Con Apoyo De Pecho (Máquina)', 'espalda', ['biceps'], 'maquina', 'remo_apoyado'],
    ['Remo Sentado (Cable)', 'espalda', ['biceps'], 'polea', 'remo_sentado'],
    ['Remo Sentado (Máquina)', 'espalda', ['biceps'], 'maquina', 'remo_sentado'],
    ['Hiperextensiones En Banco 45°', 'lumbar', ['gluteos', 'isquios'], 'peso', 'hiperextension'],
    ['Buenos Días (Barra)', 'lumbar', ['isquios', 'gluteos'], 'barra', 'rumano'],
    ['Peso Muerto (Barra)', 'lumbar', ['gluteos', 'isquios', 'espalda'], 'barra', 'peso_muerto'],
    ['Peso Muerto Sumo (Barra)', 'gluteos', ['aductores', 'isquios', 'lumbar'], 'barra', 'peso_muerto'],
    ['Peso Muerto (Kettlebell)', 'gluteos', ['isquios', 'lumbar'], 'kettlebell', 'peso_muerto'],
    ['Peso Muerto Rumano (Barra)', 'isquios', ['gluteos', 'lumbar'], 'barra', 'rumano'],
    ['Peso Muerto Rumano (Mancuerna)', 'isquios', ['gluteos', 'lumbar'], 'mancuerna', 'rumano'],
    // Bíceps
    ['Curl De Bíceps (Barra)', 'biceps', ['antebrazo'], 'barra', 'curl_pie'],
    ['Curl De Bíceps (Barra EZ)', 'biceps', ['antebrazo'], 'ez', 'curl_pie'],
    ['Curl De Bíceps (Mancuerna)', 'biceps', ['antebrazo'], 'mancuerna', 'curl_pie'],
    ['Curl De Martillo (Mancuerna)', 'biceps', ['antebrazo'], 'mancuerna', 'curl_pie'],
    ['Curl De Martillo (Cuerda)', 'biceps', ['antebrazo'], 'polea', 'curl_pie'],
    ['Curl De Bíceps En Polea Baja (Cable)', 'biceps', ['antebrazo'], 'polea', 'curl_pie'],
    ['Curl Predicador (Barra EZ)', 'biceps', [], 'ez', 'curl_predicador'],
    ['Curl Predicador Sentado Agarre Cerrado (Barra EZ)', 'biceps', [], 'ez', 'curl_predicador'],
    ['Curl Predicador (Mancuerna)', 'biceps', [], 'mancuerna', 'curl_predicador'],
    ['Curl Predicador (Máquina)', 'biceps', [], 'maquina', 'curl_predicador'],
    ['Curl Inclinado (Mancuerna)', 'biceps', [], 'mancuerna', 'curl_inclinado'],
    ['Curl Concentrado (Mancuerna)', 'biceps', [], 'mancuerna', 'curl_concentrado'],
    // Tríceps
    ['Extensión De Tríceps En Polea (Barra Recta)', 'triceps', [], 'polea', 'triceps_polea'],
    ['Extensión De Tríceps En Polea (Cuerda)', 'triceps', [], 'polea', 'triceps_polea', { cuerda: true }],
    ['Extensión De Tríceps En Barra V (Cable)', 'triceps', [], 'polea', 'triceps_polea'],
    ['Extensión De Tríceps Tras Nuca (Cuerda)', 'triceps', [], 'polea', 'triceps_nuca'],
    ['Extensión De Tríceps Tras Nuca (Mancuerna)', 'triceps', [], 'mancuerna', 'triceps_nuca'],
    ['Extensión De Tríceps Tras Nuca (Barra EZ)', 'triceps', [], 'ez', 'triceps_nuca'],
    ['Press Francés (Barra EZ)', 'triceps', ['pecho'], 'ez', 'press_frances'],
    ['Press Francés (Mancuerna)', 'triceps', ['pecho'], 'mancuerna', 'press_frances'],
    // Piernas y glúteos
    ['Sentadilla (Barra)', 'cuadriceps', ['gluteos', 'isquios', 'lumbar'], 'barra', 'sentadilla'],
    ['Sentadilla (Máquina Smith)', 'cuadriceps', ['gluteos', 'isquios'], 'smith', 'sentadilla'],
    ['Sentadilla Hack (Máquina)', 'cuadriceps', ['gluteos'], 'maquina', 'sentadilla'],
    ['Sentadilla Goblet (Mancuerna)', 'cuadriceps', ['gluteos'], 'mancuerna', 'sentadilla', { goblet: true }],
    ['Sentadilla Goblet (Kettlebell)', 'cuadriceps', ['gluteos'], 'kettlebell', 'sentadilla', { goblet: true }],
    ['Prensa De Piernas Horizontal (Máquina)', 'cuadriceps', ['gluteos', 'isquios'], 'maquina', 'prensa'],
    ['Prensa De Piernas 45° (Máquina)', 'cuadriceps', ['gluteos', 'isquios'], 'maquina', 'prensa'],
    ['Extensión De Rodilla (Máquina)', 'cuadriceps', [], 'maquina', 'extension_cuadriceps'],
    ['Extensión De Rodilla (Peso Libre)', 'cuadriceps', [], 'peso', 'extension_cuadriceps'],
    ['Curl Femoral Tumbado (Máquina)', 'isquios', ['gemelos'], 'maquina', 'curl_femoral_tumbado'],
    ['Curl Femoral Sentado (Máquina)', 'isquios', ['gemelos'], 'maquina', 'curl_femoral_sentado'],
    ['Zancadas (Mancuerna)', 'cuadriceps', ['gluteos', 'isquios'], 'mancuerna', 'zancada'],
    ['Zancadas (Barra)', 'cuadriceps', ['gluteos', 'isquios'], 'barra', 'zancada'],
    ['Zancadas (Peso Corporal)', 'cuadriceps', ['gluteos', 'isquios'], 'peso', 'zancada'],
    ['Sentadilla Búlgara (Mancuerna)', 'cuadriceps', ['gluteos'], 'mancuerna', 'zancada', { banco: true }],
    ['Sentadilla Búlgara (Peso Corporal)', 'cuadriceps', ['gluteos'], 'peso', 'zancada', { banco: true }],
    ['Aducción De Cadera (Máquina)', 'aductores', [], 'maquina', 'abduccion_maquina', { aduccion: true }],
    ['Abducción De Cadera (Máquina)', 'abductores', ['gluteos'], 'maquina', 'abduccion_maquina'],
    ['Hip Thrust (Barra)', 'gluteos', ['isquios'], 'barra', 'puente_cadera'],
    ['Hip Thrust (Mancuerna)', 'gluteos', ['isquios'], 'mancuerna', 'puente_cadera'],
    ['Puente De Glúteo (Peso Corporal)', 'gluteos', ['isquios'], 'peso', 'puente_cadera', { suelo: true }],
    ['Puente De Glúteo (Barra)', 'gluteos', ['isquios'], 'barra', 'puente_cadera', { suelo: true }],
    ['Elevación De Gemelos De Pie (Peso Corporal)', 'gemelos', [], 'peso', 'gemelos'],
    ['Elevación De Gemelos De Pie (Mancuerna)', 'gemelos', [], 'mancuerna', 'gemelos'],
    ['Elevación De Gemelos En Escalón (Peso Corporal)', 'gemelos', [], 'peso', 'gemelos', { escalon: true }],
    ['Balanceo Con Kettlebell (Swing)', 'gluteos', ['isquios', 'lumbar', 'hombros'], 'kettlebell', 'swing'],
    // Abdomen
    ['Crunch Abdominal', 'abdomen', [], 'peso', 'crunch'],
    ['Crunch Abdominal Sentado (Máquina)', 'abdomen', [], 'maquina', 'crunch_maquina'],
    ['Crunch En Polea De Rodillas (Cable)', 'abdomen', [], 'polea', 'crunch_polea'],
    ['Elevación De Piernas Colgado', 'abdomen', ['antebrazo'], 'peso', 'elevacion_piernas'],
    ['Plancha', 'abdomen', ['hombros', 'lumbar'], 'peso', 'plancha'],
    ['Rueda Abdominal', 'abdomen', ['hombros', 'lumbar'], 'rueda', 'rueda_abdominal'],
  ];

  const norm = (s) => Util.normalizar(s);
  const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const LISTA = TABLA.map(([nombre, principal, secundarios, equipo, patron, o = {}]) => {
    const info = PASOS[patron] || { pasos: [] };
    return {
      id: slug(nombre), nombre, principal, secundarios, equipo, patron, o,
      pasos: o.aduccion ? PASOS_ADUCCION : info.pasos, consejo: info.consejo || '',
      texto: norm(`${nombre} ${GRUPOS[principal]} ${secundarios.map((g) => GRUPOS[g]).join(' ')} ${EQUIPOS[equipo]}`),
    };
  });
  const POR_ID = new Map(LISTA.map((x) => [x.id, x]));
  const POR_NOMBRE = new Map(LISTA.map((x) => [norm(x.nombre), x]));

  const porId = (id) => POR_ID.get(id) || null;
  const porNombre = (nombre) => POR_NOMBRE.get(norm(nombre)) || null;

  // Filtra por texto (todas las palabras), músculo y material.
  function buscar({ texto = '', musculo = '', equipo = '' } = {}) {
    const palabras = norm(texto).split(/\s+/).filter(Boolean);
    return LISTA.filter((x) => (!musculo || (FILTRO_MUSCULO[musculo] || []).includes(x.principal))
      && (!equipo || (FILTRO_EQUIPO[equipo] || []).includes(x.equipo))
      && palabras.every((p) => x.texto.includes(p)));
  }

  const opcionesFigura = (x) => ({ ...x.o, equipo: x.equipo, musculos: [x.principal, ...x.secundarios] });
  const numFases = (x) => Figuras.fases(x.patron, opcionesFigura(x)).length;
  // El dibujo de una de las dos posturas (0 = inicio, 1 = final).
  const figura = (x, fase) => Figuras.svg(x.patron, fase, opcionesFigura(x), x.nombre);

  // Fotos o gifs propios, si los hay (imagenes/ejercicios/indice.json: { id: [archivos] }).
  let fotos = {};
  let fotosCargadas = false;
  async function cargarFotos() {
    if (fotosCargadas) return false;
    fotosCargadas = true;
    try {
      const r = await fetch('imagenes/ejercicios/indice.json', { cache: 'no-cache' });
      if (!r.ok) return false;
      const datos = await r.json();
      if (!datos || typeof datos !== 'object') return false;
      fotos = datos;
      return Object.keys(fotos).length > 0;
    } catch {
      return false;
    }
  }
  const fotosDe = (id) => (Array.isArray(fotos[id]) ? fotos[id] : []).map((f) => `imagenes/ejercicios/${encodeURIComponent(f)}`);

  return { LISTA, GRUPOS, EQUIPOS, AREA, FILTRO_MUSCULO, FILTRO_EQUIPO, NOMBRE_FILTRO_MUSCULO, NOMBRE_FILTRO_EQUIPO, porId, porNombre, buscar, figura, numFases, fotosDe, cargarFotos, slug };
})();

// ----- Pantalla: biblioteca de ejercicios (escondida: se entra desde Salud o desde una sesión) -----
Modulos.ejercicios = (() => {
  const { e, icono } = UI;

  // El dibujo o la foto de un ejercicio: «fase» 0 o 1. Con fotos propias, se enseñan estas en lugar del dibujo.
  function imagen(x, fase) {
    const f = Ejercicios.fotosDe(x.id);
    if (f.length) return `<img src="${e(f[Math.min(fase, f.length - 1)])}" alt="${e(x.nombre)}" loading="lazy">`;
    return Ejercicios.figura(x, fase);
  }

  function filas(lista) {
    return lista.map((x) => `
      <li class="fila ej-fila">
        <button type="button" class="ej-boton" id="ej-${x.id}" data-accion="ej-ver" data-id="${x.id}">
          <span class="ej-mini">${imagen(x, 0)}</span>
          <span class="ej-texto">
            <span class="ej-nombre">${e(x.nombre)}</span>
            <span class="ej-meta">${Ejercicios.GRUPOS[x.principal]} · ${Ejercicios.EQUIPOS[x.equipo]}</span>
          </span>
          <span class="seccion-flecha" aria-hidden="true">${icono('siguiente')}</span>
        </button>
      </li>`).join('');
  }

  // Solo esta parte se repinta al escribir en el buscador, para no perder el cursor.
  function resultados({ ui }) {
    const lista = Ejercicios.buscar({ texto: ui.ejBusqueda || '', musculo: ui.ejMusculo || '', equipo: ui.ejEquipo || '' });
    if (!lista.length) return UI.vacio('No hay ejercicios con esos filtros. Prueba con otra palabra o quita algún filtro.');
    return `<p class="ayuda ej-cuenta" id="ej-cuenta">${Util.plural(lista.length, 'ejercicio', 'ejercicios')}</p><ul class="lista ej-lista">${filas(lista)}</ul>`;
  }

  const chips = (clase, mapa, activo, accion, etiquetaGrupo) => `
    <div class="ejemplos ej-chips" role="group" aria-label="${etiquetaGrupo}">
      <button class="pastilla" id="${clase}-todos" data-accion="${accion}" data-valor="" aria-pressed="${!activo}">Todos</button>
      ${Object.entries(mapa).map(([k, n]) => `<button class="pastilla" id="${clase}-${k}" data-accion="${accion}" data-valor="${k}" aria-pressed="${activo === k}">${n}</button>`).join('')}
    </div>`;

  function pintar(ctx) {
    const { ui } = ctx;
    const sesion = ui.ejModo === 'sesion';
    const volver = sesion
      ? '<p><a class="enlace-volver" id="volver-sesion" href="#/entreno">← Volver a la sesión</a></p>'
      : '<p><a class="enlace-volver" id="volver-gimnasio" href="#/gimnasio">← Volver a Gimnasio</a></p>';
    return `
      ${UI.cabecera({
        titulo: sesion ? 'Elegir ejercicio' : 'Ejercicios',
        subtitulo: sesion ? 'Toca uno para ver cómo se hace y añadirlo a la sesión' : 'Cómo se hace cada uno, con su dibujo',
        extra: volver,
        accion: `<button class="boton" id="btn-anadir-propio" data-accion="anadir" data-tipo="ejercicio">${icono('mas')}<span>Propio</span></button>`,
      })}
      <section class="tarjeta ancho" aria-label="Buscar ejercicios">
        <div class="entrada-rapida ej-buscador">
          <label class="oculto-visual" for="ej-buscar">Buscar un ejercicio</label>
          <input id="ej-buscar" type="search" data-filtro="ejercicios" value="${e(ui.ejBusqueda || '')}" placeholder="Busca: press, curl, polea…" autocomplete="off" enterkeyhint="search">
          ${icono('buscar')}
        </div>
        ${chips('ej-m', Ejercicios.NOMBRE_FILTRO_MUSCULO, ui.ejMusculo || '', 'ej-musculo', 'Filtrar por músculo')}
        ${chips('ej-e', Ejercicios.NOMBRE_FILTRO_EQUIPO, ui.ejEquipo || '', 'ej-equipo', 'Filtrar por material')}
        <div id="ej-resultados">${resultados(ctx)}</div>
      </section>`;
  }

  // Carga las fotos propias, si hay, y repinta una vez cuando llegan.
  function alMostrar(ctx) {
    Ejercicios.cargarFotos().then((hay) => { if (hay) ctx.repintar(); });
  }

  function accion(nombre, d, el, ctx, app) {
    const { ui } = ctx;
    switch (nombre) {
      case 'ej-abrir':   // desde Salud: se mira la biblioteca, sin sesión de por medio
        ui.ejModo = null;
        location.hash = '#/ejercicios';
        break;
      case 'ej-ver':
        app.abrirFormulario('verEjercicio', { previo: { id: d.id, soloVer: !!d.ver } });
        break;
      case 'ej-musculo':
        ui.ejMusculo = d.valor;
        app.pintar({ foco: el.id });
        break;
      case 'ej-equipo':
        ui.ejEquipo = d.valor;
        app.pintar({ foco: el.id });
        break;
      default:
        break;
    }
  }

  return { pintar, resultados, alMostrar, accion, imagen };
})();

// ----- Ficha de un ejercicio: sus dos posturas, los músculos, los pasos y un consejo -----
Formularios.verEjercicio = {
  soloLectura: true,
  titulo: (d, ctx) => (Ejercicios.porId(ctx.previo.id) || { nombre: 'Ejercicio' }).nombre,
  campos(d, ctx) {
    const x = Ejercicios.porId(ctx.previo.id);
    if (!x) return UI.vacio('No se encuentra este ejercicio.');
    const fotos = Ejercicios.fotosDe(x.id);
    const dos = fotos.length ? 0 : Ejercicios.numFases(x);
    const posturas = fotos.length
      ? `<div class="ej-fotos">${fotos.map((f) => `<img src="${UI.e(f)}" alt="${UI.e(x.nombre)}" loading="lazy">`).join('')}</div>`
      : `<div class="ej-dos ${dos === 1 ? 'una' : ''}">
          <figure><div class="ej-img">${Ejercicios.figura(x, 0)}</div><figcaption>${dos === 1 ? 'Posición' : 'Inicio'}</figcaption></figure>
          ${dos === 1 ? '' : `<figure><div class="ej-img">${Ejercicios.figura(x, 1)}</div><figcaption>Final</figcaption></figure>`}
        </div>`;
    const musculos = [x.principal, ...x.secundarios].map((g, i) => `<span class="etiqueta ${i ? 'plana' : ''} area-${Ejercicios.AREA[g]}">${Ejercicios.GRUPOS[g]}</span>`).join('');
    return `
      <div class="ej-ficha">
        ${posturas}
        <p class="ej-etiquetas">${musculos}<span class="etiqueta plana area-neutra">${Ejercicios.EQUIPOS[x.equipo]}</span></p>
        <h3 class="titulo-seccion">Cómo se hace</h3>
        <ol class="ej-pasos">${x.pasos.map((p) => `<li>${UI.e(p)}</li>`).join('')}</ol>
        ${x.consejo ? `<p class="consejo ej-consejo">${UI.e(x.consejo)}</p>` : ''}
      </div>`;
  },
  acciones(d, ctx) {
    const x = Ejercicios.porId(ctx.previo.id);
    if (!x || ctx.previo.soloVer) return '';
    const etiqueta = ctx.ui.ejModo === 'sesion' ? 'Añadir a la sesión' : 'Añadir a una sesión';
    return `<button type="button" class="boton boton-primario" id="ej-anadir" data-accion="ent-anadir-catalogo" data-id="${x.id}">${etiqueta}</button>`;
  },
};
