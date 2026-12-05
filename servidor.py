"""Servidor local de MhVida y MhFitness.

Hace tres cosas:
  - sirve las dos apps, cada una en su carpeta: /organizacion/ (MhVida) y /fitness/ (MhFitness);
  - guarda los datos de cada app en este PC (datos/organizacion.json y datos/fitness.json) para que
    el ordenador y el móvil vean y cambien lo mismo. Cada app solo lee y escribe su archivo;
  - conecta una bóveda de Obsidian (solo MhVida): lee sus notas y crea notas nuevas en inbox/.
    Nunca modifica ni borra notas existentes.

Uso:
    python servidor.py                      # solo este PC; detecta la bóveda abierta en Obsidian
    python servidor.py --red                # también el móvil, en la misma wifi: https con certificado propio y clave
    python servidor.py --apps fitness       # solo una de las dos apps (por defecto, las dos)
    python servidor.py --boveda "D:\\ruta"   # indicar la bóveda a mano

Solo usa la biblioteca estándar de Python (3.9 o superior).
"""
import argparse
import hashlib
import ipaddress
import json
import os
import re
import secrets
import socket
import ssl
import sys
import threading
import unicodedata
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

import certificados

RAIZ = Path(__file__).resolve().parent
CARPETAS_EXCLUIDAS = {".obsidian", ".trash", ".git", "templates"}
ARCHIVOS_EXCLUIDOS = {"CLAUDE.md"}          # instrucciones para el asistente, no conocimiento
CARPETA_DESTINO = "inbox"                   # según las convenciones de la bóveda: lo nuevo entra por inbox
MAX_NOTA = 200_000                          # caracteres que se leen de cada nota
MAX_PETICION = 8_000_000                    # bytes aceptados en una petición de escritura
NO_SERVIR_EXT = {".py", ".pyc", ".log", ".bat", ".key", ".crt", ".cnf", ".srl"}
NO_SERVIR_CARPETAS = {"datos", "__pycache__"}

# Las apps que sirve este servidor: carpeta (que es también su dirección), nombre y la lista que todo estado
# válido de esa app tiene que traer (así un guardado de una app nunca acaba en el archivo de la otra).
APPS = {
    "organizacion": {"nombre": "MhVida", "exige": "tareas", "descripcion": "Tareas, agenda, finanzas y documentos"},
    "fitness": {"nombre": "MhFitness", "exige": "entrenos", "descripcion": "Gimnasio, comida, dietas y recetas"},
}
ACTIVAS = list(APPS)   # las que se sirven en esta ejecución (opción --apps)

BOVEDA = None        # Path de la bóveda, o None si no hay
DATOS = RAIZ / "datos"
CLAVE = None         # clave exigida a los dispositivos que no son este PC (solo con --red)
MODO_PRUEBAS = False


# ---------- Extensiones privadas ----------
# privado/<app>/*.js: pantallas tuyas que no van al repositorio (está en .gitignore), como un plan de dieta con tus
# datos. Si existen, el servidor las añade a la app: las sirve en /<app>/privado/, mete su <script> antes de
# js/app.js y las guarda en la caché para usarlas sin conexión. Sin esa carpeta, la app funciona igual sin ellas.
PRIVADO = RAIZ / "privado"


def extensiones_privadas(app):
    carpeta = PRIVADO / app
    return sorted(p.name for p in carpeta.glob("*.js") if p.is_file()) if carpeta.is_dir() else []


# ---------- Versión de la caché de la app ----------
def huella_de_la_app(carpeta, texto_sw):
    """Huella (hash) de sw.js y de todos los archivos de su lista ARCHIVOS. Si cambia un solo byte de la
    app, cambia la huella; el navegador recibe entonces un sw.js distinto, instala el nuevo y renueva la caché."""
    lista = re.search(r"const ARCHIVOS = \[(.*?)\];", texto_sw, re.S)
    nombres = sorted(set(re.findall(r"'([^']+)'", lista.group(1)))) if lista else []
    h = hashlib.sha256(texto_sw.encode("utf-8"))
    for nombre in nombres:
        archivo = carpeta / nombre
        if nombre.startswith("privado/"):          # extensión privada: vive en privado/<app>/
            archivo = PRIVADO / carpeta.name / nombre[len("privado/"):]
        if archivo.is_file():                      # './' es la carpeta: ya va por index.html
            h.update(nombre.encode("utf-8"))
            h.update(archivo.read_bytes())
    return h.hexdigest()[:10]


