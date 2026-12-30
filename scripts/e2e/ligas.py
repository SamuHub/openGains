"""Recorrido de las ligas a 390×844: ficha, vitrina, norma del peso en el teclado, aviso de división y forja.

Importa los entrenos de ejemplo con un peso corporal de 75 kg y sube en press de banca primero una división, luego de
liga y, con movimiento reducido, hasta Espartano.

Uso: scripts/e2e/todo.py <capturas> ligas
"""
import json
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from navegar import ir_copias, mas, vigilar_consola

expect.set_options(timeout=15_000)

BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []
demo = Path(tempfile.mkdtemp()) / "demo.json"
subprocess.run([sys.executable, str(Path(__file__).with_name("datos_demo.py")), str(demo)], check=True)
copia = json.loads(demo.read_text())
perfil = copia["datos"]["perfiles"][0]
copia["datos"]["ajustes"] = [{"perfilId": perfil["id"], "descanso": 120, "pesoCorporal": 75, "pctPesoCorporal": 1, "sonido": True, "vibracion": True,
                              "objetivoDias": 3, "objetivoSeries": 10, "materiales": None, "voz": True, "cuerpo": None, "actualizado": perfil["actualizado"]}]
# Las dominadas, solo hace más de 12 semanas: quedan en pausa.
copia["datos"]["sesiones"] += [{**next(s for s in copia["datos"]["sesiones"] if s["nombre"] == "Tirón"), "id": "vieja", "inicio": perfil["creado"] - 100 * 864 * 10**5,
                                "fin": perfil["creado"] - 100 * 864 * 10**5 + 36 * 10**5}]
for b in copia["datos"]["bloques"]:
    if b["ejercicioId"] == "f-0652":
        b.update(sesionId="vieja", fecha=copia["datos"]["sesiones"][-1]["inicio"])
demo.write_text(json.dumps(copia))


# Sin tarjeta gráfica cada fotograma de la forja tarda lo suyo y no deja hacer capturas. Esto la para y la avanza a
# mano: la app solo pide `requestAnimationFrame` global en la forja (motion se queda con el suyo al cargar).
PASO_A_PASO = """() => {
  const ahora = performance.now.bind(performance), pedir = window.requestAnimationFrame;
  let ultimo = 0, t = null, pendiente = null;
  performance.now = () => (ultimo = ahora());
  window.requestAnimationFrame = (f) => { t ??= ultimo; pendiente = f; return 0; };
  window.avanzar = (ms) => { const f = pendiente; pendiente = null; t += ms; const real = performance.now; performance.now = () => t; f?.(t); performance.now = real; };
  window.soltar = () => { performance.now = ahora; window.requestAnimationFrame = pedir; };
}"""


def foto(pg, nombre, completa=False, espera=500):
    pg.wait_for_timeout(espera)
    pg.screenshot(path=str(OUT / f"{nombre}.png"), full_page=completa)
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def apuntar(pg, fila, kg, reps, captura=None):
    fila.locator(".celda").nth(0).click()
    if captura:
        foto(pg, captura)
    for ch in kg:
        pg.get_by_role("button", name="Coma decimal").click() if ch == "," else pg.locator(".teclas button", has_text=ch).first.click()
    pg.get_by_role("button", name="Siguiente: repeticiones").click()
    pg.locator(".teclas button", has_text=reps).first.click()
    pg.get_by_role("button", name="Ocultar").click()


