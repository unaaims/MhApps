# MhVida y MhFitness: documentación técnica

Para instalar y usar las apps, ver el [README](README.md). Aquí está cómo funcionan por dentro, cómo arrancarlas con tu propio PC y cómo se prueban.

Dos apps personales que comparten un servidor y una carpeta. Hasta el 2026-12-05 eran una sola, «Mi Vida Organizada»; se separaron porque mezclaba demasiadas cosas que no tienen que ver entre sí.

| App | Dirección | Secciones | Datos en el PC |
|---|---|---|---|
| **MhVida** (organización) | `/organizacion/` | Inicio, Finanzas (+ Viajes), Documentos | `datos/organizacion.json` |
| **MhFitness** | `/fitness/` | Hoy, Gimnasio (+ Entreno, Ejercicios), Comida (+ Recetas) | `datos/fitness.json` |

La raíz (`http://localhost:5173/`) enseña una página con un botón para cada app. Cada una se instala por separado en el móvil y tiene su propio icono (ámbar MhVida, verde MhFitness).

**MhVida:**

- **Inicio**: un bloque **Hoy** con lo que toca (eventos con hora, tareas urgentes y los avisos de hoy y mañana), barra de **añadir rápido**, un resumen de cada sección con su dato clave, calendario, agenda, recordatorios diarios (medicación y suplementos), tareas y avisos de los próximos 7 días. El entreno ya no sale aquí: está en el Hoy de MhFitness.
- **Finanzas**: gasto del mes frente al presupuesto por categoría, metas de ahorro y pagos fijos.
- **Viajes** (dentro de Finanzas, sin sitio propio en la navegación): presupuesto de un viaje, gastos por concepto y cuentas entre quienes viajan.
- **Documentos**: tu carpeta. Adjunta archivos (PDF, Word, PowerPoint, Excel, fotos, .txt…) o escribe documentos en la app; todo con búsqueda y detección de fechas de vencimiento. También está en MhFitness, con sus propios tipos y archivos. Las recetas no están aquí (ver Recetas, en MhFitness).

**MhFitness:**

- **Hoy**: el entreno que toca (con «Empezar» o «Registrar»), las calorías del día y un resumen de Gimnasio y Comida.
- **Gimnasio** (en este orden): entrenamientos guardados, plan de la semana, constancia (registro mensual), entrenos recientes (con sesión de fuerza por series), progreso por ejercicio, biblioteca de ejercicios y el entrenador con IA.
- **Comida**: objetivos de calorías, macros y peso, comidas del día, evolución del peso y acceso a Recetas.
- **Recetas** (dentro de Comida): las recetas que guardas, con kcal y macros por ración, ingredientes, preparación y el enlace a su vídeo. «Apuntar hoy» la pasa a las comidas del día.
- Antes había una sola sección **Salud**; se separó en Gimnasio y Comida el 2026-12-03. Los enlaces antiguos a `#/salud` llevan a Gimnasio.

## Separar los datos de la app de antes (una sola vez)

Si vienes de «Mi Vida Organizada», tus datos están en `datos/estado.json`. El servidor no arranca hasta que se reparten entre las dos apps (así ninguna empieza vacía por error):

```bash
python herramientas/separar_estado.py --ensayo   # enseña qué iría a cada app y comprueba el recuento; no escribe nada
python herramientas/separar_estado.py            # lo hace
```

- `datos/estado.json` **no se modifica ni se borra**; además se guarda una copia, `datos/estado.antes-de-separar-<fecha>.json`.
- Crea `datos/organizacion.json` y `datos/fitness.json`. Los ajustes (nombre, zona horaria) van a las dos.
- Los documentos «Receta: …» salen de Documentos (las recetas ya están en MhFitness → Recetas) y se guardan aparte en `datos/recetas-documentos-retirados.json`.
- Si el recuento no cuadra o encuentra un apartado que no conoce, no escribe nada.

## Empezar: la app arranca vacía

Al abrir una app por primera vez sale la **pantalla de acceso** (iniciar sesión, crear cuenta, importar o seguir sin cuenta; ver «Cuentas de usuario») y después una **bienvenida** que pide tu nombre (opcional). Sin cuenta, lo que apuntes se queda en ese dispositivo (o en tu PC, si usas el servidor). Quien ya tenía datos sin cuenta, o el modo de ejemplo, entra directamente como siempre. Para verla con datos de ejemplo, pon en la consola del navegador `localStorage.setItem('mvo:ejemplo', '1')` y en Ajustes pulsa «Restablecer datos de ejemplo»; las pruebas lo hacen así.

## Extensiones privadas (carpeta `privado/`)

Lo que es solo tuyo no va al repositorio: `privado/` está en `.gitignore`, como `datos/`.

- `privado/<app>/*.js`: pantallas propias. Si existen, `servidor.py` las sirve en `/<app>/privado/`, mete su `<script>` antes de `js/app.js` y las añade a la caché sin conexión. Sin la carpeta, la app funciona igual (y la versión web nunca las lleva). Así vive, por ejemplo, un plan de dieta personal (`privado/fitness/dietas-datos.js` y `dietas.js`, que registran `DietasDatos` y `Modulos.dietas`; MhFitness enseña Dietas solo si existen).
- `privado/herramientas/`: scripts personales. `privado/calendario.json`: qué calendario es de clases.

## Cómo abrirlas

**En el móvil, sin PC:** la versión web, en `https://unaaims.github.io/MhApps/`. Instalarla en iPhone y Android, paso a paso: [README](README.md). Se publica sola en cada push (`.github/workflows/pages.yml` + `herramientas/preparar_web.py`); sus datos se quedan en cada móvil.

