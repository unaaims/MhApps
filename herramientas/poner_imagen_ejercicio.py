#!/usr/bin/env python3
"""Pone imágenes o gifs propios a un ejercicio de la biblioteca.

Uso:  python herramientas/poner_imagen_ejercicio.py "Press De Banca Plano (Barra)" foto1.jpg foto2.gif
      --reemplazar   sustituye las que ya tuviera
      --listar       enseña los ejercicios con imagen propia
Cuando un ejercicio tiene imágenes propias, la ficha las muestra en lugar del dibujo.
"""
import argparse, json, re, shutil, sys, unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DEST = RAIZ / "fitness" / "imagenes" / "ejercicios"
INDICE = DEST / "indice.json"
EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp"}


def norm(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")


def slug(s):
    return re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", norm(s)))


def nombres():
    codigo = (RAIZ / "fitness" / "js" / "ejercicios.js").read_text(encoding="utf-8")
    ini = codigo.index("const TABLA")
    return re.findall(r"^\s*\['([^']+)',", codigo[ini:], re.M)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("nombre", nargs="?")
    ap.add_argument("archivos", nargs="*")
    ap.add_argument("--reemplazar", action="store_true")
    ap.add_argument("--listar", action="store_true")
    a = ap.parse_args()
    DEST.mkdir(parents=True, exist_ok=True)
    indice = json.loads(INDICE.read_text(encoding="utf-8")) if INDICE.exists() else {}
    if a.listar or not a.nombre:
        for k, v in indice.items():
            print(f"{k}: {len(v)} imagen(es)")
        return
    todos = nombres()
    ident = slug(a.nombre)
    if ident not in {slug(n) for n in todos}:
        cerca = [n for n in todos if norm(a.nombre.split()[0]) in norm(n)][:8]
        sys.exit(f"No hay ningún ejercicio llamado «{a.nombre}». Parecidos: {cerca}")
    lista = [] if a.reemplazar else list(indice.get(ident, []))
    for f in a.archivos:
        p = Path(f)
        if p.suffix.lower() not in EXT or not p.is_file():
            sys.exit(f"No vale: {f}")
        n = len(lista) + 1
        while (DEST / f"{ident}-{n}{p.suffix.lower()}").exists() and f"{ident}-{n}{p.suffix.lower()}" in lista:
            n += 1
        nuevo = f"{ident}-{n}{p.suffix.lower()}"
        shutil.copyfile(p, DEST / nuevo)
        lista.append(nuevo)
    indice[ident] = lista
    INDICE.write_text(json.dumps(indice, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{ident}: {len(lista)} imagen(es). Recarga la app para verlas.")


main()
