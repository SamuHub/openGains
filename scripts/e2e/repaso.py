"""Recorrido de resúmenes al estilo Wrapped.

Con el reloj del navegador en el domingo a las 21:00, Inicio avisa del resumen de la semana. Se abre, avanza solo
(barra de 7 s), se pasa tocando a la derecha y se vuelve tocando a la izquierda; recorre gym, volumen, récords,
actividad, deporte, comida y peso y acaba con la frase. Al cerrarlo, el aviso desaparece. Al final de Inicio
se abren el del mes y, con el reloj el 31 de diciembre y movimiento reducido, el del año (sin avanzar solo).

Uso: scripts/e2e/todo.py <capturas> repaso
"""
import json
import subprocess
import sys
import tempfile
import time
import uuid
from datetime import datetime, timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, quieta, sin_fotos_externas, vigilar_consola
import sembrar

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []

with tempfile.TemporaryDirectory() as d:
    subprocess.run([sys.executable, str(Path(__file__).with_name("datos_demo.py")), f"{d}/demo.json"], check=True, capture_output=True)
    demo = json.loads(Path(f"{d}/demo.json").read_text())["datos"]

hoy = sembrar.hoy()
domingo = hoy + timedelta(days=6 - hoy.weekday())
# En los días de fin de año, Inicio ofrece el resumen del año en lugar del de la semana.
while (domingo.month, domingo.day) >= (12, 28) or (domingo.month, domingo.day) <= (1, 7):
    domingo -= timedelta(days=7)
lunes = domingo - timedelta(days=6)
ms = lambda dia, h, m=0: int(datetime(dia.year, dia.month, dia.day, h, m, tzinfo=sembrar.MADRID).timestamp() * 1000)


def actividad(dia, deporte, minutos, metros, desnivel=0):
    inicio = ms(dia, 8)
    return {"id": str(uuid.uuid4()), "deporte": deporte, "inicio": inicio, "fin": inicio + minutos * 60_000, "duracion": minutos * 60,
            "enMovimiento": minutos * 60, "distancia": metros, "desnivel": desnivel, "kcal": None,
            "fuente": "manual" if deporte == "bloque" else "gps", "nota": "", "sensacion": None, "parciales": [], "mejoresMarcas": [],
            "actualizado": inicio}


demo["actividades"] = [
    actividad(lunes - timedelta(days=5), "carrera", 30, 5000, 30),
    actividad(lunes + timedelta(days=1), "carrera", 32, 5600, 40),
    actividad(lunes + timedelta(days=3), "carrera", 52, 9200, 95),
    actividad(lunes + timedelta(days=5), "bloque", 90, 0),
]

METER = """async ([datos]) => {
  const db = await new Promise((ok, mal) => { const r = indexedDB.open("opengains"); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  const dueno = await new Promise((ok) => { const r = db.transaction("meta").objectStore("meta").get("perfilDelMovil"); r.onsuccess = () => ok(r.result.valor); });
  await new Promise((ok, mal) => {
    const t = db.transaction(["sesiones", "bloques", "series", "actividades"], "readwrite");
    for (const s of datos.sesiones) t.objectStore("sesiones").put({ ...s, perfilId: dueno });
    for (const b of datos.bloques) t.objectStore("bloques").put({ ...b, perfilId: dueno });
    for (const s of datos.series) t.objectStore("series").put(s);
    for (const a of datos.actividades) t.objectStore("actividades").put({ ...a, perfilId: dueno });
    t.oncomplete = ok; t.onerror = () => mal(t.error);
  });
  db.close();
}"""

email = f"repaso-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
c.objetivos(lunes - timedelta(days=60), calorias=2100)
for i, gramos in enumerate([250, 300, 220, 260, 240]):
    dia = lunes + timedelta(days=i)
    c.comida("lunch", dia, "14:00", [("arroz", gramos), ("pechuga de pollo", 200)])
    c.comida("dinner", dia, "21:00", [("pan integral", 120), ("merluza", 180)])
for dia, kg in [(lunes - timedelta(days=2), 80.2), (lunes + timedelta(days=2), 79.8), (domingo, 79.4)]:
    c.api("PUT", "/weight", {"user_id": c.uid, "measured_on": dia.isoformat(), "weight_kg": kg})


def contexto(p, cuando, reducir=False):
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email},
        reduced_motion="reduce" if reducir else "no-preference")
    # Solo se adelanta la fecha: el reloj falso de Playwright también frena requestAnimationFrame y las animaciones.
    ctx.add_init_script("""(() => { const D = Date, desfase = %d - D.now();
      class F extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + desfase); } static now() { return D.now() + desfase; } }
      globalThis.Date = F; })()""" % int(cuando.timestamp() * 1000))
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    sin_fotos_externas(pg)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    return pg


def derecha(pg):
    pg.mouse.click(300, 500)
    pg.wait_for_timeout(1700)