- **En el PC y en el iPhone (recomendada):** doble clic en `iniciar.bat`. Abre la página de las dos apps en el navegador del PC y deja una ventana con el servidor en marcha, que muestra lo necesario para el móvil. La primera vez, Windows pregunta si permites el acceso a la red: acéptalo para redes privadas. Los pasos del iPhone están en [GUIA-IPHONE.md](GUIA-IPHONE.md).

- **Solo en este PC:**

  ```bash
  python servidor.py
  ```

  y abre `http://localhost:5173`. Para servir solo una de las dos: `python servidor.py --apps fitness` (o `--apps organizacion`).

- **Sin servidor:** doble clic en `organizacion/index.html` o `fitness/index.html`. Funciona con los datos de ese navegador, sin sincronización.

## App instalada en el iPhone (funciona sin el PC)

La app queda guardada en el iPhone: se abre con el PC apagado, deja apuntar cosas y se pone al día cuando vuelve a ver el PC en la wifi de casa. No interviene ningún servicio de internet.

Para eso el navegador exige `https`, así que con `--red` el servidor:

- crea una **autoridad de certificados propia**, limitada a direcciones de red local, y con ella firma el certificado de la app (`certificados.py`, con OpenSSL, que viene con Git);
- sirve la app al móvil por `https` en el puerto 5443, con una **clave de acceso**;
- ofrece la parte pública del certificado en el puerto 5175, para instalarla en el iPhone una vez;
- deja el `http` del puerto 5173 solo para este PC.

Qué es cada cosa, qué puede y qué no puede hacer el certificado, y el paso a paso: [GUIA-IPHONE.md](GUIA-IPHONE.md).

## Sincronización entre dispositivos

- Los datos se guardan en este PC, un archivo por app: `datos/organizacion.json` y `datos/fitness.json` (cada uno con una copia del guardado anterior, `*.anterior.json`). Cada app solo lee y escribe el suyo (`/organizacion/api/datos` y `/fitness/api/datos`); la dirección de antes, `/api/datos`, responde «ya no existe» (410) para que una app vieja que siga abierta en un móvil no escriba nada.
- Las dos apps comparten el almacenamiento del navegador (mismo servidor = mismo origen), así que cada una usa sus propias claves (`mvo:organizacion:estado`, `mvo:fitness:estado`…) y su propia caché sin conexión.
- Cada navegador conserva además una copia para abrir al instante y funcionar sin conexión.
- Con el PC a la vista, lo que cambias en un dispositivo aparece en los demás en unos 3 segundos, sin recargar.
- Si dos dispositivos cambian cosas a la vez, o uno estuvo sin conexión, los cambios se fusionan elemento a elemento: no se pierde lo que añadió, cambió o borró cada uno. Si los dos tocan **el mismo** elemento, gana el último en sincronizar.
- **Primer arranque:** el primer navegador que se conecta sube sus datos y pasan a ser los del PC. Los dispositivos que lleguen después adoptan esos datos y descartan los que tuvieran.
- **Clave de acceso:** cualquier dispositivo que no sea este PC la necesita para leer o cambiar algo. Es la misma para las dos apps y se guarda en `datos/clave.txt`.
- En **Ajustes** se ve el estado de la sincronización y, si hace falta, se escribe la clave.

## Cuentas de usuario

Código: `comun/js/cuentas.js` (navegador) y la sección «Cuentas» de `servidor.py`. Las cuentas son opcionales: sin cuenta todo funciona como antes.

**Idea:** cifrado de extremo a extremo, como en los gestores de contraseñas. Ni el navegador ni el PC guardan la contraseña, y el PC no puede leer los datos.

1. Al crear la cuenta se genera una **sal** aleatoria (16 bytes) y se calcula `PBKDF2-SHA256(contraseña, sal, 600 000 vueltas)` → 512 bits. Que sea lento es a propósito: cada contraseña que pruebe un atacante le cuesta lo mismo.
2. Los 512 bits se parten en dos: los primeros 256 son la **clave AES-GCM** que cifra los datos (no sale del navegador); los otros 256, el **autenticador**, que es lo único que ve el PC para iniciar sesión. Como son mitades independientes, saber el autenticador no da la clave.
3. **AES-GCM** cifra y además autentica: con la clave equivocada, descifrar falla en vez de dar basura. Cada cuenta guarda un **verificador** (un texto fijo cifrado) y así se comprueba la contraseña sin conexión. Cada cifrado usa un IV aleatorio nuevo (repetirlo con la misma clave rompe GCM).
4. **«Mantener la sesión iniciada»** guarda la clave en IndexedDB como `CryptoKey` **no extraíble**: el navegador puede usarla, pero ningún código puede leer sus bytes. Sin marcarlo, se pide la contraseña en cada visita.
5. Al arrancar, `Nucleo.arrancar` espera a `Cuentas.preparar()`: descifra en memoria el estado de esa app y después arranca normal. `Datos` y `Sincro` leen y escriben con `Cuentas.leer/escribir` (síncronos, desde la memoria); con cuenta, cada escritura se cifra en segundo plano (AES de unos KB tarda menos de 1 ms).

**Almacenamiento del navegador** (mismo origen, así que las dos apps comparten cuentas y sesión):

| Clave | Contenido |
|---|---|
| `mvo:cuentas` | Por usuario: sal, vueltas, verificador, si está en el PC y la sesión del PC |
| `mvo:sesion` | `{tipo: 'cuenta', usuario}`, `{tipo: 'invitado'}` o `{tipo: 'fuera'}` (pantalla de acceso) |
| `mvo:cuenta:<usuario>:<app>:estado` / `:sincro` | Sobres cifrados `{iv, datos}` |
| `mvo:<app>:estado` / `:sincro` | Sin cuenta, en claro, como siempre |

