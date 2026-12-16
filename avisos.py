"""Avisos de los recordatorios con la app CERRADA (Web Push), solo con la biblioteca estándar de Python.

Por qué hace falta: una app web no puede despertarse sola a una hora. Mientras está cerrada, el navegador no
ejecuta su código. Lo único que la despierta es un mensaje «push» que le llega desde fuera. El camino es este:

    servidor.py (tu PC) ──cifrado──▶ servicio push del fabricante ──▶ móvil ──▶ sw.js enseña el aviso
                                     (Apple, Google, Mozilla o Microsoft)

  1. Al activar los avisos, el navegador crea una «suscripción»: una dirección del servicio push de su fabricante
     (p. ej. https://web.push.apple.com/...) y dos claves para cifrar. La app se la manda a este PC.
  2. La app también le manda el «plan»: qué recordatorios hay, a qué hora y cuáles tienen ya el tick.
  3. Un hilo de este servidor mira cada medio minuto la hora. Si un recordatorio ya ha llegado a su hora y no tiene
     el tick, envía un aviso. Lo repite cada REPETIR minutos (hora y media) hasta que lo marcas (o hasta que acaba el día).
  4. El mensaje va CIFRADO de extremo a extremo (RFC 8291): Apple o Google lo transportan pero no pueden leerlo.

Los tres estándares que se implementan aquí (normalmente se usaría la librería pywebpush; aquí no, para que el
servidor siga sin necesitar nada instalado):
  - RFC 8292 (VAPID): el PC firma cada envío con su clave (ECDSA P-256 + SHA-256, un «JWT») para que el servicio
    push sepa que es el mismo servidor que hizo la suscripción. Las claves se crean una vez en datos/avisos/.
  - RFC 8291 + RFC 8188: cifrado del contenido (ECDH P-256 + HKDF-SHA-256 + AES-128-GCM).
  - RFC 8030: el envío en sí, un POST https a la dirección de la suscripción.

Limitación importante: los avisos los envía ESTE PC. Si está apagado (o sin internet), no sale ninguno.
"""
import base64
import hashlib
import hmac
import json
import secrets
import struct
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

try:
    from zoneinfo import ZoneInfo
except ImportError:   # Python < 3.9
    ZoneInfo = None

REPETIR = 90            # minutos (hora y media) entre un aviso y el siguiente mientras siga sin tick
MAX_SUSCRIPCIONES = 10  # dispositivos por espacio (cuenta o datos del PC)
MAX_RECORDATORIOS = 200
CONTACTO = "https://unaaims.github.io/MhApps/"   # «sub» de VAPID: Apple exige una URL o un mailto:
# Solo se envía a servicios push conocidos: así nadie puede usar este PC para hacer peticiones a otras webs.
SERVICIOS_PUSH = (".push.apple.com", "fcm.googleapis.com", ".push.services.mozilla.com", ".notify.windows.com")


def b64u(datos):
    return base64.urlsafe_b64encode(datos).rstrip(b"=").decode("ascii")


def de_b64u(texto):
    texto = str(texto).strip()
    return base64.urlsafe_b64decode(texto + "=" * (-len(texto) % 4))


# ---------- Curva elíptica P-256 (secp256r1) ----------
# Los puntos van en coordenadas jacobianas (X, Y, Z) para no hacer una división modular en cada suma.
P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
B = 0x5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B
G = (0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296,
     0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5)


def _doblar(p1):
    x, y, z = p1
    if not y:
        return (0, 1, 0)
    yy = y * y % P
    s = 4 * x * yy % P
    zz = z * z % P
    m = 3 * (x - zz) * (x + zz) % P   # a = -3
    x3 = (m * m - 2 * s) % P
    return (x3, (m * (s - x3) - 8 * yy * yy) % P, 2 * y * z % P)


