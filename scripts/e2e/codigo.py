"""Recorrido de código de barras con una cámara falsa que enseña un EAN-13 del catálogo (Chromium en
Linux no tiene BarcodeDetector, así que lee ZXing, como el iPhone) y código escrito a mano sin cámara.

Uso (con todo.py; necesita node y ffmpeg):
Uso: scripts/e2e/todo.py <capturas> codigo
"""
import subprocess
import sys
import tempfile
import time
from datetime import timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, mas, pestana, quieta, sin_fotos_externas, vigilar_consola
import sembrar
from alimentos import CODIGO

expect.set_options(timeout=20_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []

tmp = Path(tempfile.mkdtemp())
subprocess.run(["node", str(Path(__file__).with_name("codigo_imagen.mjs")), CODIGO, str(tmp / "codigo.png")], check=True)
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-loop", "1", "-i", str(tmp / "codigo.png"), "-vf",
                "scale=600:-1,pad=1280:720:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p", "-t", "2", "-r", "10", str(tmp / "codigo.y4m")], check=True)


def foto(pg, nombre):
    pg.wait_for_timeout(700)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def abrir(nav, email, camara):
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                          color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid",
                          permissions=["camera"] if camara else [], extra_http_headers={"X-OpenGains-Email": email})
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    sin_fotos_externas(pg)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    pestana(pg, "Comida")
    return pg


email = f"codigo-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
c.objetivos(sembrar.hoy() - timedelta(days=7))

with sync_playwright() as p:
    # Con cámara: el código se lee solo
    nav = p.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", f"--use-file-for-fake-video-capture={tmp / 'codigo.y4m'}"])
    pg = abrir(nav, email, camara=True)
    mas(pg, "Código")
    expect(pg.get_by_role("heading", name="Código de barras")).to_be_visible()
    expect(pg.get_by_text(CODIGO)).to_be_visible(timeout=40_000)
    expect(pg.get_by_text("Yogur al estilo griego de prueba")).to_be_visible()
    foto(pg, "50-leido")
    pg.get_by_role("button", name="Añadir a la comida").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    expect(pg.locator(".ajustar-cantidad")).to_have_text(["Indicar g"])
    expect(pg.get_by_text("Yogur al estilo griego de prueba")).to_be_visible()
    nav.close()

    # Sin cámara: se escribe el código
    nav = p.chromium.launch()
    pg = abrir(nav, email, camara=False)
    mas(pg, "Código")
    expect(pg.get_by_text("Sin acceso a la cámara. Escribe el código.")).to_be_visible()
    campo = pg.get_by_role("textbox", name="Código escrito")
    campo.fill("2012345678904")  # dígito de control mal
    expect(pg.get_by_role("button", name="Buscar", exact=True)).to_be_disabled()
    campo.fill("96385074")  # válido pero fuera del catálogo
    foto(pg, "51-sin-camara")
    pg.get_by_role("button", name="Buscar", exact=True).click()
    expect(pg.get_by_text("Este código no está en el catálogo.")).to_be_visible()
    foto(pg, "52-no-encontrado")
    pg.get_by_role("link", name="Buscar a mano").click()
    expect(pg.get_by_role("searchbox", name="Buscar alimento")).to_be_visible()
    nav.close()

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
