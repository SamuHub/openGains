"""Mapa de cardio. Por defecto simula la ausencia del mapa y de las teselas.

Con el mapa generado y la PWA compilada, --real comprueba el callejero y la recarga sin conexión.
Uso: scripts/e2e/todo.py <capturas> mapa
     python scripts/e2e/mapa.py http://localhost:4173 <capturas> [claro] --real
"""
import re
import sys
import time
from datetime import datetime
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, sin_fotos_externas, vigilar_consola

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
REAL = "--real" in sys.argv[3:]
TEMA = "claro" if "claro" in sys.argv[3:] else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []
GPX = Path(__file__).parents[2] / "packages/core/src/cardio/ejemplos/retiro.gpx"


def polilinea(valores):
    """Igual que codificarTrazado (core/cardio/trazado.ts): diferencias en zigzag, en trozos de 5 bits."""
    out, previo = [], 0
    for v in valores:
        d, previo = v - previo, v
        z = -2 * d - 1 if d < 0 else 2 * d
        while True:
            trozo, z = z % 32, z // 32
            out.append(chr(trozo + (32 if z > 0 else 0) + 63))
            if z == 0:
                break
    return "".join(out)


texto = GPX.read_text()
crudos = re.findall(r'<trkpt lat="([\d.-]+)" lon="([\d.-]+)">\s*<ele>([\d.]+)</ele>\s*<time>([^<]+)</time>', texto)[::4]
puntos = [(int(datetime.fromisoformat(t.replace("Z", "+00:00")).timestamp() * 1000), float(la), float(lo), float(e)) for la, lo, e, t in crudos]
trazado = {"v": 1, "n": len(puntos), "t": polilinea([p[0] for p in puntos]), "lat": polilinea([round(p[1] * 1e6) for p in puntos]),
           "lon": polilinea([round(p[2] * 1e6) for p in puntos]), "ele": polilinea([round(p[3] * 10) for p in puntos]), "huecos": []}

PONER = """async ([trazado, inicio, fin]) => {
  const db = await new Promise((ok, mal) => { const r = indexedDB.open("opengains"); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  const dueno = await new Promise((ok) => { const r = db.transaction("meta").objectStore("meta").get("perfilDelMovil"); r.onsuccess = () => ok(r.result?.valor ?? "yo"); });
  const ahora = Date.now();
  await new Promise((ok, mal) => {
    const t = db.transaction(["actividades", "trazados"], "readwrite");
    t.objectStore("actividades").put({ id: "retiro", perfilId: dueno, deporte: "carrera", inicio, fin, duracion: (fin - inicio) / 1000, enMovimiento: 1570,
      distancia: 5206, desnivel: 21, kcal: 364, fuente: "archivo", nota: "Vuelta al Retiro", sensacion: null, parciales: [], mejoresMarcas: [], actualizado: ahora });
    t.objectStore("trazados").put({ id: "retiro", perfilId: dueno, actualizado: ahora, puntos: trazado });
    t.oncomplete = ok; t.onerror = () => mal(t.error);
  });
  db.close();
}"""

with sync_playwright() as p:
    ctx = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]).new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", service_workers="allow" if REAL else "block",
        extra_http_headers={"X-OpenGains-Email": f"mapa-{TEMA}-{time.time_ns()}@ejemplo.es"})
    pg = ctx.new_page()
    cargas: list[str] = []
    pg.on("request", lambda r: cargas.append(r.url))
    fase = {"fallo_esperado": False}
    vigilar_consola(pg, errores, activo=lambda: not fase["fallo_esperado"])
    sin_fotos_externas(pg)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    pg.evaluate(PONER, [trazado, puntos[0][0], puntos[-1][0]])

    if REAL:
        pg.evaluate("async () => { await navigator.serviceWorker.ready; }")
        pg.reload()
        pg.wait_for_function("navigator.serviceWorker.controller !== null")
    else:
        pg.route("**/mapas/mapa.json", lambda r: r.fulfill(status=204, body=""))

    pg.goto(BASE + "/cardio/retiro")
    expect(pg.get_by_role("heading", name="Vuelta al Retiro")).to_be_visible()
    figura = pg.locator("figure.mapa-ruta")
    expect(figura.locator("figcaption")).to_have_text("Mapa de la ruta de la carrera")
    expect(figura.locator(".linea-ruta")).to_have_attribute("d", re.compile(r"^M[\d.]+ [\d.]+L"))
    expect(figura.locator(".marca-mapa")).to_have_count(1)
    if REAL:
        expect(figura).to_have_class(re.compile(r"\bcon-mapa\b"))
        expect(figura.locator(".maplibregl-canvas")).to_be_visible()
        expect(figura.locator(".mapa-gl")).to_have_css("opacity", "1")
        pg.screenshot(path=str(OUT / f"{TEMA}-m3-callejero.png"))
        pg.wait_for_function("""async () => {
          const info = await caches.match("/mapas/mapa.json", { cacheName: "opengains-mapa-info-v1" });
          const cache = await caches.open("opengains-mapa-v1");
          return !!info && (await cache.keys()).length > 2;
        }""")
        fase["fallo_esperado"] = True  # La API queda fuera de la caché y falla al cortar la red.
        ctx.set_offline(True)
        pg.reload()
        expect(figura).to_have_class(re.compile(r"\bcon-mapa\b"))
        expect(figura.locator(".maplibregl-canvas")).to_be_visible()
        expect(figura.locator(".mapa-gl")).to_have_css("opacity", "1")
        pg.screenshot(path=str(OUT / f"{TEMA}-m4-callejero-sin-red.png"))
    else:
        pg.wait_for_timeout(1500)
        if any("maplibre" in u.lower() or "MapaGL" in u for u in cargas):
            errores.append("MapLibre se ha descargado sin haber mapa")
        pg.screenshot(path=str(OUT / f"{TEMA}-m1-ruta-sin-mapa.png"))

        # Mapa anunciado pero sin teselas (sin conexión y sin nada guardado): MapLibre se carga, falla y queda la ruta
        fase["fallo_esperado"] = True
        pg.unroute("**/mapas/mapa.json")
        pg.route("**/mapas/mapa.json", lambda r: r.fulfill(status=200, content_type="application/json", body='{"fecha":"20261211","recuadro":[-4.58,39.88,-3.05,41.17],"zoomMax":15}'))
        pg.route("**/mapas/mapa.pmtiles*", lambda r: r.fulfill(status=404, body=""))
        cargas.clear()
        pg.reload()
        for _ in range(60):  # la primera vez Vite prepara MapLibre (es grande) y recarga
            if any("mapa.pmtiles?v=20261211" in u for u in cargas):
                break
            pg.wait_for_timeout(500)
        else:
            errores.append("MapLibre no ha pedido las teselas con la fecha del mapa")
        pg.wait_for_timeout(1500)
        expect(figura.locator(".maplibregl-canvas")).to_have_count(0)  # al fallar se quita y queda la ruta
        expect(figura).not_to_have_class(re.compile(r"con-mapa"))
        expect(figura.locator(".linea-ruta")).to_be_visible()

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
