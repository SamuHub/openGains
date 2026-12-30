#!/usr/bin/env python3
"""Lanza los recorridos con navegador, cada uno contra la app compilada y con la API, la comida y Postgres de verdad.

    scripts/e2e/todo.py <carpeta de capturas> [recorrido…] [--claro] [--a-la-vez 3]

Sin nombres, van todos. Necesita:
- `npm run datos` y `npm run build`, hechos después del último cambio;
- un Postgres de pruebas en Docker: el nombre del contenedor en PG_PRUEBAS y su puerto en PG_PUERTO. Las bases e2e_* se borran al empezar;
- el entorno de Python de la comida (apps/nutricion/.venv, o su intérprete en PYTHON_COMIDA);
- Playwright con su Chromium, y ffmpeg para el recorrido del código de barras.
"""
import argparse
import os
import signal
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import alimentos

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parents[1]
APARTE = {"sincronizacion": {}, "cuentas": {"ENVIRONMENT": "production"}}  # con su propia instalación, vacía
AYUDAS = {"todo", "navegar", "sembrar", "alimentos", "datos_demo"}
TODOS = sorted((p.stem for p in AQUI.glob("*.py") if p.stem not in AYUDAS), key=lambda n: (n not in ("flujo", "rutinas", "tresd", "repaso", "salud", "plan"), n))

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("capturas", type=Path)
ap.add_argument("recorridos", nargs="*", metavar="recorrido")
ap.add_argument("--claro", action="store_true")
ap.add_argument("--a-la-vez", type=int, default=3)
op = ap.parse_args()
if malos := set(op.recorridos) - set(TODOS):
    ap.error(f"no existe: {', '.join(malos)}. Hay: {', '.join(TODOS)}")
elegidos = [n for n in TODOS if not op.recorridos or n in op.recorridos]
op.capturas.mkdir(parents=True, exist_ok=True)
PG, PUERTO = os.environ.get("PG_PRUEBAS", "opengains-pruebas"), os.environ.get("PG_PUERTO", "55432")
PYTHON = os.environ.get("PYTHON_COMIDA", str(RAIZ / "apps/nutricion/.venv/bin/python"))
procesos: list[subprocess.Popen] = []


def psql(consulta, base="postgres"):
    subprocess.run(["docker", "exec", "-i", PG, "psql", "-U", "postgres", "-d", base, "-qv", "ON_ERROR_STOP=1"], input=consulta, text=True, check=True, stdout=subprocess.DEVNULL)


def instalar(nombre, n, extra):
    """Una instalación entera en su base y sus puertos. Devuelve el entorno con el que se lanzan sus recorridos."""
    base, web, api, comida = f"e2e_{nombre}", 4190 + n, 8790 + n, 8090 + n
    psql(f"drop database if exists {base} with (force)")
    psql(f"create database {base}")
    url = f"postgres:pruebas@127.0.0.1:{PUERTO}/{base}"
    claves = subprocess.run(["node", "-e", "const k=require('web-push').generateVAPIDKeys();console.log(k.publicKey,k.privateKey)"], cwd=RAIZ, check=True, capture_output=True, text=True).stdout.split()
    comun = {**os.environ, "TZ": "Europe/Madrid", "ENVIRONMENT": "development", "ORIGEN": f"http://localhost:{web}", "PYTHONDONTWRITEBYTECODE": "1",
             "PUERTO_WEB": str(web), "PUERTO_API": str(api), "PUERTO_NUTRICION": str(comida), **extra}
    de_api = {**comun, "DATABASE_URL": f"postgres://{url}", "PORT": str(api), "VAPID_PUBLIC_KEY": claves[0], "VAPID_PRIVATE_KEY": claves[1], "VAPID_SUBJECT": "https://example.com"}
    de_comida = {**comun, "DATABASE_URL": f"postgresql+psycopg2://{url}"}
    log = open(op.capturas / f"servidores-{nombre}.log", "w")
    subprocess.run([PYTHON, "-m", "alembic", "upgrade", "head"], cwd=RAIZ / "apps/nutricion", env=de_comida, check=True, stdout=log, stderr=log)
    psql(alimentos.sql(), base)
    for orden, carpeta, env in (
        (["node", "dist/server.mjs"], "apps/api", de_api),
        ([PYTHON, "-m", "uvicorn", "src.main:app", "--port", str(comida)], "apps/nutricion", de_comida),
        (["node", str(RAIZ / "node_modules/vite/bin/vite.js"), "preview", "--bypass-lock"], "apps/web", comun),
    ):
        procesos.append(subprocess.Popen(orden, cwd=RAIZ / carpeta, env=env, stdout=log, stderr=log, start_new_session=True))
    for ruta in ("/api/salud", "/api/nutricion/health"):
        for intento in range(120):
            try:
                urllib.request.urlopen(f"http://localhost:{web}{ruta}", timeout=2)
                break
            except OSError:
                if intento == 119:
                    raise SystemExit(f"{nombre} no arranca: mira {log.name}")
                time.sleep(0.25)
    return {**de_api, "E2E_BASE": base, "PG_PRUEBAS": PG, "PYTHON_COMIDA": PYTHON}


def lanzar(nombre):
    env = entornos[nombre if nombre in APARTE else "comun"]
    t = time.time()
    try:
        r = subprocess.run([sys.executable, str(AQUI / f"{nombre}.py"), env["ORIGEN"], str(op.capturas / nombre), *(["claro"] if op.claro else [])],
                           env=env, capture_output=True, text=True, timeout=400)
        bien, salida = r.returncode == 0, r.stdout + r.stderr
    except subprocess.TimeoutExpired as e:
        bien, salida = False, f"{(e.stdout or b'').decode()}\nse ha pasado de tiempo"
    (op.capturas / f"{nombre}.log").write_text(salida)
    print(f"{'bien' if bien else 'MAL ':5}{nombre:16}{time.time() - t:4.0f} s", flush=True)
    if not bien:
        print("   " + "\n   ".join(salida.strip().splitlines()[-12:]), flush=True)
    return bien


try:
    entornos = {n: instalar(n, i, APARTE.get(n, {})) for i, n in enumerate(["comun", *APARTE]) if n == "comun" or n in elegidos}
    with ThreadPoolExecutor(op.a_la_vez) as grupo:
        bien = list(grupo.map(lanzar, elegidos))
finally:
    for p in procesos:
        try:
            os.killpg(p.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
print(f"{sum(bien)} de {len(bien)} recorridos bien")
sys.exit(0 if all(bien) else 1)