def _sumar(p1, p2):
    if not p1[2]:
        return p2
    if not p2[2]:
        return p1
    z1z1, z2z2 = p1[2] * p1[2] % P, p2[2] * p2[2] % P
    u1, u2 = p1[0] * z2z2 % P, p2[0] * z1z1 % P
    s1, s2 = p1[1] * p2[2] * z2z2 % P, p2[1] * p1[2] * z1z1 % P
    if u1 == u2:
        return _doblar(p1) if s1 == s2 else (0, 1, 0)
    h, r = (u2 - u1) % P, (s2 - s1) % P
    hh = h * h % P
    hhh = h * hh % P
    v = u1 * hh % P
    x3 = (r * r - hhh - 2 * v) % P
    return (x3, (r * (v - x3) - s1 * hhh) % P, h * p1[2] * p2[2] % P)


def multiplicar(k, punto):
    """k · punto (punto en coordenadas normales x, y). Devuelve (x, y)."""
    resultado, sumando = (0, 1, 0), (punto[0], punto[1], 1)
    while k:
        if k & 1:
            resultado = _sumar(resultado, sumando)
        sumando = _doblar(sumando)
        k >>= 1
    x, y, z = resultado
    if not z:
        raise ValueError("Punto en el infinito")
    zi = pow(z, -1, P)
    return (x * zi * zi % P, y * zi * zi * zi % P)


def en_la_curva(punto):
    x, y = punto
    return 0 <= x < P and 0 <= y < P and (y * y - (x * x * x - 3 * x + B)) % P == 0


def punto_a_bytes(punto):
    return b"\x04" + punto[0].to_bytes(32, "big") + punto[1].to_bytes(32, "big")


def bytes_a_punto(datos):
    if len(datos) != 65 or datos[0] != 4:
        raise ValueError("Clave pública no válida")
    punto = (int.from_bytes(datos[1:33], "big"), int.from_bytes(datos[33:], "big"))
    if not en_la_curva(punto):   # sin esta comprobación, una clave trucada podría filtrar la privada (invalid curve)
        raise ValueError("La clave no está en la curva P-256")
    return punto


def nueva_clave():
    privada = secrets.randbelow(N - 1) + 1
    return privada, multiplicar(privada, G)


def firmar(privada, mensaje):
    """ECDSA P-256 con SHA-256. Devuelve r||s (64 bytes), el formato que usa un JWT ES256."""
    e = int.from_bytes(hashlib.sha256(mensaje).digest(), "big")
    while True:
        k = secrets.randbelow(N - 1) + 1
        r = multiplicar(k, G)[0] % N
        if not r:
            continue
        s = pow(k, -1, N) * (e + r * privada) % N
        if s:
            return r.to_bytes(32, "big") + s.to_bytes(32, "big")


def verificar(publica, mensaje, firma):
    """Solo para las pruebas: comprueba una firma de firmar()."""
    r, s = int.from_bytes(firma[:32], "big"), int.from_bytes(firma[32:], "big")
    if not (0 < r < N and 0 < s < N):
        return False
    e = int.from_bytes(hashlib.sha256(mensaje).digest(), "big")
    w = pow(s, -1, N)
    a = multiplicar(e * w % N, G)
    b = multiplicar(r * w % N, publica)
    x, _, z = _sumar((a[0], a[1], 1), (b[0], b[1], 1))
    return bool(z) and (x * pow(z * z, -1, P)) % P % N == r


# ---------- AES-128 y GCM ----------
def _tabla_sbox():
    sbox, p, q = [0] * 256, 1, 1
    sbox[0] = 0x63
    while True:
        p = p ^ ((p << 1) & 0xFF) ^ (0x1B if p & 0x80 else 0)   # p · 3 en GF(2^8)
        q ^= q << 1
        q ^= q << 2
        q ^= q << 4
        q &= 0xFF
        if q & 0x80:
            q ^= 0x09                                           # q / 3
        x = q ^ ((q << 1 | q >> 7) & 0xFF) ^ ((q << 2 | q >> 6) & 0xFF) ^ ((q << 3 | q >> 5) & 0xFF) ^ ((q << 4 | q >> 4) & 0xFF)
        sbox[p] = x ^ 0x63
        if p == 1:
            return sbox


