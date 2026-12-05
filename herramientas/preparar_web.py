"""Prepara la versión web de las dos apps (la que se publica en GitHub Pages) en una carpeta aparte.

La versión web no tiene servidor: cada móvil u ordenador guarda sus datos solo en su navegador,
sin sincronización ni Obsidian. A cambio, se instala desde un enlace https en iPhone y Android sin PC.

Qué hace:
  - copia comun/, organizacion/ y fitness/ (nada más: ni servidor.py, ni herramientas/, ni pruebas/, ni datos/);
  - marca cada index.html con <meta name="mvo-web">: así la app sabe que no hay PC y no lo busca;
  - pone en cada sw.js la versión de la caché calculada con los archivos (igual que hace servidor.py),
    para que las apps instaladas se actualicen solas cuando cambia algo;
  - escribe la página de inicio con un botón para cada app.
Nunca copia privado/ (las extensiones personales, como un plan de dieta): solo las carga servidor.py en tu PC.

Uso:
    python herramientas/preparar_web.py            # deja la web en _site/
    python herramientas/preparar_web.py --salida otra-carpeta
Lo ejecuta GitHub en cada push (.github/workflows/pages.yml). Para probarla en el PC:
    python herramientas/preparar_web.py && python -m http.server 8000 --directory _site
"""
import argparse
import re
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
from servidor import APPS, PAGINA_INICIO, huella_de_la_app  # noqa: E402  (misma huella y misma portada que el servidor)

TEXTO_WEB = ('Son dos apps independientes: instala solo la que quieras, o las dos, cada una con su icono. Entra en una y, '
             '<b>ya dentro</b>, añádela a la pantalla de inicio: en iPhone, Compartir → «Añadir a pantalla de inicio»; '
             'en Android, menú ⋮ → «Instalar aplicación». No añadas esta página: solo sirve para elegir. '
             'Tus datos se guardan solo en tu móvil.')


def preparar(salida):
    if salida.exists():
        shutil.rmtree(salida)
    salida.mkdir(parents=True)
    ignorar = shutil.ignore_patterns('__pycache__', '*.pyc', '.DS_Store')
    for carpeta in ['comun', *APPS]:
        shutil.copytree(RAIZ / carpeta, salida / carpeta, ignore=ignorar)

    for app in APPS:
        indice = salida / app / 'index.html'
        html = indice.read_text(encoding='utf-8')
        html, n = re.subn(r'(<meta charset="utf-8">)', r'\1\n  <meta name="mvo-web" content="1">', html, count=1)
        if n != 1:
            sys.exit(f'No encuentro <meta charset="utf-8"> en {indice}')
        indice.write_text(html, encoding='utf-8')

        sw = salida / app / 'sw.js'
        texto = sw.read_text(encoding='utf-8')
        version = f"mvo-{app}-{huella_de_la_app(sw.parent, texto)}"   # después de marcar index.html: entra en la huella
        texto, n = re.subn(r"const CACHE = '[^']*';", f"const CACHE = '{version}';", texto, count=1)
        if n != 1:
            sys.exit(f'No encuentro «const CACHE = …» en {sw}')
        sw.write_text(texto, encoding='utf-8')
        print(f'{APPS[app]["nombre"]:<10} {app}/  caché {version}')

    botones = ''.join(
        f'<a class="app app-{app}" href="{app}/"><b>{datos["nombre"]}</b><span>{datos["descripcion"]}</span></a>'
        for app, datos in APPS.items())
    portada = PAGINA_INICIO.format(botones=botones)
    portada = re.sub(r'<p>Son dos apps.*?</p>', f'<p>{TEXTO_WEB}</p>', portada, count=1, flags=re.S)
    (salida / 'index.html').write_text(portada, encoding='utf-8')
    (salida / '.nojekyll').write_text('', encoding='utf-8')   # que GitHub sirva los archivos tal cual
    print(f'Web lista en {salida}')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='Prepara la versión web (GitHub Pages) de las dos apps.')
    ap.add_argument('--salida', default=str(RAIZ / '_site'))
    preparar(Path(ap.parse_args().salida).resolve())