**Con el PC** (`servidor.py`): si la app la sirve el PC, crear la cuenta la registra también allí.

- `POST <app>/api/cuentas/crear` `{usuario, sal, iteraciones, verificador, autenticador}` → `{token}` (409 si existe). El PC guarda `scrypt(autenticador, sal propia)`, nunca el autenticador.
- `POST <app>/api/cuentas/sal` `{usuario}` → `{sal, iteraciones}`. Para un dispositivo nuevo. Si el usuario no existe devuelve una sal inventada, siempre la misma (HMAC con un secreto del servidor), para no delatar qué usuarios hay.
- `POST <app>/api/cuentas/entrar` `{usuario, autenticador}` → `{token, verificador}`; 403 si no vale; **429** tras 5 fallos en 60 s (por usuario e IP). Compara en tiempo constante (`secrets.compare_digest`) y calcula el resumen aunque el usuario no exista, para tardar lo mismo.
- `POST <app>/api/cuentas/salir` invalida la sesión. Las sesiones son tokens aleatorios de 256 bits; el PC guarda solo su SHA-256 (máx. 20 por cuenta).
- `GET/PUT <app>/api/cuenta/datos[/version]` con la cabecera `X-MVO-Sesion`: lo mismo que `api/datos` (versión + 409 + fusión a tres bandas en el navegador), pero el estado es un sobre cifrado y el PC rechaza (400) cualquier cosa que no lo sea. Sesión que no vale: 403.
- La **clave de acceso** del PC se sigue pidiendo además de la sesión: la clave dice «este dispositivo puede hablar con el PC»; la sesión, «y es esta cuenta».
- En disco: `datos/cuentas/cuentas.json` (sales, verificadores, resúmenes y huellas de sesión) y `datos/cuentas/<usuario>/<app>.json`. Todo dentro de `datos/`, que no se publica ni se sirve.

**Exportar cuenta** descarga `{formato: 'mhapps-cuenta', usuario, sal, iteraciones, verificador, apps: {organizacion, fitness}}` con los sobres tal cual: sin la contraseña es ilegible. **Importar** lo comprueba con el verificador y lo deja como cuenta de ese dispositivo.

**Límites conocidos:** si se olvida la contraseña no hay recuperación (es el precio del cifrado de extremo a extremo); `crypto.subtle` solo existe en https o localhost, así que con el móvil por http (sin OpenSSL) no hay cuentas; una cuenta creada sin PC (en la web) no se sube al PC; la clave de la IA y las charlas del entrenador siguen siendo de cada dispositivo, no de la cuenta.

## Viajes

Se entra con el botón **Viajes** al final de Finanzas. Puede haber varios viajes; cada uno tiene:

- **Presupuesto** total y, si quieres, un límite por concepto.
- **Cuatro conceptos**, cada uno con su color: alojamiento, transportes, comida y compras. Cada gasto indica para qué fue («crema de sol») y sale bajo su concepto.
- **Gráfico global:** una barra repartida por conceptos frente al presupuesto, con el importe y el porcentaje de cada uno.
- **Personas y cuentas.** Cada gasto lo pagó alguien o fue «a medias»:
  - *Pagó X*: X lo adelantó para todos; cuenta como gasto del grupo.
  - *A medias*: cada uno pagó ya su parte; no genera deudas.

  - **Quién comparte cada gasto:** por defecto, todo el grupo. Desmarca a quien no participó (por ejemplo, la cena que no compartió Marta) y el gasto se reparte solo entre los marcados.
  - **Cómo se reparte:** a partes iguales; por partes (2 partes = el doble que 1); o con importes distintos, que deben sumar el importe del gasto. Si no cuadran, la app avisa y no guarda.
  - **Otra moneda:** un gasto puede ser en dólares, libras, pesos mexicanos o yenes. Escribes el importe en esa moneda y cuántas unidades equivalen a 1 €; la app lo pasa a euros. El cambio es el que pones tú: la app no consulta tipos de cambio.
  - **Nota** de hasta 300 caracteres en cada gasto.
  - **Cómo sale su cuenta:** en cada persona, «Cómo sale su cuenta» enumera qué gastos ha pagado, qué le toca de cada uno y los pagos que ha hecho o recibido.

  La app dice quién ha pagado más, cuánto debe o le deben a cada uno y los pagos mínimos para quedar en paz. Con **Ver deudas directas** se ven las deudas tal como salen de los gastos, sin juntarlas. Cuando alguien paga, pulsa **Marcar pagado** (total) u **Otro importe** (parcial): el pago pasa a «Pagos hechos», las cuentas se recalculan y se puede deshacer. No se puede quitar del viaje a alguien con gastos compartidos, pagados o con pagos registrados; antes hay que cambiar esos gastos o pagos.
  - **Ver los gastos:** filtrar por quien pagó y ordenar por fecha o importe.
  - **Copiar resumen:** el texto de las cuentas, listo para pegar en el grupo.
  - **Descargar gastos (CSV):** un archivo con todos los gastos y pagos, con separador «;» y decimales con coma, para abrir en Excel o guardar.
  - **Archivar:** un viaje terminado sale de la lista principal y se puede restaurar desde su pastilla.
  - Lo que no hace: no tiene cuentas de usuario, invitaciones ni anuncios. Quien viaja no necesita instalar nada: la cuenta la lleva la persona que tiene la app.