SBOX = _tabla_sbox()


def _xtime(a):
    return ((a << 1) ^ 0x1B) & 0xFF if a & 0x80 else a << 1


def _expandir(clave):
    w = [list(clave[i:i + 4]) for i in range(0, 16, 4)]
    rcon = 1
    for i in range(4, 44):
        t = list(w[i - 1])
        if i % 4 == 0:
            t = [SBOX[b] for b in t[1:] + t[:1]]
            t[0] ^= rcon
            rcon = _xtime(rcon)
        w.append([a ^ b for a, b in zip(w[i - 4], t)])
    return [sum(w[r * 4:r * 4 + 4], []) for r in range(11)]


def _bloque(rondas, bloque):
    s = [a ^ b for a, b in zip(bloque, rondas[0])]
    for r in range(1, 11):
        s = [SBOX[b] for b in s]
        s = [s[(i + 4 * (i % 4)) % 16] for i in range(16)]   # ShiftRows (el estado va por columnas)
        if r < 10:
            m = []
            for c in range(4):
                a = s[4 * c:4 * c + 4]
                t = a[0] ^ a[1] ^ a[2] ^ a[3]
                m += [a[i] ^ t ^ _xtime(a[i] ^ a[(i + 1) % 4]) for i in range(4)]
            s = m
        s = [a ^ b for a, b in zip(s, rondas[r])]
    return bytes(s)


def _ghash_mul(x, y):
    z, v = 0, y
    for i in range(127, -1, -1):
        if (x >> i) & 1:
            z ^= v
        v = (v >> 1) ^ (0xE1 << 120) if v & 1 else v >> 1
    return z


