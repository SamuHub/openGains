"""Carrera y archivo compartido en la PWA de producción local.

Uso: scripts/e2e/todo.py <capturas> cardio
"""
import math
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, mas, pestana, quieta, sin_fotos_externas

BASE, OUT = sys.argv[1:3]
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT = Path(OUT)
OUT.mkdir(parents=True, exist_ok=True)
EJEMPLOS = Path(__file__).parents[2] / "packages/core/src/cardio/ejemplos"

GPS = """
const ahoraReal = Date.now.bind(Date);
let desfase = Number(sessionStorage.getItem("reloj-gps") ?? 0);
Date.now = () => ahoraReal() + desfase;
window.fijarRelojGps = (t) => {
  desfase = t - ahoraReal();
  sessionStorage.setItem("reloj-gps", String(desfase));
};
let gps;
Object.defineProperty(navigator, "geolocation", { value: {
  watchPosition: (p) => { gps = p; return 1; },
  clearWatch: () => { gps = null; },
}});
window.enviarGps = (puntos) => {
  if (!gps) return false;
  for (const [timestamp, latitud] of puntos) {
    gps({ timestamp, coords: { latitude: latitud, longitude: -3.7, altitude: 610, accuracy: 3 } });
  }
  return true;
};
"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
                              timezone_id="Europe/Madrid", locale="es-ES", color_scheme="dark",
                              extra_http_headers={"X-OpenGains-Email": f"cardio-{TEMA}-{time.time_ns()}@ejemplo.es"})
    ctx.add_init_script(GPS)
    pg = ctx.new_page()
    errores = []
    pg.on("pageerror", lambda e: errores.append(str(e)))
    sin_fotos_externas(pg)
    pg.goto(BASE)
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema', 'claro')")
        pg.reload()
    entrar(pg)
    pg.evaluate("async () => { await navigator.serviceWorker.ready; }")
    pg.reload()
    pg.wait_for_function("navigator.serviceWorker.controller !== null")

    mas(pg, "Salir a correr")
    pg.get_by_role("button", name="Empezar").click()
    expect(pg.get_by_text("Buscando señal")).to_be_visible()
    quieta(pg)
    inicio = datetime.fromtimestamp(pg.evaluate("Date.now()") / 1000, tz=timezone.utc)
    expect(pg.locator(".carrera-vivo")).to_have_css("background-color", "rgb(0, 0, 0)")

    def dia_gps(desde, hasta, desplazamiento=0):
        pg.evaluate("t => fijarRelojGps(t)", int((inicio + timedelta(seconds=hasta)).timestamp() * 1000))
        puntos = [[int(inicio.timestamp() * 1000) + i * 1000, 40.4 + (i * 3 + desplazamiento) / 111_195] for i in range(desde, hasta + 1)]
        assert pg.evaluate("(pts) => enviarGps(pts)", puntos)

    dia_gps(1, 21)
    expect(pg.get_by_text("GPS activo")).to_be_visible()
    expect(pg.locator(".carrera-distancia dd")).to_have_text("0,06 km")
    pg.screenshot(path=str(OUT / f"{TEMA}-carrera.png"))
    pg.get_by_role("button", name="Bloquear pantalla").click()
    desbloquear = pg.get_by_role("button", name="Mantén pulsado para desbloquear")
    desbloquear.click()
    expect(pg.get_by_role("button", name="Terminar")).to_have_count(0)
    desbloquear.focus()
    pg.keyboard.down("Space")
    pg.wait_for_timeout(1350)
    pg.keyboard.up("Space")
    expect(pg.get_by_role("button", name="Pausar")).to_be_visible()

    pg.get_by_role("button", name="Pausar").click()
    expect(pg.get_by_text("Pausa manual")).to_be_visible()
    ctx.set_offline(True)
    pg.reload()
    expect(pg.get_by_text("Pausa manual")).to_be_visible()
    expect(pg.locator(".carrera-distancia dd")).to_have_text("0,06 km")
    pg.get_by_role("button", name="Volver").click()
    pg.get_by_role("button", name=re.compile("Volver a la carrera")).click()
    pg.get_by_role("button", name="Reanudar").click()
    expect(pg.get_by_role("button", name="Pausar")).to_be_visible()
    reanudacion = math.ceil((pg.evaluate("Date.now()") - int(inicio.timestamp() * 1000)) / 1000) + 1
    dia_gps(reanudacion, reanudacion + 20)
    expect(pg.locator(".carrera-distancia dd")).to_have_text("0,12 km")
    pg.reload()
    expect(pg.get_by_role("button", name="Pausar")).to_be_visible()
    dia_gps(reanudacion + 52, reanudacion + 97, 35)
    expect(pg.locator(".carrera-distancia dd")).to_have_text("0,26 km")
    pg.get_by_role("button", name="Terminar").click()
    expect(pg.get_by_role("heading", name="Perfil de la actividad")).to_be_visible()
    expect(pg.locator(".linea-ruta")).to_have_attribute("d", re.compile(r"M.+M"))
    quieta(pg)
    grafica = pg.get_by_label("Ritmo. Usa las flechas para recorrer los valores")
    grafica.focus()
    grafica.press("ArrowRight")
    expect(pg.locator(".cursor-mapa")).to_be_visible()
    expect(pg.locator(".g-cruz")).to_have_count(2)
    pg.screenshot(path=str(OUT / f"{TEMA}-detalle.png"))
    ctx.set_offline(False)

    pestana(pg, "Actividad")
    expect(pg.get_by_role("link", name=re.compile(r"Carrera.*0,26 km"))).to_be_visible()
    expect(pg.get_by_text("Racha de 1 día")).to_be_visible()
    pg.get_by_role("button", name="Calendario").click()
    hoja = pg.get_by_role("dialog", name="Calendario")
    dia = hoja.get_by_role("button", name=re.compile(r", Actividad: Carrera$"))
    expect(dia).to_have_class(re.compile(r"calendario-con-actividad"))  # relleno de tinta con el icono del deporte
    expect(dia.locator(".calendario-icono")).to_be_visible()
    dia.click()
    expect(hoja.get_by_role("link", name=re.compile(r"Carrera.*0,26 km"))).to_have_attribute("href", re.compile(r"^/cardio/"))
    hoja.get_by_role("button", name="Cerrar").click()
    expect(hoja).to_have_count(0)
    expect(pg.get_by_role("button", name="Ver todas")).to_be_visible()
    pg.get_by_role("button", name="Ver todas").click()

    mas(pg, "Importar")
    pg.locator('input[type="file"]').set_input_files({"name": "incorrecto.gpx", "mimeType": "text/plain", "buffer": b"ejemplo"})
    expect(pg.get_by_role("alert")).to_have_text("No es un archivo GPX.")
    pg.locator('input[type="file"]').set_input_files(str(EJEMPLOS / "retiro.gpx"))
    expect(pg.get_by_role("radio", name="Carrera")).to_be_checked()
    pg.get_by_role("button", name="Guardar actividad").click()
    expect(pg.get_by_role("heading", name="Mejores marcas")).to_be_visible()

    # Envío multipart como el del manifiesto. El worker guarda el archivo y redirige.
    with pg.expect_navigation(url="**/cardio/importar?archivo=*"):
        pg.evaluate("""(texto) => {
          const formulario = document.createElement("form");
          formulario.action = "/cardio/compartir";
          formulario.method = "POST";
          formulario.enctype = "multipart/form-data";
          const campo = document.createElement("input");
          campo.type = "file";
          campo.name = "actividad";
          const archivos = new DataTransfer();
          archivos.items.add(new File([texto], "paseo.tcx", { type: "application/vnd.garmin.tcx+xml" }));
          campo.files = archivos.files;
          formulario.append(campo);
          document.body.append(formulario);
          formulario.submit();
        }""", (EJEMPLOS / "paseo.tcx").read_text())
    expect(pg.get_by_role("radio", name="Caminata")).to_be_checked()
    pg.reload()
    expect(pg.get_by_role("radio", name="Caminata")).to_be_checked()
    pg.get_by_role("button", name="Guardar actividad").click()
    expect(pg.get_by_role("heading", name="Mejores marcas")).to_be_visible()
    pestana(pg, "Actividad")
    expect(pg.get_by_role("tablist", name="Actividad").get_by_role("tab", name="Correr")).to_have_attribute("aria-selected", "true")  # la de la última
    expect(pg.get_by_role("heading", name="Distancia")).to_be_visible()
    expect(pg.get_by_role("heading", name="Récords personales")).to_be_visible()
    # Mapa de calor: las salidas con trazado, primero en SVG y con el mapa de Madrid encima si lo hay.
    calor = pg.get_by_role("region", name="Tus rutas")
    expect(calor.locator(".linea-calor").first).to_be_attached()
    expect(calor).to_contain_text("3 salidas")
    calor.scroll_into_view_if_needed()
    try:
        expect(calor.locator(".mapa-calor.con-mapa")).to_be_visible(timeout=15_000)
        con_mapa = "con mapa"
    except AssertionError:
        con_mapa = "sin mapa"
    pg.wait_for_timeout(500)
    calor.screenshot(path=str(Path(OUT) / f"{TEMA}-cardio-calor.png"))
    print("Mapa de calor:", con_mapa)
    pg.wait_for_timeout(700)
    pg.screenshot(path=str(Path(OUT) / f"{TEMA}-cardio-progreso.png"), full_page=True)
    assert not errores, errores
    print(f"Cardio en {TEMA}: grabación, recuperación, detalle, calendario, importación y récords en verde")
