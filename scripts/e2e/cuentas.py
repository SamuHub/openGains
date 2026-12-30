"""Cuentas propias: la primera persona entra con el enlace de invitar.mjs, invita a otra, cierra sesión y vuelve; la sesión que
el servidor da por cerrada pide entrar otra vez; y al entrar con otra cuenta en el mismo móvil no se mezclan los datos.

Uso: scripts/e2e/todo.py <capturas> cuentas
"""
import re
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import barra, entrar, ir_perfil, pestana

expect.set_options(timeout=20_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []
CLAVE = "contraseña-1"


def invitar(*email):
    r = subprocess.run(["node", str(Path(__file__).parents[2] / "apps/api/dist/invitar.mjs"), *email], check=True, capture_output=True, text=True)
    return r.stdout.strip()


def foto(pg, nombre):
    pg.wait_for_timeout(700)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def rellenar(pg, email, clave, boton):
    if email:
        pg.get_by_label("Email").fill(email)
    pg.get_by_label("Contraseña").fill(clave)
    pg.get_by_role("button", name=boton, exact=True).click()


with sync_playwright() as p:
    nav = p.chromium.launch()

    def movil():
        ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                              color_scheme="light" if TEMA == "claro" else "dark", locale="es-ES", timezone_id="Europe/Madrid")
        ctx.add_init_script(f"if (location.protocol !== 'about:') localStorage.setItem('opengains-tema', '{TEMA}'); delete Navigator.prototype.share;")
        pg = ctx.new_page()
        # Los 401, 403 y 404 de este recorrido son a propósito.
        pg.on("console", lambda m: errores.append(f"consola: {m.text}") if m.type == "error" and not re.search(r"status of 40[134]|WebSocket", m.text) else None)
        pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
        return pg

    # Un móvil sin cuenta va a la pantalla de entrar; con la clave mal, lo dice.
    ana = movil()
    ana.goto(BASE + "/")
    expect(ana.get_by_role("heading", name="Entrar")).to_be_visible()
    rellenar(ana, "nadie@ejemplo.es", "no-es-esta", "Entrar")
    expect(ana.get_by_role("alert")).to_have_text("El email o la contraseña no coinciden.")
    foto(ana, "1-entrar")

    # Con la invitación, crea su cuenta y empieza.
    enlace = invitar()
    ana.goto("about:blank")
    ana.goto(enlace)
    expect(ana.get_by_role("heading", name="Crea tu cuenta")).to_be_visible()
    foto(ana, "2-invitacion")
    rellenar(ana, "ana@ejemplo.es", CLAVE, "Crear cuenta")
    entrar(ana, "Ana")
    pestana(ana, "Comida")
    expect(ana.get_by_role("heading", name="Crea tu plan")).to_be_visible()  # la comida reconoce la misma sesión

    # El enlace no vale dos veces.
    luis = movil()
    luis.goto(enlace)
    expect(luis.get_by_role("heading", name="Enlace no válido")).to_be_visible()
    foto(luis, "3-enlace-gastado")

    # Ana invita a Luis desde su perfil.
    ir_perfil(ana)
    ana.get_by_role("button", name="Invitar a alguien").click()
    nuevo = ana.locator(".enlace-invitacion")
    expect(nuevo).to_contain_text("/entrar#")
    foto(ana, "4-invitar")
    luis.goto("about:blank")
    luis.goto(nuevo.inner_text())
    rellenar(luis, "luis@ejemplo.es", CLAVE, "Crear cuenta")
    entrar(luis, "Luis")
    ana.keyboard.press("Escape")

    # Una contraseña nueva cierra las sesiones que hubiera: la app avisa y se vuelve a la misma pantalla.
    otro = movil()
    otro.goto(invitar("luis@ejemplo.es"))
    expect(otro.get_by_role("heading", name="Contraseña nueva")).to_be_visible()
    expect(otro.get_by_label("Email")).to_have_value("luis@ejemplo.es")
    rellenar(otro, None, "contraseña-2", "Guardar y entrar")
    expect(barra(otro)).to_be_visible()
    luis.goto(BASE + "/gym")
    aviso = luis.locator(".banda-actualizar", has_text="Tu sesión ha caducado.")
    expect(aviso).to_be_visible()
    foto(luis, "5-caducada")
    aviso.get_by_role("button", name="Entrar").click()
    expect(luis.get_by_label("Email")).to_have_value("luis@ejemplo.es")
    rellenar(luis, None, "contraseña-2", "Entrar")
    expect(luis).to_have_url(BASE + "/gym")
    expect(aviso).to_have_count(0)

    # Otra cuenta en el móvil de Luis: avisa antes de borrar, y no queda nada de la anterior.
    luis.goto(BASE + "/entrar")
    rellenar(luis, "ana@ejemplo.es", CLAVE, "Entrar")
    expect(luis.get_by_role("alert")).to_contain_text("Este móvil tiene los datos de luis@ejemplo.es.")
    foto(luis, "6-otra-cuenta")
    luis.get_by_role("button", name="Borrarlos y entrar").click()
    expect(barra(luis)).to_be_visible()
    ir_perfil(luis)
    expect(luis.locator("main.perfil")).to_contain_text("Ana")
    expect(luis.locator("main.perfil")).not_to_contain_text("Luis")

    # Cerrar sesión lo borra del móvil, y al volver a entrar está todo.
    ir_perfil(ana)
    ana.get_by_role("button", name="Cerrar sesión").click()
    foto(ana, "7-cerrar")
    ana.locator(".hoja").get_by_role("button", name="Cerrar sesión").click()
    expect(ana.get_by_role("heading", name="Entrar")).to_be_visible()
    assert not [c for c in ana.context.cookies() if c["name"] == "sesion"], "queda la cookie"
    ana.goto(BASE + "/gym")
    expect(ana.get_by_role("heading", name="Entrar")).to_be_visible()
    rellenar(ana, "ana@ejemplo.es", CLAVE, "Entrar")
    expect(barra(ana)).to_be_visible()
    ir_perfil(ana)
    expect(ana.locator("main.perfil")).to_contain_text("Ana")

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
