"""Reparte los datos de la app de antes (una sola app) entre MhVida y MhFitness. Se usa UNA vez.

Qué hace, paso a paso:
  1. Lee datos/estado.json (lo que guardaba la app única). NUNCA lo modifica ni lo borra.
  2. Guarda además una copia aparte: datos/estado.antes-de-separar-<fecha>.json.
  3. Reparte cada apartado del estado a su app:
       MhVida    -> datos/organizacion.json  (tareas, agenda, avisos, finanzas, viajes, documentos, recordatorios…)
       MhFitness -> datos/fitness.json       (entrenos, rutinas, comidas, peso, recetas, dieta…)
     Los ajustes (nombre, zona horaria, tema…) van a las dos.
  4. Los documentos «Receta: …» salen de Documentos: las recetas ya viven en MhFitness → Recetas.
     Se guardan aparte en datos/recetas-documentos-retirados.json por si acaso. Si un documento dice
     «Receta:» pero no tiene receta de verdad en MhFitness, se queda en Documentos y se avisa.
  5. Cuenta: comprueba que cada elemento del archivo viejo ha acabado en un sitio (y solo en uno).
     Si algo no cuadra, o hay un apartado que el script no conoce, no escribe nada.

Uso (desde la carpeta de la app):
    python herramientas/separar_estado.py --ensayo   # solo enseña qué haría; no escribe nada
    python herramientas/separar_estado.py            # lo hace
    python herramientas/separar_estado.py --forzar   # lo repite aunque ya existan los archivos nuevos
                                                     # (antes los copia a *.antes-de-forzar-<fecha>.json)
Solo usa la biblioteca estándar de Python.
"""
import argparse
import copy
import json
import os
import shutil
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

# A qué app va cada apartado del estado. Tiene que coincidir con COLECCIONES/OBJETOS de
# organizacion/js/datos.js y fitness/js/datos.js.
VIDA = ['eventos', 'tareas', 'avisos', 'correos', 'gastos', 'metas', 'pagosFijos', 'documentos', 'viajes',
        'recordatorios', 'recordatoriosHechos', 'fuentes', 'presupuestos']
FITNESS = ['entrenos', 'rutinas', 'comidas', 'pesos', 'recetas', 'dietaRegistro', 'dietaPruebas', 'dietaAlimentos',
           'dietaDias', 'dietaComidas', 'objetivos', 'dietaObjetivos']
LAS_DOS = ['version', 'ajustes']


def es_documento_de_receta(doc, ids_recetas, nombres_recetas):
    """True si el documento es la copia de una receta que ya está en MhFitness."""
    if doc.get('id', '').startswith('doc-') and doc['id'][4:] in ids_recetas:
        return True
    titulo = str(doc.get('titulo', ''))
    if titulo.lower().startswith('receta:'):
        return titulo.split(':', 1)[1].strip().lower() in nombres_recetas
    return False


def repartir(estado):
    """Devuelve (vida, fitness, retirados, avisos). No toca `estado`."""
    desconocidos = [k for k in estado if k not in VIDA + FITNESS + LAS_DOS]
    if desconocidos:
        raise SystemExit(f'El estado tiene apartados que este script no sabe repartir: {", ".join(desconocidos)}.\n'
                         'No se ha escrito nada. Pásale el mensaje a Claude para añadirlos a VIDA o FITNESS.')
    vida = {k: copy.deepcopy(estado[k]) for k in LAS_DOS + VIDA if k in estado}
    fitness = {k: copy.deepcopy(estado[k]) for k in LAS_DOS + FITNESS if k in estado}

    recetas = fitness.get('recetas') or []
    ids_recetas = {r.get('id') for r in recetas}
    nombres_recetas = {str(r.get('nombre') or r.get('titulo') or '').strip().lower() for r in recetas}
    retirados, avisos, quedan = [], [], []
    for doc in vida.get('documentos') or []:
        if es_documento_de_receta(doc, ids_recetas, nombres_recetas):
            retirados.append(doc)
        else:
            if str(doc.get('titulo', '')).lower().startswith('receta:'):
                avisos.append(f'«{doc.get("titulo")}» parece una receta pero no está en Recetas: se queda en Documentos.')
            quedan.append(doc)
    if 'documentos' in vida:
        vida['documentos'] = quedan
    return vida, fitness, retirados, avisos


def tamano(valor):
    if isinstance(valor, list):
        return len(valor)
    if isinstance(valor, dict):
        return len(valor)
    return 1


