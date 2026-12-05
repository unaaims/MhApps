# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Una sola persona: su dueño. La usa para su vida personal, desde el ordenador y desde el móvil. No hay otros usuarios, roles ni cuentas.

## Product Purpose

Son dos apps hermanas (antes una sola, Mi Vida Organizada, separada el 2026-12-05 porque mezclaba demasiado): **MhVida** reúne agenda, tareas, recordatorios, dinero y papeleo; **MhFitness**, gimnasio, comida, dieta y recetas. Cada una reúne en un solo sitio lo que normalmente está repartido en varias apps. Su razón de ser es **verlo todo de un vistazo**: abrir la app y saber qué hay hoy, qué vence pronto y cómo van el dinero y la salud, sin ir saltando entre herramientas.

Funciona bien si la pantalla de Inicio responde a «¿qué tengo que saber hoy?» en unos segundos y el resto de secciones solo se visitan para apuntar o profundizar.

## Positioning

Un panel personal único cuyas secciones se alimentan entre sí: los pagos fijos de Finanzas y los documentos con fecha de Documentos aparecen solos como avisos en Inicio. Una app de tareas, una de gastos y una de notas por separado no pueden ofrecer ese cruce.

## Operating Context

- Se abre a diario, sobre todo para consultar; apuntar algo debe costar pocos toques.
- Cinco secciones en la navegación, con estos nombres: **Inicio**, **Finanzas**, **Gimnasio**, **Comida** y **Documentos**. Lo que no cabe ahí va «escondido» dentro de una de ellas (Viajes, dentro de Finanzas; Entreno y Ejercicios, dentro de Gimnasio; Dietas, dentro de Comida). Salud se separó en Gimnasio y Comida el 2026-12-03.
- El dueño mantiene además una bóveda de Obsidian como «cerebro» de notas, con sus propias convenciones en el `CLAUDE.md` de la bóveda. Documentos está conectado a ella.
- La idea nació de un vídeo sobre organizar la vida con cuatro sistemas: panel de vida, asesor financiero, entrenador y segundo cerebro.

## Capabilities and Constraints

Hecho hoy:

- **Inicio:** bloque «Hoy» con lo que toca (eventos con hora, tareas urgentes, entreno y avisos de hoy y mañana), barra de añadir rápido bajo el saludo, un resumen de cada sección con su dato clave (Finanzas, Viajes, Gimnasio, Comida, Documentos), calendario con los próximos eventos de Notion Calendar en una tira horizontal (las clases agrupadas por día y desplegables), agenda por días con recordatorios diarios (medicación) que se marcan con tick y una barra de progreso, tareas con prioridad, fecha y área, avisos de los próximos 7 días y frase de resumen generada por plantilla. Las fuentes conectadas (simuladas) se gestionan en Ajustes.
- **Finanzas:** gastos por categoría frente a límites mensuales, metas de ahorro y pagos fijos. El gasto se apunta en dos toques: importe primero, concepto opcional, categoría sugerida por lo ya apuntado, gastos habituales y «repetir último».
- **Viajes** (dentro de Finanzas, fuera de la navegación para no saturarla): presupuesto por viaje, gastos en cuatro conceptos con color propio (alojamiento, transportes, comida, compras), gráfico global repartido por conceptos y cuentas entre las personas del viaje: quién pagó cada gasto o si fue a medias, quién ha pagado más y cuánto se deben. Cada gasto puede repartirse solo entre quienes lo compartieron, a partes iguales o con importes distintos por persona, y los pagos entre personas se marcan como hechos para que las cuentas se recalculen (inspirado en el reparto de gastos de Tricount, sin copiar su código ni su marca).
- **Comida:** objetivos de calorías y macros, comidas (con macros opcionales, barras de macros del día frente a su objetivo, «repetir ayer» y comidas habituales), posibles comidas, peso y acceso a Dietas.
- **Gimnasio:** plan semanal y registro de entrenos. El entreno de fuerza se registra por ejercicio y serie (peso y repeticiones), con temporizador de descanso, copia de la última sesión, progreso por ejercicio y entrenamientos guardados (rutinas con día fijo de la semana que programan el plan semanal y se empiezan desde Gimnasio o desde el Inicio). «Constancia» enseña los días entrenados en la semana y en el mes, estilo BasicFit. La sesión es una pantalla escondida dentro de Gimnasio, como Viajes dentro de Finanzas. Una **biblioteca de 111 ejercicios** (buscador, filtros, ficha con dibujos originales de inicio y final, pasos y consejo) sirve para elegir qué añadir a la sesión; admite imágenes propias del usuario. Un **entrenador personal con IA** (botón redondo arriba a la derecha) resuelve dudas y alternativas sin inventar datos; funciona desde el móvil sin el PC con una clave gratuita de Gemini (o de Anthropic) guardada en cada dispositivo.
- **Documentos:** textos con búsqueda por palabras y detección de fechas de vencimiento. Con el servidor local busca también en la bóveda de Obsidian y puede crear notas nuevas en su carpeta `inbox/`.
- Sincronización entre PC y móvil, y copia de seguridad en JSON (descargar y restaurar).
- **Todo en un mismo sitio:** cada documento guardado en la app (también desde el móvil y sin conexión) se copia solo a la bóveda de Obsidian, a `inbox/`, en cuanto el dispositivo ve el PC. No tiene que ser inmediato.
- Otras sesiones de Claude guardan documentos y resúmenes de conversación en la bóveda (instrucción global en `~/.claude/CLAUDE.md`), y por eso aparecen en Documentos.