## Entreno: sesión de fuerza

En **Gimnasio**, el botón **Sesión** de «Entrenos recientes» abre una sesión de fuerza. Sirve para apuntar en el gimnasio sin pensar:

- **Ejercicios y series:** cada ejercicio tiene sus series con peso (kg) y repeticiones. Se marca cada serie al hacerla. «Añadir serie» copia la anterior.
- **La última vez:** al añadir un ejercicio que ya hiciste, se copian sus series de la última sesión y debajo se lee lo que hiciste. Solo ajustas lo que cambie.
- **Reordenar:** cada ejercicio tiene flechas ▲ ▼ para subirlo o bajarlo (si una máquina está ocupada, pasas al siguiente y dejas ese para luego). El orden se guarda y «Guardar como rutina» lo conserva.
- **Descanso:** al marcar una serie arranca un temporizador (por defecto 1:30; se cambia de 15 en 15 segundos o se salta). Vibra al acabar, si el móvil lo permite.
- **Resumen:** ejercicios, series hechas y volumen (peso × repeticiones, solo de las series hechas).
- **Terminar sesión:** guarda la duración real y la deja en «Entrenos recientes». Una sesión sin ejercicios se descarta y no cuenta como entreno.
- **Copiar la última sesión** y **rutinas:** «Guardar como rutina» deja la sesión como plantilla; «Empezar» en Rutinas arranca otra igual.
- **Progreso por ejercicio:** en Gimnasio, una gráfica con el mejor peso de cada sesión y la mejora desde la primera.
- Los entrenos de antes siguen igual: los de fuerza tienen un enlace «Series» para añadirles ejercicios.

## Recordatorios diarios (agenda de hoy)

La tarjeta **Agenda de hoy** del Inicio junta, por hora, los eventos y los **recordatorios diarios**, con una **barra de progreso** que sube cada vez que marcas un tick (de las dos cosas). La app empieza sin ninguno: se añaden con «+ Recordatorio diario» (por ejemplo, la medicación de la mañana); se editan y se borran con el lápiz y la papelera, y se añaden con «+ Recordatorio diario». Se repiten cada día y el tick es de cada día (puedes mirar ayer o mañana; mañana no se puede marcar). Los que pasan de hora sin marcar salen como **Atrasado** en rojo, también en «Por hacer» del bloque Hoy.

- **Solo avisa de lo que falta:** un recordatorio con el tick puesto nunca genera aviso, y si lo marcas después (aquí o en otro dispositivo) el aviso que estuviera a la vista se quita.
- **Avisos con la app cerrada desde la nube (lo preferido):** si `<meta name="mvo-avisos">` de `organizacion/index.html` tiene la dirección del servicio de `avisos-nube/` (Cloudflare Workers, gratis), los avisos salen de ahí: sin PC encendido, para cualquiera que use la app (también GitHub Pages) y con los ticks puestos fuera de casa. La app solo le manda ids, horas y ticks (nunca títulos), identificada con un código al azar en `ajustes.avisosCodigo` (va con los datos, así lo comparten tus dispositivos; con cuenta va cifrado). El service worker pone el título con lo que la app dejó en la caché `mvo-avisos-organizacion`. Cómo publicarlo: [avisos-nube/README.md](avisos-nube/README.md). Pruebas: `node avisos-nube/pruebas/pruebas.mjs`.
- **Avisos con la app cerrada (Web Push, desde el PC):** si no hay servicio en la nube y la app se abre desde el PC, «Activar avisos en este dispositivo» pide el permiso y apunta el dispositivo en el PC. A la hora de cada recordatorio sin tick, `servidor.py` (con `avisos.py`) envía un aviso por el servicio push del fabricante (Apple, Google…) y `sw.js` lo enseña aunque la app esté cerrada. Lo **repite cada hora y media (90 minutos) hasta que lo marques** (o acaba el día). Si lo marcas en otro dispositivo, también para: el PC guarda un «plan» por espacio (datos del PC o cuenta), no por dispositivo. «Probar aviso» manda uno al momento.
  - **Límites:** los avisos salen **del PC**: con el PC apagado o sin internet no llega ninguno. El móvil solo le cuenta al PC los ticks cuando está en la wifi de casa; si marcas fuera, el aviso siguiente dirá «Ya está marcado» (Safari obliga a enseñar algo por cada aviso) hasta que vuelvas. En la versión web (GitHub Pages) no hay PC: allí solo avisa con la app abierta. En el iPhone hace falta la app instalada en la pantalla de inicio desde el PC (iOS 16.4 o más).
  - **Privacidad:** el contenido va cifrado de extremo a extremo (RFC 8291): Apple o Google lo transportan pero no lo leen. Con cuenta, los datos van cifrados y el PC no los puede leer, así que la app le manda aparte solo título, hora y ticks de hoy de los recordatorios (en `datos/avisos/avisos.json`, solo si activas los avisos).
  - **Cómo está hecho:** `avisos.py` implementa con la biblioteca estándar VAPID (RFC 8292, firma ECDSA P-256), el cifrado aes128gcm (RFC 8291: ECDH + HKDF + AES-128-GCM) y el envío (RFC 8030). Claves en `datos/avisos/vapid.json` (si se borra, hay que volver a activar los avisos). Solo envía a servicios push conocidos. Rutas: `/<app>/api/avisos/{clave,suscribir,plan,baja,probar}`. Pruebas: `python -m unittest pruebas/pruebas_avisos.py` (incluye el ejemplo oficial del RFC 8291).
