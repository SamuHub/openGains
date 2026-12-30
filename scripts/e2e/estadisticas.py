"""Las estadísticas a 390×844 con datos de ejemplo importados.

Uso: scripts/e2e/todo.py <capturas> estadisticas
"""
import subprocess
import sys
import time
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from navegar import ir_copias, vigilar_consola

# La Pi va justa con Chromium + build: margen amplio para el arranque en frío.
expect.set_options(timeout=15_000)

BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []
demo = Path(tempfile.mkdtemp()) / "demo.json"
subprocess.run([sys.executable, str(Path(__file__).with_name("datos_demo.py")), str(demo)], check=True)


def foto(pg, nombre, completa=False):
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(OUT / f"{nombre}.png"), full_page=completa)
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                          color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid",
                          extra_http_headers={"X-OpenGains-Email": f"estadisticas-{time.time_ns()}@ejemplo.es"})
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    pg.get_by_label("¿Cómo te llamas?").fill("Ana")
    pg.get_by_role("button", name="Entrar").click()

    # Importar la copia: el perfil vacío adopta el importado y la app se recarga
    ir_copias(pg)
    with pg.expect_event("load", timeout=20000):  # la app se recarga al adoptar el perfil importado
        pg.locator("input[type=file]").set_input_files(str(demo))
    expect(pg.get_by_role("heading", name="Copias")).to_be_visible()
    pg.goto(BASE + "/gym")
    expect(pg.get_by_role("heading", name="Esta semana")).to_be_visible(timeout=15000)
    foto(pg, "30-gym-panel")
    foto(pg, "30b-gym-panel-completo", completa=True)

    pg.get_by_role("link", name="Ver progreso").click()
    expect(pg.get_by_role("tab", name="Progreso", exact=True)).to_have_attribute("aria-selected", "true")
    pg.get_by_role("button", name="Semana anterior").click()
    expect(pg.get_by_role("heading", name="Series efectivas")).to_be_visible()
    foto(pg, "31-estadisticas-semana")
    foto(pg, "31b-estadisticas-semana-completa", completa=True)
    pg.locator(".lista-series button").first.click()
    expect(pg.locator(".hoja")).to_be_visible()
    foto(pg, "32-detalle-musculo")
    pg.keyboard.press("Escape")

    # Radar de grupos: seis esquinas, cada una abre los músculos del grupo
    radar = pg.locator("svg.radar")
    radar.scroll_into_view_if_needed()
    expect(pg.get_by_role("heading", name="Equilibrio")).to_be_visible()
    expect(radar.locator(".radar-eje")).to_have_count(6)
    expect(radar.locator(".radar-area")).to_be_visible()
    pg.wait_for_timeout(800)  # que el polígono termine de crecer
    foto(pg, "31c-radar")
    radar.get_by_role("button", name="Piernas", exact=False).click()
    hoja = pg.locator(".hoja")
    expect(hoja.get_by_role("heading", name="Piernas")).to_be_visible()
    foto(pg, "31d-radar-piernas")
    pg.keyboard.press("Escape")
    expect(pg.get_by_role("heading", name="Reparto")).to_have_count(0)
    pg.get_by_role("radio", name="Mes").click()
    foto(pg, "33-estadisticas-mes", completa=True)

    pg.goto(BASE + "/ejercicios/f-0025")
    pg.get_by_role("tab", name="Progreso").click()
    expect(pg.locator(".grafica svg")).to_be_visible()
    caja = pg.locator(".grafica svg").bounding_box()
    pg.mouse.move(caja["x"] + caja["width"] * 0.5, caja["y"] + caja["height"] / 2)
    foto(pg, "34-progreso-1rm")
    pg.get_by_role("radio", name="Volumen").click()
    pg.get_by_role("button", name="Ver datos en tabla").click()
    foto(pg, "35-progreso-volumen-tabla", completa=True)

    pg.goto(BASE + "/gym")
    pg.get_by_role("button", name="Calendario").click()
    hoja = pg.get_by_role("dialog", name="Calendario")
    entreno = hoja.locator("button.tira-semana-entreno").first
    expect(hoja.locator(".calendario-mes[aria-busy='false']")).to_have_count(1)
    if not entreno.count():
        hoja.get_by_role("button", name="Mes anterior").click()
    expect(entreno).to_be_visible()
    entreno.click()
    sesion = hoja.locator(".calendario-resumen a[href^='/historial/']")
    expect(sesion).to_be_visible()
    foto(pg, "36-calendario")
    ruta = sesion.get_attribute("href")
    sesion.click()
    expect(pg).to_have_url(BASE + ruta)
    pg.goto(BASE + "/perfil")
    foto(pg, "37-perfil-objetivos")
    nav.close()

print("\nERRORES:" if errores else "\nSin errores de consola ni scroll horizontal.")
for e in errores:
    print(" -", e)
sys.exit(1 if errores else 0)
