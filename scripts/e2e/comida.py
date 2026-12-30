"""Recorrido completo de la comida con una cuenta nueva: plan a mano, una comida desde Buscar, otra desde
un código escrito, guardar la primera como favorita y reutilizarla, cambiar de día, calendario y progreso.
Los recorridos de cada pantalla, con sus casos límite, están en plan.py, dia.py, ajustar.py, buscar.py, codigo.py,
reutilizar.py, propios.py, progreso.py y sin_conexion.py.

Uso: scripts/e2e/todo.py <capturas> comida
"""
import sys
import time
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


def foto(pg, nombre):
    pg.wait_for_timeout(700)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def gramos(pg, valor):
    pg.locator(".ajustar-cantidad.pendiente").first.click()
    teclado = pg.get_by_role("dialog", name="Teclado", exact=False)
    for t in valor:
        teclado.get_by_role("button", name=t, exact=True).click()
    teclado.get_by_role("button", name="Aplicar").click()
    expect(teclado).to_have_count(0)


def guardar(pg, comidas):
    pg.get_by_role("button", name="Guardar comida").click()
    expect(pg.get_by_role("heading", name="Comidas del día")).to_be_visible()
    expect(pg.locator(".lista-comidas > li")).to_have_count(comidas)


email = f"comida-{TEMA}-{int(time.time())}@ejemplo.es"
with sync_playwright() as p:
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email})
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

    # Plan a mano
    expect(pg.get_by_role("heading", name="Crea tu plan")).to_be_visible()
    pg.get_by_role("link", name="Ya conozco mis objetivos").click()
    expect(pg.get_by_role("heading", name="Tus objetivos", exact=True)).to_be_visible()
    quieta(pg)
    for n, v in [("calorias", "2000"), ("proteina", "150"), ("hidratos", "200"), ("grasa", "60")]:
        pg.locator(f"input[name={n}]").fill(v)
    pg.get_by_role("button", name="Empezar").click()
    expect(pg.get_by_text("Aún no hay comidas registradas.")).to_be_visible()
    foto(pg, "a0-vacio")

    # Desde Buscar
    mas(pg, "Buscar")
    pg.get_by_role("searchbox", name="Buscar alimento").fill("avena")
    resultados = pg.get_by_role("list", name="Resultados").get_by_role("listitem")
    resultados.first.get_by_role("button", name="Elegir", exact=False).click()
    pg.get_by_role("button", name="Añadir 1 alimento").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    gramos(pg, "60")
    foto(pg, "a1-ajustar")
    guardar(pg, 1)

    # Desde un código escrito (sin cámara)
    mas(pg, "Código")
    pg.get_by_role("textbox", name="Código escrito").fill(CODIGO)
    pg.get_by_role("button", name="Buscar", exact=True).click()
    pg.get_by_role("button", name="Añadir a la comida").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    gramos(pg, "125")
    guardar(pg, 2)

    # La de avena, favorita; y reutilizarla (las dos pueden tener la misma hora: se busca por lo que no lleva)
    pg.locator(".lista-comidas > li").filter(has_not_text="Yogur").click()
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
    quieta(pg)
    pg.get_by_role("button", name="Guardar como favorita").click()
    hoja = pg.get_by_role("dialog", name="Guardar como favorita")
    hoja.get_by_role("textbox", name="Nombre").fill("Mi avena")
    hoja.get_by_role("button", name="Guardar").click()
    expect(hoja).to_have_count(0)
    pg.get_by_role("button", name="Volver").click()
    mas(pg, "Reutilizar")
    pg.locator(".reutilizables > li", has_text="Mi avena").locator(".reutilizable").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    expect(pg.locator(".ajustar-cantidad")).to_have_text(["60 g"])
    guardar(pg, 3)
    foto(pg, "a2-dia")

    # Otro día (el anterior de la semana, si hoy no es lunes) y vuelta
    hoy = sembrar.hoy().weekday()
    if hoy > 0:
        tira = pg.get_by_role("list", name="Semana del", exact=False).get_by_role("button")
        tira.nth(hoy - 1).click()
        expect(pg.get_by_text("Aún no hay comidas registradas.")).to_be_visible()
        tira.nth(hoy).click()
        expect(pg.locator(".lista-comidas > li")).to_have_count(3)

    # Calendario y Progreso
    pg.get_by_role("button", name="Calendario").click()
    cal = pg.get_by_role("dialog", name="Calendario")
    # la comida ya no se marca en el calendario.
    hoy_cal = cal.locator(".calendario-dia[aria-current='date']")
    expect(hoy_cal).to_be_visible()
    expect(cal.locator(".calendario-leyenda")).not_to_contain_text("Comida")
    hoy_cal.click()
    expect(cal.locator(".calendario-resumen")).to_contain_text("Sin registros.")
    foto(pg, "a3-calendario")
    cal.get_by_role("button", name="Cerrar").click()
    pg.get_by_role("tab", name="Progreso").click()
    expect(pg.locator(".cifras")).to_contain_text("1 de 30")
    expect(pg.locator(".g-barra")).to_have_count(1)
    foto(pg, "a4-progreso")

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