- **Avisos con la app abierta (de reserva):** sin PC, la propia app avisa mientras está abierta, a la hora y cada hora y media.
- Datos: colecciones `recordatorios` y `recordatoriosHechos` (un registro por recordatorio y día). Código: `organizacion/js/recordatorios.js`.

## Entrenador personal (IA)

En MhFitness, un botón redondo arriba a la derecha (en Gimnasio, Entreno y Ejercicios) abre una conversación con un entrenador personal de gimnasio y deporte. Sirve para: alternativas cuando una máquina está ocupada, entrenamientos enfocados en algo, dudas de técnica y qué toca hoy. Está instruido para **no inventarse nada**: si no sabe algo o la evidencia no es clara, lo dice; con dolor o lesiones solo da información general y remite a un médico o fisioterapeuta. Ve tus entrenamientos guardados, tu sesión en curso y tus últimos entrenos (nada más de la app).

- **Clave (gratis con Gemini):** entra en aistudio.google.com/apikey con tu cuenta de Google, crea una clave de API (empieza por `AIza`) y pégala en el campo «Clave de la IA» del chat, una vez en cada dispositivo (el botón de la llave, en la cabecera del chat, sirve para ponerla o cambiarla en cualquier momento; sin clave, el chat enseña directamente el formulario). No hace falta tarjeta; el plan de estudiante de Google no influye (la cuota de la API es aparte y gratuita, con límite de peticiones). Al guardarla se comprueba y se elige el modelo «flash-lite» más reciente disponible (contesta rápido; si está saturado o tarda más de 25 s, prueba con otro). También vale una clave de Anthropic (`sk-ant-…`, de pago por uso). La clave se guarda solo en ese dispositivo (no en los datos que se sincronizan ni en la bóveda) y el móvil habla **directamente con el proveedor**: funciona en el gimnasio, con datos móviles y sin el PC. El servidor ya no hace de intermediario (se quitó `/api/entrenador` y `datos/anthropic.txt`): así cualquiera que se descargue la app pone su propia clave gratis y no depende de un PC.
- Las preguntas y tus datos de entrenamiento se envían al proveedor (Google o Anthropic) para generar la respuesta. La conversación se guarda solo en el dispositivo (papelera para borrarla). Hace falta internet, nada más (la app ya queda guardada en el móvil).
- Código: `fitness/js/entrenador.js` (botón, chat e historial de conversaciones).

## Biblioteca de ejercicios

En **Gimnasio** → «Biblioteca de ejercicios» (y desde el botón «Ejercicio» de la sesión) hay **111 ejercicios** con los nombres de Symmetry, buscador y filtros por músculo y por material. Cada ficha enseña **dos dibujos (posición inicial y final)**, los músculos que trabaja, tres pasos y un consejo, y permite añadirlo a la sesión (con las series de la última vez). Desde una sesión, la miniatura de cada ejercicio abre su ficha. «Propio» crea un ejercicio que no está.

- **Los dibujos son originales**, generados por código (`fitness/js/figuras.js`: un maniquí articulado con material y músculo resaltado; ~50 patrones de movimiento). El catálogo y los textos están en `fitness/js/ejercicios.js`. No se ha descargado ninguna imagen externa.
- **Imágenes tuyas:** `python herramientas/poner_imagen_ejercicio.py "Press De Banca Plano (Barra)" foto1.jpg foto2.gif` las copia a `fitness/imagenes/ejercicios/` y, cuando un ejercicio las tiene, la ficha las muestra en lugar del dibujo (`--reemplazar`, `--listar`).

## Alimentación: macros, repetir ayer y habituales

En **Comida**, la tarjeta «Comidas de hoy» lleva el seguimiento de macros:

- **Macros por comida:** al apuntar una comida se pueden poner proteínas, hidratos y grasas (gramos). Son opcionales. Si los pones y dejas las calorías vacías, se calculan: 4 por gramo de proteína o de hidratos y 9 por gramo de grasa. Sin calorías ni macros no se guarda.
- **Macros del día:** tres barras (proteínas, hidratos y grasas) con lo apuntado frente al objetivo. Sin objetivo propio se reparten tus calorías: 25 % proteínas, 50 % hidratos, 25 % grasas. En **Objetivos** se pueden poner los gramos que quieras; el campo vacío usa el reparto.
- **Ayer:** el botón «Ayer» copia a hoy las comidas de ayer, solo en los momentos del día (desayuno, comida…) que hoy aún no tienen nada.
- **Habituales:** las comidas que apuntaste al menos dos veces en los últimos 60 días y hoy todavía no están salen como botones; uno pulsado la apunta hoy con sus calorías y macros.
- Las comidas de antes siguen igual: sin macros no cuentan en las barras.
- **Recetas:** el botón «Recetas» de Comida lleva a su pantalla (`#/recetas`): recetas guardadas con kcal y macros por ración, momento del día, ingredientes, preparación y el enlace al vídeo de origen; buscador por nombre o ingrediente cuando hay más de tres. «Apuntar hoy» la añade a «Comidas de hoy». Se crean con «Receta» o en lote con `python herramientas/anadir_recetas.py recetas.json` (formato en el propio script; guarda en MhFitness y hace copia de `datos/fitness.json`). Ya no se crea un documento «Receta: …» en MhVida.

## Gasto rápido

Apuntar un gasto en **Finanzas** (o desde el Inicio con «Gasto») cuesta dos toques o menos:

- **El importe va primero** y recibe el foco al abrir el formulario, así que sale el teclado numérico en el móvil. El concepto es opcional: vacío, se apunta con el nombre de la categoría.
- **Categoría sugerida:** el formulario empieza con la categoría del último gasto y, al escribir un concepto que ya usaste, pone la suya. Si ya la elegiste tú, no la cambia. Si el concepto es idéntico a uno anterior y el importe está vacío, también pone el último importe.
- **Habituales:** los gastos que se repiten (dos veces o más en los últimos 60 días) salen como botones sobre la lista. Uno pulsado se apunta hoy con su importe y su categoría.
- **Último:** el botón «Último» repite hoy el último gasto apuntado; cada fila tiene además un botón para repetirla hoy.
- Si estabas mirando otro mes, al repetir un gasto vuelves al mes actual para verlo.

## Entrenamientos guardados, semana y constancia

- **Entrenamientos guardados** (en Gimnasio, antes «Rutinas»): cada uno lleva nombre, **día fijo de la semana** (o ninguno), sus ejercicios con series y repeticiones, y una nota. Se crean con «Nuevo», o desde una sesión con «Guardar como rutina», y se editan con el lápiz. Los ejercicios se escriben uno por línea: `Press banca | 3x8`; si no sabes las repeticiones, `Press banca | 3x`. «Empezar» arranca una sesión con sus ejercicios.
- **Programación semanal:** si algún entrenamiento tiene día, el plan de la semana sale de ellos («lunes de empuje» los lunes) y el objetivo semanal pasa a ser el número de días programados. Sin ninguno con día, el plan se reparte solo según tu objetivo. En el **Hoy** de MhFitness, el bloque dice qué toca (por ejemplo «Hoy toca empuje») y su botón **Empezar** abre la sesión.
- **Constancia** (en Gimnasio, estilo BasicFit): los días que has entrenado **esta semana** (frente al objetivo) y **en el mes**, un calendario del mes con los días marcados (se puede mirar meses anteriores), las **semanas seguidas** cumpliendo el objetivo y barras con los días de cada una de las últimas 8 semanas. Cuenta los días con algún entreno apuntado, sea de fuerza, cardio o deporte.

## Calendario (Notion Calendar)

El apartado **Calendario** del Inicio muestra los próximos 14 días en una tira horizontal, un día detrás de otro. Las clases (el calendario que indiques como de clases, ver abajo) se agrupan en una sola tarjeta por día; al pulsarla se despliegan debajo con su horario, tipo, aula y número de sesión.

- **No es una conexión en vivo.** La app no puede entrar sola en Notion Calendar: los eventos los lee Claude con su conexión y se guardan en `datos/calendario.json`. El apartado indica cuándo se actualizó por última vez.
- **Para actualizarlo:** pídele a Claude que lea el calendario; después se convierte con

  ```bash
  python herramientas/convertir_calendario.py <archivo con el resultado de la lectura>
  ```

- No se muestran los calendarios de festivos. El resto de calendarios se distinguen por color.
- Los eventos que añades en la app (formulario «Evento») salen también aquí, como «Mi agenda», mientras no estén marcados como hechos. Las tareas, notas y gastos no.
- El móvil recibe el calendario del PC y guarda la última copia para verla sin conexión.
- Qué calendario es de clases: `--clases "Nombre"` al convertir, o `privado/calendario.json` con `{"clases": "Nombre"}`.
- `calendario.js` está en `comun/` porque también lo pueden usar las extensiones privadas de MhFitness.

## Documentos: una carpeta de archivos

Documentos (en MhVida y en MhFitness, la misma pantalla: `comun/js/documentos.js`) guarda dos clases de cosas:

- **Archivos adjuntos** («Adjuntar»): PDF, Word, PowerPoint, Excel, fotos, .txt o lo que quieras. Se pueden elegir varios a la vez.
- **Documentos escritos en la app** («Escribir»): título, tipo, vencimiento y texto, como las recetas.

**Dónde se guardan los archivos: solo en el dispositivo donde los adjuntas** (decisión de Unai, 2026-12-05). Van en IndexedDB, la base de datos del navegador, y no en `localStorage` con el resto, por dos razones: `localStorage` solo guarda texto y cabe poco (unos 5 MB por sitio), e IndexedDB guarda binario y admite cientos de MB. Límite: 25 MB por archivo.

- En el estado (lo que se sincroniza) va solo la **ficha**: `{ titulo, tipo, vence, texto, archivo: { nombre, mime, tamano } }`. Por eso otro dispositivo ve la ficha con el aviso «En otro dispositivo», pero no el archivo.
- Para llevar los archivos a otro dispositivo: **Ajustes → Descargar datos** (la copia `.json` los lleva dentro, en base64) y **Cargar datos** en el otro.
- **Cada cuenta tiene los suyos**: la clave en IndexedDB es `ámbito|app|id`, con ámbito `c:<usuario>` o `invitado`. Con cuenta, el contenido se guarda **cifrado** con la clave de la cuenta (AES-GCM, el mismo cifrado que el estado; `Cuentas.cifrarBytes`). «Quitar la cuenta de este dispositivo» borra también sus archivos, y «Llevar mis datos» al crear una cuenta se los lleva cifrados.
- **Abrir**: lo que el navegador sabe enseñar (PDF, fotos, texto, audio, vídeo) se abre en una pestaña nueva; Word, PowerPoint y el resto se descargan y los abre el programa del sistema (Word en el PC, la vista previa en el iPhone). Si el navegador bloquea la pestaña, se descarga.
- Los `.txt`, `.md`, `.csv`… guardan además su texto en la ficha: se buscan por lo que dicen y se les detecta el vencimiento.
- **Borrar** se puede deshacer: el archivo no se borra al momento, sino al volver a abrir la app (o al cargar una copia), cuando ya no hay ningún documento que lo use.
- Pendiente: «Exportar cuenta» (el archivo cifrado) aún no lleva los archivos; para eso, «Descargar datos».