with sync_playwright() as p:
    nav = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                          color_scheme="light" if TEMA == "claro" else "dark", locale="es-ES", timezone_id="Europe/Madrid",
                          extra_http_headers={"X-OpenGains-Email": f"ligas-{TEMA}-{time.time_ns()}@ejemplo.es"})
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    pg.get_by_label("¿Cómo te llamas?").fill("Ana")
    pg.get_by_role("button", name="Entrar").click()
    expect(pg.get_by_role("link", name="Perfil de Ana")).to_be_visible()
    pg.wait_for_timeout(3500)  # la cuenta acaba de prepararse por detrás; importar antes la dejaría como perfil activo
    pg.goto(BASE + "/ligas")
    expect(pg.get_by_text("Indica tu peso corporal")).to_be_visible()
    ir_copias(pg)
    with pg.expect_event("load", timeout=20000):
        pg.locator("input[type=file]").set_input_files(str(demo))
    expect(pg.get_by_role("heading", name="Copias")).to_be_visible()

    # ---- ficha: la liga, lo que falta y la escalera
    pg.goto(BASE + "/ejercicios/f-0025")
    tarjeta = pg.locator(".liga-ficha")
    expect(tarjeta).to_contain_text("Te falta")
    tarjeta.scroll_into_view_if_needed()
    foto(pg, "80-ficha")
    antes = tarjeta.locator(".liga-nombre").inner_text()
    falta = float(re.search(r"([\d,]+) kg para", tarjeta.inner_text()).group(1).replace(",", "."))
    tarjeta.click()
    expect(pg.locator(".escalera li")).to_have_count(7)
    foto(pg, "81-escalera")
    pg.keyboard.press("Escape")
    pg.goto(BASE + "/ejercicios/f-0652")
    expect(pg.locator(".liga-ficha")).to_contain_text("En pausa")
    pg.locator(".liga-ficha").scroll_into_view_if_needed()
    foto(pg, "82-en-pausa")

    # ---- Gym › Progreso y la vitrina
    pg.goto(BASE + "/gym?ver=progreso")
    pg.locator(".liga-tarjeta").scroll_into_view_if_needed()
    foto(pg, "83-tarjeta")
    pg.locator(".liga-tarjeta").click()
    expect(pg.locator(".liga-grupos li")).to_have_count(6)
    expect(pg.locator(".liga-lista li").last).to_contain_text("En pausa")
    foto(pg, "84-vitrina", completa=True, espera=900)
    pg.locator(".liga-lista li").last.scroll_into_view_if_needed()
    pg.wait_for_timeout(600)
    if pg.evaluate("[...document.querySelectorAll('.casco')].some((i) => !i.complete || !i.naturalWidth)"):
        errores.append("vitrina: hay cascos sin cargar")

    # ---- entreno: etiqueta, norma del peso y aviso de división
    pg.goto(BASE + "/")
    mas(pg, "Entrenar")
    pg.get_by_role("button", name="Empezar entreno vacío").click()
    pg.get_by_role("button", name="Añadir ejercicio").click()
    pg.locator(".hoja").get_by_role("searchbox").fill("press de banca con barra")
    pg.locator(".hoja .fila-ej-btn", has_text="Press de banca con barra").first.click()
    pg.get_by_role("button", name="Añadir 1 ejercicio").click()
    expect(pg.locator(".chip-liga")).to_contain_text(antes, ignore_case=True)
    expect(pg.locator(".liga-ej").get_by_role("button", name="Opciones de Press de banca con barra")).to_be_visible()
    expect(pg.locator(".ej-cab .icono-btn")).to_have_count(0)
    filas = pg.locator(".ej .fila-serie:not(.cab):not(:has(.t-calentamiento))")  # el calentamiento no cuenta
    kg = float(filas.first.locator(".ant").inner_text().split(" × ")[0].replace(",", "."))
    # La etiqueta explica la liga: el casco en movimiento, las series con las que se llega y la escalera
    pg.locator(".chip-liga").click()
    hoja = pg.locator(".hoja-liga")
    expect(hoja.get_by_role("heading", name=antes, exact=False)).to_be_visible()
    expect(hoja.locator(".casco-vivo canvas")).to_be_attached()
    # Lo que falta se suma a la mejor serie, que no siempre es la de «Anterior»
    mejor, sube = (float(x.replace(",", ".")) for x in re.findall(r"([\d,]+) kg ×", hoja.locator(".liga-falta").inner_text()))
    assert abs(mejor + falta - sube) < 1e-6, f"la hoja pide {sube} kg y faltaban {falta} a {mejor}"
    expect(hoja.locator(".liga-caminos .tuya")).to_contain_text(f"{sube:g} kg".replace(".", ","))
    assert hoja.locator(".liga-caminos li").count() > 1, "no hay más formas de llegar"
    expect(hoja.locator(".escalera li")).to_have_count(7)
    foto(pg, "85a-explicada", espera=1500)
    hoja.locator(".escalera").scroll_into_view_if_needed()
    foto(pg, "85b-explicada-abajo")
    pg.keyboard.press("Escape")
    expect(hoja).to_have_count(0)
    apuntar(pg, filas.nth(0), f"{kg + falta:g}".replace(".", ","), "9", "85-teclado")
    filas.nth(0).get_by_role("button", name="Marcar serie como hecha").click()
    expect(pg.locator(".sello-casco")).to_be_visible()
    foto(pg, "86-division", espera=1100)
    expect(pg.locator(".ascenso")).to_have_count(0)
    expect(pg.locator(".chip-liga")).not_to_contain_text(antes, ignore_case=True)

    # ---- la forja, y que no se repite al desmarcar y volver a marcar
    apuntar(pg, filas.nth(1), "92,5", "8")
    pg.wait_for_timeout(4000)  # los cascos se preparan solos
    pg.evaluate(PASO_A_PASO)
    filas.nth(1).get_by_role("button", name="Marcar serie como hecha").click()
    expect(pg.locator(".ascenso-casco canvas")).to_be_attached()
    pg.wait_for_timeout(400)
    for nombre, saltos in [("87-forja-calor", [400, 430]), ("88-forja-golpe", [110]), ("89-forja-nueva", [120, 200]), ("90-forja-final", [500, 1000, 1500])]:
        for ms in saltos:
            pg.evaluate("(ms) => avanzar(ms)", ms)
        pg.screenshot(path=str(OUT / f"{nombre}.png"))
        print("captura", nombre)
    seguir = pg.get_by_role("button", name="Seguir")
    expect(seguir).to_be_focused()
    pg.evaluate("soltar()")
    seguir.click()
    expect(pg.locator(".ascenso")).to_have_count(0)
    filas.nth(1).get_by_role("button", name="Serie hecha").click()
    filas.nth(1).get_by_role("button", name="Marcar serie como hecha").click()
    pg.wait_for_timeout(700)
    expect(pg.locator(".ascenso")).to_have_count(0)
    foto(pg, "91-despues")

    # ---- Espartano con movimiento reducido: sale el final, y Escape la cierra
    pg.emulate_media(reduced_motion="reduce")
    apuntar(pg, filas.nth(2), "250", "8")
    filas.nth(2).get_by_role("button", name="Marcar serie como hecha").click()
    expect(pg.locator(".ascenso").get_by_role("heading", name="Espartano")).to_be_visible()
    expect(pg.locator(".ascenso")).to_contain_text("250 kg × 8. Peso máximo")
    foto(pg, "92-espartano-quieto")
    pg.keyboard.press("Escape")
    expect(pg.locator(".ascenso")).to_have_count(0)
    nav.close()

errores = [e for e in errores if "WebSocket" not in e]
print("\n".join(errores) or "Sin errores")
sys.exit(1 if errores else 0)
