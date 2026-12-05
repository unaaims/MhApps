"""Convierte los eventos leídos de Notion Calendar al archivo que usa la app (datos/calendario.json).

La app no puede entrar sola en Notion Calendar: los eventos los lee Claude con su conexión y este
programa los deja en el formato de la app. Es una foto del calendario en el momento de leerlo.

Uso:
    python herramientas/convertir_calendario.py <archivo con el resultado de list-events> [--salida datos/calendario.json]
        [--clases "Nombre del calendario de clases"]

Si un calendario es de clases (las agrupa por día en una sola tarjeta), su nombre se pasa con --clases o se deja
en privado/calendario.json como {"clases": "Nombre del calendario"}, que no se publica.
"""
import argparse
import json
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

# Calendarios que no se muestran: festivos (además, vienen repetidos en dos idiomas).
OMITIR = re.compile(r"holidays|festivos", re.I)
# El calendario cuyas entradas son clases y se agrupan por día (ver la ayuda de arriba). Vacío: ninguno.
def calendario_de_clases():
    try:
        return json.loads((RAIZ / "privado" / "calendario.json").read_text(encoding="utf-8")).get("clases", "")
    except (OSError, ValueError, AttributeError):
        return ""


CLASES = calendario_de_clases()
TIPOS_CLASE = {"T": "Teoría", "L": "Laboratorio", "S": "Seminario", "TG": "Tutoría grupal", "PA": "Prácticas de aula", "PL": "Prácticas de laboratorio"}


def color_de(nombre):
    """Color (de la paleta de la app) para cada calendario."""
    n = nombre.lower()
    if nombre == CLASES:
        return "trabajo"
    if "exam" in n or "exám" in n:
        return "alerta"
    if "tarea" in n or "deber" in n:
        return "dinero"
    if "@" in nombre or "personal" in n:
        return "personal"
    return "salud"


def convertir(crudo):
    eventos = []
    for cuenta in crudo.get("accounts", []):
        for cal in cuenta.get("calendars", []):
            nombre = cal.get("name", "")
            if OMITIR.search(nombre):
                continue
            visible = "Personal" if "@" in nombre else nombre      # el calendario principal se llama como el correo
            for e in cal.get("events", []):
                if e.get("eventStatus") == "cancelled":
                    continue
                p = e.get("period", {})
                todo_el_dia = p.get("type") == "DATE"
                if todo_el_dia:
                    inicio = p["start"]["date"]
                    fin = p["end"]["date"]
                    # En Google el último día no cuenta; en Notion sí.
                    if e.get("provider") == "google" and fin > inicio:
                        fin = (date.fromisoformat(fin) - timedelta(days=1)).isoformat()
                else:
                    inicio = p["start"]["dateTime"][:16]
                    fin = p["end"]["dateTime"][:16]
                ev = {
                    "id": e.get("eventId", ""),
                    "titulo": " ".join((e.get("summary") or "Sin título").split()),
                    "inicio": inicio, "fin": fin, "todoElDia": todo_el_dia,
                    "calendario": visible, "color": color_de(nombre),
                    "lugar": (e.get("location") or "").strip(),
                }
                if nombre == CLASES:
                    ev["clase"] = True
                    m = re.fullmatch(r"(\w+)\.([A-Z]+)\.(\d+)", ev["titulo"])
                    if m:
                        ev["asignatura"], ev["tipo"], ev["grupo"] = m.group(1), TIPOS_CLASE.get(m.group(2), m.group(2)), m.group(3)
                    n = re.search(r"número (\d+)", e.get("description") or "")
                    if n:
                        ev["sesion"] = int(n.group(1))
                else:
                    nota = " ".join((e.get("description") or "").split())
                    # Fuera la publicidad que añaden algunos calendarios públicos.
                    nota = re.split(r"Calendar not up to date\?", nota)[0].strip()
                    if nota:
                        ev["nota"] = nota[:200]
                eventos.append(ev)
    eventos.sort(key=lambda x: (x["inicio"], x["titulo"]))
    return eventos


def main():
    p = argparse.ArgumentParser()
    p.add_argument("entrada")
    p.add_argument("--salida", default=str(RAIZ / "datos" / "calendario.json"))
    p.add_argument("--clases", default=None, help="nombre del calendario de clases (por defecto, el de privado/calendario.json)")
    a = p.parse_args()
    global CLASES
    if a.clases is not None:
        CLASES = a.clases
    crudo = json.loads(Path(a.entrada).read_text(encoding="utf-8"))
    if crudo.get("errors"):
        print("Aviso: la lectura del calendario devolvió errores:", crudo["errors"], file=sys.stderr)
    eventos = convertir(crudo)
    salida = Path(a.salida)
    salida.parent.mkdir(parents=True, exist_ok=True)
    salida.write_text(json.dumps({"actualizado": datetime.now().strftime("%Y-%m-%dT%H:%M"), "eventos": eventos}, ensure_ascii=False), encoding="utf-8")
    print(f"{len(eventos)} eventos guardados en {salida} ({sum(1 for e in eventos if e.get('clase'))} clases)")


if __name__ == "__main__":
    main()