# ---------- Datos de la app ----------
class Almacen:
    """Estado de una app en un archivo JSON, con un número de versión que sube en cada guardado."""

    def __init__(self, app):
        self.app = app
        self.candado = threading.Lock()
        self.version = 0
        self.estado = None

    @property
    def archivo(self):
        return DATOS / f"{self.app}.json"

    def cargar(self):
        try:
            d = json.loads(self.archivo.read_text(encoding="utf-8"))
            self.version, self.estado = int(d.get("version", 0)), d.get("estado")
        except (OSError, ValueError):
            self.version, self.estado = 0, None

    def guardar(self, base, estado):
        """Guarda si "base" es la versión vigente. Devuelve (aceptado, versión)."""
        with self.candado:
            if base != self.version:
                return False, self.version
            DATOS.mkdir(parents=True, exist_ok=True)
            if self.archivo.exists():
                os.replace(self.archivo, self.archivo.with_suffix(".anterior.json"))   # una copia del guardado previo
            temporal = self.archivo.with_suffix(".tmp")
            temporal.write_text(json.dumps({"version": self.version + 1, "estado": estado}, ensure_ascii=False), encoding="utf-8")
            os.replace(temporal, self.archivo)   # sustitución atómica: nunca queda un archivo a medias
            self.version += 1
            self.estado = estado
            return True, self.version

    def vaciar(self):
        with self.candado:
            self.version, self.estado = 0, None
            for f in (self.archivo, self.archivo.with_suffix(".anterior.json")):
                f.unlink(missing_ok=True)


ALMACENES = {app: Almacen(app) for app in APPS}


# ---------- Bóveda de Obsidian ----------
def detectar_boveda():
    """Devuelve la bóveda abierta (o la más reciente) según la configuración de Obsidian."""
    candidatos = [
        Path(os.environ.get("APPDATA", "")) / "obsidian" / "obsidian.json",
        Path.home() / ".config" / "obsidian" / "obsidian.json",
        Path.home() / "Library" / "Application Support" / "obsidian" / "obsidian.json",
    ]
    for archivo in candidatos:
        try:
            bovedas = list(json.loads(archivo.read_text(encoding="utf-8")).get("vaults", {}).values())
        except (OSError, ValueError):
            continue
        bovedas.sort(key=lambda b: (bool(b.get("open")), b.get("ts", 0)), reverse=True)
        for b in bovedas:
            ruta = Path(b.get("path", ""))
            if ruta.is_dir():
                return ruta
    return None


def listar_notas():
    notas = []
    for archivo in sorted(BOVEDA.rglob("*.md")):
        relativa = archivo.relative_to(BOVEDA)
        if any(parte in CARPETAS_EXCLUIDAS for parte in relativa.parts[:-1]):
            continue
        if len(relativa.parts) == 1 and relativa.name in ARCHIVOS_EXCLUIDOS:
            continue
        try:
            texto = archivo.read_text(encoding="utf-8", errors="replace")[:MAX_NOTA]
            modificado = datetime.fromtimestamp(archivo.stat().st_mtime).strftime("%Y-%m-%d %H:%M")
        except OSError:
            continue
        notas.append({
            "ruta": relativa.as_posix(),
            "carpeta": relativa.parent.as_posix() if len(relativa.parts) > 1 else "",
            "nombre": archivo.stem,
            "modificado": modificado,
            "texto": texto,
        })
    return notas


def nombre_de_archivo(titulo):
    """minusculas-con-guiones, sin tildes, como piden las convenciones de la bóveda."""
    plano = unicodedata.normalize("NFKD", titulo).encode("ascii", "ignore").decode("ascii").lower()
    plano = re.sub(r"[^a-z0-9]+", "-", plano).strip("-")[:60].strip("-")
    return plano or "nota"


