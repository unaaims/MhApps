---
name: Mi Vida Organizada
description: Panel personal siempre oscuro, cálido como luz de lámpara, con titulares en serif editorial y datos que se leen de un vistazo.
colors:
  fondo-brasa: "#17120f"
  superficie-cuero: "#201a16"
  superficie-elevada: "#2a231d"
  texto-marfil: "#f4ecdf"
  texto-arena: "#b8a998"
  borde-cacao: "#3a3028"
  pista-cacao: "#3b3129"
  acento-miel: "#f1c58b"
  acento-texto: "#1f1610"
  acento-suave: "#36291d"
  peligro-coral: "#ff9078"
  aviso-ambar: "#e8b04a"
  ok-salvia: "#8fd0a4"
  area-trabajo: "#86aedb"
  area-salud: "#8fcba0"
  area-dinero: "#e2b04e"
  area-hogar: "#ec9272"
  area-personal: "#c9a0e6"
typography:
  display:
    fontFamily: "Literata, ui-serif, 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif"
    fontSize: "3.1rem"
    fontWeight: 600
    lineHeight: 1.06
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Literata, ui-serif, Georgia, serif"
    fontSize: "1.22rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.005em"
  figure:
    fontFamily: "Literata, ui-serif, Georgia, serif"
    fontSize: "2.3rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.025em"
    fontFeature: "'lnum', 'tnum'"
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.88rem"
    fontWeight: 600
    lineHeight: 1.2
  code:
    fontFamily: "ui-monospace, Consolas, monospace"
    fontSize: "0.92em"
    fontWeight: 400
    lineHeight: 1.45
  emoji:
    fontFamily: "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif"
    fontSize: "1.7rem"
    fontWeight: 400
    lineHeight: 1
rounded:
  s: "11px"
  m: "16px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  card:
    backgroundColor: "{colors.superficie-cuero}"
    textColor: "{colors.texto-marfil}"
    rounded: "{rounded.m}"
    padding: "18px"
  button:
    backgroundColor: "{colors.superficie-cuero}"
    textColor: "{colors.texto-marfil}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  button-primary:
    backgroundColor: "{colors.acento-miel}"
    textColor: "{colors.acento-texto}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  chip:
    backgroundColor: "{colors.superficie-elevada}"
    textColor: "{colors.texto-arena}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "36px"
  input:
    backgroundColor: "{colors.superficie-elevada}"
    textColor: "{colors.texto-marfil}"
    rounded: "12px"
    padding: "9px 12px"
    height: "44px"
  nav-link-active:
    backgroundColor: "{colors.acento-suave}"
    textColor: "{colors.acento-miel}"
    rounded: "{rounded.s}"
    padding: "11px 12px"
---

# Design System: Mi Vida Organizada

## Overview

**Creative North Star: "El cuaderno junto a la lámpara"**

Una sola persona abre esta app a diario, muchas veces de noche, para saber qué tiene que saber hoy. La interfaz se comporta como un cuaderno bien editado a la luz cálida de una lámpara: fondos marrón brasa en vez de negro frío, titulares en serif como los de una revista, cifras grandes y legibles, y un único acento de miel. Nada grita; lo importante se ve porque está bien jerarquizado, no porque brille.

La densidad es media-alta pero respirada: tarjetas con líneas finas en lugar de cajas pesadas, mucho texto corto, y datos clave (kcal, euros, días) como protagonistas tipográficos. Es una herramienta de uso diario (modo Operate): manda la legibilidad y la rapidez de apuntar; la personalidad vive en la tipografía y el color, no en la decoración.

La app es **siempre oscura**: no existe modo claro (decisión del dueño). Los cinco colores de área (trabajo, salud, dinero, hogar, personal) son pasteles apagados que solo etiquetan; nunca compiten con el acento.

**Key Characteristics:**
- Oscuro cálido (marrón brasa y marfil), nunca azul-negro frío.
- Serif Literata para titulares y cifras; sans del sistema para todo lo demás.
- Un solo acento (miel) para acciones y estado activo.
- Profundidad por capas tonales y líneas finas, con sombra suave y baja.
- Redondeos generosos y botones en píldora; tacto táctil de móvil primero (objetivos de 44 px).

## Colors

Paleta cálida y baja en croma: marrones de cacao como superficies, marfil como texto, miel como único acento y pasteles apagados para clasificar por áreas.

