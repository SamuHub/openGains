"""Ejercicios en 3D a 390×844: la ficha, los errores comunes, los gestos, las listas, el cuerpo y sin conexión.

Uso: scripts/e2e/todo.py <capturas> tresd
     python scripts/e2e/tresd.py http://localhost:4173 <capturas> todos[=parte/partes]
Necesita la versión compilada (service worker) y los datos de «npm run datos». «todos» solo abre cada ejercicio
en 3D una vez, comprueba que cabe su error más largo y le hace una captura, para repasarlos a ojo. Son casi 600: con
«todos=1/3», «todos=2/3» y «todos=3/3» se reparten entre tres procesos.
"""
import base64
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from navegar import entrar, vigilar_consola

expect.set_options(timeout=20_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = "claro" if "claro" in sys.argv[3:] else "oscuro"
TODOS = next((a for a in sys.argv[3:] if a.startswith("todos")), None)
# Sin tarjeta gráfica, dibujar sin parar ahoga a Chromium. En oscuro y con «todos» va con movimiento reducido (el visor
# arranca parado); en claro, con movimiento.
QUIETO = bool(TODOS) or TEMA == "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
INDICE = json.loads((Path(__file__).resolve().parents[2] / "apps/web/public/catalogo/tresd.json").read_text(encoding="utf-8"))
errores: list[str] = []
INICIO = time.monotonic()
# Este recorrido no necesita el servicio de nutrición: si no está arrancado, su WebSocket falla y no cuenta.
SIN_NUTRICION = "/api/nutricion/events' failed"


def foto(pg, nombre):
    pg.wait_for_timeout(700)
    pg.screenshot(path=str(OUT / f"tresd-{TEMA}-{nombre}.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    if pg.evaluate("[...document.querySelectorAll('.hoja')].some((h) => h.scrollWidth > h.clientWidth)"):
        errores.append(f"{nombre}: la hoja se sale por la derecha")
    print(f"{time.monotonic() - INICIO:5.1f} s  captura {nombre}", flush=True)


def abrir(pg, eid):
    pg.goto(f"{BASE}/ejercicios/{eid}")
    escena = pg.locator(".tresd-escena")
    expect(escena).to_have_attribute("data-estado", "listo")
    return escena


def cuerpos(pg):
    """Cuerpos cuyos movimientos ha pedido la página actual."""
    return set(pg.evaluate("""performance.getEntriesByType('resource').map((r) => r.name.match(/clips\\/.+-(male|female)\\.bin/)?.[1]).filter(Boolean)"""))


def con_plan(ruta):
    perfil = {"equation": "female", "age": 30, "height_cm": "165", "weight_kg": "60", "activity": "sedentary", "trainings_per_week": 3}
    ruta.fulfill(json={"profile": perfil, "completed": True})


def rojos(pg, escena):
    """Píxeles rojos de la escena: los músculos que trabajan (el lienzo de WebGL solo se puede leer en una captura)."""
    return pg.evaluate("""async (png) => {
      const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode();
      const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d');
      c.drawImage(i, 0, 0);
      const d = c.getImageData(0, 0, i.width, i.height).data;
      let n = 0;
      for (let k = 0; k < d.length; k += 4) if (d[k] > 130 && d[k] - d[k + 1] > 60 && d[k] - d[k + 2] > 60) n++;
      return n;
    }""", base64.b64encode(escena.screenshot()).decode())


with sync_playwright() as p:
    nav = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True, locale="es-ES",
                          reduced_motion="reduce" if QUIETO else "no-preference", color_scheme="light" if TEMA == "claro" else "dark",
                          extra_http_headers={"X-OpenGains-Email": f"tresd-{TEMA}-{time.time_ns()}@ejemplo.es"})
    pg = ctx.new_page()
    pg.add_init_script("""window.__gl = []; const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (tipo, ...a) {
        const g = original.call(this, tipo, ...a);
        if (g && tipo.startsWith('webgl') && !window.__gl.includes(g)) window.__gl.push(g);
        return g;
      };""")
    con_red = {"si": True}
    vigilar_consola(pg, errores, activo=lambda: con_red["si"])
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    entrar(pg)
    pg.evaluate("navigator.serviceWorker.ready.then(() => true)")
    if TODOS:
        unicos = list({e["clip"]: eid for eid, e in reversed(INDICE["ejercicios"].items())}.values())
        parte, partes = map(int, TODOS.partition("=")[2].split("/")) if "=" in TODOS else (1, 1)
        unicos = unicos[parte - 1::partes]
        for eid in unicos:
            try:
                escena = abrir(pg, eid)
                foto(pg, eid)
                textos = [e["texto"] for e in INDICE["ejercicios"][eid]["errores"]]
                n = max(range(len(textos)), key=lambda i: len(textos[i]))
                pg.get_by_role("radio", name=f"Error {n + 1}: {textos[n]}", exact=True).click()
                titulo = escena.locator(".tresd-titulo")
                expect(titulo).to_have_text(textos[n])
                t, e = titulo.bounding_box(), escena.bounding_box()
                if t["x"] < e["x"] or t["x"] + t["width"] > e["x"] + e["width"] or t["height"] > 60:
                    errores.append(f"{eid}: no cabe «{textos[n]}»")
            except Exception as fallo:  # que un ejercicio malo no tape a los demás
                errores.append(f"{eid}: {str(fallo)[:200]}")
        nav.close()
        errores = [e for e in errores if SIN_NUTRICION not in e]
        print("ERRORES:" if errores else f"Sin errores: {len(unicos)} ejercicios.", *errores, sep="\n - " if errores else "")
        sys.exit(1 if errores else 0)

    # Con 3D, el modelo es lo primero: título, escena y mandos caben en la pantalla, y no hay GIF.
    escena = abrir(pg, "f-0025")
    foto(pg, "2-ficha")
    expect(pg.locator(".media-panel")).to_have_count(0)
    expect(escena.locator(".tresd-fija")).to_have_count(0)
    titulo, caja, mandos = (pg.locator(x).bounding_box() for x in ("h1", ".tresd-escena", ".tresd-mandos"))
    if not titulo["y"] + titulo["height"] <= caja["y"] < mandos["y"] or mandos["y"] + mandos["height"] > 760:
        errores.append(f"la escena y sus mandos no caben debajo del título: {titulo} {caja} {mandos}")
    pg.get_by_role("radio", name="Error 1: Los codos se abren demasiado").click()
    expect(escena.locator(".tresd-titulo")).to_have_text("Los codos se abren demasiado")
    expect(escena).to_have_attribute("aria-label", "Press de banca con barra en 3D: Los codos se abren demasiado")
    foto(pg, "3-error")
    pg.get_by_role("radio", name="Bien hecho").click()
    expect(escena).to_have_attribute("aria-label", "Press de banca con barra en 3D")
    expect(escena.locator(".tresd-titulo")).to_have_count(0)
    foto(pg, "4-bien")
    if (n := rojos(pg, escena)) < 500:
        errores.append(f"al volver a «Bien hecho», los músculos no salen en rojo ({n} píxeles)")
    if not QUIETO:
        pg.get_by_role("button", name="Pausar").click()
    expect(pg.get_by_role("button", name="Reproducir")).to_be_visible()  # con movimiento reducido ya empieza parado
    pg.get_by_role("button", name="Lento").click()

    # Con el dedo: de lado gira el modelo y hacia arriba baja la página.
    cdp = ctx.new_cdp_session(pg)

    def arrastrar(dx, dy):
        x, y = caja["x"] + caja["width"] / 2, caja["y"] + caja["height"] / 2
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        for k in range(1, 11):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x + dx * k / 10, "y": y + dy * k / 10}]})
            pg.wait_for_timeout(16)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        pg.wait_for_timeout(500)

    antes = escena.screenshot()
    arrastrar(120, 0)
    if escena.screenshot() == antes or pg.evaluate("scrollY") > 2:
        errores.append("arrastrar de lado no gira el modelo")
    arrastrar(0, -150)
    if pg.evaluate("scrollY") < 60:
        errores.append("arrastrar hacia arriba sobre el modelo no mueve la página")
    pg.evaluate("scrollTo(0, 0)")

    # Al pasar a otra ficha se sueltan el lienzo y su contexto WebGL (el iPhone admite pocos).
    pg.locator(".ficha .fila-ej-btn").first.click()
    expect(pg.get_by_role("heading", name="Press de banca con barra", exact=True)).to_have_count(0)  # acaba la transición
    pg.get_by_role("button", name="Volver").click()
    pg.wait_for_timeout(1200)
    vivos = pg.evaluate("window.__gl.filter((g) => !g.isContextLost()).length")
    if vivos != pg.locator("canvas").count() or vivos > 1:
        errores.append(f"contextos WebGL vivos tras salir de la ficha: {vivos}")

    # Uno que solo está en 3D, y las listas: con las miniaturas del 3D.
    abrir(pg, "t-bulgarian-split-squat")
    expect(pg.get_by_role("heading", name="Sentadilla búlgara sin peso")).to_be_visible()
    foto(pg, "5-solo-3d")
    pg.goto(f"{BASE}/gym?ver=ejercicios")
    expect(pg.locator(".mini-tresd img").first).to_be_visible()
    foto(pg, "6-lista")

    # El cuerpo no se elige en el visor: sale del plan de comida y, si se toca en Perfil, manda Perfil.
    abrir(pg, "f-0025")
    expect(pg.get_by_role("radio", name="Mujer")).to_have_count(0)
    if cuerpos(pg) != {"male"}:
        errores.append(f"sin plan ni ajuste debería salir el de hombre: {cuerpos(pg)}")
    pg.route("**/api/nutricion/**/onboarding", con_plan)
    pg.route("**/api/nutricion/onboarding", con_plan)
    with pg.expect_response(lambda r: r.url.endswith("barbell-bench-press-female.bin")):
        abrir(pg, "f-0025")
    pg.goto(BASE + "/perfil")
    cuerpo = pg.get_by_role("radiogroup", name="Cuerpo de los ejercicios en 3D")
    expect(cuerpo.get_by_role("radio", name="Mujer")).to_be_checked()
    cuerpo.scroll_into_view_if_needed()
    foto(pg, "7-perfil")
    cuerpo.get_by_role("radio", name="Hombre").click()
    expect(cuerpo.get_by_role("radio", name="Hombre")).to_be_checked()
    abrir(pg, "f-0025")
    if "male" not in cuerpos(pg):
        errores.append(f"no manda lo elegido en Perfil: {cuerpos(pg)}")

    # Lo ya visto funciona sin conexión; lo no visto lo dice y deja reintentar.
    con_red["si"] = False
    ctx.set_offline(True)
    abrir(pg, "f-0025")
    pg.goto(BASE + "/ejercicios/f-0652")
    expect(pg.get_by_text("La primera vez hace falta conexión")).to_be_visible()
    expect(pg.locator(".tresd-mandos")).to_have_count(0)
    # Se ve su miniatura si está guardada; si no, nada: nunca el icono de imagen rota.
    if pg.locator(".tresd-fija").evaluate("i => !i.naturalWidth && getComputedStyle(i).visibility !== 'hidden'"):
        errores.append("sin conexión sale una imagen rota")
    foto(pg, "8-sin-conexion")
    ctx.set_offline(False)
    pg.get_by_role("button", name="Reintentar").click()
    expect(pg.locator(".tresd-escena")).to_have_attribute("data-estado", "listo")
    con_red["si"] = True

    nav.close()

errores = [e for e in errores if SIN_NUTRICION not in e]
print("ERRORES:" if errores else "Sin errores.")
for e in errores:
    print(" -", e)
sys.exit(1 if errores else 0)
