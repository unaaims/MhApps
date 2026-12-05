#!/usr/bin/env python3
"""Añade recetas (con sus macros y el enlace al vídeo) a MhFitness, desde un fichero JSON.

Pensado para lo que sale de un vídeo de TikTok: Claude mira el vídeo, escribe un JSON con las recetas
y este script las sube a MhFitness → Comida → Recetas.

Formato del JSON (una lista de objetos; los macros son por ración):
[
  {
    "id": "tiktok-pollo-curry",            # opcional; si se omite se genera a partir del nombre
    "nombre": "Pollo al curry con arroz",
    "momento": "comida",                    # desayuno | comida | cena | snack
    "kcal": 540,                            # si se omite, se calcula con los macros
    "proteina": 42, "hidratos": 55, "grasa": 14,
    "ingredientes": "150 g pechuga de pollo\n100 g arroz\n...",
    "pasos": "1. ...\n2. ...",
    "macros_de": "por ración",             # o "pizza entera", "1 bol", etc.
    "origen": "https://www.tiktok.com/@usuario/video/123"
  }
]

Qué hace:
  - Pide los datos de MhFitness al servidor local (http://localhost:5173/fitness/), añade las recetas que falten y las
    vuelve a subir con el mismo número de versión que leyó. Si otro dispositivo guardó mientras tanto,
    el servidor lo rechaza y no se pierde nada: se vuelve a ejecutar.
  - Antes de tocar nada guarda una copia de datos/fitness.json.
  - Desde que la app se separó en dos, las recetas viven solo en MhFitness: ya no se crea un documento en MhVida.
  - Es repetible: una receta con un id que ya existe se salta (lo que cambiaste tú no se pisa).
    Con --forzar se sustituye por la del fichero.

Uso:
    python herramientas/anadir_recetas.py recetas.json
    python herramientas/anadir_recetas.py recetas.json --simular
"""
import argparse
import json
import re
import shutil
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MOMENTOS = {'desayuno', 'comida', 'cena', 'snack'}


def pedir(url, metodo='GET', cuerpo=None):
    datos = None if cuerpo is None else json.dumps(cuerpo).encode('utf-8')
    # X-MVO: cabecera que exige el servidor para aceptar escrituras (evita formularios de otras webs).
    cabeceras = {'Content-Type': 'application/json', 'X-MVO': '1'}
    req = urllib.request.Request(url, data=datos, method=metodo, headers=cabeceras)
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode('utf-8'))


def slug(texto):
    t = unicodedata.normalize('NFKD', str(texto)).encode('ascii', 'ignore').decode('ascii').lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-') or 'receta'


def numero(v):
    if v is None or v == '':
        return None
    return round(max(0.0, float(v)) * 10) / 10


def normalizar(r):
    nombre = str(r['nombre']).strip()
    p, h, g = numero(r.get('proteina')), numero(r.get('hidratos')), numero(r.get('grasa'))
    kcal = r.get('kcal')
    if kcal in (None, ''):
        if p is None and h is None and g is None:
            raise ValueError(f'«{nombre}»: pon las kcal o, al menos, algún macro')
        kcal = round(4 * (p or 0) + 4 * (h or 0) + 9 * (g or 0))
    momento = r.get('momento', 'comida')
    if momento not in MOMENTOS:
        raise ValueError(f'«{nombre}»: momento «{momento}» no válido (usa {", ".join(sorted(MOMENTOS))})')
    return {
        'id': r.get('id') or f'rec-{slug(nombre)}',
        'nombre': nombre, 'momento': momento, 'kcal': round(float(kcal)),
        'proteina': p, 'hidratos': h, 'grasa': g,
        'ingredientes': str(r.get('ingredientes', '')).strip(),
        'pasos': str(r.get('pasos', '')).strip(),
        'origen': str(r.get('origen', '')).strip(),
        'macros_de': str(r.get('macros_de', 'por ración')).strip(),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('fichero', help='JSON con la lista de recetas')
    ap.add_argument('--url', default='http://localhost:5173', help='servidor de la app (por defecto, el de este PC)')
    ap.add_argument('--forzar', action='store_true', help='sustituir las recetas que ya tengan el mismo id')
    ap.add_argument('--simular', action='store_true', help='no guardar nada, solo contar qué se haría')
    ap.add_argument('--sin-documento', action='store_true', help=argparse.SUPPRESS)   # ya no se crean documentos: se acepta para no romper órdenes antiguas
    ap.add_argument('--datos', default=str(RAIZ / 'datos'), help='carpeta de datos del servidor, de donde se hace la copia de seguridad')
    a = ap.parse_args()

    try:
        recetas = [normalizar(r) for r in json.loads(Path(a.fichero).read_text(encoding='utf-8'))]
    except (ValueError, KeyError) as e:
        sys.exit(f'El fichero no es válido: {e}')

    try:
        d = pedir(f'{a.url}/fitness/api/datos')
    except (urllib.error.URLError, OSError) as e:
        sys.exit(f'No se pudo hablar con el servidor en {a.url}: {e}\nArráncalo con iniciar.bat y vuelve a probar.')
    estado = d.get('estado')
    if not estado:
        sys.exit('El servidor aún no tiene datos de MhFitness: abre la app una vez y vuelve a ejecutar esto.')

    existentes = estado.setdefault('recetas', [])
    por_id = {r.get('id'): i for i, r in enumerate(existentes)}
    nuevas, sustituidas, saltadas = [], [], []
    for r in recetas:
        if r['id'] in por_id:
            if a.forzar:
                existentes[por_id[r['id']]] = r
                sustituidas.append(r['nombre'])
            else:
                saltadas.append(r['nombre'])
        else:
            existentes.append(r)
            por_id[r['id']] = len(existentes) - 1
            nuevas.append(r['nombre'])

    for titulo, lista in (('Añadidas', nuevas), ('Sustituidas', sustituidas), ('Ya estaban (sin tocar)', saltadas)):
        if lista:
            print(f'{titulo}:')
            for n in lista:
                print(f'  - {n}')
    hay_cambios = bool(nuevas or sustituidas)
    if not hay_cambios:
        print('Nada que guardar.')
        return
    if a.simular:
        print('Simulación: no se ha guardado nada.')
        return

    origen = Path(a.datos) / 'fitness.json'
    if origen.exists():
        copia = Path(a.datos) / f'fitness.antes-de-recetas-{time.strftime("%Y%m%d-%H%M%S")}.json'
        shutil.copy2(origen, copia)
        print(f'Copia de seguridad: {copia}')
    try:
        r = pedir(f'{a.url}/fitness/api/datos', 'PUT', {'base': d['version'], 'estado': estado})
    except urllib.error.HTTPError as e:
        if e.code == 409:
            sys.exit('Otro dispositivo guardó mientras tanto. No se ha cambiado nada: vuelve a ejecutarlo.')
        raise
    print(f'Guardado (versión {r["version"]}). Los dispositivos lo recibirán en unos segundos.')


if __name__ == '__main__':
    main()
