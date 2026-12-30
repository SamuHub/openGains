"""Recorrido de  (comidas): recientes y frecuentes, guardar como favorita (con nombre repetido y
reemplazo), reutilizar una favorita en Ajustar comida con su uso contado, renombrarla y eliminarla, y la estrella
de Editar comida.

Uso: scripts/e2e/todo.py <capturas> reutilizar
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


def foto(pg, nombre):
    pg.wait_for_timeout(700)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


email = f"reutilizar-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
hoy = sembrar.hoy()
c.objetivos(hoy - timedelta(days=7))
c.comida("breakfast", hoy - timedelta(days=2), "08:15", [("avena", 60), ("yogur", 125)])
c.comida("breakfast", sembrar.ayer(), "08:00", [("avena", 60), ("yogur", 125)])
c.comida("lunch", sembrar.ayer(), "14:00", [("arroz", 80), ("pollo", 150)])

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

    # Desde «Comidas del día»
    mas(pg, "Reutilizar")
    expect(pg.get_by_text("Aún no hay favoritas. Guárdalas con la estrella.")).to_be_visible()
    pg.get_by_role("tab", name="Recientes").click()
    tarjetas = pg.locator(".reutilizables > li")
    expect(tarjetas.first).to_be_visible()
    foto(pg, "60-recientes")
    pg.get_by_role("tab", name="Frecuentes").click()
    expect(tarjetas).to_have_count(1)
    expect(tarjetas.first).to_contain_text("2 veces")

    # Guardar como favorita con el nombre propuesto
    tarjetas.first.get_by_role("button", name="como favorita", exact=False).click()
    hoja = pg.get_by_role("dialog", name="Guardar como favorita")
    nombre = hoja.get_by_role("textbox", name="Nombre")
    expect(nombre).not_to_have_value("")
    nombre.fill("Desayuno de casa")
    foto(pg, "61-favorita")
    hoja.get_by_role("button", name="Guardar").click()
    expect(pg.get_by_role("tab", name="Favoritas")).to_have_attribute("aria-selected", "true")
    expect(tarjetas).to_have_count(1)
    expect(tarjetas.first).to_contain_text("Desayuno de casa")

    # Nombre repetido: se ofrece reemplazarla
    pg.get_by_role("tab", name="Recientes").click()
    pg.locator(".reutilizables > li", has_text="Desayuno").first.get_by_role("button", name="como favorita", exact=False).click()
    hoja.get_by_role("textbox", name="Nombre").fill("Desayuno de casa")
    hoja.get_by_role("button", name="Guardar").click()
    expect(hoja.get_by_text("Ya hay una favorita con ese nombre.")).to_be_visible()
    hoja.get_by_role("button", name="Reemplazarla").click()
    expect(tarjetas).to_have_count(1)
    foto(pg, "62-favoritas")

    # Usarla: Ajustar comida con sus alimentos y cantidades
    tarjetas.first.locator(".reutilizable").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    expect(pg.locator(".ajustar-cantidad")).to_have_count(2)
    assert sorted(pg.locator(".ajustar-cantidad").all_inner_texts()) == ["125 g", "60 g"]  # el servicio no guarda el orden
    expect(pg.get_by_role("radio", name="Desayuno")).to_have_attribute("aria-checked", "true")
    foto(pg, "63-ajustar")
    pg.get_by_role("button", name="Guardar comida").click()
    expect(pg.get_by_role("heading", name="Comidas del día")).to_be_visible()
    expect(pg.locator(".lista-comidas > li")).to_have_count(1)
    fav = c.api("GET", f"/recipes?user_id={c.uid}&view=favorites")["meals"]
    assert len(fav) == 1 and fav[0]["use_count"] == 1, fav

    # Renombrar y eliminar desde su menú
    mas(pg, "Reutilizar")
    tarjetas.first.get_by_role("button", name="Opciones de", exact=False).click()
    menu = pg.get_by_role("dialog", name="Favorita")
    menu.get_by_role("textbox", name="Nombre").fill("Desayuno de siempre")
    menu.get_by_role("button", name="Renombrar").click()
    expect(tarjetas.first).to_contain_text("Desayuno de siempre")
    tarjetas.first.get_by_role("button", name="Opciones de", exact=False).click()
    menu.get_by_role("button", name="Eliminar favorita").click()
    pg.get_by_role("dialog", name="¿Eliminar esta favorita?").get_by_role("button", name="Eliminar").click()
    expect(pg.get_by_text("Aún no hay favoritas. Guárdalas con la estrella.")).to_be_visible()

    # La estrella de Editar comida
    pg.get_by_role("button", name="Volver").click()
    pg.locator(".lista-comidas > li").first.click()
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
    quieta(pg)
    # Cambiar el momento no quita la estrella ni mueve la cabecera; la estrella guarda antes la comida.
    cab = pg.locator(".ajustar-cab")
    alto = cab.bounding_box()["height"]
    tipo = pg.get_by_role("radio", name="Cena")
    if tipo.get_attribute("aria-checked") == "true":
        tipo = pg.get_by_role("radio", name="Merienda")
    tipo.click()
    expect(pg.get_by_role("button", name="Guardar como favorita")).to_be_visible()
    assert abs(cab.bounding_box()["height"] - alto) < 1, (alto, cab.bounding_box()["height"])
    assert pg.get_by_role("heading", name="Editar comida").bounding_box()["height"] < 45, "el título ocupa dos líneas"
    foto(pg, "64-estrella-con-cambios")
    pg.get_by_role("button", name="Guardar como favorita").click()
    hoja.get_by_role("button", name="Guardar").click()
    expect(hoja).to_have_count(0)
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()  # se queda en la comida
    fav = c.api("GET", f"/recipes?user_id={c.uid}&view=favorites")["meals"]
    assert len(fav) == 1, fav
    # Guardada: el momento nuevo sigue elegido y ya no hay cambios pendientes (sin botón de guardar).
    expect(tipo).to_have_attribute("aria-checked", "true")
    expect(pg.get_by_role("button", name="Guardar comida")).to_have_count(0)

errores = [e for e in errores if "status of 409" not in e]  # el nombre repetido responde 409 a propósito
print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
