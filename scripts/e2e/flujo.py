"""El gimnasio de principio a fin a 390×844 (iPhone), con capturas.

Uso: scripts/e2e/todo.py <capturas> flujo
"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

RAIZ = Path(__file__).resolve().parents[2]

from navegar import volver, abrir_mas, barra, ir_gym, ir_perfil, mas, pestana, vigilar_consola

# La Pi va justa con Chromium + build: margen amplio para el arranque en frío.
expect.set_options(timeout=15_000)

BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []


def foto(pg, nombre, completa=False):
    pg.wait_for_timeout(450)
    pg.screenshot(path=str(OUT / f"{nombre}.png"), full_page=completa)
    ancho = pg.evaluate("document.documentElement.scrollWidth")
    if ancho > 390:
        errores.append(f"{nombre}: scroll horizontal ({ancho}px)")
    print("captura", nombre)


def teclear(pg, texto):
    for ch in texto:
        pg.locator(".teclas button", has_text=ch).first.click() if ch != "," else pg.get_by_role("button", name="Coma decimal").click()


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                          color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid",
                          extra_http_headers={"X-OpenGains-Email": f"flujo-{TEMA}-{time.time_ns()}@ejemplo.es"})
    pg = ctx.new_page()
    vigilar_consola(pg, errores, activo=lambda: not sin_red["activo"])
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    sin_red = {"activo": False}

    def fallo(r):
        # Cancelaciones por navegación, media no guardada y sincronización estando sin conexión: esperadas.
        if "ERR_ABORTED" in (r.failure or "") or (sin_red["activo"] and ("/catalogo/media/" in r.url or "/api/" in r.url)):
            return
        errores.append(f"petición fallida: {r.url} ({r.failure})")
    pg.on("requestfailed", fallo)

    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    # Primer acceso: se entra con el nombre.
    pg.get_by_label("¿Cómo te llamas?").fill("Ana")
    pg.get_by_role("button", name="Entrar").click()
    expect(pg.get_by_role("link", name="Perfil de Ana")).to_be_visible(timeout=15000)
    expect(pg.locator("main.inicio .portada h1")).to_have_text("Hola, Ana.")
    expect(pg.get_by_text("Aún sin series esta semana")).to_be_visible()
    expect(pg.get_by_role("button", name="Empezar entreno vacío")).to_have_count(0)  # Inicio no tiene acciones de entrenar
    expect(barra(pg).get_by_role("link")).to_have_text(["Inicio", "Gym", "Comida", "Actividad"])
    expect(barra(pg).locator("[aria-current=page]")).to_have_text("Inicio")
    foto(pg, "01-inicio-vacio")

    # ---- barra nueva: Gym, la hoja del «+», Comida y Cardio
    ir_gym(pg)
    expect(barra(pg).locator("[aria-current=page]")).to_have_text("Gym")
    expect(pg.locator(".gym .cab-seccion").get_by_role("button", name="Calendario")).to_be_visible()
    expect(pg.locator(".gym .cab-seccion").get_by_role("link", name="Perfil de Ana")).to_be_visible()
    expect(pg.get_by_role("tablist", name="Gym").get_by_role("tab")).to_have_text(["Resumen", "Rutinas", "Ejercicios", "Progreso"])
    foto(pg, "01b-gym-vacio")
    hoja = abrir_mas(pg)
    for accion in ("Entrenar", "Comer", "Código", "Actividad"):  # Pesarse, solo con la cuenta de nutrición
        expect(hoja.get_by_role("link", name=accion, exact=True)).to_be_visible()
    foto(pg, "01c-mas")
    hoja.get_by_role("button", name="Cerrar").click()
    expect(hoja).to_have_count(0)
    abrir_mas(pg)
    pg.keyboard.press("Escape")
    expect(pg.get_by_role("dialog", name="Añadir")).to_have_count(0)
    mas(pg, "Buscar")
    expect(pg.get_by_role("searchbox", name="Buscar alimento")).to_be_visible()
    volver(pg)
    pestana(pg, "Comida")
    expect(pg.get_by_role("heading", name="Comida", exact=True)).to_be_visible()  # su contenido depende del servicio de nutrición (plan.py)
    expect(barra(pg).locator("[aria-current=page]")).to_have_text("Comida")
    foto(pg, "01d-comida")
    pestana(pg, "Actividad")
    expect(pg.get_by_role("heading", name="Actividad", exact=True)).to_be_visible()
    pg.get_by_role("tablist", name="Actividad").get_by_role("tab", name="Correr").click()
    expect(pg.get_by_text("Aún no has salido a correr.")).to_be_visible()
    foto(pg, "01e-cardio")
    mas(pg, "Salir a correr")
    expect(pg.get_by_role("heading", name="Carrera en vivo")).to_be_visible()
    volver(pg)
    expect(pg.get_by_role("heading", name="Actividad", exact=True)).to_be_visible()
    ir_perfil(pg)
    expect(barra(pg).locator("[aria-current=page]")).to_have_text("Actividad")  # el perfil no cambia de pestaña
    volver(pg)
    expect(pg.get_by_role("heading", name="Actividad", exact=True)).to_be_visible()

    # ---- buscador
    ir_gym(pg, "Ejercicios")
    foto(pg, "02-ejercicios")
    titulo = pg.get_by_role("tablist", name="Gym")
    expect(titulo).to_be_in_viewport()
    assert pg.evaluate("""() => {
      const titulo = document.querySelector('.subpestanas').getBoundingClientRect();
      const buscador = document.querySelector('.buscador').getBoundingClientRect();
      return titulo.bottom <= buscador.top;
    }"""), "El buscador tapa el título de Ejercicios"
    # La lista se pinta por tandas: se espera a que estén todos antes de buscar.
    total = len(json.loads((RAIZ / "apps/web/public/catalogo/catalogo.json").read_text())["ejercicios"])
    pg.wait_for_function(f"document.querySelectorAll('.lista-seccion:last-of-type .fila-ej').length >= {total}", timeout=20000)
    pg.get_by_role("searchbox").fill("pres banca")  # con error de escritura
    foto(pg, "03-buscar-press-banca")
    pg.get_by_role("searchbox").fill("bench press")
    expect(pg.locator(".fila-ej-btn").first).to_contain_text("Press de banca")
    pg.get_by_role("button", name="Press de banca con barra Pecho. Barra", exact=True).click()
    expect(pg.get_by_role("heading", name="Press de banca con barra")).to_be_visible()
    pg.go_back()
    expect(pg.get_by_role("searchbox")).to_have_value("bench press")  # la búsqueda sobrevive a abrir la ficha
    pg.get_by_role("searchbox").fill("")
    expect(pg.get_by_role("button", name="Movilidad")).to_have_count(0)
    pg.get_by_role("button", name="Músculo").click()
    pg.locator(".hoja").get_by_role("button", name="Isquiotibiales", exact=True).click()
    foto(pg, "04-filtro-isquios")

    # ---- ficha
    pg.goto(BASE + "/ejercicios/f-0025")
    expect(pg.get_by_role("heading", name="Press de banca con barra")).to_be_visible()
    foto(pg, "05-ficha")
    foto(pg, "05b-ficha-completa", completa=True)

    # ---- primer entreno
    pg.goto(BASE + "/")
    mas(pg, "Entrenar")
    pg.get_by_role("button", name="Empezar entreno vacío").click()
    expect(pg.get_by_text("Añade el primer ejercicio")).to_be_visible()
    foto(pg, "07-entreno-vacio")
    pg.get_by_role("button", name="Añadir ejercicio").click()
    pg.locator(".hoja").get_by_role("searchbox").fill("press de banca con barra")
    pg.locator(".hoja .fila-ej-btn", has_text="Press de banca con barra").first.click()
    pg.locator(".hoja").get_by_role("searchbox").fill("press inclinado mancuernas")
    pg.locator(".hoja .fila-ej-btn", has_text="Press de banca inclinado con mancuernas").first.click()
    foto(pg, "08-elegir-ejercicios")
    pg.get_by_role("button", name="Añadir 2 ejercicios").click()
    expect(pg.locator(".ej")).to_have_count(2)

    # 3 series de banca a 60 × 8 con el teclado
    banca = pg.locator(".ej").first
    for i in range(3):
        fila = banca.locator(".fila-serie:not(.cab)").nth(i)
        if i == 0:
            fila.locator(".celda").nth(0).click()
            foto(pg, "09-teclado")
            teclear(pg, "60")
            pg.get_by_role("button", name="Siguiente: repeticiones").click()
            teclear(pg, "8")
            pg.get_by_role("button", name="Ocultar").click()
        fila.get_by_role("button", name="Marcar serie como hecha").click()  # series 2 y 3: un toque (valor de la serie anterior)
    expect(pg.get_by_role("timer", name="Descanso")).to_be_visible()
    foto(pg, "10-entreno-series-descanso")
    pg.get_by_role("button", name="Saltar").click()

    inclinado = pg.locator(".ej").nth(1)
    inclinado.locator(".fila-serie:not(.cab)").first.locator(".celda").first.click()
    pg.get_by_role("button", name="Sumar 2,5").click()  # sin previo: 0 + 2,5
    teclear(pg, "")
    pg.get_by_role("button", name="Ocultar").click()
    foto(pg, "11-entreno-inclinado")

    # Quitar ejercicio y deshacer
    inclinado.get_by_role("button", name="Opciones de Press de banca inclinado con mancuernas").click()
    pg.get_by_role("button", name="Quitar ejercicio").click()
    expect(pg.locator(".ej")).to_have_count(1)
    pg.get_by_role("button", name="Deshacer").click()
    expect(pg.locator(".ej")).to_have_count(2)

    # Terminar con series sin marcar
    pg.get_by_role("button", name="Terminar").click()
    foto(pg, "12-terminar-confirmar")
    pg.get_by_role("button", name="Terminar y descartarlas").click()
    expect(pg.get_by_text("Entreno terminado")).to_be_visible()
    foto(pg, "13-resumen")
    pg.get_by_role("radio", name="4 de 5").click()
    pg.get_by_role("button", name="Hecho").click()

    # ---- segundo entreno: repetir, valores previos y récord
    mas(pg, "Entrenar")
    expect(pg.get_by_role("button", name="Repetir el último")).to_be_visible()
    foto(pg, "14-inicio-con-historial")
    pg.get_by_role("button", name="Repetir el último").click()
    banca = pg.locator(".ej").first
    expect(banca.locator(".ant > [aria-hidden]")).to_have_text(["60 × 89"])  # el 8, tachado, y el 9 del récord
    alto = banca.locator(".fila-serie:not(.cab)").first.evaluate("f => f.parentElement.offsetHeight")
    assert alto <= 57, f"la fila con la meta del récord crece: {alto}"
    foto(pg, "15-repetir-valores-previos")
    fila = banca.locator(".fila-serie:not(.cab)").first
    fila.locator(".celda").first.click()
    pg.get_by_role("button", name="Sumar 2,5").click()
    pg.get_by_role("button", name="Ocultar").click()
    expect(banca.locator(".ant s")).to_have_count(0)  # con otros kilos, la meta no correspondería a lo que se ve
    fila.get_by_role("button", name="Marcar serie como hecha").click()
    expect(pg.locator(".sello")).to_be_visible()
    foto(pg, "16-record")
    # recarga: la sesión y el descanso se retoman
    pg.reload()
    expect(banca.locator(".fila-serie.hecha")).to_have_count(1)
    foto(pg, "17-tras-recargar")
    # deslizar para borrar la segunda serie
    fila2 = banca.locator(".fila-serie:not(.cab)").nth(1)
    caja = fila2.bounding_box()
    pg.mouse.move(caja["x"] + caja["width"] - 60, caja["y"] + caja["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(caja["x"] + caja["width"] - 220, caja["y"] + caja["height"] / 2, steps=8)
    pg.mouse.up()
    expect(pg.get_by_text("Serie eliminada.")).to_be_visible()
    foto(pg, "18-serie-eliminada-deshacer")
    pg.get_by_role("button", name="Deshacer").click()
    pg.get_by_role("button", name="Terminar").click()
    pg.get_by_role("button", name="Terminar y descartarlas").click()
    expect(pg.get_by_text("Entreno terminado")).to_be_visible()
    foto(pg, "19-resumen-record")
    pg.get_by_role("button", name="Hecho").click()
    expect(pg.get_by_role("region", name="Entreno de hoy").get_by_role("link")).to_have_count(1)  # Inicio: solo el mapa de la semana
    foto(pg, "19b-inicio")
    ir_gym(pg)
    expect(pg.locator(".gym .fila-sesion")).to_have_count(2)
    expect(pg.get_by_role("heading", name="Esta semana")).to_be_visible()  # el panel vive en Gym
    foto(pg, "19c-gym")

    # ---- historial, detalle, perfil
    ir_gym(pg, "Rutinas")
    foto(pg, "20-historial")
    pg.locator(".fila-sesion").first.click()
    foto(pg, "21-detalle", completa=True)
    volver(pg)
    expect(pg.get_by_role("tab", name="Rutinas", exact=True)).to_have_attribute("aria-selected", "true")
    expect(pg.get_by_role("heading", name="Gym", exact=True)).to_be_visible()
    ir_perfil(pg)
    foto(pg, "22-perfil", completa=True)
    pg.get_by_role("link", name="Acerca de y créditos").click()
    foto(pg, "23-acerca")

    # ---- sin conexión: la app y el catálogo se sirven desde el service worker
    pg.goto(BASE + "/")
    pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller !== null", timeout=15000)
    sin_red["activo"] = True  # antes de cortar: una sincronización en vuelo fallaría entre las dos líneas
    ctx.set_offline(True)
    pg.goto(BASE + "/ejercicios/f-0025")
    expect(pg.get_by_role("heading", name="Press de banca con barra")).to_be_visible()
    foto(pg, "24-sin-conexion-ficha")
    ctx.set_offline(False)
    nav.close()

print("\nERRORES:" if errores else "\nSin errores de consola ni scroll horizontal.")
for e in errores:
    print(" -", e)
sys.exit(1 if errores else 0)
