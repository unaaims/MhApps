@echo off
rem Arranca MhVida y MhFitness para usarlas desde este PC y desde el movil (misma wifi).
rem La ventana muestra las direcciones y la clave para el movil. Cierrala para parar las apps.
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"
start "" http://localhost:5173
python servidor.py --red
pause