## Publicar la web (GitHub Pages)

La web se publica sola en cada push a `main` con `.github/workflows/pages.yml`, que prepara `herramientas/preparar_web.py`. Solo se publica `comun/`, `organizacion/` y `fitness/`: nunca `servidor.py`, `herramientas/`, `pruebas/`, `datos/` ni `privado/`.

1. En un fork o copia propia: haz público el repositorio (en uno privado, Pages pide GitHub Pro). La web es pública, pero los datos de cada persona no: se quedan en su móvil.
2. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Haz un push a `main`, o ve a **Actions → Publicar la web → Run workflow**. En un par de minutos la web está en `https://<usuario>.github.io/<repositorio>/`.
4. Para probarla antes en el PC: `python herramientas/preparar_web.py` y `python -m http.server 8000 --directory _site`, y abre `http://localhost:8000/`.

## Estructura

```
mi-vida-organizada/
├── servidor.py             Servidor local: sirve las dos apps y guarda sus datos
├── sw.js                   Solo retira la app única de antes de los móviles que la tenían instalada
├── iniciar.bat             Arranca el servidor para PC y móvil y abre la página de las dos apps
├── certificados.py         Crea y renueva los certificados propios para el https de casa
├── avisos.py               Avisos de los recordatorios con la app cerrada desde el PC (Web Push, solo biblioteca estándar)
├── avisos-nube/            Servicio de avisos en Cloudflare Workers: avisa sin PC encendido (ver su README)
├── GUIA-IPHONE.md          Instalar las apps en el iPhone, paso a paso
├── datos/                  Tus datos, la clave de acceso y los certificados (se crea sola; no la borres ni la compartas)
├── privado/                Tus extensiones y herramientas personales (no se publica; ver «Extensiones privadas»)
├── herramientas/           separar_estado.py (una vez, al separar), anadir_recetas.py, preparar_web.py,
│                           poner_imagen_ejercicio.py y convertir_calendario.py
├── comun/                  Lo que usan las dos apps (ninguna app depende de la otra, solo de comun/)
│   ├── css/estilos.css     Tokens de color (siempre oscuro; el acento cambia con .app-vida / .app-fitness), diseño y movimiento
│   └── js/
│       ├── nucleo.js       El arranque común: rutas, acciones, diálogos, ajustes, copias y sincronización (Nucleo.arrancar)
│       ├── utilidades.js   Fechas con zona horaria, formato, texto, detección de fechas
│       ├── cuentas.js      Cuentas de usuario: pantalla de acceso, cifrado (PBKDF2 + AES-GCM), sesión, exportar e importar
│       ├── servidor.js     Llamadas al servidor local y clave de acceso
│       ├── sincro.js       Sincronización y fusión de cambios entre dispositivos
│       ├── calendario.js   Eventos de Notion Calendar: carga, copia local y agrupación por días
│       ├── archivos.js     Archivos adjuntos de Documentos en IndexedDB (cifrados con cuenta)
│       ├── documentos.js   La pantalla Documentos de las dos apps: buscar, adjuntar, abrir, escribir
│       ├── gestos.js       Lo que se toca y se arrastra: gráficas que se recorren, filas, hoja del móvil y listas
│       └── ui.js           Piezas compartidas: iconos, cabecera, anillos, barras, campos, navegación
├── organizacion/           MhVida
│   ├── index.html, manifest.webmanifest, sw.js, iconos/
│   └── js/
│       ├── app.js          Su configuración: rutas, navegación, ganchos
│       ├── datos.js        Su almacén, datos de ejemplo, migración, fuentes simuladas
│       ├── recordatorios.js
│       └── modulos/        panel.js (Inicio), finanzas.js, viajes.js
├── fitness/                MhFitness
│   ├── index.html, manifest.webmanifest, sw.js, iconos/, imagenes/ejercicios/
│   └── js/
│       ├── app.js          Su configuración: rutas, navegación, ganchos
│       ├── datos.js        Su almacén y datos de ejemplo
│       ├── entrenador.js   Botón redondo y chat del entrenador personal (IA)
│       ├── figuras.js      Motor de dibujos de ejercicios (maniquí articulado en SVG)
│       ├── ejercicios.js   Catálogo de 111 ejercicios y la pantalla Biblioteca
│       └── modulos/        hoy.js, salud.js (Gimnasio y Comida), entreno.js, recetas.js
└── pruebas/
    └── pruebas.playwright.js   Pruebas de extremo a extremo de las dos apps
```

Es JavaScript sin frameworks ni módulos ES porque los módulos no cargan desde `file://`.

## Cómo está montado

