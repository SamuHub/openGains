"""Recorrido del Modo Pareja a 390×844 en un solo móvil.

Ana entrena antes en solitario. Después Ana y Luis hacen press de banca con pesos distintos desde el móvil de Ana,
Luis se salta la última serie, se recarga la app a mitad y se termina sin conexión. Cada historial conserva solo
lo suyo, a Luis no se le anuncian récords y el entreno previo de Ana sigue igual.

Uso: scripts/e2e/todo.py <capturas> pareja
"""
import time
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from navegar import volver, ir_gym, ir_perfil, mas, vigilar_consola

expect.set_options(timeout=15_000)

BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []


def foto(pg, nombre, completa=False):
    pg.wait_for_timeout(450)
    pg.screenshot(path=str(OUT / f"{nombre}.png"), full_page=completa)
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def teclear(pg, texto):
    for ch in texto:
        pg.locator(".teclas button", has_text=ch).first.click()


def apuntar(pg, fila, kg, reps):
    fila.locator(".celda").nth(0).click()
    teclear(pg, kg)
    pg.get_by_role("button", name="Siguiente: repeticiones").click()
    teclear(pg, reps)
    pg.get_by_role("button", name="Ocultar").click()


def anadir_banca(pg):
    pg.get_by_role("button", name="Añadir ejercicio").click()
    pg.locator(".hoja").get_by_role("searchbox").fill("press de banca con barra")
    pg.locator(".hoja .fila-ej-btn", has_text="Press de banca con barra").first.click()
    pg.get_by_role("button", name="Añadir 1 ejercicio").click()


