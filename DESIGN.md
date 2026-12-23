---
name: MhVida y MhFitness
description: Apps personales siempre oscuras. Cada pantalla tiene un lienzo de color pleno con lo que toca mirar primero, y los datos se recorren con el dedo.
colors:
  noche: "#0f1430"
  noche-superficie: "#1a2145"
  noche-elevada: "#262f5a"
  noche-texto: "#f1f3ff"
  noche-texto-2: "#b1b9dc"
  ambar: "#ffb938"
  tinta: "#1a1433"
  bosque: "#0b1c17"
  bosque-superficie: "#132b23"
  bosque-elevada: "#1d3b31"
  bosque-texto: "#eefaf3"
  bosque-texto-2: "#a6c7b8"
  verde: "#74e39d"
  tinta-bosque: "#07241a"
  peligro: "#ff8673"
  aviso: "#ffc861"
  ok: "#6fdba5"
  area-trabajo: "#6ea8ff"
  area-salud: "#5fd39a"
  area-dinero: "#ffd04d"
  area-hogar: "#ff93b0"
  area-personal: "#b99bff"
typography:
  display: { fontFamily: "Mona Sans", fontWeight: 800, fontStretch: "112%", letterSpacing: "-0.045em" }
  figure: { fontFamily: "Mona Sans", fontWeight: 800, fontStretch: "condensada", fontFeature: "'lnum'" }
  body: { fontFamily: "Mona Sans", fontSize: "1rem", fontWeight: 400, lineHeight: 1.45 }
rounded: { s: "14px", m: "24px", pill: "999px" }
---

# Sistema de diseño: MhVida y MhFitness

Los valores exactos están en `comun/css/estilos.css` (`:root` para MhVida, `.app-fitness` para MhFitness). Este documento explica las reglas; si algo no cuadra, manda el CSS.

## Idea

**Un lienzo por pantalla.** Al abrir una sección principal (Inicio, Finanzas, Hoy, Gimnasio, Comida) hay un solo panel pintado entero con el color de la app, y ahí está la respuesta a «¿qué miro primero?»: lo siguiente del día, lo gastado en el mes, los entrenos de la semana. Todo lo demás va en paneles oscuros y tranquilos.

**Los datos se tocan.** Una gráfica no es un dibujo: se recorre con el dedo, el ratón o las flechas, y la lectura cambia al momento.

Las dos apps comparten letra, formas y movimiento. Cambian el color de fondo y el del lienzo:

| | Fondo | Paneles | Lienzo | Tinta sobre el lienzo |
|---|---|---|---|---|
| MhVida | noche `#0f1430` | `#1a2145` | ámbar `#ffb938` | `#1a1433` |
| MhFitness | bosque `#0b1c17` | `#132b23` | verde `#74e39d` | `#07241a` |

## Color

- Siempre oscuras: no hay modo claro (decisión del dueño).
- **El lienzo** (`.lienzo`) se usa como mucho una vez por pantalla; las de consulta, como Documentos o Recetas, no lo llevan. Dentro, todo se escribe en `--tinta` o `--tinta-2`; nada de colores de área.
- **El acento** (el mismo color) marca acciones, foco y sección activa.
- **Los colores de área** (trabajo, salud, dinero, hogar, personal) van en iconos de fila, puntos y barras, siempre con su nombre escrito al lado: el color solo nunca informa.
- Contraste mínimo medido: 6:1 en todos los pares de texto y fondo.

## Letra

Una sola familia, **Mona Sans** (variable, licencia OFL, `comun/css/fuentes/`), incluida en la app para que funcione sin conexión y sin pedir nada fuera. El carácter sale de sus ejes: **ancha** y pesada en los títulos, **estrecha** y pesada en las cifras, normal en el texto.

No se usa `tabular-nums`: en esta letra cambia el cero por uno con barra.

## Forma

- Paneles de 24 px de radio, sin borde ni sombra; la profundidad es el cambio de tono.
- Iconos de fila: cuadrado de color pleno con el dibujo en oscuro. Iconos propios, no emojis.
- Las filas se separan con una línea fina, no con cajas dentro de cajas.
- Navegación: barra flotante en el móvil y lateral desde 900 px, con un indicador que se desliza a la sección activa.
- Mínimo táctil de 44 px.

## Interacción (`comun/js/gestos.js`)

- **Recorrer** (`[data-explorar]`): línea del día, gasto por días, progreso y peso. Es un `role="slider"`: también va con flechas, Inicio y Fin. Al salir con el ratón vuelve la lectura inicial; con el dedo se queda.
- **Filas**: en táctil, Editar y Borrar se esconden tras «⋯» o deslizando la fila a la izquierda. Con ratón se ven siempre.
- **Diálogos**: en el móvil son una hoja que sube desde abajo y se cierra arrastrándola.
- **Listas**: al completar o borrar algo, las demás filas se deslizan a su sitio nuevo.

## Movimiento

Curvas `--salida` y `--entre`; menos de 300 ms salvo la hoja. Se anima `transform` y `opacity`. Con `prefers-reduced-motion` no se mueve nada. El movimiento explica de dónde viene algo; si no explica nada, sobra.

## No

- Dos lienzos en la misma pantalla.
- Negro puro, modo claro, sombras de adorno, degradados o cursivas decorativas.
- Fuentes, imágenes o código de servidores externos.
- Una gráfica que solo se entienda con el ratón o por el color.
