"""Rutinas, ejercicios por tiempo y propios a 390×844.

Uso: scripts/e2e/todo.py <capturas> rutinas
"""
import sys
import time
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from navegar import ir_gym, mas, teclear, vigilar_consola

# La Pi va justa con Chromium + build: margen amplio para el arranque en frío.
expect.set_options(timeout=15_000)

BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
RAIZ = Path(__file__).resolve().parents[2]
errores: list[str] = []


def foto(pg, nombre, completa=False):
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(OUT / f"{nombre}.png"), full_page=completa)
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def anadir(pg, busqueda, nombre):
    hoja = pg.locator(".hoja")
    hoja.get_by_role("searchbox").fill(busqueda)
    hoja.locator(".fila-ej-btn", has_text=nombre).first.click()


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                          color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", accept_downloads=True,
                          reduced_motion="reduce",  # el 3D de la ficha, sin tarjeta gráfica, ahoga a Chromium y caduca el «Deshacer»
                          extra_http_headers={"X-OpenGains-Email": f"rutinas-{time.time_ns()}@ejemplo.es"})
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    # Primer acceso: se entra con el nombre.
    pg.get_by_label("¿Cómo te llamas?").fill("Ana")
    pg.get_by_role("button", name="Entrar").click()
    expect(pg.get_by_role("link", name="Perfil de Ana")).to_be_visible(timeout=15000)

    # ---- Gym › Rutinas y editor de rutinas (aquí se crean y editan; en Entrenar solo se empieza)
    ir_gym(pg, "Rutinas")
    expect(pg.get_by_text("Movilidad")).to_have_count(0)
    foto(pg, "40-rutinas", completa=True)
    pg.get_by_role("button", name="Nueva rutina").click()
    pg.get_by_label("Nombre de la rutina").fill("Torso A")
    pg.get_by_role("button", name="Añadir ejercicios").click()
    anadir(pg, "press de banca con barra", "Press de banca con barra")
    anadir(pg, "remo inclinado a una mano con mancuerna", "Remo inclinado a una mano con mancuerna")
    anadir(pg, "plancha sobre los codos", "Plancha sobre los codos")
    pg.get_by_role("button", name="Añadir 3 ejercicios").click()
    expect(pg.locator(".ed-ej")).to_have_count(3)
    banca = pg.locator(".ed-ej").first
    banca.get_by_label("Repeticiones mínimas").fill("8")
    banca.get_by_label("Repeticiones máximas").fill("10")
    banca.locator("input[name='kg-0']").fill("60")
    pg.locator(".ed-ej").nth(1).get_by_role("switch").check()
    pg.locator("input[name='seg-2']").fill("20")
    pg.locator(".ed-ej").nth(2).get_by_role("button", name="Una serie menos").click()
    foto(pg, "41-editor-rutina", completa=True)
    pg.wait_for_timeout(500)  # autoguardado
    pg.get_by_role("button", name="Listo").click()
    expect(pg.locator(".rutina", has_text="Torso A")).to_be_visible()
    expect(pg.locator(".rutina", has_text="Torso A").get_by_role("button", name="Empezar")).to_have_count(0)

    # ---- Empezar desde «+ › Entrenar»: sin crear ni editar
    mas(pg, "Entrenar")
    expect(pg.get_by_role("button", name="Nueva rutina")).to_have_count(0)
    expect(pg.get_by_role("button", name="Opciones de Torso A")).to_have_count(0)
    foto(pg, "40b-entrenar", completa=True)
    pg.locator(".rutina", has_text="Torso A").get_by_role("button", name="Empezar").click()
    banca0 = pg.locator(".ej", has_text="Press de banca con barra").locator(".fila-serie:not(.cab)").first
    expect(banca0.locator(".celda").nth(0)).to_have_text("60")  # el objetivo de la rutina como valor sugerido
    expect(banca0.locator(".celda").nth(1)).to_have_text("8")
    expect(pg.locator(".ej")).to_have_count(3)
    foto(pg, "45-entreno-desde-rutina", completa=True)

    # Serie de banca con un toque (valor del objetivo) y cuenta atrás de la plancha
    banca = pg.locator(".ej", has_text="Press de banca con barra")
    banca.locator(".fila-serie:not(.cab)").first.get_by_role("button", name="Marcar serie como hecha").click()
    expect(banca.locator(".fila-serie.hecha")).to_have_count(1)
    pg.get_by_role("button", name="Saltar").click()
    plancha = pg.locator(".ej", has_text="Plancha sobre los codos")
    plancha.scroll_into_view_if_needed()
    plancha.get_by_role("button", name="Empezar cuenta atrás de 0:20").first.click()
    pg.wait_for_timeout(1500)
    foto(pg, "46-cuenta-atras")
    plancha.get_by_role("button", name="Parar la cuenta atrás y apuntar el tiempo hecho").click()
    expect(plancha.locator(".fila-serie.hecha")).to_have_count(1)

    # Sustituir por uno que se registra distinto: lo hecho se queda, el nuevo empieza debajo, y se deshace
    banca.get_by_role("button", name="Opciones de Press de banca con barra").click()
    pg.get_by_role("button", name="Sustituir por otro ejercicio").click()
    pg.locator(".hoja").get_by_role("searchbox").fill("plancha sobre los codos")
    pg.locator(".hoja .fila-ej-btn", has_text="Plancha sobre los codos").first.click()
    expect(pg.locator(".ej")).to_have_count(4)
    expect(banca.locator(".fila-serie:not(.cab)")).to_have_count(1)
    expect(pg.locator(".ej").nth(1)).to_contain_text("Plancha sobre los codos")
    expect(pg.locator(".ej").nth(1).locator(".fila-serie:not(.cab)")).to_have_count(2)
    foto(pg, "46b-sustituido")
    pg.get_by_role("button", name="Deshacer").click()
    expect(pg.locator(".ej")).to_have_count(3)
    expect(banca.locator(".fila-serie:not(.cab)")).to_have_count(3)

    # Un ejercicio añadido en el entreno: al terminar se ofrece guardarlo en la rutina
    pg.get_by_role("button", name="Añadir ejercicio").click()
    pg.locator(".hoja").get_by_role("searchbox").fill("press de banca inclinado con mancuernas")
    pg.locator(".hoja .fila-ej-btn", has_text="Press de banca inclinado con mancuernas").first.click()
    pg.get_by_role("button", name="Añadir 1 ejercicio").click()

    pg.get_by_role("button", name="Terminar").click()
    pg.get_by_role("button", name="Terminar y descartarlas").click()
    expect(pg.get_by_text("Entreno terminado")).to_be_visible()
    cambios = pg.locator(".cambios-rutina")
    expect(cambios).to_contain_text("Has añadido Press de banca inclinado con mancuernas en «Torso A».")
    foto(pg, "48-resumen-rutina", completa=True)
    cambios.get_by_role("button", name="Guardar").click()
    expect(pg.get_by_text("Rutina actualizada.")).to_be_visible()
    expect(cambios).to_have_count(0)
    pg.get_by_role("button", name="Hecho").click()

    # ---- Ejercicio propio con foto
    pg.goto(BASE + "/ejercicios/nuevo")
    pg.get_by_label("Nombre").fill("Press en máquina convergente")
    pg.get_by_label("Músculo principal").select_option(label="Pecho")
    pg.get_by_label("Material").select_option(label="Máquina")
    pg.locator("input[type=file]").set_input_files(str(RAIZ / "apps/web/public/icons/icon-512.png"))
    foto(pg, "50-crear-ejercicio", completa=True)
    pg.get_by_role("button", name="Crear ejercicio").click()
    expect(pg.get_by_role("heading", name="Press en máquina convergente")).to_be_visible()
    foto(pg, "51-ficha-propia")
    pg.goto(BASE + "/ejercicios")
    expect(pg.get_by_role("heading", name="Tus ejercicios")).to_be_visible()

    # ---- Mi gimnasio
    pg.goto(BASE + "/perfil")
    pg.get_by_role("button", name="Mi gimnasio").click()
    pg.locator(".hoja").get_by_label("Multipower").uncheck()
    pg.get_by_role("button", name="Guardar mi gimnasio").click()
    expect(pg.locator(".hoja")).to_have_count(0)  # guardado antes de recargar
    pg.goto(BASE + "/ejercicios")
    expect(pg.locator(".fila-ej").first).to_be_visible()
    pg.get_by_role("searchbox").fill("multipower")
    expect(pg.get_by_text("Sin resultados")).to_be_visible()
    foto(pg, "52-mi-gimnasio")

    # ---- Compartir e importar una rutina (desde Gym › Rutinas)
    pg.goto(BASE + "/gym?ver=rutinas")
    expect(pg.locator(".rutina", has_text="Torso A")).to_contain_text("Press de banca inclinado con mancuernas")
    pg.locator(".rutina", has_text="Torso A").get_by_role("button", name="Opciones de Torso A").click()
    with pg.expect_download() as d:
        pg.get_by_role("button", name="Compartir como archivo").click()
    ruta = Path(tempfile.mkdtemp()) / "torso.json"
    d.value.save_as(ruta)
    pg.locator(".seccion-acciones input[type=file]").set_input_files(str(ruta))
    expect(pg.get_by_text("Rutina importada.")).to_be_visible()
    expect(pg.locator(".rutina", has_text="Torso A")).to_have_count(2)

    # ---- Guardar un entreno como rutina
    pg.goto(BASE + "/historial")
    pg.locator(".fila-sesion", has_text="Torso A").first.click()
    pg.get_by_role("button", name="Guardar como rutina").click()
    expect(pg.get_by_label("Nombre de la rutina")).to_have_value("Torso A")
    expect(pg.locator(".ed-ej")).to_have_count(2)
    foto(pg, "53-rutina-desde-entreno", completa=True)

    # ---- Pasar las series a otro ejercicio: historial y rutinas, y deshacer
    pg.goto(BASE + "/ejercicios/f-0025?ver=historial")
    expect(pg.get_by_role("heading", name="Press de banca con barra", exact=True)).to_be_visible()
    pg.get_by_role("button", name="Pasar a otro ejercicio").click()
    hoja = pg.get_by_role("dialog", name="Pasar a otro ejercicio")
    hoja.get_by_role("searchbox").fill("plancha")  # por tiempo: no se puede
    expect(hoja.get_by_text("Plancha sobre los codos")).to_have_count(0)
    hoja.get_by_role("searchbox").fill("press de banca declinado con barra")
    foto(pg, "54-pasar-a-otro")
    hoja.locator(".fila-ej-btn", has_text="Press de banca declinado con barra").first.click()
    hoja = pg.get_by_role("dialog", name="Pasar a Press de banca declinado con barra")
    expect(hoja.locator(".fila-ej-btn[aria-pressed=true]")).to_have_count(1)
    expect(hoja.get_by_role("switch")).to_be_checked()
    foto(pg, "55-pasar-entrenos")
    hoja.get_by_role("button", name="Pasar 1 entreno").click()
    expect(pg.get_by_role("heading", name="Press de banca declinado con barra", exact=True)).to_be_visible()
    expect(pg.locator(".hist-ej > li")).to_have_count(1)
    expect(pg.locator(".hist-ej")).to_contain_text("60 × 8")
    foto(pg, "56-pasado")
    pg.get_by_role("button", name="Deshacer").click()
    expect(pg.get_by_text("Aún no has hecho este ejercicio.")).to_be_visible()
    pg.goto(BASE + "/ejercicios/f-0025?ver=historial")
    expect(pg.locator(".hist-ej > li")).to_have_count(1)

    # ---- Corregir los pesos mal apuntados: faltaba la barra; historial, récords y rutinas, y deshacer
    pg.get_by_role("button", name="Corregir pesos").click()
    hoja = pg.get_by_role("dialog", name="Corregir pesos")
    expect(hoja.locator(".corregido")).to_contain_text("80 × 8")
    foto(pg, "57-corregir-pesos")
    hoja.get_by_role("radio", name="Mitad").click()
    expect(hoja.locator(".corregido")).to_contain_text("30 × 8")
    hoja.get_by_role("radio", name="Sumar").click()
    hoja.get_by_label("Kilos por serie").fill("")
    expect(hoja.get_by_role("button", name="Corregir 1 entreno")).to_be_disabled()
    hoja.get_by_label("Kilos por serie").fill("12,5")
    expect(hoja.get_by_role("switch")).to_be_checked()
    hoja.get_by_role("button", name="Corregir 1 entreno").click()
    expect(pg.locator(".hist-ej")).to_contain_text("72,5 × 8")
    expect(pg.get_by_label("Tus marcas")).to_contain_text("72,5 kg")
    foto(pg, "58-corregido")
    pg.get_by_role("button", name="Deshacer").click()
    expect(pg.locator(".hist-ej")).to_contain_text("60 × 8")

    # ---- Corregir una serie desde el detalle del entreno
    pg.locator(".hist-ej-cab").click()
    serie = pg.locator(".det-ej", has_text="Press de banca con barra").locator(".serie-editable")
    expect(serie).to_contain_text("60 × 8")
    foto(pg, "59-detalle-editable", completa=True)
    serie.click()
    expect(pg.get_by_role("dialog", name="Teclado", exact=False)).to_be_visible()
    teclear(pg, "80")
    expect(pg.locator(".celda.activa")).to_have_text("80")
    expect(pg.locator(".celda.activa")).to_be_in_viewport()
    foto(pg, "60-corregir-serie")
    pg.get_by_role("button", name="Listo").click()
    expect(serie).to_contain_text("80 × 8")
    pg.goto(BASE + "/ejercicios/f-0025?ver=historial")
    expect(pg.get_by_label("Tus marcas")).to_contain_text("80 kg")
    nav.close()

print("\nERRORES:" if errores else "\nSin errores de consola ni scroll horizontal.")
for e in errores:
    print(" -", e)
sys.exit(1 if errores else 0)
