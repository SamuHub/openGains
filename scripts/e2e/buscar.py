"""Recorrido de buscar alimentos, ficha en una hoja, selección múltiple con el grupo de miniaturas,
paginación por cursor, comida nueva desde la búsqueda, añadir a una comida guardada y recordar una búsqueda.

Uso: scripts/e2e/todo.py <capturas> buscar
"""
import sys
import time
from datetime import timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, mas, sin_fotos_externas, pestana, quieta, vigilar_consola
import sembrar

expect.set_options(timeout=15_000)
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


def gramos(pg, indice, valor):
    pg.locator(".ajustar-cantidad").nth(indice).click()
    teclado = pg.get_by_role("dialog", name="Teclado", exact=False)
    for t in valor:
        teclado.get_by_role("button", name=t, exact=True).click()
    teclado.get_by_role("button", name="Aplicar").click()
    expect(teclado).to_have_count(0)


email = f"buscar-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
hoy = sembrar.hoy()
c.objetivos(hoy - timedelta(days=7))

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
    expect(pg.get_by_text("Aún no hay comidas registradas.")).to_be_visible()

    # Desde el «+»
    mas(pg, "Buscar")
    campo = pg.get_by_role("searchbox", name="Buscar alimento")
    expect(campo).to_be_focused()
    campo.fill("zzqxw")
    expect(pg.get_by_text("Sin resultados para «zzqxw».")).to_be_visible()
    campo.fill("yogur")
    resultados = pg.get_by_role("list", name="Resultados").get_by_role("listitem")
    expect(resultados.first).to_be_visible()
    foto(pg, "40-resultados")

    # Paginación por cursor
    n = resultados.count()
    assert n == 20, n
    pg.get_by_role("button", name="Más resultados").click()
    expect(resultados).not_to_have_count(20)

    # La ficha no selecciona; solo el «+» o su botón explícito
    resultados.first.locator(".resultado").click()
    ficha = pg.get_by_role("dialog")
    expect(ficha.get_by_role("columnheader", name="100 g")).to_be_visible()
    foto(pg, "41-ficha")
    ficha.get_by_role("button", name="Cerrar").click()
    expect(pg.locator(".accion-flotante")).to_have_count(0)
    resultados.nth(0).get_by_role("button", name="Elegir", exact=False).click()
    resultados.nth(1).get_by_role("button", name="Elegir", exact=False).click()
    expect(pg.get_by_role("button", name="Añadir 2 alimentos")).to_be_visible()
    resultados.nth(1).get_by_role("button", name="Quitar", exact=False).click()
    expect(pg.get_by_role("button", name="Añadir 1 alimento")).to_be_visible()
    resultados.nth(2).get_by_role("button", name="Elegir", exact=False).click()
    foto(pg, "42-seleccion")
    pg.get_by_role("button", name="Añadir 2 alimentos").click()

    # Ajustar comida con los dos, sin cantidad
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    expect(pg.locator(".ajustar-cantidad")).to_have_text(["Indicar g", "Indicar g"])
    pg.get_by_role("button", name="Guardar comida").click()
    expect(pg.get_by_text("Falta la cantidad de 2 alimentos.")).to_be_visible()
    gramos(pg, 0, "125")
    gramos(pg, 1, "40")
    foto(pg, "43-nueva")
    pg.get_by_role("button", name="Guardar comida").click()
    expect(pg.get_by_role("heading", name="Comidas del día")).to_be_visible()
    filas = pg.locator(".lista-comidas > li")
    expect(filas).to_have_count(1)

    # Añadir a la comida guardada desde Editar comida
    filas.first.click()
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
    quieta(pg)
    pg.get_by_role("link", name="Buscar alimento").click()
    campo = pg.get_by_role("searchbox", name="Buscar alimento")
    campo.fill("plátano")
    resultados.first.get_by_role("button", name="Elegir", exact=False).click()
    pg.get_by_role("button", name="Añadir 1 alimento").click()
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
    expect(pg.locator(".ajustar-cantidad")).to_have_count(3)
    gramos(pg, 2, "120")
    pg.get_by_role("button", name="Guardar comida").click()
    expect(pg.get_by_role("heading", name="Comidas del día")).to_be_visible()
    comidas = c.api("GET", f"/meals?user_id={c.uid}&day={hoy}&timezone_offset_minutes=-60")["meals"]
    assert len(comidas) == 1 and comidas[0]["item_count"] == 3, comidas
    foto(pg, "44-dia")

    # Recordar una búsqueda (alias): ese alimento sale el primero
    mas(pg, "Buscar")
    campo = pg.get_by_role("searchbox", name="Buscar alimento")
    campo.fill("postre")
    expect(resultados.nth(3)).to_be_visible()
    nombre = resultados.nth(3).locator(".resultado-texto b").inner_text()
    resultados.nth(3).locator(".resultado").click()
    pg.get_by_role("dialog").get_by_role("button", name="Recordar «postre» para este").click()
    expect(pg.get_by_text("Al buscar «postre» saldrá primero.")).to_be_visible()
    expect(resultados.first.locator(".resultado-texto b")).to_have_text(nombre)
    resultados.first.locator(".resultado").click()
    expect(pg.get_by_role("dialog").get_by_role("button", name="Recordar", exact=False)).to_have_count(0)
    foto(pg, "45-alias")

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