CANDADO_EXPORTADOS = threading.Lock()


def crear_nota(datos):
    """Crea la nota y devuelve su ruta. Si llega con "idApp" (un documento de la app que se copia a la
    bóveda), se recuerda en datos/exportados.json: pedirla dos veces no crea dos notas."""
    id_app = str(datos.get("idApp", ""))
    if not re.fullmatch(r"[\w-]{1,60}", id_app):
        return _crear_nota(datos)
    indice = DATOS / "exportados.json"
    with CANDADO_EXPORTADOS:
        try:
            exportados = json.loads(indice.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            exportados = {}
        ya = exportados.get(id_app)
        if ya and (BOVEDA / ya).is_file():
            return ya
        ruta = _crear_nota(datos)
        exportados[id_app] = ruta
        DATOS.mkdir(parents=True, exist_ok=True)
        indice.write_text(json.dumps(exportados, ensure_ascii=False), encoding="utf-8")
        return ruta


def _crear_nota(datos):
    titulo = " ".join(str(datos.get("titulo", "")).split())[:120]
    texto = str(datos.get("texto", "")).strip()[:MAX_NOTA]
    if not titulo:
        raise ValueError("Falta el título")
    tipo = re.sub(r"[^a-z]", "", str(datos.get("tipo", "")).lower())[:20]
    vence = str(datos.get("vence", ""))
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", vence):
        vence = ""

    propiedades = [f"fecha: {date.today().isoformat()}", "origen: mi-vida-organizada"]
    if tipo:
        propiedades.append(f"tipo: {tipo}")
    if vence:
        propiedades.append(f"vence: {vence}")
    propiedades += ["tags:", "  - inbox"]
    contenido = "\n".join([
        f"# {titulo}", "", "---", *propiedades, "---", "",
        texto or "_Sin contenido._", "",
        "## 🔗 Relacionado", "- [[mi-vida-organizada]]", "", "#inbox", "",
    ])

    carpeta = BOVEDA / CARPETA_DESTINO
    carpeta.mkdir(exist_ok=True)
    base = nombre_de_archivo(titulo)
    for n in range(1, 200):
        destino = carpeta / (f"{base}.md" if n == 1 else f"{base}-{n}.md")
        try:
            with open(destino, "x", encoding="utf-8", newline="\n") as f:   # "x": nunca sobrescribe
                f.write(contenido)
        except FileExistsError:
            continue
        return destino.relative_to(BOVEDA).as_posix()
    raise OSError("Demasiadas notas con el mismo nombre")



def limpiar_notas_de_prueba():
    """Solo con --pruebas: borra las notas de inbox/ de la bóveda de prueba, para que cada prueba deje la
    bóveda como la encontró. Por seguridad, solo si la bóveda está dentro de la carpeta de la app: así nunca
    toca tu bóveda real aunque se arranque con --pruebas por error."""
    if not (MODO_PRUEBAS and BOVEDA is not None and BOVEDA.is_relative_to(RAIZ)):
        return 0
    borradas = 0
    for nota in (BOVEDA / CARPETA_DESTINO).glob("*.md"):    # .gitkeep no es .md: se queda
        nota.unlink(missing_ok=True)
        borradas += 1
    return borradas


# ---------- HTTP ----------
class Manejador(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webmanifest": "application/manifest+json", ".js": "text/javascript"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(RAIZ), **kwargs)

    def log_message(self, formato, *args):
        # Solo se registran las escrituras. args[0] no siempre es texto (en los errores es un código).
        if args and re.match(r"(POST|PUT|DELETE) ", str(args[0])):
            sys.stderr.write("  %s\n" % (formato % args))

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")   # la app cambia; que el navegador no sirva versiones viejas
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def responder(self, codigo, datos):
        cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def autorizado(self):
        """Este PC entra siempre; los demás dispositivos necesitan la clave."""
        try:
            if ipaddress.ip_address(self.client_address[0]).is_loopback:
                return True
        except ValueError:
            pass
        return bool(CLAVE) and secrets.compare_digest(self.headers.get("X-MVO-Clave", ""), CLAVE)

    def leer_cuerpo(self):
        """Lee el cuerpo siempre antes de responder: si se deja a medias, la conexión
        reutilizada interpreta esos bytes como la petición siguiente."""
        try:
            largo = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            largo = -1
        if not 0 <= largo <= MAX_PETICION:
            self.close_connection = True
            self.responder(413, {"error": "Petición demasiado grande"})
            return None
        return self.rfile.read(largo)

    def app_de(self, ruta):
        """('fitness', '/api/datos') para '/fitness/api/datos'; (None, ruta) si la ruta no es de una app activa."""
        m = re.match(r"^/([a-z]+)(/.*)?$", ruta)
        if m and m.group(1) in ACTIVAS:
            return m.group(1), m.group(2) or "/"
        return None, ruta

    def do_GET(self):
        ruta = unquote(urlparse(self.path).path)
        app, resto = self.app_de(ruta)
        if app and resto.startswith("/api/"):
            if not self.autorizado():
                return self.responder(401, {"error": "Falta la clave de acceso"})
            almacen = ALMACENES[app]
            if resto == "/api/datos/version":
                return self.responder(200, {"version": almacen.version})
            if resto == "/api/datos":
                with almacen.candado:
                    return self.responder(200, {"version": almacen.version, "estado": almacen.estado})
            if resto == "/api/calendario":
                # Foto del calendario que deja herramientas/convertir_calendario.py. La leen las dos apps:
                # MhVida la enseña en el Inicio y MhFitness elige con ella el menú de Dietas.
                try:
                    return self.responder(200, json.loads((DATOS / "calendario.json").read_text(encoding="utf-8")))
                except (OSError, ValueError):
                    return self.responder(200, {"actualizado": "", "eventos": []})
            if resto == "/api/boveda/notas" and app == "organizacion":
                if BOVEDA is None:
                    return self.responder(200, {"conectada": False, "nombre": "", "notas": []})
                return self.responder(200, {"conectada": True, "nombre": BOVEDA.name, "destino": CARPETA_DESTINO, "notas": listar_notas()})
            return self.responder(404, {"error": "No existe"})
        if ruta.startswith("/api/"):
            # La app única de antes guardaba en /api/datos. Si un móvil aún la tiene abierta, que no escriba nada.
            return self.responder(410, {"error": "La app se ha separado en MhVida y MhFitness: abre la dirección del PC otra vez"})
        if ruta in ("/", "/index.html"):
            return self.pagina_de_inicio()
        if app and resto == "/manifest.webmanifest":
            return self.manifiesto(app)
        if app and resto in ("/", "/index.html") and ruta != f"/{app}":   # «/fitness» sin barra: redirige el de serie
            return self.pagina_de_app(app)
        if app and resto.startswith("/privado/"):
            nombre = resto[len("/privado/"):]
            if nombre not in extensiones_privadas(app):
                return self.send_error(404)
            return self.enviar(PRIVADO / app / nombre, "text/javascript; charset=utf-8")
        partes = [p for p in ruta.split("/") if p]
        # Solo se sirven las apps activas, lo común y el sw.js de la raíz (que retira el de la app de antes).
        servible = bool(partes) and (partes[0] in ACTIVAS or partes[0] == "comun" or partes == ["sw.js"])
        if (not servible or any(p.startswith(".") for p in partes) or partes[0] in NO_SERVIR_CARPETAS
                or Path(ruta).suffix.lower() in NO_SERVIR_EXT):
            return self.send_error(404)
        if ruta.endswith("/sw.js"):
            archivo = Path(self.translate_path(self.path))
            if archivo.is_file():
                return self.service_worker(archivo, app)
        return super().do_GET()

    def pagina_de_inicio(self):
        """La dirección de siempre: un botón por app. El icono que ya tenías en el móvil abre esta página;
        desde aquí se entra en cada app y se añade la suya a la pantalla de inicio."""
        botones = "".join(
            f'<a class="app app-{app}" href="/{app}/"><b>{APPS[app]["nombre"]}</b><span>{APPS[app]["descripcion"]}</span></a>'
            for app in ACTIVAS)
        cuerpo = PAGINA_INICIO.format(botones=botones).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def enviar(self, archivo, tipo, cuerpo=None):
        cuerpo = archivo.read_bytes() if cuerpo is None else cuerpo
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def pagina_de_app(self, app):
        """index.html de la app, con los <script> de sus extensiones privadas (si las hay) antes de js/app.js."""
        html = (RAIZ / app / "index.html").read_text(encoding="utf-8")
        extra = "".join(f'<script src="privado/{n}"></script>\n  ' for n in extensiones_privadas(app))
        if extra:
            html = html.replace('<script src="js/app.js"></script>', extra + '<script src="js/app.js"></script>', 1)
        self.enviar(None, "text/html; charset=utf-8", html.encode("utf-8"))

    def service_worker(self, archivo, app):
        """Sirve sw.js con la versión de la caché calculada a partir de la app (ver huella_de_la_app)."""
        texto = archivo.read_text(encoding="utf-8")
        privadas = extensiones_privadas(app) if app else []
        if privadas:   # que la app instalada también las tenga sin conexión
            texto = texto.replace("const ARCHIVOS = [", "const ARCHIVOS = [" + "".join(f"'privado/{n}', " for n in privadas), 1)
        version = f"mvo-{app or 'raiz'}-{huella_de_la_app(archivo.parent, texto)}"
        cuerpo = re.sub(r"const CACHE = '[^']*';", f"const CACHE = '{version}';", texto, count=1).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def manifiesto(self, app):
        """El manifiesto de una app instalable. Si llega con la clave del dispositivo, la app instalada
        arranca con ella: en iPhone, la app de la pantalla de inicio no comparte datos con Safari."""
        datos = json.loads((RAIZ / app / "manifest.webmanifest").read_text(encoding="utf-8"))
        clave = parse_qs(urlparse(self.path).query).get("clave", [""])[0]
        if re.fullmatch(r"[\w-]{8,40}", clave):
            datos["start_url"] = f"./?clave={clave}"
        cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/manifest+json")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def escritura(self, metodo):
        ruta = urlparse(self.path).path
        cuerpo = self.leer_cuerpo()
        if cuerpo is None:
            return
        # La cabecera propia impide que otra web escriba aquí con un formulario.
        if self.headers.get("X-MVO") != "1":
            return self.responder(403, {"error": "Petición no permitida"})
        if not self.autorizado():
            return self.responder(401, {"error": "Falta la clave de acceso"})
        try:
            datos = json.loads(cuerpo.decode("utf-8")) if cuerpo else {}
            if not isinstance(datos, dict):
                raise ValueError("Datos no válidos")

            app, resto = self.app_de(ruta)
            if app is None and ruta.startswith("/api/"):   # la app de antes: que no escriba nada (ver do_GET)
                return self.responder(410, {"error": "La app se ha separado en MhVida y MhFitness: abre la dirección del PC otra vez"})
            if app is None:
                return self.responder(404, {"error": "No existe"})
            almacen = ALMACENES[app]

            if metodo == "PUT" and resto == "/api/datos":
                estado = datos.get("estado")
                if not isinstance(estado, dict) or not isinstance(estado.get(APPS[app]["exige"]), list):
                    raise ValueError("Datos no válidos")
                aceptado, version = almacen.guardar(datos.get("base"), estado)
                if not aceptado:
                    return self.responder(409, {"version": version})   # otro dispositivo guardó antes
                return self.responder(200, {"version": version})

            if metodo == "DELETE" and resto == "/api/datos" and MODO_PRUEBAS:
                almacen.vaciar()
                return self.responder(200, {"version": 0})

            if app == "organizacion" and resto == "/api/boveda/notas":
                if metodo == "DELETE" and MODO_PRUEBAS:
                    return self.responder(200, {"borradas": limpiar_notas_de_prueba()})
                if metodo == "POST":
                    if BOVEDA is None:
                        return self.responder(409, {"error": "No hay bóveda conectada"})
                    return self.responder(201, {"ruta": crear_nota(datos)})
        except ValueError as e:
            return self.responder(400, {"error": str(e) or "Datos no válidos"})
        except OSError as e:
            return self.responder(500, {"error": f"No se pudo guardar en el disco: {e}"})
        return self.responder(404, {"error": "No existe"})

    def do_POST(self):
        self.escritura("POST")

    def do_PUT(self):
        self.escritura("PUT")

    def do_DELETE(self):
        self.escritura("DELETE")


def ip_local():
    """Dirección de este PC en la red de casa, o cadena vacía si no hay red."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))   # no envía nada: solo averigua por qué interfaz saldría
            ip = s.getsockname()[0]
        return ip if ipaddress.ip_address(ip).is_private else ""
    except (OSError, ValueError):
        return ""


def clave_de_acceso():
    """La clave se crea una vez y se reutiliza, para no tener que volver a enlazar el móvil."""
    archivo = DATOS / "clave.txt"
    try:
        clave = archivo.read_text(encoding="utf-8").strip()
        if len(clave) >= 8:
            return clave
    except OSError:
        pass
    DATOS.mkdir(parents=True, exist_ok=True)
    clave = secrets.token_urlsafe(9)
    archivo.write_text(clave + "\n", encoding="utf-8")
    return clave


PAGINA_INICIO = """<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark"><meta name="theme-color" content="#17120f">
<title>MhVida y MhFitness</title>
<style>
  body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px 20px; box-sizing: border-box;
         background: #17120f; color: #f4ecdf; font: 17px/1.5 system-ui, -apple-system, sans-serif; }}
  main {{ width: 100%; max-width: 26rem; }}
  h1 {{ font-size: 1.4rem; margin: 0 0 .3rem; }} p {{ color: #b8a998; margin: 0 0 1.4rem; }}
  a.app {{ display: block; margin: 0 0 14px; padding: 18px 20px; border-radius: 16px; text-decoration: none; color: #f4ecdf;
          background: #201a16; border: 1px solid #3a3028; }}
  a.app b {{ display: block; font-size: 1.2rem; }} a.app span {{ color: #b8a998; font-size: .95rem; }}
  a.app-organizacion {{ border-left: 6px solid #f1c58b; }} a.app-fitness {{ border-left: 6px solid #8fcba0; }}
  a.app:focus-visible {{ outline: 3px solid #f1c58b; outline-offset: 2px; }}
</style></head><body><main>
<h1>Tus apps</h1>
<p>Entra en una y, en el móvil, añádela a la pantalla de inicio (Compartir → Añadir a pantalla de inicio).</p>
{botones}
</main>
<script>
  // Si llegas con la clave del móvil (?clave=…), cada app la recibe también.
  const q = location.search;
  if (q) document.querySelectorAll('a.app').forEach((a) => {{ a.href += q; }});
</script>
</body></html>
"""

PAGINA_CERTIFICADO = """<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Certificado de tu PC</title>
<style>
  body {{ margin: 0; padding: 24px 20px 48px; background: #111018; color: #f1f0f7; font: 17px/1.5 system-ui, -apple-system, sans-serif; }}
  main {{ max-width: 34rem; margin: 0 auto; }}
  h1 {{ font-size: 1.5rem; line-height: 1.2; }}
  ol {{ padding-left: 1.3rem; }} li {{ margin: .7rem 0; }}
  a.boton {{ display: block; text-align: center; margin: 1.2rem 0; padding: 14px; border-radius: 999px; background: #9d8fff; color: #14121f; font-weight: 700; text-decoration: none; }}
  p.nota, code {{ color: #a6a3b8; }} code {{ font-size: .85em; word-break: break-all; }}
</style></head><body><main>
<h1>Certificado de tu PC</h1>
<p>Este certificado lo ha creado tu propio PC. Al instalarlo, el iPhone se fía de las apps que sirve tu PC en casa, y de nada más: solo vale para direcciones de tu red local.</p>
<a class="boton" href="/mi-vida-organizada.crt">Descargar el certificado</a>
<ol>
  <li>Pulsa el botón y elige <b>Permitir</b>.</li>
  <li>Abre <b>Ajustes</b>. Arriba verás <b>Perfil descargado</b>: entra y pulsa <b>Instalar</b>.</li>
  <li>Ve a <b>Ajustes → General → Información → Ajustes de confianza de certificados</b> y activa «Mi Vida Organizada (certificado de casa)».</li>
  <li>Vuelve a Safari y abre la dirección que muestra la ventana del servidor en tu PC.</li>
</ol>
<p class="nota">Para estar seguro de que es el tuyo, compara esta huella con la que muestra la ventana del PC:<br><code>{huella}</code></p>
</main></body></html>
"""


def crear_entrega(certs):
    """Servidor mínimo que solo entrega el certificado de la autoridad (es público: no contiene claves)."""
    pagina = PAGINA_CERTIFICADO.format(huella=certs["huella"]).encode("utf-8")

    class Entrega(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            ruta = urlparse(self.path).path
            if ruta == "/":
                cuerpo, tipo = pagina, "text/html; charset=utf-8"
            elif ruta == "/mi-vida-organizada.crt":
                cuerpo, tipo = certs["autoridad_der"], "application/x-x509-ca-cert"
            else:
                return self.send_error(404)
            self.send_response(200)
            self.send_header("Content-Type", tipo)
            self.send_header("Content-Length", str(len(cuerpo)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(cuerpo)

    return Entrega


class Servidor(ThreadingHTTPServer):
    # Por defecto solo esperan 5 conexiones en cola: una app instalada pide todos sus archivos a la vez
    # y, con el PC y el móvil abiertos, parte se rechazaba.
    request_queue_size = 128
    daemon_threads = True

    def handle_error(self, request, client_address):
        # Conexiones cortadas o que no se fían aún del certificado: es normal, no hace falta el volcado de error.
        error = sys.exc_info()[1]
        if isinstance(error, (ssl.SSLError, ConnectionError, TimeoutError)):
            return
        super().handle_error(request, client_address)


def en_segundo_plano(servidor):
    threading.Thread(target=servidor.serve_forever, daemon=True).start()


def main():
    global BOVEDA, DATOS, CLAVE, MODO_PRUEBAS, ACTIVAS
    p = argparse.ArgumentParser(description="Servidor local de MhVida y MhFitness")
    p.add_argument("--puerto", type=int, default=5173, help="Puerto para este PC (http)")
    p.add_argument("--puerto-seguro", type=int, default=5443, help="Puerto para el móvil (https), con --red")
    p.add_argument("--puerto-certificado", type=int, default=5175, help="Puerto para descargar el certificado, con --red")
    p.add_argument("--boveda", help="Ruta de la bóveda de Obsidian (por defecto, la abierta en Obsidian)")
    p.add_argument("--sin-boveda", action="store_true", help="No conectar ninguna bóveda")
    p.add_argument("--red", action="store_true", help="Aceptar conexiones de otros dispositivos de la red (móvil)")
    p.add_argument("--apps", default=",".join(APPS),
                   help="Qué apps servir, separadas por comas: organizacion (MhVida), fitness (MhFitness). Por defecto, las dos")
    p.add_argument("--datos", help="Carpeta donde se guardan los datos de las apps (por defecto, datos/)")
    p.add_argument("--pruebas", action="store_true", help="Solo para las pruebas automáticas: permite vaciar los datos")
    p.add_argument("--interfaz", default="0.0.0.0", help=argparse.SUPPRESS)   # las pruebas usan 127.0.0.1
    a = p.parse_args()

    if a.datos:
        DATOS = Path(a.datos).expanduser().resolve()
    MODO_PRUEBAS = a.pruebas
    ACTIVAS = [x.strip().lower() for x in a.apps.split(",") if x.strip()]
    if not ACTIVAS or any(x not in APPS for x in ACTIVAS):
        sys.exit(f"--apps solo admite: {', '.join(APPS)}")
    # Los datos de antes de separar las apps (datos/estado.json) hay que repartirlos una vez con el script.
    # Si no, cada app arrancaría vacía y el primer dispositivo que abriera la app subiría los datos de ejemplo.
    viejo = DATOS / "estado.json"
    faltan = [x for x in ACTIVAS if not ALMACENES[x].archivo.exists()]
    if viejo.exists() and faltan and not MODO_PRUEBAS:
        sys.exit("Tus datos aún están en datos/estado.json, de cuando todo era una sola app.\n"
                 "Repártelos una vez entre MhVida y MhFitness (no borra ni cambia estado.json):\n"
                 "    python herramientas/separar_estado.py --ensayo   # para ver qué haría\n"
                 "    python herramientas/separar_estado.py            # para hacerlo")
    for x in ACTIVAS:
        ALMACENES[x].cargar()

    if not a.sin_boveda and "organizacion" in ACTIVAS:   # la bóveda solo la usa MhVida
        BOVEDA = Path(a.boveda).expanduser().resolve() if a.boveda else detectar_boveda()
        if BOVEDA is not None and not BOVEDA.is_dir():
            sys.exit(f"No existe la carpeta de la bóveda: {BOVEDA}")
    if MODO_PRUEBAS and (borradas := limpiar_notas_de_prueba()):
        print(f"Borradas {borradas} notas que quedaron de pruebas anteriores.")

    for x in ACTIVAS:
        print(f"{APPS[x]['nombre']:<10} en este PC: http://localhost:{a.puerto}/{x}/   (datos: {ALMACENES[x].archivo})")
    if "organizacion" in ACTIVAS:
        print(f"Bóveda de Obsidian: {BOVEDA if BOVEDA else 'ninguna'}")

    if not a.red:
        principal = Servidor(("127.0.0.1", a.puerto), Manejador)
    else:
        CLAVE = clave_de_acceso()
        ip = ip_local()
        nombre = f"{socket.gethostname().lower()}.local"
        certs = None
        try:
            certs = certificados.preparar(DATOS / "certificados", ["localhost", nombre], ["127.0.0.1"] + ([ip] if ip else []))
        except (RuntimeError, OSError) as e:
            print(f"\nNo se pudieron crear los certificados: {e}")

        if certs is None:
            # Sin OpenSSL no hay https: el móvil puede usar la app por la wifi, pero no instalarla.
            principal = Servidor((a.interfaz, a.puerto), Manejador)
            print("\nNo se ha encontrado OpenSSL (viene con Git para Windows), así que el móvil entra por http:")
            print(f"    http://{ip}:{a.puerto}/?clave={CLAVE}")
            print("Así funciona con el PC encendido, pero no se puede instalar en el móvil.")
        else:
            principal = Servidor(("127.0.0.1", a.puerto), Manejador)      # el http queda solo para este PC
            seguro = Servidor((a.interfaz, a.puerto_seguro), Manejador)
            contexto = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            contexto.minimum_version = ssl.TLSVersion.TLSv1_2
            contexto.load_cert_chain(certs["certificado"], certs["clave"])
            # El saludo cifrado se hace en el hilo de cada conexión, para que un cliente lento no bloquee al resto.
            seguro.socket = contexto.wrap_socket(seguro.socket, server_side=True, do_handshake_on_connect=False)
            en_segundo_plano(seguro)
            en_segundo_plano(Servidor((a.interfaz, a.puerto_certificado), crear_entrega(certs)))

            if certs["creado"]:
                print(f"\nCertificados creados: {' y '.join(certs['creado'])}.")
            print("\n=== PARA EL IPHONE (en la misma wifi) ===")
            print("1. Solo la primera vez: instala el certificado abriendo en Safari")
            print(f"       http://{ip}:{a.puerto_certificado}")
            print("2. Abre en Safari la página con tus apps:")
            print(f"       https://{nombre}:{a.puerto_seguro}")
            print(f"   (si esa dirección no carga, usa https://{ip}:{a.puerto_seguro})")
            print(f"3. Entra en cada app. La primera vez pedirá la clave de acceso: {CLAVE}")
            print("4. Dentro de cada app, en Safari: Compartir -> Añadir a pantalla de inicio.")
            print(f"\nHuella del certificado: {certs['huella']}")
            print(f"El certificado del servidor vale hasta el {certs['caduca']} y se renueva solo.")

    print("\nCierra esta ventana (o Ctrl+C) para parar.", flush=True)
    try:
        principal.serve_forever()
    except KeyboardInterrupt:
        print("\nParado.")


if __name__ == "__main__":
    main()
