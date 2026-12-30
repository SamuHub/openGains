"""Recorrido de la comida sin conexión. Con el servicio caído el día sale de la caché del móvil; sin
red, editar, eliminar y crear una comida las deja pendientes (marcadas y sumadas en el día) y se envían al volver la
conexión. Una comida cuya respuesta se pierde se reenvía con el mismo id y no se duplica.

Uso: scripts/e2e/todo.py <capturas> sin_conexion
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
sin_red = {"activo": False}


def foto(pg, nombre):
    pg.wait_for_timeout(700)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def gramos(pg, indice, valor):
    pg.locator(".ajustar-cantidad").nth(indice).click()
    teclado = pg.get_by_role("dialog", name="Teclado", exact=False)
    for _ in range(4):
        teclado.get_by_role("button", name="Borrar").click()
    for t in valor:
        teclado.get_by_role("button", name=t, exact=True).click()
    teclado.get_by_role("button", name="Aplicar").click()


def comidas_de_hoy(c):
    return c.api("GET", f"/meals?user_id={c.uid}&day={sembrar.hoy()}&timezone_offset_minutes=-60")["meals"]


email = f"sinred-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
hoy = sembrar.hoy()
c.objetivos(hoy - timedelta(days=7))
c.comida("breakfast", hoy, "08:00", [("avena", 60)])
c.comida("snack", hoy, "11:00", [("yogur", 125)])
c.comida("lunch", sembrar.ayer(), "14:00", [("arroz", 80)])

with sync_playwright() as p:
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email})
    pg = ctx.new_page()
    # Sin red, Chromium y Vite protestan por lo que no llega: solo cuentan los errores con conexión.
    vigilar_consola(pg, errores, activo=lambda: not sin_red["activo"])
    sin_fotos_externas(pg)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    pestana(pg, "Comida")
    filas = pg.locator(".lista-comidas > li")
    expect(filas).to_have_count(2)

    # Con conexión se ven las dos comidas, su detalle y las recientes: todo queda en el móvil
    for i in range(2):
        filas.nth(i).click()
        expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
        quieta(pg)
        pg.get_by_role("button", name="Volver").click()
        quieta(pg)
        expect(filas).to_have_count(2)
    mas(pg, "Reutilizar")
    pg.get_by_role("tab", name="Recientes").click()
    expect(pg.locator(".reutilizables > li")).to_have_count(3)
    pg.get_by_role("button", name="Volver").click()
    pg.wait_for_timeout(1500)  # la caché se escribe un segundo después

    # Con el servicio caído, el día sale de la caché
    otra = ctx.new_page()
    sin_fotos_externas(otra)
    otra.route("**/api/nutricion/**", lambda r: r.abort())
    otra.goto(BASE + "/comida")
    expect(otra.locator(".lista-comidas > li")).to_have_count(2)
    otra.close()

    # Sin red: editar, eliminar y crear
    sin_red["activo"] = True
    ctx.set_offline(True)
    filas.filter(has_text="Desayuno").click()
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
    quieta(pg)
    gramos(pg, 0, "90")
    pg.get_by_role("button", name="Guardar comida").click()
    expect(pg.get_by_text("Sin conexión: se guardará al volver.")).to_be_visible()
    expect(filas.filter(has_text="Desayuno")).to_contain_text("Pendiente de guardar")

    filas.filter(has_text="Merienda").click()
    expect(pg.get_by_role("heading", name="Editar comida")).to_be_visible()
    quieta(pg)
    pg.get_by_role("button", name="Eliminar comida").click()
    pg.get_by_role("dialog", name="¿Eliminar esta comida?").get_by_role("button", name="Eliminar").click()
    expect(pg.get_by_text("Sin conexión: se eliminará al volver.")).to_be_visible()
    expect(filas.filter(has_text="Merienda")).to_have_count(0)

    mas(pg, "Reutilizar")
    pg.get_by_role("tab", name="Recientes").click()
    pg.locator(".reutilizables > li", has_text="Arroz").locator(".reutilizable").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    pg.get_by_role("button", name="Guardar comida").click()
    expect(filas).to_have_count(2)
    expect(pg.locator(".lista-comidas > li.pendiente")).to_have_count(2)
    foto(pg, "90-pendientes")

    # Vuelve la conexión: se envía todo
    ctx.set_offline(False)
    pg.wait_for_timeout(300)
    sin_red["activo"] = False
    expect(pg.locator(".lista-comidas > li.pendiente")).to_have_count(0, timeout=40_000)
    expect(filas).to_have_count(2)
    servidor = comidas_de_hoy(c)
    assert sorted(m["meal_type"] for m in servidor) == ["breakfast", "lunch"], servidor
    assert round(float(next(m for m in servidor if m["meal_type"] == "breakfast")["calories"])) > 0
    foto(pg, "91-enviadas")

    # Respuesta perdida: el servicio guarda, el móvil no se entera y reenvía con el mismo id
    perdida = {"hecha": False}

    def perder(route):
        if route.request.method == "POST" and not perdida["hecha"]:
            perdida["hecha"] = True
            route.fetch()
            route.abort()
        else:
            route.continue_()

    pg.route("**/api/nutricion/meals", perder)
    sin_red["activo"] = True
    mas(pg, "Reutilizar")
    pg.get_by_role("tab", name="Recientes").click()
    pg.locator(".reutilizables > li", has_text="Arroz").first.locator(".reutilizable").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    pg.get_by_role("button", name="Guardar comida").click()
    expect(filas).to_have_count(3)
    expect(pg.locator(".lista-comidas > li.pendiente")).to_have_count(0, timeout=40_000)
    sin_red["activo"] = False
    assert perdida["hecha"]
    assert len(comidas_de_hoy(c)) == 3, comidas_de_hoy(c)

    # Red que no responde (un bloqueo de IP que tira los paquetes, sin error ni sin conexión): al pasar el tiempo
    # máximo de la petición, la comida va a la cola en vez de quedarse pensando, y se envía al volver la red.
    colgadas = []
    pg.unroute("**/api/nutricion/meals")
    pg.route("**/api/nutricion/meals", lambda route: colgadas.append(route) if route.request.method == "POST" else route.continue_())
    sin_red["activo"] = True
    mas(pg, "Reutilizar")
    pg.get_by_role("tab", name="Recientes").click()
    pg.locator(".reutilizables > li", has_text="Arroz").first.locator(".reutilizable").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_be_visible()
    quieta(pg)
    t0 = time.time()
    pg.get_by_role("button", name="Guardar comida").click()
    expect(pg.get_by_role("heading", name="Ajustar comida")).to_have_count(0, timeout=25_000)
    print(f"a la cola tras {time.time() - t0:.0f} s sin respuesta")
    expect(filas).to_have_count(4)
    expect(pg.locator(".lista-comidas > li.pendiente")).to_have_count(1)
    foto(pg, "92-red-colgada")
    pg.unroute("**/api/nutricion/meals")
    expect(pg.locator(".lista-comidas > li.pendiente")).to_have_count(0, timeout=60_000)
    sin_red["activo"] = False
    assert len(comidas_de_hoy(c)) == 4, comidas_de_hoy(c)

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