Restricciones y hechos técnicos:

- HTML, CSS y JavaScript sin frameworks ni módulos ES; se abre con doble clic en `index.html`. La conexión con Obsidian necesita además `servidor.py` (Python, sin dependencias).
- **La app nunca modifica ni borra notas de la bóveda**: solo lee y crea notas nuevas en `inbox/`.
- **El PC guarda los datos** (`datos/organizacion.json` y `datos/fitness.json`, a través de `servidor.py`) y el móvil los comparte por la wifi de casa, con una clave de acceso. Cada navegador conserva una copia para funcionar sin conexión; los cambios simultáneos se fusionan. La app queda instalada en el iPhone y se abre sin el PC; se pone al día cuando vuelve a verlo en la wifi de casa. El `https` que eso exige se consigue con un certificado propio creado en el PC, sin servicios externos.
- Interfaz y textos en español de España; moneda en euros; «hoy» según la zona horaria de Ajustes.
- La app es **siempre oscura**; no hay modo claro ni selector de tema (decisión del dueño).
- El calendario de Notion Calendar es una foto que actualiza Claude a petición, no una conexión en vivo. Correo y gestor de tareas son fuentes simuladas con datos de ejemplo.
- Los consejos de Finanzas, el plan del Gimnasio y la búsqueda de Documentos no usan IA.
- **La privacidad manda sobre la comodidad.** Los datos y la sincronización se quedan en casa: nada de nubes ni redes de terceros para guardar o mover los datos. No hace falta que la sincronización sea inmediata; basta con que el móvil se pueda usar siempre y se ponga al día cuando pueda.
- El dueño acepta conectar servicios externos como fuentes (calendario, correo, IA) cuando aporten valor, sabiendo qué se comparte.

Decisiones abiertas:

- Si la app debe llegar a editar notas existentes de la bóveda (hoy no lo hace: un documento editado tras copiarse conserva en Obsidian su versión original).
- Qué servicios externos se conectan primero.

## Brand Commitments

- Nombres: **MhVida** y **MhFitness** (la «h» va a propósito). Mismo tema oscuro; cambia el acento (ámbar MhVida, verde MhFitness).
- Voz: cercana y directa, de tú, sin tecnicismos. Los mensajes dicen qué pasa y qué hacer.
- Modo oscuro permanente.

## Evidence on Hand

- Datos de ejemplo en `organizacion/js/datos.js` y `fitness/js/datos.js` (ficticios; no son datos reales del dueño).
- 49 pruebas de extremo a extremo en `pruebas/pruebas.playwright.js`, con una bóveda ficticia en `pruebas/boveda-de-prueba/`.
- No hay usuarios externos, testimonios ni métricas, y no deben inventarse.

## Product Principles

1. **El Inicio manda.** Si algo importa hoy, tiene que verse en Inicio sin entrar en otra sección.
2. **Consultar es más frecuente que apuntar, y apuntar debe ser rápido.** Ninguna alta habitual debería pedir más de un campo obligatorio.
3. **Las secciones se alimentan entre sí.** Un dato apuntado una vez aparece donde haga falta; no se duplica a mano.
4. **Honestidad sobre lo que es automático.** Lo simulado o generado por plantilla se dice; no se presenta como IA ni como conexión real.
5. **Igual de usable en el móvil que en el PC.** Toda función nueva se diseña para las dos pantallas.

## Accessibility & Inclusion

Navegable con teclado, foco visible, controles con nombre accesible, objetivos táctiles de al menos 44 px y contraste suficiente sobre fondo oscuro. Con «reducir movimiento» se quitan desplazamientos y escalas, y se conservan los cambios de color y opacidad.