### Primary
- **Miel** (`acento-miel`, #f1c58b): acciones primarias, enlaces, estado activo de la navegación, foco y selección. Con texto `acento-texto` (#1f1610) encima.
- **Miel suave** (`acento-suave`, #36291d): fondo del elemento de navegación activo y del resumen matutino.

### Secondary (áreas de la vida)
- **Azul trabajo** (#86aedb), **Salvia salud** (#8fcba0), **Ámbar dinero** (#e2b04e), **Terracota hogar** (#ec9272), **Lila personal** (#c9a0e6): etiquetan secciones, iconos y barras. Se usan como tinte (≈13–20 % sobre la superficie) y como color de barra/anillo, no como fondo sólido.

### Neutral
- **Brasa** (`fondo-brasa`, #17120f): fondo de la app, con un resplandor radial cálido (#241b14) arriba a la izquierda.
- **Cuero** (`superficie-cuero`, #201a16): tarjetas, navegación y diálogos.
- **Cuero elevado** (`superficie-elevada`, #2a231d): campos, chips, hover.
- **Marfil** (`texto-marfil`, #f4ecdf): texto principal.
- **Arena** (`texto-arena`, #b8a998): texto secundario, metadatos, ayudas.
- **Cacao** (`borde-cacao`, #3a3028) y **pista** (`pista-cacao`, #3b3129): bordes finos y fondo de barras/anillos.

### Estados
- **Coral** (`peligro-coral`, #ff9078): errores, excesos, borrar. **Ámbar** (`aviso-ambar`, #e8b04a): avisos. **Salvia** (`ok-salvia`, #8fd0a4): hecho/correcto.

### Named Rules
**La regla de la lámpara.** Todos los neutrales tiran a cálido (matiz marrón). Prohibido el gris azulado o el negro puro.
**La regla de una sola voz.** El miel es el único acento de interfaz; los colores de área clasifican pero nunca pintan botones ni fondos grandes.

## Typography

**Display / Headline Font:** Literata (variable 200–900, incluida en `css/fuentes/`, funciona sin conexión) con serif del sistema como alternativa (New York en iPhone, Palatino en Windows).
**Body / Label Font:** pila `system-ui` nativa de cada dispositivo.
**Code / Emoji:** monoespaciada y emojis del sistema, sin fuentes propias; no son fuentes de marca.

**Character:** una voz editorial (serif, a veces cursiva) para titular y cifrar, y una voz funcional neutra para leer y operar.

### Hierarchy
- **Display** (Literata 600, 2.15rem móvil / 3.1rem escritorio, 1.06, −0.025em): título de cada sección (`h1`).
- **Headline** (Literata 600, 1.22rem; «Hoy» 2rem): título de tarjeta; títulos de documentos 1.08rem.
- **Figure** (Literata 600, 2.3rem, cifras alineadas `lnum tnum`): gastado, presupuesto, descanso, cifras del día (1.7rem).
- **Subtitle** (Literata cursiva 500, 1.04–1.08rem, color arena): fecha bajo el título y encabezados de bloque (`titulo-seccion`).
- **Body** (system 400, 1rem, 1.45; párrafos máx. 60–72ch, `text-wrap: pretty`).
- **Label** (system 600, 0.76–0.9rem): etiquetas, metadatos y botones de texto.
- **Code** (monoespaciada del sistema: `ui-monospace`, Consolas; 0.92em): solo fragmentos `<code>` dentro de ayudas, sobre fondo cuero elevado y radio de 6 px.
- **Emoji** (pila del sistema: Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji; 1.7rem): únicamente el emoji del botón de Dietas, dentro de su cuadro de 48 px.

### Named Rules
**La regla de las cifras.** Toda cifra que se compara o suma usa cifras tabulares (`tabular-nums`); las grandes, en serif con cifras alineadas.

## Layout

Móvil primero. Contenido en una columna con `main` de 16 px de margen lateral y hueco inferior para la barra de navegación (92 px + zona segura). A partir de 900 px aparece una barra lateral fija de 236 px y el contenido se centra hasta 1180 px con rejilla de 2 columnas (las tarjetas «anchas» ocupan las dos). Los datos con anillo pasan de 2 a 4 columnas desde 720 px. Ritmo de espaciado de 6, 8, 12, 16, 20, 24 y 32 px; huecos de 16 px (20 px en escritorio) entre tarjetas. Navegación: barra inferior de 5 apartados en móvil (Inicio, Finanzas, Gimnasio, Comida, Documentos), lateral en escritorio; el resto de pantallas (Viajes, Entreno, Dietas) cuelga de una de ellas. Objetivo táctil mínimo 44 px.

## Elevation & Depth

Profundidad por **capas tonales** (fondo → cuero → cuero elevado) más una sombra baja y suave: un brillo interior casi invisible arriba, una sombra corta y otra amplia y difusa (`0 1px 0 rgba(255,236,210,.04) inset, 0 1px 2px rgba(0,0,0,.35), 0 10px 28px rgba(8,4,2,.32)`). Las tarjetas añaden un borde de 1 px en cacao al 75 %. Los diálogos usan una sombra mayor (`0 24px 60px rgba(0,0,0,.3)`) sobre un velo marrón (`rgba(14,9,5,.6)`). La barra inferior y la lateral se separan con una línea, sin sombra.

### Named Rules
**La regla de lo plano en reposo.** Las superficies no cambian de elevación al pasar el ratón: el feedback es de color o borde, nunca de sombra.

## Shapes

Lenguaje redondeado y suave: tarjetas y paneles a 16 px, elementos pequeños y navegación a 11–12 px, botones y chips en píldora (999 px) y botones de icono circulares. Los iconos de fila son cuadrados de 38 px con esquina de 12 px y tinte del color de área. Anillos de progreso con extremo redondeado; barras de 8 px totalmente redondeadas. Bordes siempre de 1 px; las líneas finas separan filas en vez de cajas anidadas.

## Components

### Buttons
- **Forma:** píldora, 44 px de alto, 0 16 px de relleno; icono 18 px.
- **Primario:** fondo miel, texto `acento-texto`. **Estándar:** cuero con borde cacao. **Texto:** miel, sin fondo, 40 px. **Icono:** círculo de 44 px. **Peligro:** texto coral.
- **Estados:** al pulsar escala a .97 con curva `cubic-bezier(.23,1,.32,1)`; el resalte al pasar el ratón solo existe donde hay ratón (`hover: hover`), con fondo elevado o borde miel.

### Chips y etiquetas
- **Pastilla** (filtros): 36 px, fondo elevado, borde cacao, texto arena; al pasar, borde miel.
- **Etiqueta**: píldora pequeña con punto, color de área al 13 % de tinte; no se parte en dos líneas.

### Cards
- 16 px de radio, cuero, sombra suave y borde fino; relleno 18 px. Cabecera con título serif y acción de texto a la derecha. «Hoy» es la tarjeta héroe: más relleno (24–36 px), titular de 2 rem y frase del día en serif.

### Inputs
- Campo de 44 px, fondo elevado, borde cacao, radio 12 px; en foco el borde pasa a miel y aparece el contorno de 3 px del foco global.

### Navigation
- Enlaces de 11 px de radio, texto arena; el activo lleva fondo miel suave y texto miel. En móvil, icono encima de texto de 11 px; en escritorio, icono a la izquierda de 22 px.

### Anillos y barras de datos
- Anillo de 58 px con trazo de color de área sobre pista cacao, cifra centrada en negrita; barras de 8 px que pasan a coral al exceder.

### Botón de Dietas (firma)
- Botón horizontal de 68 px al inicio de Comida: emoji 🥗 en un cuadro de 48 px tintado de salvia, título en negrita y una línea con el menú de hoy; borde salvia al pasar el ratón.

## Do's and Don'ts

### Do:
- **Do** mantener todos los neutrales cálidos y la app siempre oscura.
- **Do** usar Literata solo para titulares, cifras y títulos de documento; todo lo demás en sans del sistema.
- **Do** reservar el miel para acciones, foco y estado activo; el color de área solo como tinte o barra.
- **Do** dar 44 px mínimos a todo lo tocable y aplicar el hover solo bajo `(hover: hover) and (pointer: fine)`.
- **Do** animar con las curvas `--salida` (.23,1,.32,1) y `--entre` (.77,0,.175,1), con entrada escalonada de 45 ms al abrir una sección, y respetar `prefers-reduced-motion`.
- **Do** escribir en español de España, en euros y con cifras tabulares.

### Don't:
- **Don't** usar negro puro, grises azulados ni un modo claro.
- **Don't** pintar botones o fondos grandes con los colores de área.
- **Don't** cambiar la sombra al pasar el ratón ni usar rebotes o animaciones largas.
- **Don't** anidar cajas dentro de cajas: separar con líneas finas.
- **Don't** meter fuentes o recursos desde servidores externos: todo va dentro de la app (privacidad y uso sin conexión).
