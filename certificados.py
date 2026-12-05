"""Certificados propios para servir la app por https dentro de casa.

Se crean dos cosas, las dos en este PC y sin que intervenga ningún servicio externo:

  1. Una «autoridad» propia (ca.crt + ca.key). Es la que se instala en el móvil: le dice
     «fíate de los certificados firmados por esta autoridad». Su clave privada (ca.key) no sale
     nunca de este PC. Está limitada a direcciones de red local: aunque alguien la robase,
     no podría hacerse pasar por webs de internet.
  2. El certificado del servidor (servidor.crt + servidor.key), firmado por esa autoridad.
     Es el que presenta la app al móvil. Apple no acepta certificados de más de 398 días,
     así que se renueva solo al arrancar cuando le queda poco o cuando cambia la dirección del PC.
     Como el móvil se fía de la autoridad y no de este certificado, renovarlo no exige tocar el móvil.

Usa OpenSSL (viene con Git para Windows). Solo biblioteca estándar de Python.
"""
import hashlib
import json
import shutil
import ssl
import subprocess
from datetime import date, timedelta
from pathlib import Path

DIAS_AUTORIDAD = 3650
DIAS_SERVIDOR = 397
RENOVAR_CON_MENOS_DE = 30   # días

RUTAS_OPENSSL = [
    r"C:\Program Files\Git\usr\bin\openssl.exe",
    r"C:\Program Files\Git\mingw64\bin\openssl.exe",
    r"C:\Program Files\Git\ucrt64\bin\openssl.exe",
    r"C:\Program Files (x86)\Git\usr\bin\openssl.exe",
]


def buscar_openssl():
    encontrado = shutil.which("openssl")
    if encontrado:
        return encontrado
    for ruta in RUTAS_OPENSSL:
        if Path(ruta).is_file():
            return ruta
    return None


def _ejecutar(openssl, *argumentos, carpeta):
    r = subprocess.run([openssl, *map(str, argumentos)], cwd=carpeta, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"OpenSSL falló: {r.stderr.strip() or r.stdout.strip()}")


CONF_AUTORIDAD = """[req]
distinguished_name = dn
x509_extensions = ext
prompt = no

[dn]
CN = Mi Vida Organizada (certificado de casa)
O = Mi Vida Organizada

[ext]
basicConstraints = critical, CA:TRUE, pathlen:0
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
nameConstraints = critical, @limites

[limites]
permitted;IP.1 = 192.168.0.0/255.255.0.0
permitted;IP.2 = 10.0.0.0/255.0.0.0
permitted;IP.3 = 172.16.0.0/255.240.0.0
permitted;IP.4 = 127.0.0.0/255.0.0.0
permitted;DNS.1 = local
permitted;DNS.2 = localhost
"""


def _conf_servidor(nombres, ips):
    alternativos = [f"DNS.{i} = {n}" for i, n in enumerate(nombres, 1)] + [f"IP.{i} = {ip}" for i, ip in enumerate(ips, 1)]
    return "\n".join([
        "[req]", "distinguished_name = dn", "prompt = no", "",
        "[dn]", "CN = Mi Vida Organizada", "",
        "[ext]",
        "basicConstraints = critical, CA:FALSE",
        "keyUsage = critical, digitalSignature, keyEncipherment",
        "extendedKeyUsage = serverAuth",
        "subjectAltName = @alt", "",
        "[alt]", *alternativos, "",
    ])


def preparar(carpeta, nombres, ips):
    """Deja listos los certificados para esos nombres y direcciones.

    Devuelve un dict con las rutas y si se ha creado algo, o None si no hay OpenSSL.
    """
    openssl = buscar_openssl()
    if not openssl:
        return None
    carpeta = Path(carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    ca_crt, ca_key = carpeta / "ca.crt", carpeta / "ca.key"
    srv_crt, srv_key, meta = carpeta / "servidor.crt", carpeta / "servidor.key", carpeta / "servidor.json"
    creado = []

    if not (ca_crt.is_file() and ca_key.is_file()):
        (carpeta / "ca.cnf").write_text(CONF_AUTORIDAD, encoding="utf-8")
        _ejecutar(openssl, "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256", "-days", DIAS_AUTORIDAD,
                  "-keyout", "ca.key", "-out", "ca.crt", "-config", "ca.cnf", carpeta=carpeta)
        for viejo in (srv_crt, srv_key, meta):
            viejo.unlink(missing_ok=True)       # un certificado de servidor firmado por otra autoridad ya no vale
        creado.append("autoridad")

    cubre = sorted(set(nombres)) + sorted(set(ips))
    vigente = False
    try:
        m = json.loads(meta.read_text(encoding="utf-8"))
        caduca = date.fromisoformat(m["caduca"])
        vigente = (srv_crt.is_file() and srv_key.is_file() and m.get("cubre") == cubre
                   and caduca - date.today() > timedelta(days=RENOVAR_CON_MENOS_DE))
    except (OSError, ValueError, KeyError):
        pass

    if not vigente:
        (carpeta / "servidor.cnf").write_text(_conf_servidor(sorted(set(nombres)), sorted(set(ips))), encoding="utf-8")
        _ejecutar(openssl, "req", "-new", "-newkey", "rsa:2048", "-nodes", "-keyout", "servidor.key",
                  "-out", "servidor.csr", "-config", "servidor.cnf", carpeta=carpeta)
        _ejecutar(openssl, "x509", "-req", "-in", "servidor.csr", "-CA", "ca.crt", "-CAkey", "ca.key", "-CAcreateserial",
                  "-out", "servidor.crt", "-days", DIAS_SERVIDOR, "-sha256", "-extfile", "servidor.cnf", "-extensions", "ext",
                  carpeta=carpeta)
        meta.write_text(json.dumps({"cubre": cubre, "caduca": (date.today() + timedelta(days=DIAS_SERVIDOR)).isoformat()}), encoding="utf-8")
        (carpeta / "servidor.csr").unlink(missing_ok=True)
        creado.append("servidor")

    der = ssl.PEM_cert_to_DER_cert(ca_crt.read_text(encoding="ascii"))
    digest = hashlib.sha256(der).hexdigest().upper()
    return {
        "autoridad": ca_crt, "autoridad_der": der,
        "huella": " ".join(digest[i:i + 2] for i in range(0, len(digest), 2)),
        "certificado": srv_crt, "clave": srv_key, "creado": creado,
        "caduca": json.loads(meta.read_text(encoding="utf-8"))["caduca"],
    }
