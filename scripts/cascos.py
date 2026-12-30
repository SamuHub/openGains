"""Pinta los cascos de las ligas como imágenes para las listas, con el mismo dibujo que usa el ascenso.

Uso: python scripts/cascos.py   → apps/web/public/cascos/casco-0.webp … casco-18.webp
Hay que repetirlo si cambian apps/web/src/gym/ligas/{cascos,relieve,luz}.ts. Necesita Playwright, como los recorridos.
"""
import base64, subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parents[1]
SALIDA = RAIZ / "apps/web/public/cascos"
LADO, CALIDAD = 512, 0.86

js = subprocess.run([str(RAIZ / "node_modules/.bin/esbuild"), "apps/web/src/gym/ligas/imagenes.ts", "--bundle", "--format=iife", "--global-name=Cascos"],
                    cwd=RAIZ, check=True, capture_output=True, text=True).stdout
with sync_playwright() as p:
    nav = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = nav.new_page()
    pg.on("pageerror", lambda e: print("ERROR", e))
    pg.set_content("<!doctype html>")
    pg.add_script_tag(content=js)
    imagenes = pg.evaluate(f"Cascos.pintarCascos({LADO}, {CALIDAD})")
    nav.close()
SALIDA.mkdir(parents=True, exist_ok=True)
for i, url in enumerate(imagenes):
    (SALIDA / f"casco-{i}.webp").write_bytes(base64.b64decode(url.split(",", 1)[1]))
print(f"{len(imagenes)} cascos en {SALIDA}: {sum(f.stat().st_size for f in SALIDA.glob('*.webp')) / 1e3:.0f} KB")
