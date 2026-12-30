"""Sesión de Cloudflare Access caducada: la API responde con una redirección a su login. Debe salir el aviso en toda la
app, Comida debe decir que la sesión ha caducado (no «sin conexión») y «Entrar» debe navegar a /api/entrar, que el
service worker deja pasar a la red para que Access pida el código.

Uso: scripts/e2e/todo.py <capturas> sesion
"""
import sys
import time
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, pestana, vigilar_consola

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []
entradas: list[str] = []


def foto(pg, nombre):
    pg.wait_for_timeout(900)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"))
    print("captura", nombre)


caducada = False


def api(route):
    if not caducada:
        return route.continue_()
    url = urlparse(route.request.url)
    if url.path == "/api/entrar":
        entradas.append(unquote(url.query))
        return route.fulfill(status=200, content_type="text/html", body="<p>login de Access</p>")
    # Lo que hace Access con la sesión caducada.
    route.fulfill(status=302, headers={"Location": "https://equipo.cloudflareaccess.com/cdn-cgi/access/login/opengains"})


with sync_playwright() as p:
    # Sin service worker: así el script ve todas las peticiones. Que /api/ pase a la red lo decide la denylist de sw.ts.
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers="block",
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": f"sesion-{TEMA}-{time.time_ns()}@ejemplo.es"})
    ctx.route("**/api/**", api)
    pg = ctx.new_page()
    # Los fallos de CORS de la redirección ya no deben salir: solo se ignoran los de recursos bloqueados.
    vigilar_consola(pg, errores)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    pg.wait_for_timeout(1500)  # une la cuenta
    caducada = True
    pg.reload()

    aviso = pg.locator(".banda-actualizar", has_text="Tu sesión ha caducado.")
    expect(aviso).to_be_visible()
    foto(pg, "sesion-inicio")

    pestana(pg, "Comida")
    alerta = pg.get_by_role("alert")
    expect(alerta).to_contain_text("La sesión ha caducado. Vuelve a entrar.")
    expect(alerta.get_by_role("button", name="Entrar")).to_be_visible()
    expect(aviso).to_be_visible()
    foto(pg, "sesion-comida")

    alerta.get_by_role("button", name="Entrar").click()
    expect(pg.get_by_text("login de Access")).to_be_visible()
    assert entradas == ["volver=/comida"], entradas

    pg.go_back()
    expect(aviso).to_be_visible()
    aviso.get_by_role("button", name="Entrar").click()
    expect(pg.get_by_text("login de Access")).to_be_visible()
    assert entradas[-1] == "volver=/comida", entradas

errores = [e for e in errores if "Failed to load resource" not in e and "/api/nutricion/events" not in e]  # la preview no tiene WebSocket
if errores:
    print("\n".join(errores))
    sys.exit(1)
print("ok")