def aes_gcm_cifrar(clave, nonce, texto):
    """AES-128-GCM (sin datos adicionales). Devuelve cifrado || etiqueta de 16 bytes."""
    rondas = _expandir(clave)
    h = int.from_bytes(_bloque(rondas, bytes(16)), "big")
    j0 = nonce + b"\x00\x00\x00\x01"
    cifrado = bytearray()
    for i in range(0, len(texto), 16):
        contador = nonce + struct.pack(">I", 2 + i // 16)
        flujo = _bloque(rondas, contador)
        cifrado += bytes(a ^ b for a, b in zip(texto[i:i + 16], flujo))
    g = 0
    relleno = bytes(cifrado) + bytes(-len(cifrado) % 16)
    for i in range(0, len(relleno), 16):
        g = _ghash_mul(g ^ int.from_bytes(relleno[i:i + 16], "big"), h)
    g = _ghash_mul(g ^ (len(cifrado) * 8), h)   # bloque de longitudes: 0 bits de datos adicionales
    etiqueta = (g ^ int.from_bytes(_bloque(rondas, j0), "big")).to_bytes(16, "big")
    return bytes(cifrado) + etiqueta


# ---------- Cifrado del mensaje (RFC 8291, «aes128gcm») ----------
def _hmac(clave, datos):
    return hmac.new(clave, datos, hashlib.sha256).digest()


def cifrar(texto, p256dh, auth, sal=None, efimera=None):
    """Cifra `texto` (bytes) para una suscripción. sal y efimera solo se pasan en las pruebas (valores del RFC)."""
    ua_publica = de_b64u(p256dh)
    secreto_auth = de_b64u(auth)
    punto_ua = bytes_a_punto(ua_publica)
    privada = efimera if efimera is not None else nueva_clave()[0]
    as_publica = punto_a_bytes(multiplicar(privada, G))
    ecdh = multiplicar(privada, punto_ua)[0].to_bytes(32, "big")
    sal = sal if sal is not None else secrets.token_bytes(16)
    prk_clave = _hmac(secreto_auth, ecdh)
    ikm = _hmac(prk_clave, b"WebPush: info\x00" + ua_publica + as_publica + b"\x01")
    prk = _hmac(sal, ikm)
    cek = _hmac(prk, b"Content-Encoding: aes128gcm\x00\x01")[:16]
    nonce = _hmac(prk, b"Content-Encoding: nonce\x00\x01")[:12]
    cabecera = sal + struct.pack(">I", 4096) + bytes([len(as_publica)]) + as_publica
    return cabecera + aes_gcm_cifrar(cek, nonce, texto + b"\x02")   # \x02: último (y único) registro


# ---------- VAPID ----------
class Vapid:
    def __init__(self, carpeta):
        self.archivo = Path(carpeta) / "vapid.json"
        self._jwt = {}
        self.privada, self.publica = self._cargar()

    def _cargar(self):
        try:
            d = json.loads(self.archivo.read_text(encoding="utf-8"))
            privada = int.from_bytes(de_b64u(d["privada"]), "big")
            return privada, multiplicar(privada, G)
        except (OSError, ValueError, KeyError):
            pass
        privada, publica = nueva_clave()
        self.archivo.parent.mkdir(parents=True, exist_ok=True)
        self.archivo.write_text(json.dumps({
            "nota": "Clave con la que este PC firma los avisos. Si la borras, cada dispositivo tendrá que volver a activarlos.",
            "privada": b64u(privada.to_bytes(32, "big")),
            "publica": b64u(punto_a_bytes(publica)),
        }, indent=2), encoding="utf-8")
        return privada, publica

    @property
    def clave_publica(self):
        return b64u(punto_a_bytes(self.publica))

    def cabecera(self, endpoint):
        """Authorization: vapid t=<JWT>, k=<clave pública>. Apple pide no renovar el JWT más de una vez por hora."""
        u = urlparse(endpoint)
        audiencia = f"{u.scheme}://{u.netloc}"
        ahora = int(time.time())
        guardado = self._jwt.get(audiencia)
        if not guardado or guardado[1] - ahora < 3600:
            caduca = ahora + 12 * 3600   # máximo permitido: 24 h
            partes = [b64u(json.dumps(x, separators=(",", ":")).encode()) for x in
                      ({"typ": "JWT", "alg": "ES256"}, {"aud": audiencia, "exp": caduca, "sub": CONTACTO})]
            firmado = ".".join(partes)
            guardado = (firmado + "." + b64u(firmar(self.privada, firmado.encode())), caduca)
            self._jwt[audiencia] = guardado
        return f"vapid t={guardado[0]}, k={self.clave_publica}"


def endpoint_valido(endpoint):
    try:
        u = urlparse(str(endpoint))
    except ValueError:
        return False
    host = (u.hostname or "").lower()
    return u.scheme == "https" and len(str(endpoint)) < 1000 and any(host == s.lstrip(".") or host.endswith(s) for s in SERVICIOS_PUSH)


def suscripcion_valida(s):
    if not isinstance(s, dict) or not endpoint_valido(s.get("endpoint")):
        return None
    claves = s.get("keys") or {}
    try:
        bytes_a_punto(de_b64u(claves.get("p256dh", "")))
        if len(de_b64u(claves.get("auth", ""))) < 16:
            return None
    except (ValueError, TypeError):
        return None
    return {"endpoint": s["endpoint"], "keys": {"p256dh": claves["p256dh"], "auth": claves["auth"]}}


def plan_valido(plan):
    """Lo que necesita el servidor para avisar: recordatorios (id, título, hora), los marcados y la zona horaria."""
    if not isinstance(plan, dict):
        raise ValueError("Plan no válido")
    recordatorios = []
    for r in (plan.get("recordatorios") or [])[:MAX_RECORDATORIOS]:
        hora = str(r.get("hora", "")) if isinstance(r, dict) else ""
        if len(hora) == 5 and hora[2] == ":" and hora[:2].isdigit() and hora[3:].isdigit():
            recordatorios.append({"id": str(r.get("id", ""))[:60], "titulo": str(r.get("titulo", ""))[:80], "hora": hora})
    hechos = {}
    for fecha, ids in (plan.get("hechos") or {}).items() if isinstance(plan.get("hechos"), dict) else []:
        if isinstance(ids, list) and len(str(fecha)) == 10:
            hechos[str(fecha)] = [str(x)[:60] for x in ids[:MAX_RECORDATORIOS]]
    return {"zona": str(plan.get("zona") or "")[:60], "recordatorios": recordatorios, "hechos": hechos}


def hora_local(zona, ahora=None):
    """Fecha y minuto del día en la zona del usuario. Sin datos de zonas (Windows sin «tzdata»), la hora del PC."""
    instante = ahora or time.time()
    if ZoneInfo and zona:
        try:
            d = datetime.fromtimestamp(instante, ZoneInfo(zona))
            return d.date().isoformat(), d.hour * 60 + d.minute
        except Exception:   # zona desconocida o sin base de datos de zonas
            pass
    d = datetime.fromtimestamp(instante)
    return d.date().isoformat(), d.hour * 60 + d.minute


def pendientes(plan, fecha, minuto):
    """Los recordatorios cuya hora ya ha llegado hoy y siguen sin tick."""
    hechos = set(plan.get("hechos", {}).get(fecha, []))
    salen = [r for r in plan.get("recordatorios", [])
             if r["id"] not in hechos and int(r["hora"][:2]) * 60 + int(r["hora"][3:]) <= minuto]
    return sorted(salen, key=lambda r: (r["hora"], r["titulo"]))


def enviar_http(suscripcion, datos, vapid, ttl):
    """Envía un aviso. Devuelve el código HTTP del servicio push (201 = entregado), o 0 si no hubo conexión."""
    cuerpo = cifrar(json.dumps(datos, ensure_ascii=False).encode("utf-8"), suscripcion["keys"]["p256dh"], suscripcion["keys"]["auth"])
    peticion = urllib.request.Request(suscripcion["endpoint"], data=cuerpo, method="POST", headers={
        "Authorization": vapid.cabecera(suscripcion["endpoint"]),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "TTL": str(ttl),          # si el móvil está apagado, el aviso caduca a la hora y media (ya llegará el siguiente)
        "Urgency": "high",
        # Sin cabecera Topic: Apple la rechazaba con BadWebPushTopic.
    })
    try:
        with urllib.request.urlopen(peticion, timeout=15) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except (urllib.error.URLError, OSError):
        return 0


class Avisos:
    """Guarda suscripciones y planes (datos/avisos/avisos.json) y envía los avisos que tocan.

    Un «espacio» es de quién son los datos: 'organizacion|local' (los datos del PC, sin cuenta) o
    'organizacion|cuenta:<usuario>'. Todos los dispositivos de un espacio comparten el plan: si marcas el tick en el
    PC, deja de avisar también en el móvil."""

    def __init__(self, carpeta, enviar=None):
        self.carpeta = Path(carpeta)
        self.archivo = self.carpeta / "avisos.json"
        self.candado = threading.Lock()
        self.vapid = Vapid(self.carpeta)
        self.enviar = enviar or (lambda s, datos: enviar_http(s, datos, self.vapid, REPETIR * 60))
        try:
            self.espacios = json.loads(self.archivo.read_text(encoding="utf-8")).get("espacios", {})
        except (OSError, ValueError):
            self.espacios = {}

    def _guardar(self):
        temporal = self.archivo.with_suffix(".tmp")
        temporal.write_text(json.dumps({"espacios": self.espacios}, ensure_ascii=False, indent=1), encoding="utf-8")
        temporal.replace(self.archivo)

    def _espacio(self, clave):
        return self.espacios.setdefault(clave, {"plan": {"zona": "", "recordatorios": [], "hechos": {}}, "suscripciones": [], "enviado": {}})

    def suscribir(self, clave, suscripcion, plan=None):
        with self.candado:
            e = self._espacio(clave)
            # Un dispositivo solo puede estar en un espacio: si cambias de cuenta, deja de recibir los de la otra.
            for otra in self.espacios.values():
                otra["suscripciones"] = [s for s in otra["suscripciones"] if s["endpoint"] != suscripcion["endpoint"]]
            e["suscripciones"] = ([suscripcion] + e["suscripciones"])[:MAX_SUSCRIPCIONES]
            if plan is not None:
                e["plan"] = plan
            self._guardar()

    def poner_plan(self, clave, plan):
        with self.candado:
            e = self.espacios.get(clave)
            if e is None:
                return False   # ningún dispositivo de este espacio tiene avisos: no hace falta guardar nada
            e["plan"] = plan
            self._guardar()
            return True

    def baja(self, endpoint):
        with self.candado:
            for e in self.espacios.values():
                e["suscripciones"] = [s for s in e["suscripciones"] if s["endpoint"] != endpoint]
            self._guardar()

    def suscrito(self, clave, endpoint):
        e = self.espacios.get(clave)
        return bool(e) and any(s["endpoint"] == endpoint for s in e["suscripciones"])

    def _mandar(self, e, suscripciones, datos):
        """Envía a cada dispositivo y olvida los que el servicio push da por desaparecidos (404/410)."""
        resultados, caducadas = [], []
        for s in suscripciones:
            codigo = self.enviar(s, datos)
            resultados.append(codigo)
            if codigo in (404, 410):
                caducadas.append(s["endpoint"])
            elif codigo not in (200, 201, 202):
                sys.stderr.write(f"  Aviso no entregado ({codigo or 'sin conexión'}) a {urlparse(s['endpoint']).hostname}\n")
        if caducadas:
            e["suscripciones"] = [s for s in e["suscripciones"] if s["endpoint"] not in caducadas]
        return resultados

    def probar(self, clave, endpoint):
        with self.candado:
            e = self.espacios.get(clave)
            s = [x for x in (e or {}).get("suscripciones", []) if x["endpoint"] == endpoint]
            if not s:
                return None
            datos = {"tipo": "prueba", "titulo": "Aviso de prueba", "cuerpo": "Así te llegarán los recordatorios, aunque la app esté cerrada."}
            codigo = self._mandar(e, s, datos)[0]
            self._guardar()
            return codigo

    def comprobar(self, ahora=None):
        """Una vuelta: envía lo que toca. Devuelve [(espacio, datos)] de lo enviado (lo usan las pruebas)."""
        enviados = []
        with self.candado:
            for clave, e in self.espacios.items():
                if not e["suscripciones"]:
                    continue
                fecha, minuto = hora_local(e["plan"].get("zona"), ahora)
                salen = pendientes(e["plan"], fecha, minuto)
                ultimo = e.get("enviado") or {}
                if ultimo.get("fecha") != fecha:
                    ultimo = {"fecha": fecha, "minuto": -9999, "ids": []}
                nuevos = [r for r in salen if r["id"] not in ultimo["ids"]]
                # Se avisa si hay alguno que aún no había salido, o si ya ha pasado REPETIR desde el último aviso.
                if not salen or (not nuevos and minuto - ultimo["minuto"] < REPETIR):
                    continue
                datos = {"tipo": "recordatorios", "fecha": fecha,
                         "items": [{"id": r["id"], "titulo": r["titulo"], "hora": r["hora"]} for r in salen[:20]]}
                self._mandar(e, list(e["suscripciones"]), datos)
                e["enviado"] = {"fecha": fecha, "minuto": minuto, "ids": [r["id"] for r in salen]}
                enviados.append((clave, datos))
            if enviados:
                self._guardar()
        return enviados

    def en_marcha(self, cada=30):
        """Hilo que comprueba cada `cada` segundos mientras el servidor esté encendido."""
        def bucle():
            while True:
                try:
                    self.comprobar()
                except Exception as error:   # un fallo puntual (disco, red) no debe parar los avisos
                    sys.stderr.write(f"  Avisos: {error}\n")
                time.sleep(cada)
        threading.Thread(target=bucle, daemon=True, name="avisos").start()
