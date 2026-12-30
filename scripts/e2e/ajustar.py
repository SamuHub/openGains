"""Recorrido de editar una comida guardada (cantidad con el teclado, quitar y deshacer, momento),
borrador que sobrevive a recargar, aviso al salir con cambios, guardar y eliminar.

Uso: scripts/e2e/todo.py <capturas> ajustar
"""
import sys
import time
from datetime import timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, pestana, quieta, vigilar_consola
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


def abrir(p, email):
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email})
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    pestana(pg, "Comida")
    return pg


email = f"ajustar-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
hoy = sembrar.hoy()
c.objetivos(hoy - timedelta(days=7))
c.comida("lunch", hoy, "14:10", [("arroz", 100), ("pechuga de pollo", 150)])

with sync_playwright() as p:
    pg = abrir(p, email)
    pg.locator(".lista-comidas").get_by_role("heading", name="Comida", exact=True).click()
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
    quieta(pg)
    guardar = pg.get_by_role("button", name="Guardar comida")
    expect(guardar).to_have_count(0)  # sin cambios no hay nada que guardar
    cantidades = pg.locator(".ajustar-cantidad")
    expect(cantidades).to_have_count(2)
    expect(cantidades.first).to_have_text("100 g")
    kcal_antes = pg.locator(".ajustar-kcal").inner_text()
    foto(pg, "30-editar")

    # Cantidad con el teclado propio: borrar, escribir y aplicar
    cantidades.first.click()
    teclado = pg.get_by_role("dialog", name="Teclado", exact=False)
    expect(teclado).to_be_visible()
    for _ in range(3):
        teclado.get_by_role("button", name="Borrar").click()
    for t in "180":
        teclado.get_by_role("button", name=t, exact=True).click()
    # Rueda de gramos: sigue al teclado, se mueve con el dedo (8 px por gramo) y con las flechas
    rueda = teclado.get_by_role("slider", name="Gramos de", exact=False)
    expect(rueda).to_have_attribute("aria-valuenow", "180")
    pg.wait_for_timeout(300)
    rueda.evaluate("e => e.scrollBy({ left: 80 })")
    expect(rueda).to_have_attribute("aria-valuenow", "190")
    expect(teclado).to_contain_text("190 g")
    rueda.focus()
    pg.keyboard.press("Shift+ArrowRight")
    expect(rueda).to_have_attribute("aria-valuenow", "200")
    pg.keyboard.press("Shift+ArrowLeft")
    expect(rueda).to_have_attribute("aria-valuenow", "190")
    pg.wait_for_timeout(400)
    foto(pg, "31-teclado")
    teclado.get_by_role("button", name="Aplicar").click()
    expect(teclado).to_have_count(0)
    expect(cantidades.first).to_have_text("190 g")
    expect(pg.locator(".ajustar-kcal")).not_to_have_text(kcal_antes)

    # Quitar y deshacer
    pg.get_by_role("button", name="Quitar", exact=False).nth(1).click()
    expect(cantidades).to_have_count(1)
    pg.get_by_role("button", name="Deshacer").click()
    expect(cantidades).to_have_count(2)

    # Momento
    pg.get_by_role("radio", name="Cena").click()
    expect(pg.get_by_role("radio", name="Cena")).to_be_checked()

    # El borrador sobrevive a recargar
    pg.reload()
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
    expect(cantidades.first).to_have_text("190 g")
    expect(pg.get_by_role("radio", name="Cena")).to_be_checked()
    foto(pg, "32-borrador")

    # Salir con cambios pregunta antes de descartar
    quieta(pg)
    pg.get_by_role("button", name="Volver").click()
    expect(pg.get_by_role("dialog", name="¿Descartar los cambios?")).to_be_visible()
    foto(pg, "33-descartar")
    pg.get_by_role("button", name="Seguir editando").click()
    expect(pg.get_by_role("dialog", name="¿Descartar los cambios?")).to_have_count(0)

    guardar.click()
    expect(pg.get_by_role("heading", name="Comidas del día")).to_be_visible()
    expect(pg.locator(".lista-comidas").get_by_role("heading", name="Cena", exact=True)).to_be_visible()
    detalle = c.api("GET", f"/meals?user_id={c.uid}&day={hoy}&timezone_offset_minutes=-60")["meals"]
    assert len(detalle) == 1 and detalle[0]["meal_type"] == "dinner", detalle

    # Eliminar
    pg.locator(".lista-comidas").get_by_role("heading", name="Cena", exact=True).click()
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
    quieta(pg)
    pg.get_by_role("button", name="Eliminar comida").click()
    pg.get_by_role("dialog", name="¿Eliminar esta comida?").get_by_role("button", name="Eliminar").click()
    expect(pg.get_by_text("Aún no hay comidas registradas.")).to_be_visible()
    assert c.api("GET", f"/meals?user_id={c.uid}&day={hoy}&timezone_offset_minutes=-60")["meals"] == []
    foto(pg, "34-eliminada")

    # Una comida nueva sin alimentos no se puede guardar
    pg.goto(BASE + "/comida/ajustar")
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    expect(pg.get_by_text("Busca un alimento para empezar.")).to_be_visible()
    pg.get_by_role("button", name="Guardar comida").click()
    expect(pg.get_by_text("Añade al menos un alimento.")).to_be_visible()
    foto(pg, "35-nueva-vacia")

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