def comprobar(estado, vida, fitness, retirados):
    """Recuento: cada elemento del estado viejo está en un sitio. Devuelve (filas, errores)."""
    filas, errores = [], []
    for k in estado:
        antes = tamano(estado[k])
        en_vida = tamano(vida[k]) if k in vida else 0
        en_fit = tamano(fitness[k]) if k in fitness else 0
        fuera = len(retirados) if k == 'documentos' else 0
        if k in LAS_DOS:
            ok = vida.get(k) == estado[k] and fitness.get(k) == estado[k]
            destino = 'las dos'
        else:
            ok = en_vida + en_fit + fuera == antes and (en_vida == 0 or en_fit == 0)
            destino = 'MhVida' if k in VIDA else 'MhFitness'
        if isinstance(estado[k], list):   # además, que no se pierda ni se repita ningún id
            ids_antes = sorted(str(x.get('id')) for x in estado[k] if isinstance(x, dict))
            juntos = (vida.get(k) or []) + (fitness.get(k) or []) + (retirados if k == 'documentos' else [])
            ids_despues = sorted(str(x.get('id')) for x in juntos if isinstance(x, dict))
            ok = ok and ids_antes == ids_despues
        filas.append((k, destino, antes, en_vida, en_fit, fuera, ok))
        if not ok:
            errores.append(k)
    return filas, errores


def escribir(ruta, contenido):
    """Escribe de golpe: primero a un temporal y luego lo cambia de nombre (no deja archivos a medias)."""
    temporal = ruta.with_suffix('.tmp')
    temporal.write_text(json.dumps(contenido, ensure_ascii=False), encoding='utf-8')
    os.replace(temporal, ruta)


def main():
    ap = argparse.ArgumentParser(description='Reparte datos/estado.json entre MhVida y MhFitness (una vez).')
    ap.add_argument('--datos', default=str(RAIZ / 'datos'), help='carpeta de datos (por defecto, datos/ de la app)')
    ap.add_argument('--ensayo', action='store_true', help='solo enseña qué haría; no escribe nada')
    ap.add_argument('--forzar', action='store_true', help='repetirlo aunque ya existan organizacion.json o fitness.json')
    a = ap.parse_args()

    carpeta = Path(a.datos)
    origen = carpeta / 'estado.json'
    if not origen.exists():
        sys.exit(f'No encuentro {origen}. Si ya no existe es que no hay nada que repartir.')
    viejo = json.loads(origen.read_text(encoding='utf-8'))
    estado = viejo.get('estado') if isinstance(viejo, dict) else None
    if not isinstance(estado, dict):
        sys.exit(f'{origen} no tiene el formato esperado ({{"version": n, "estado": {{…}}}}). No se ha escrito nada.')

    destino_vida, destino_fit = carpeta / 'organizacion.json', carpeta / 'fitness.json'
    ya = [p.name for p in (destino_vida, destino_fit) if p.exists()]
    if ya and not a.forzar and not a.ensayo:
        sys.exit(f'Ya existe {" y ".join(ya)}: parece que ya se separó. No se ha escrito nada.\n'
                 'Si de verdad quieres repetirlo (pisando lo que hayas hecho desde entonces), usa --forzar.')

    vida, fitness, retirados, avisos = repartir(estado)
    filas, errores = comprobar(estado, vida, fitness, retirados)

    print(f'Origen: {origen} (versión {viejo.get("version")})\n')
    print(f'{"Apartado":<20} {"Va a":<10} {"Antes":>6} {"MhVida":>7} {"MhFitness":>10} {"Retirados":>10}  ¿Cuadra?')
    for k, destino, antes, v, f, r, ok in filas:
        print(f'{k:<20} {destino:<10} {antes:>6} {v:>7} {f:>10} {r:>10}  {"sí" if ok else "NO"}')
    if retirados:
        print(f'\nDocumentos de receta que salen de Documentos ({len(retirados)}; siguen en MhFitness → Recetas):')
        for d in retirados:
            print(f'  - {d.get("titulo")}')
    for aviso in avisos:
        print(f'\nAviso: {aviso}')
    if errores:
        sys.exit(f'\nEl recuento no cuadra en: {", ".join(errores)}. No se ha escrito nada.')
    print('\nEl recuento cuadra: no se pierde nada.')

    if a.ensayo:
        print('\nEnsayo: no se ha escrito nada. Si te parece bien, ejecútalo sin --ensayo.')
        return

    fecha = time.strftime('%Y%m%d-%H%M%S')
    copia = carpeta / f'estado.antes-de-separar-{fecha}.json'
    shutil.copy2(origen, copia)
    print(f'\nCopia de seguridad: {copia}')
    for p in (destino_vida, destino_fit):
        if p.exists():   # solo con --forzar
            shutil.copy2(p, p.with_name(f'{p.stem}.antes-de-forzar-{fecha}.json'))
    if retirados:
        escribir(carpeta / 'recetas-documentos-retirados.json', retirados)
    escribir(destino_vida, {'version': 1, 'estado': vida})
    escribir(destino_fit, {'version': 1, 'estado': fitness})
    print(f'Escritos: {destino_vida} y {destino_fit}')
    print('datos/estado.json se queda como estaba. Ya puedes arrancar el servidor (iniciar.bat).')


if __name__ == '__main__':
    main()
