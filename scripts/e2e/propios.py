"""Recorrido de  (alimentos propios): crear uno con los valores de una ración, editarlo, encontrarlo en
Buscar y crear otro desde un código que no está en el catálogo, que entra en Ajustar comida.

Uso: scripts/e2e/todo.py <capturas> propios
"""
import sys
import time
from datetime import timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, mas, pestana, quieta, sin_fotos_externas, vigilar_consola
import sembrar

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []
CODIGO = "96385074"  # EAN-8 válido fuera del catálogo


def foto(pg, nombre):
    pg.wait_for_timeout(700)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def rellenar(pg, valores):
    for nombre, v in valores.items():
        pg.get_by_role("textbox", name=nombre, exact=True).fill(v)


email = f"propios-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
c.objetivos(sembrar.hoy() - timedelta(days=7))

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

    # Desde Comida › Plan
    pg.get_by_role("tablist", name="Comida").get_by_role("tab", name="Plan").click()
    pg.get_by_role("link", name="Alimentos propios").click()
    expect(pg.get_by_text("Aún no has creado ningún alimento.")).to_be_visible()
    pg.get_by_role("link", name="Nuevo alimento").click()

    # Por ración: se guarda por 100 g
    rellenar(pg, {"Nombre": "Bizcocho de la abuela"})
    pg.get_by_role("radio", name="Por ración").click()
    rellenar(pg, {"Peso de la ración": "50", "Calorías": "190", "Proteína": "3", "Carbohidratos": "26"})
    pg.get_by_role("button", name="Guardar alimento").click()
    expect(pg.get_by_text("Falta la grasa.")).to_be_visible()
    rellenar(pg, {"Grasa": "8"})
    foto(pg, "70-nuevo")
    pg.get_by_role("button", name="Guardar alimento").click()
    lista = pg.get_by_role("list", name="Alimentos propios").get_by_role("listitem")
    expect(lista).to_have_count(1)
    expect(lista.first).to_contain_text("380 kcal/100 g")
    foto(pg, "71-lista")

    # Editar
    lista.first.get_by_role("link").click()
    expect(pg.get_by_role("heading", name="Editar alimento")).to_be_visible()
    expect(pg.get_by_role("textbox", name="Proteína", exact=True)).to_have_value("6")
    rellenar(pg, {"Nombre": "Bizcocho casero de Ana"})
    pg.get_by_role("button", name="Guardar alimento").click()
    expect(lista.first).to_contain_text("Bizcocho casero de Ana")
    expect(pg.get_by_role("heading", name="Editar alimento")).to_have_count(0)

    # Aparece en Buscar
    pg.get_by_role("button", name="Volver").click()
    mas(pg, "Buscar")
    pg.get_by_role("searchbox", name="Buscar alimento").fill("bizcocho casero de ana")
    expect(pg.get_by_role("list", name="Resultados").get_by_text("Bizcocho casero de Ana", exact=True)).to_be_visible()
    pg.get_by_role("button", name="Volver").click()

    # Desde un código que no está en el catálogo
    mas(pg, "Código")
    campo = pg.get_by_role("textbox", name="Código escrito")
    campo.fill(CODIGO)
    pg.get_by_role("button", name="Buscar", exact=True).click()
    pg.get_by_role("link", name="Crear alimento propio").click()
    expect(pg.get_by_role("textbox", name="Código de barras", exact=False)).to_have_value(CODIGO)
    rellenar(pg, {"Nombre": "Turrón blando", "Calorías": "520", "Proteína": "12", "Carbohidratos": "48", "Grasa": "31"})
    pg.get_by_role("button", name="Crear y añadir").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    expect(pg.get_by_text("Turrón blando")).to_be_visible()
    expect(pg.locator(".ajustar-cantidad")).to_have_text(["Indicar g"])
    foto(pg, "72-ajustar")
    r = c.api("GET", f"/foods/barcodes/{CODIGO}?user_id={c.uid}")
    assert r["status"] == "resolved" and r["food"]["display_name"] == "Turrón blando", r

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