- Cada pantalla se registra en `Modulos[ruta] = { pintar(ctx) }` y devuelve HTML.
- Cada app es una configuración: su `js/app.js` llama a `Nucleo.arrancar({ rutas, navegacion, … })` con sus rutas, su navegación y unos «ganchos» (funciones que el núcleo llama en momentos concretos: al arrancar, al conectar, al pulsar una acción que no conoce…). Es **inversión de control**: el núcleo común no sabe nada de tareas ni de entrenos; es cada app la que se le enchufa.
- Cada formulario se registra en `Formularios[tipo] = { nombre, coleccion, campos(d, ctx), guardar(d, existente, ctx) }`. El núcleo abre el diálogo, valida, guarda y repinta; el módulo solo describe campos y qué hacer al guardar.
- Los botones declaran lo que hacen con `data-accion` (`anadir`, `editar`, `borrar`, `alternar`…) y el núcleo los atiende todos desde un único punto (las acciones propias de una pantalla las resuelve su módulo).
- Para una pantalla nueva: un archivo en `<app>/js/modulos/`, su `<script>` en `<app>/index.html`, su entrada en la lista de `<app>/sw.js` (la versión de la caché no se sube a mano: `servidor.py` la calcula con una huella de esos archivos) y su ruta en `rutas` y, si debe salir en la barra, en `navegacion` (los dos en `<app>/js/app.js`). Una pantalla sin entrada en `NAV` queda «escondida», como Viajes.
- Un formulario que edita algo anidado (un gasto dentro de un viaje) declara `buscar(id, ctx)` en lugar de `coleccion`.
- `Almacen` (`<app>/js/datos.js`) es la copia local de cada navegador (en claro sin cuenta, cifrada con cuenta: se lo resuelve `Cuentas`); `comun/js/sincro.js` la mantiene igual que el archivo del PC. Al cargar, cada app descarta los apartados que no son suyos (así una copia de antes de separar no mete datos de una en la otra).

## Decisiones que conviene conocer

- **«Hoy» depende de la zona horaria de Ajustes**, no de la del navegador.
- **Avisos del Inicio**: mezclan los creados a mano con los que salen solos de los pagos fijos (Finanzas) y de los documentos con fecha (Documentos). Los automáticos se cambian en su sección.
- **Fuentes conectadas**: son simuladas y se cambian en **Ajustes** (el engranaje de la cabecera), no en el Inicio. Desconectar una oculta sus datos de ejemplo; lo añadido a mano siempre se ve.
- **El bloque «Hoy» del Inicio de MhVida** junta, sin repetir, los eventos de hoy de la agenda y de Notion Calendar; las tareas vencidas, de hoy o de prioridad alta (se completan desde ahí) y los avisos de hoy y mañana. La frase de resumen es una plantilla, no IA.
- **Tus secciones** enseña, por cada sección, un dato calculado: lo que queda del presupuesto del mes, la próxima deuda del viaje abierto y el próximo vencimiento de Documentos (en MhFitness: los entrenos de la semana y las kcal de hoy).
- **El «asesor» de Finanzas y el plan del Gimnasio son plantillas**, no IA: frases y repartos calculados con tus datos.
- **Ver un documento entero:** pulsa su título en la lista. Se abre el texto completo, con saltos de línea y los enlaces pulsables (en el móvil también). «Editar» desde esa misma ventana.
- **La búsqueda de Documentos es por palabras**: ignora tildes, plurales y palabras vacías. Si la consulta pregunta por una fecha («cuándo vence…»), destaca el vencimiento del mejor resultado.
- **La fecha de vencimiento se detecta al guardar** si no la indicas: busca fechas tipo `14/03/2027` o «14 de marzo de 2027» cerca de palabras como «vence», «caduca» o «válido hasta».
- **Los datos de la versión anterior se actualizan solos** al abrir: las notas rápidas pasan a Documentos y los gastos sin categoría a «Otros».

## Pruebas

`pruebas/pruebas.playwright.js` recorre las secciones de las dos apps, la separación (página de inicio, datos aparte, API vieja cerrada), las recetas, Documentos (adjuntar, buscar, abrir, llevar archivos con la copia y archivos cifrados por cuenta), la copia de seguridad, la sincronización entre dos dispositivos, la actualización de datos antiguos, el calendario, la app instalada abriéndose sin el PC, las cuentas (crear, entrar desde otro dispositivo, datos cifrados en el navegador y en el PC, varias cuentas, exportar e importar, y la seguridad del servidor), el móvil a 375 px y el teclado (53 pruebas, incluidas las de viajes, el bloque Hoy, la sesión de fuerza, los macros, el gasto rápido y los entrenamientos guardados). Van contra el puerto 5174 con datos ficticios, para no tocar nunca los reales:

```bash
python servidor.py --puerto 5174 --pruebas --datos pruebas/datos-de-prueba
```

El archivo es una función `async (page) => …` para el servidor MCP de Playwright; en un script propio de Playwright se usa igual pasándole la página.

## Pendiente

- **Cuentas:** cambiar la contraseña (hay que volver a cifrar todo con la clave nueva), borrar una cuenta también del PC y subir al PC una cuenta creada en la web.

- **Calendario en vivo**: ahora es una foto que hay que pedir a Claude que actualice; se podría programar una actualización automática.
- **Conexión real** con correo y gestor de tareas: hoy `Fuentes[...].obtener()` devuelve datos de ejemplo (la «Agenda» del Inicio también).
- **Documentos**: buscar dentro de los PDF y Word (hoy se buscan por título, nombre y notas) y meter los archivos en «Exportar cuenta».
- **Búsqueda con IA** en lenguaje natural de verdad: la actual es local y por palabras.
- **Sincronizar fuera de casa**: por decisión de privacidad, el móvil solo sincroniza en la wifi de casa.
- **Avisos fuera de la app**: los recordatorios ya avisan con la app cerrada (desde el PC). Falta un resumen matutino y botón «Hecho» en el propio aviso (iPhone no admite botones en los avisos web).
- **Comida**: base de alimentos con calorías y macros por ración; hoy cada comida se apunta a mano (con los macros opcionales). Los entrenos de fuerza ya llevan ejercicios, series y rutinas.
- **Finanzas**: categorías personalizadas, ingresos y conexión con el banco. El gasto ya se apunta en dos toques (importe primero, categoría sugerida y habituales).

