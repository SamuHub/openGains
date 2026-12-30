"""Deportes a mano: registrar escalada con sus bloques, verla y cambiar los bloques en su ficha, en Actividad
y en el mapa muscular del gym, y eliminarla; luego, una caminata y un partido de fútbol apuntado desde su ficha.

Uso: scripts/e2e/todo.py <capturas> deporte
"""
import re
import sys
import time
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, mas, pestana, quieta, sin_fotos_externas, volver

BASE, OUT = sys.argv[1:3]
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT = Path(OUT)
OUT.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
                              timezone_id="Europe/Madrid", locale="es-ES", color_scheme="dark",
                              extra_http_headers={"X-OpenGains-Email": f"deporte-{TEMA}-{time.time_ns()}@ejemplo.es"})
    pg = ctx.new_page()
    errores = []
    pg.on("pageerror", lambda e: errores.append(str(e)))
    sin_fotos_externas(pg)
    pg.goto(BASE)
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema', 'claro')")
        pg.reload()
    entrar(pg)

    mas(pg, "Deporte")
    expect(pg.get_by_role("heading", name="Registrar deporte")).to_be_visible()
    expect(pg.get_by_role("radio", name="Fútbol", exact=True)).to_be_checked()
    expect(pg.get_by_label("Minutos")).to_have_value("40")
    expect(pg.get_by_role("radio", name=re.compile("cuerda"))).to_have_count(0)
    expect(pg.get_by_role("radio", name="Voleibol")).to_have_count(0)  # su hueco es para «Otra»
    pg.get_by_role("radio", name="Escalada", exact=True).click()
    expect(pg.get_by_label("Minutos")).to_have_value("60")  # la propuesta cambia con el deporte
    pg.get_by_role("button", name="90 min").click()
    pg.get_by_role("radio", name="Dura").click()
    expect(pg.locator(".deporte-musculos")).to_have_text("Antebrazo y agarre, Dorsal ancho, Bíceps y braquial")
    expect(pg.locator(".cuerpo path[fill^='url(#rayado']").first).to_be_attached()
    bloques = pg.get_by_role("group", name="Bloques")
    expect(bloques.locator("li")).to_have_count(7)
    expect(bloques.get_by_role("button", name="Quitar un bloque verde")).to_be_disabled()
    for _ in range(3):
        bloques.get_by_role("button", name="Sumar un bloque verde").click()
    bloques.get_by_role("button", name="Sumar un bloque azul").click()
    bloques.get_by_role("button", name="Sumar un bloque blanco").click()
    bloques.get_by_role("button", name="Quitar un bloque blanco").click()
    expect(bloques.locator("li").nth(1).locator("output")).to_have_text("3")
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-deporte-registrar.png"), full_page=True)
    pg.get_by_role("button", name="Guardar").click()

    expect(pg.get_by_role("heading", name="Escalada")).to_be_visible()
    expect(pg.locator(".actividad-tarjeta .cardio-cifras")).to_contain_text("1 h 30 min")
    expect(pg.locator(".actividad-cuando")).to_contain_text("Intensidad dura")
    expect(pg.get_by_role("heading", name="Músculos")).to_be_visible()
    expect(pg.locator(".actividad-banda .il")).to_be_visible()  # la ilustración en lugar del mapa
    detalle = pg.get_by_role("region", name="Bloques")
    expect(detalle.locator(".cardio-cifras")).to_contain_text("4")
    expect(detalle.locator(".detalle-maximo")).to_have_text("Azul")
    expect(detalle.get_by_role("list", name="Bloques por color").locator("li")).to_have_count(2)  # sin el blanco, que quedó a cero
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-deporte-detalle.png"), full_page=True)
    detalle.get_by_role("button", name="Editar bloques").click()
    hoja = pg.get_by_role("dialog", name="Editar bloques")
    hoja.get_by_role("button", name="Sumar un bloque morado").click()
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-deporte-editar-bloques.png"))
    hoja.get_by_role("button", name="Guardar").click()
    expect(hoja).to_have_count(0)
    expect(detalle.locator(".detalle-maximo")).to_have_text("Morado")
    volver(pg)  # falla si la tarjeta tapa el botón
    expect(pg.locator(".actividad-banda")).to_have_count(0)

    pestana(pg, "Actividad")
    # abre en Deportes, la pestaña de la última actividad, con la semana y la tarjeta del deporte.
    expect(pg.get_by_role("tablist", name="Actividad").get_by_role("tab", name="Deportes")).to_have_attribute("aria-selected", "true")
    expect(pg.locator(".cardio-semana")).to_contain_text("1 h 30 min")
    tus = pg.get_by_role("region", name="Tus deportes")
    expect(tus).to_contain_text("1 sesión en 30 días · 1 h 30 min")
    expect(tus).to_contain_text("Última, hoy")
    expect(tus.locator(".presa-muestra")).to_have_count(1)
    fila = pg.get_by_role("link", name=re.compile(r"Escalada.*1 h 30 min · 5 bloques · máx\. morado"))
    expect(fila).to_be_visible()
    quieta(pg)
    expect(fila.locator(".cardio-miniatura .il")).to_be_visible()
    pg.get_by_role("button", name="Calendario").click()
    hoja = pg.get_by_role("dialog", name="Calendario")
    dia = hoja.get_by_role("button", name=re.compile(r", Actividad: Escalada$"))
    expect(dia).to_have_class(re.compile(r"calendario-con-actividad"))
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-deporte-calendario.png"))
    dia.click()
    expect(hoja.get_by_role("link", name=re.compile(r"Escalada · 1 h 30 min"))).to_be_visible()
    hoja.get_by_role("button", name="Cerrar").click()
    pg.get_by_role("button", name="Ver todas").click()
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-deporte-lista.png"), full_page=True)
    # Página del deporte: la pirámide hasta el color más difícil, el color de cada mes y las sesiones.
    tus.get_by_role("link", name=re.compile("Escalada")).click()
    expect(pg).to_have_url(BASE + "/cardio/deportes/bloque")
    expect(pg.get_by_role("heading", name="Escalada", level=1)).to_be_visible()
    piramide = pg.get_by_role("list", name="Bloques por color")
    expect(piramide.locator("li")).to_have_count(5)  # de morado a blanco
    expect(piramide.locator("li").first).to_contain_text("Morado")
    expect(piramide.locator("li").nth(3)).to_contain_text("Verde")
    expect(pg.get_by_role("region", name="Color más difícil").locator("li").last.locator(".presa-muestra")).to_be_visible()
    expect(pg.get_by_role("region", name="Bloques por sesión")).to_have_count(0)  # con una sola sesión no hay serie
    expect(pg.get_by_role("region", name="Por mes")).to_be_visible()
    expect(pg.get_by_role("region", name="Sesiones").locator(".cardio-lista li")).to_have_count(1)
    quieta(pg)
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(OUT / f"{TEMA}-deporte-pagina-escalada.png"), full_page=True)
    volver(pg)
    expect(pg.get_by_role("region", name="Tus deportes")).to_be_visible()
    # Movimiento sin la API: cómo conectar Salud del iPhone (abre su hoja en Perfil).
    pg.get_by_role("tablist", name="Actividad").get_by_role("tab", name="Movimiento").click()
    pg.get_by_role("link", name="Conectar Salud del iPhone").click()
    expect(pg.get_by_role("dialog", name="Salud del iPhone")).to_be_visible()
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-deporte-movimiento-conectar.png"))
    pg.keyboard.press("Escape")

    # El mapa muscular (el mismo en Inicio y en Gym › Resumen, que sale con algún entreno) raya lo de la escalada y
    # la nombra: viene del deporte, no de las series.
    pestana(pg, "Inicio")
    mapa = pg.locator(".portada-mapa")
    expect(mapa.locator(".mapa-deporte")).to_have_text("Escalada")
    expect(mapa.locator("path[fill^='url(#rayado']").first).to_be_attached()
    expect(mapa.get_by_text("Aún sin series esta semana")).to_be_visible()
    expect(pg.get_by_role("region", name="Actividad", exact=True)).to_contain_text("1 h 30 min")
    pg.wait_for_timeout(500)
    mapa.screenshot(path=str(OUT / f"{TEMA}-deporte-mapa.png"))

    # editar la actividad y pasarla a ayer (conserva la hora; las kcal suben al pasar a 120 min).
    pestana(pg, "Actividad")
    fila.click()
    kcal_antes = pg.locator(".actividad-tarjeta .cardio-cifras div").nth(1).locator("dd").inner_text()
    pg.get_by_role("button", name="Editar actividad").click()
    hoja = pg.get_by_role("dialog", name="Editar actividad")
    expect(hoja.get_by_label("Minutos")).to_have_value("90")
    ayer = pg.evaluate("(() => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toLocaleDateString('sv'); })()")
    hoja.get_by_label("Día").fill(ayer)
    hoja.get_by_role("button", name="120 min").click()
    caja = hoja.get_by_label("Día").bounding_box()
    assert caja["x"] >= 0 and caja["x"] + caja["width"] <= 390, f"el día se sale: {caja}"
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-deporte-editar.png"))
    hoja.get_by_role("button", name="Guardar").click()
    expect(hoja).to_have_count(0)
    dia_semana = pg.evaluate(f"new Date('{ayer}T12:00:00').toLocaleDateString('es-ES', {{ weekday: 'long' }})")
    expect(pg.locator(".actividad-cuando")).to_contain_text(dia_semana)
    expect(pg.locator(".actividad-tarjeta .cardio-cifras")).to_contain_text("2 h")
    if "—" not in kcal_antes:  # sin peso no hay kcal que recalcular
        assert pg.locator(".actividad-tarjeta .cardio-cifras div").nth(1).locator("dd").inner_text() != kcal_antes
    pg.get_by_role("button", name="Eliminar actividad").click()
    pg.get_by_role("dialog").get_by_role("button", name="Eliminar actividad").click()
    pg.get_by_role("tablist", name="Actividad").get_by_role("tab", name="Deportes").click()
    expect(pg.get_by_text("Aún no has apuntado ningún deporte.")).to_be_visible()

    # Caminata sin GPS: mismo registro, con su propuesta de minutos y su ilustración.
    mas(pg, "Deporte")
    pg.get_by_role("radio", name="Caminata").click()
    expect(pg.get_by_label("Minutos")).to_have_value("30")
    pg.get_by_role("button", name="45 min").click()
    expect(pg.locator(".deporte-musculos")).to_contain_text("Gemelo")
    pg.get_by_role("button", name="Guardar").click()
    expect(pg.get_by_role("heading", name="Caminata")).to_be_visible()
    expect(pg.locator(".cardio-cifras")).to_contain_text("45 min")
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-caminata-detalle.png"))
    volver(pg)
    pestana(pg, "Actividad")
    expect(pg.get_by_role("link", name=re.compile(r"Caminata.*45 min · normal"))).to_be_visible()
    quieta(pg)
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-caminata-lista.png"))

    # Fútbol: en el registro, «Entreno» quita el resultado; se guarda sin detalles y se apuntan desde la ficha.
    mas(pg, "Deporte")
    pg.get_by_role("radio", name="Entreno").click()
    expect(pg.get_by_role("radio", name="Ganado")).to_have_count(0)
    pg.get_by_role("radio", name="Entreno").click()  # tocar la elegida la quita
    expect(pg.get_by_role("radio", name="Ganado")).to_be_visible()
    pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT / f"{TEMA}-futbol-registrar.png"), full_page=True)
    pg.get_by_role("button", name="Guardar").click()
    expect(pg.get_by_role("heading", name="Fútbol")).to_be_visible()
    partido = pg.get_by_role("region", name="Partido")
    partido.get_by_role("button", name="Apuntar el partido").click()
    hoja = pg.get_by_role("dialog", name="Apuntar el partido")
    hoja.get_by_role("radio", name="Fútbol 7").click()
    hoja.get_by_role("radio", name="Ganado").click()
    expect(hoja.get_by_role("radio", name="Partido")).to_be_checked()  # el resultado lo hace partido
    hoja.get_by_role("button", name="Sumar un gol").click()
    hoja.get_by_role("button", name="Sumar un gol").click()
    hoja.get_by_role("button", name="Guardar").click()
    expect(partido.locator(".actividad-datos")).to_contain_text("Fútbol 7")
    expect(partido.locator(".actividad-datos")).to_contain_text("Ganado")
    expect(partido.locator(".actividad-datos")).to_contain_text("Goles2")
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-futbol-detalle.png"), full_page=True)
    volver(pg)
    pestana(pg, "Actividad")
    expect(pg.get_by_role("link", name=re.compile(r"Fútbol.*40 min · partido ganado · 2 goles"))).to_be_visible()
    pg.get_by_role("region", name="Tus deportes").get_by_role("link", name=re.compile("Fútbol")).click()
    partidos = pg.get_by_role("region", name="Partidos")
    expect(partidos.locator(".cardio-cifras")).to_contain_text("1Partido")
    expect(partidos.locator(".cardio-cifras")).to_contain_text("2Goles")
    expect(partidos.get_by_role("img", name=re.compile(r"^Balance: 1 ganado, 0 empatados, 0 perdidos"))).to_be_visible()
    quieta(pg)
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(OUT / f"{TEMA}-deporte-pagina-futbol.png"), full_page=True)

    # «Otra» con su nombre y las kcal que sabe la persona; sin intensidad ni músculos.
    mas(pg, "Deporte")
    pg.get_by_role("radio", name="Otra", exact=True).click()
    expect(pg.get_by_role("heading", name="Registrar actividad")).to_be_visible()
    expect(pg.get_by_role("radio", name="Dura")).to_have_count(0)
    expect(pg.get_by_role("button", name="Guardar")).to_be_disabled()
    pg.get_by_label("Nombre").fill("Remo en el Retiro")
    pg.get_by_label("Kcal quemadas").fill("312")
    pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT / f"{TEMA}-otra-registrar.png"), full_page=True)
    pg.get_by_role("button", name="Guardar").click()
    expect(pg.get_by_role("heading", name="Remo en el Retiro")).to_be_visible()
    expect(pg.locator(".actividad-tarjeta .cardio-cifras")).to_contain_text("312")
    expect(pg.get_by_role("heading", name="Músculos")).to_have_count(0)
    pg.get_by_role("button", name="Editar actividad").click()
    hoja = pg.get_by_role("dialog", name="Editar actividad")
    hoja.get_by_label("Kcal quemadas").fill("280")
    hoja.get_by_role("button", name="Guardar").click()
    expect(pg.locator(".actividad-tarjeta .cardio-cifras")).to_contain_text("280")
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-otra-detalle.png"), full_page=True)
    volver(pg)
    pestana(pg, "Actividad")
    expect(pg.get_by_role("link", name=re.compile(r"Remo en el Retiro"))).to_be_visible()
    assert not errores, errores
    print(f"Deporte en {TEMA}: registrar con bloques, detalle, editar bloques, volver, lista, calendario, gym, inicio, eliminar, caminata, fútbol y las páginas de escalada y fútbol en verde")
    browser.close()