with sync_playwright() as p:
    pg = contexto(p, datetime(domingo.year, domingo.month, domingo.day, 21, 0, tzinfo=sembrar.MADRID))
    pg.evaluate(METER, [demo])
    pg.goto(BASE + "/")

    # Inicio avisa del resumen de la semana
    aviso = pg.get_by_role("region", name="Wrapped", exact=True)
    expect(aviso).to_contain_text("Tu semana")
    pg.wait_for_timeout(600)
    pg.screenshot(path=str(OUT / f"{TEMA}-r0-inicio.png"))
    aviso.get_by_role("link").click()
    expect(pg).to_have_url(f"{BASE}/repaso/semana/{lunes.isoformat()}")
    expect(pg.locator(".diapositiva-portada")).to_be_visible()
    expect(pg.locator(".repaso-titulo")).to_have_text("Tu semana.")
    pg.wait_for_timeout(1200)
    pg.screenshot(path=str(OUT / f"{TEMA}-r1-portada.png"))

    # Avanza sola a los 7 s
    expect(pg.locator(".diapositiva-dias")).to_be_visible(timeout=10_000)
    expect(pg.locator(".diapositiva-dias")).to_contain_text("Días en movimiento")
    pg.wait_for_timeout(1700)
    pg.screenshot(path=str(OUT / f"{TEMA}-r2-dias.png"))

    # Tocar a la izquierda vuelve; a la derecha avanza
    pg.mouse.click(40, 500)
    expect(pg.locator(".diapositiva-portada")).to_be_visible()
    derecha(pg)
    expect(pg.locator(".diapositiva-dias")).to_be_visible()

    # Para recorrerlas a mano sin que avancen solas mientras se hacen las capturas
    pg.emulate_media(reduced_motion="reduce")
    vistas = []
    for _ in range(12):
        derecha(pg)
        sec = pg.locator(".repaso-diapositiva")
        clase = sec.get_attribute("class").split("diapositiva-")[-1]
        vistas.append(clase)
        pg.screenshot(path=str(OUT / f"{TEMA}-r3-{len(vistas)}-{clase}.png"))
        if clase == "frase":
            break
    print("diapositivas:", vistas)
    for falta in ["gym", "volumen", "records", "actividad", "deporte", "comida", "peso", "frase"]:
        if falta not in vistas:
            errores.append(f"falta la diapositiva {falta}")
    expect(pg.locator(".diapositiva-gym")).to_have_count(0)
    frase = pg.locator(".repaso-frase p")
    if not (frase.inner_text().startswith("«") and frase.inner_text().endswith("»")):
        errores.append(f"frase sin comillas: {frase.inner_text()}")
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append("scroll horizontal")

    # «Otra vez» vuelve a la portada; Cerrar vuelve a Inicio y el aviso ya no sale
    pg.emulate_media(reduced_motion="no-preference")
    pg.get_by_role("button", name="Otra vez").click()
    expect(pg.locator(".diapositiva-portada")).to_be_visible()
    for _ in range(12):
        if pg.locator(".diapositiva-frase").count():
            break
        derecha(pg)
    pg.get_by_role("button", name="Cerrar", exact=True).last.click()
    expect(pg).to_have_url(f"{BASE}/")
    expect(pg.get_by_role("region", name="Wrapped", exact=True)).to_have_count(0)

    # Al final de Inicio, los Wrappeds; el mes abre su calendario
    lista = pg.get_by_role("region", name="Wrappeds")
    expect(lista.get_by_role("link").first).to_be_visible()
    quieta(pg)
    pg.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{TEMA}-r4-wrappeds.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append("Inicio: scroll horizontal")
    mes = lista.get_by_role("link").filter(has_text="Mes").first
    mes.click()
    expect(pg.locator(".diapositiva-portada")).to_be_visible()
    if "/repaso/mes/" not in pg.url:
        errores.append(f"el mes abre {pg.url}")
    derecha(pg)
    expect(pg.locator(".repaso-dias-mes")).to_be_visible()
    pg.wait_for_timeout(600)
    pg.screenshot(path=str(OUT / f"{TEMA}-r5-mes-dias.png"))
    pg.context.close()

    # El año, el 31 de diciembre a las 21:00 y con movimiento reducido: no avanza solo
    fin = datetime(domingo.year, 12, 31, 21, 0, tzinfo=sembrar.MADRID)
    pg = contexto(p, fin, reducir=True)
    pg.evaluate(METER, [demo])
    pg.goto(BASE + "/")
    aviso = pg.get_by_role("region", name="Wrapped", exact=True)
    expect(aviso).to_contain_text(f"Tu {fin.year}")
    aviso.get_by_role("link").click()
    expect(pg.locator(".diapositiva-portada")).to_be_visible()
    pg.wait_for_timeout(8000)
    expect(pg.locator(".diapositiva-portada")).to_be_visible()
    derecha(pg)
    expect(pg.locator(".repaso-dias-año")).to_be_visible()
    pg.screenshot(path=str(OUT / f"{TEMA}-r6-año-dias.png"))
    pg.context.close()

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