def series_del_detalle(pg):
    return pg.locator(".det-ej .hist-series li")


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                          color_scheme="light" if TEMA == "claro" else "dark", locale="es-ES", timezone_id="Europe/Madrid",
                          extra_http_headers={"X-OpenGains-Email": f"pareja-{time.time_ns()}@ejemplo.es"})
    pg = ctx.new_page()
    sin_red = {"activo": False}
    vigilar_consola(pg, errores, activo=lambda: not sin_red["activo"])
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))

    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()

    # ---- primer acceso por nombre
    expect(pg.get_by_label("¿Cómo te llamas?")).to_be_visible()
    foto(pg, "60-nombre")
    pg.get_by_label("¿Cómo te llamas?").fill("Ana")
    pg.get_by_role("button", name="Entrar").click()
    expect(pg.get_by_role("link", name="Perfil de Ana")).to_be_visible()

    # ---- entreno previo de Ana en solitario: 3 × 60 kg × 8
    mas(pg, "Entrenar")
    pg.get_by_role("button", name="Empezar entreno vacío").click()
    anadir_banca(pg)
    banca = pg.locator(".ej").first
    apuntar(pg, banca.locator(".fila-serie:not(.cab)").first, "60", "8")
    for i in range(3):
        banca.locator(".fila-serie:not(.cab)").nth(i).get_by_role("button", name="Marcar serie como hecha").click()
    pg.get_by_role("button", name="Saltar").click()
    pg.get_by_role("button", name="Terminar").click()
    expect(pg.get_by_text("Entreno terminado")).to_be_visible()
    pg.get_by_role("button", name="Hecho").click()

    # ---- entreno en pareja con Luis, creado en el momento
    mas(pg, "Entrenar")
    pg.get_by_role("button", name="Entrenar en pareja").click()
    foto(pg, "61-elegir-pareja")
    pg.get_by_label("Nombre").fill("Luis")
    pg.get_by_role("button", name="Elegir").click()
    expect(pg.get_by_role("status").filter(has_text="Con Luis")).to_be_visible()
    foto(pg, "61b-con-pareja")
    pg.get_by_role("button", name="Empezar entreno vacío").click()
    anadir_banca(pg)
    tarjeta = pg.locator(".tarjeta-pareja").first
    expect(tarjeta.get_by_role("radio", name="Ana")).to_have_attribute("aria-checked", "true")
    expect(tarjeta.locator(".ant > [aria-hidden]")).to_have_text(["60 × 89"])  # el 8, tachado, y el 9 del récord

    # Ana: serie 1 con un toque (lo de la última vez)
    tarjeta.locator(".fila-serie:not(.cab)").first.get_by_role("button", name="Marcar serie como hecha").click()
    expect(pg.get_by_role("timer", name="Descanso de Ana")).to_be_visible()
    foto(pg, "62-pareja-cara-ana")

    # Girar a Luis tocando su nombre: sin historial, sin valores anteriores
    tarjeta.get_by_role("radio", name="Luis").click()
    expect(tarjeta.get_by_role("radio", name="Luis")).to_have_attribute("aria-checked", "true")
    expect(tarjeta.locator(".fila-serie.hecha")).to_have_count(0)
    expect(tarjeta.locator(".ant").first).to_have_text("–")
    apuntar(pg, tarjeta.locator(".fila-serie:not(.cab)").first, "40", "10")
    tarjeta.locator(".fila-serie:not(.cab)").first.get_by_role("button", name="Marcar serie como hecha").click()
    expect(pg.get_by_role("timer", name="Descanso de Ana")).to_be_visible()
    expect(pg.get_by_role("timer", name="Descanso de Luis")).to_be_visible()
    foto(pg, "63-pareja-cara-luis-dos-descansos")

    # Serie 2 de Luis más pesada: sería «récord» dentro de su primera vez, pero no se anuncia
    fila2 = tarjeta.locator(".fila-serie:not(.cab)").nth(1)
    apuntar(pg, fila2, "45", "10")
    fila2.get_by_role("button", name="Marcar serie como hecha").click()
    pg.wait_for_timeout(300)
    expect(pg.locator(".sello")).to_have_count(0)
    expect(tarjeta.locator(".fila-serie.hecha")).to_have_count(2)
    # Ajustar solo el descanso de Luis
    pg.get_by_role("button", name="Saltar el descanso de Luis").click()
    expect(pg.get_by_role("timer", name="Descanso de Luis")).to_have_count(0)
    expect(pg.get_by_role("timer", name="Descanso de Ana")).to_be_visible()

    # Volver a Ana deslizando la cabecera
    caja = tarjeta.locator(".ej-cab").bounding_box()
    y = caja["y"] + caja["height"] / 2
    pg.mouse.move(caja["x"] + 60, y)
    pg.mouse.down()
    pg.mouse.move(caja["x"] + 220, y, steps=8)
    pg.mouse.up()
    expect(tarjeta.get_by_role("radio", name="Ana")).to_have_attribute("aria-checked", "true")
    expect(tarjeta.locator(".fila-serie.hecha")).to_have_count(1)

    # ---- recargar a mitad: se retoma lo de los dos
    pg.reload()
    tarjeta = pg.locator(".tarjeta-pareja").first
    expect(tarjeta.locator(".fila-serie.hecha")).to_have_count(1)
    tarjeta.get_by_role("radio", name="Luis").click()
    expect(tarjeta.locator(".fila-serie.hecha")).to_have_count(2)
    tarjeta.get_by_role("radio", name="Ana").click()
    foto(pg, "64-tras-recargar")

    # Ana termina sus series; Luis se salta la tercera
    for i in (1, 2):
        tarjeta.locator(".fila-serie:not(.cab)").nth(i).get_by_role("button", name="Marcar serie como hecha").click()
    expect(tarjeta.locator(".fila-serie.hecha")).to_have_count(3)

    # ---- terminar sin conexión
    sin_red["activo"] = True  # antes de cortar: una sincronización en vuelo fallaría entre las dos líneas
    ctx.set_offline(True)
    pg.get_by_role("button", name="Terminar").click()
    expect(pg.get_by_text("Hay 1 serie sin marcar")).to_be_visible()
    pg.get_by_role("button", name="Terminar y descartarlas").click()
    expect(pg.get_by_text("Entreno terminado")).to_be_visible()
    expect(pg.get_by_role("tab", name="Ana")).to_have_attribute("aria-selected", "true")
    expect(pg.locator(".resumen-cifras")).to_contain_text("3")
    foto(pg, "65-resumen-ana", completa=True)
    pg.get_by_role("tab", name="Luis").click()
    expect(pg.get_by_role("tab", name="Luis")).to_have_attribute("aria-selected", "true")
    expect(pg.locator(".lista-records")).to_have_count(0)
    expect(pg.locator(".resumen-cifras div").nth(2)).to_contain_text("2")
    foto(pg, "66-resumen-luis", completa=True)
    pg.get_by_role("button", name="Hecho").click()
    ctx.set_offline(False)
    sin_red["activo"] = False

    # ---- historial de Ana: dos entrenos, cada uno con lo suyo
    ir_gym(pg, "Rutinas")
    expect(pg.locator(".fila-sesion")).to_have_count(2)
    pg.locator(".fila-sesion").first.click()
    expect(pg.get_by_text("con Luis")).to_be_visible()
    expect(series_del_detalle(pg)).to_have_count(3)
    for i in range(3):
        expect(series_del_detalle(pg).nth(i)).to_contain_text("60 × 8")
    foto(pg, "67-detalle-ana", completa=True)
    volver(pg)
    pg.locator(".fila-sesion").nth(1).click()
    expect(series_del_detalle(pg)).to_have_count(3)  # el entreno previo de Ana sigue igual
    expect(pg.get_by_text("con Luis")).to_have_count(0)

    # ---- corregir el entreno en pareja ya terminado: Ana elimina lo suyo; que a Luis no le falte nada se comprueba al final
    volver(pg)
    pg.locator(".fila-sesion").first.click()
    pg.get_by_role("button", name="Editar").click()
    pg.get_by_role("button", name="Opciones de Press de banca con barra").click()
    pg.get_by_role("button", name="Quitar ejercicio").click()
    expect(pg.locator(".ej")).to_have_count(0)
    pg.get_by_role("button", name="Listo").click()
    expect(pg.get_by_text("no queda nada que guardar")).to_be_visible()
    foto(pg, "67a-listo-sin-series")
    pg.get_by_role("button", name="Eliminar entreno").click()
    expect(pg.get_by_text("Entreno eliminado.")).to_be_visible()
    expect(pg.locator(".fila-sesion")).to_have_count(1)

    # ---- «Listo» descarta lo que no esté marcado, con el aviso de «Terminar»
    pg.locator(".fila-sesion").first.click()
    pg.get_by_role("button", name="Editar").click()
    pg.get_by_role("button", name="Añadir serie").click()
    expect(pg.locator(".fila-serie:not(.cab)")).to_have_count(4)
    pg.get_by_role("button", name="Añadir serie").click()
    pg.locator(".fila-serie:not(.cab)").nth(4).get_by_role("button", name="Cambiar tipo").click()
    pg.get_by_role("button", name="Eliminar serie").click()
    expect(pg.get_by_role("button", name="Deshacer")).to_be_visible()
    pg.get_by_role("button", name="Listo").click()
    expect(pg.get_by_text("Hay 1 serie sin marcar. Se descartará.")).to_be_visible()
    foto(pg, "67a-listo-con-pendientes")
    pg.get_by_role("button", name="Guardar", exact=True).click()
    expect(pg.get_by_role("button", name="Deshacer")).to_have_count(0)  # ya no hay nada que recuperar
    expect(series_del_detalle(pg)).to_have_count(3)

    # ---- una rutina propia, hecha en pareja
    pg.get_by_role("button", name="Guardar como rutina").click()
    expect(pg.locator(".ed-ej")).to_have_count(1)
    pg.wait_for_timeout(500)  # autoguardado
    pg.goto(BASE + "/entrenar")
    rutina = pg.locator(".rutina").first
    expect(pg.get_by_role("button", name="Entrenar en pareja")).to_be_visible()
    pg.get_by_role("button", name="Entrenar en pareja").click()
    pg.locator(".hoja").get_by_role("button", name="Luis").click()
    expect(pg.get_by_role("status").filter(has_text="Con Luis")).to_be_visible()
    rutina.get_by_role("button", name="Empezar").click()
    tarjeta = pg.locator(".tarjeta-pareja").first
    expect(tarjeta.locator(".ant > [aria-hidden]")).to_have_text(["60 × 89"])  # el 8, tachado, y el 9 del récord
    tarjeta.get_by_role("radio", name="Luis").click()
    expect(tarjeta.locator(".ant").first).to_contain_text("40 × 1011")  # lo suyo, no el peso objetivo de Ana
    expect(tarjeta.locator(".celda").first).to_have_text("40")
    foto(pg, "67b-rutina-en-pareja")
    pg.get_by_role("button", name="Terminar").click()
    pg.get_by_role("button", name="Descartar entreno").click()
    mas(pg, "Entrenar")
    expect(pg.get_by_role("status").filter(has_text="Con Luis")).to_have_count(0)  # la pareja elegida se usa una vez

    # ---- cambiar a Luis en este móvil: solo su entreno y sus series
    ir_perfil(pg)
    pg.get_by_role("button", name="Cambiar de persona").click()
    foto(pg, "68-cambiar-persona")
    pg.locator(".hoja").get_by_role("button", name="Luis").click()
    expect(pg.get_by_role("link", name="Perfil de Luis")).to_be_visible()
    ir_gym(pg, "Rutinas")
    expect(pg.locator(".fila-sesion")).to_have_count(1)
    pg.locator(".fila-sesion").first.click()
    # Ana eliminó su sesión: la de Luis conserva sus series y ya no dice «con Ana».
    expect(series_del_detalle(pg)).to_have_count(2)
    expect(pg.get_by_text("con Ana")).to_have_count(0)
    expect(series_del_detalle(pg).nth(0)).to_contain_text("40 × 10")
    expect(series_del_detalle(pg).nth(1)).to_contain_text("45 × 10")
    foto(pg, "69-detalle-luis", completa=True)

    nav.close()

if errores:
    print("\n".join(errores))
    sys.exit(1)
print("OK")
