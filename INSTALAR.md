# Instalar MhVida y MhFitness en el móvil

Son dos apps: **MhVida** (tareas, agenda, recordatorios, finanzas, viajes y documentos) y **MhFitness** (gimnasio, comida y recetas). Se instalan por separado y puedes tener solo una.

No son apps de la App Store ni de Google Play: son **apps web**. Se abren desde un enlace, se añaden a la pantalla de inicio y desde ahí funcionan como cualquier app, también sin internet.

Hay dos formas de usarlas:

| | Versión web (recomendada) | Con tu PC en casa |
|---|---|---|
| Qué necesitas | Solo el móvil | Un PC con Windows y Python, en la misma wifi |
| Dónde están tus datos | Solo en ese móvil | En tu PC, compartidos entre PC y móviles |
| Sin internet | Funciona | Funciona; se pone al día al volver a casa |
| Extras | — | Sincronización y Obsidian |
| Dificultad | 1 minuto | 15 minutos la primera vez (certificado) |

## Versión web (iPhone y Android)

La dirección es la página de GitHub Pages del repositorio:

**https://unaaims.github.io/MhApps/**

Ahí verás dos botones, MhVida y MhFitness. Entra en la app que quieras y sigue los pasos de tu móvil. Para la otra, vuelve a la página y repite.

### iPhone (Safari)

1. Abre el enlace en **Safari** y pulsa **MhVida** o **MhFitness**.
2. Ya dentro de la app (no en la página de los dos botones), pulsa el botón **Compartir** (el cuadrado con la flecha hacia arriba).
3. Baja y elige **Añadir a pantalla de inicio** → **Añadir**.
4. Abre la app **desde el icono nuevo**. A partir de aquí, úsala siempre desde el icono: en iPhone, Safari y la app instalada guardan sus datos por separado.

### Android (Chrome)

1. Abre el enlace en **Chrome** y pulsa **MhVida** o **MhFitness**.
2. Ya dentro de la app, Chrome suele ofrecer **Instalar aplicación** abajo. Si no sale, abre el menú **⋮** (arriba a la derecha) → **Instalar aplicación** (en algunos móviles, «Añadir a pantalla de inicio» → **Instalar**).
3. Abre la app desde el icono nuevo, que también aparece en el cajón de aplicaciones.

### Lo que conviene saber

- **Tus datos se quedan en tu móvil.** No se envían a ningún servidor (la web solo entrega el código de la app). Por eso no se comparten entre dispositivos: lo que apuntes en el móvil no aparece en otro.
- **Haz copias.** En **Ajustes** (el engranaje) → **Descargar copia** guardas todo en un archivo. Con **Restaurar copia** lo recuperas en otro móvil o después de reinstalar. Si borras la app o los datos del navegador, sin copia se pierden.
- **La primera vez sale una bienvenida** que te pide tu nombre (opcional). No hay cuentas ni contraseñas: la app empieza vacía y vas apuntando lo tuyo.
- **Actualizaciones:** solas. Al abrir la app con internet, si hay versión nueva se descarga y se recarga.
- **Entrenador IA (MhFitness):** es opcional. Si lo quieres, crea una clave gratis en aistudio.google.com/apikey y pégala con el botón de la llave del chat. Se guarda solo en tu móvil y el móvil habla directamente con Google.

## Con tu PC en casa (sincronización)

Para tener los mismos datos en el PC y en varios móviles, y conectar Obsidian:

1. **Descarga el código.** En GitHub: botón verde **Code** → **Download ZIP**, y descomprímelo. O, con Git: `git clone` del repositorio.
2. **Instala Python 3** (python.org; marca «Add Python to PATH»).
3. **Arranca:** doble clic en `iniciar.bat`. La ventana muestra las direcciones y la clave para el móvil. Déjala abierta.
4. **Móvil:** la primera vez hay que instalar el certificado de tu PC (es lo que permite el `https` en casa, sin servicios externos).
   - **iPhone:** sigue [GUIA-IPHONE.md](GUIA-IPHONE.md).
   - **Android:** abre en Chrome la dirección del certificado que muestra la ventana (puerto 5175) y descárgalo. Luego **Ajustes → Seguridad → Cifrado y credenciales → Instalar un certificado → Certificado de CA** y elige el archivo descargado (el nombre del menú cambia un poco según la marca; busca «certificado» en Ajustes). Android avisará de que «la red podría estar supervisada»: es normal con un certificado propio. Después abre la dirección del paso 2 de la ventana, escribe la clave y sigue los pasos de Android de arriba para instalar cada app.
5. Si venías de la app única de antes (Mi Vida Organizada), reparte primero tus datos: ver «Separar los datos de la app de antes» en el [README](README.md).

## Por qué no hay un zip, un HTML o una app de tienda para el móvil

- **Un HTML o un zip descargado no se puede instalar.** iPhone y Android solo dejan «añadir a la pantalla de inicio» una app que llega por `https`. Abierta desde un archivo, no se guarda para funcionar sin internet y en iPhone ni siquiera puede abrir sus propios archivos.
- **Una app de la App Store** exige pagar 99 € al año a Apple; fuera de la tienda, el iPhone no instala apps.
- **Un APK para Android** sería posible, pero sería otra app que mantener y no aportaría nada que la versión web no haga ya.

## Para el dueño del repositorio: activar la web

La web se publica sola en cada push a `main` con `.github/workflows/pages.yml`, que prepara `herramientas/preparar_web.py`. Solo se publica `comun/`, `organizacion/` y `fitness/`: nunca `servidor.py`, `herramientas/`, `pruebas/`, `datos/` ni `privado/`.

1. **Repositorio privado:** GitHub Pages solo funciona en repositorios privados con **GitHub Pro**, que es gratis con el **GitHub Student Developer Pack** (education.github.com/pack). La otra opción es hacer el repositorio público. En los dos casos **la web es pública**: cualquiera con el enlace puede abrirla (los datos de cada persona, no: se quedan en su móvil).
2. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Haz un push a `main`, o ve a **Actions → Publicar la web → Run workflow**. En un par de minutos la web está en `https://<usuario>.github.io/<repositorio>/`.
4. Para probarla antes en el PC: `python herramientas/preparar_web.py` y `python -m http.server 8000 --directory _site`, y abre `http://localhost:8000/`.
