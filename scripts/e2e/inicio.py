"""Recorrido de Inicio: mapa muscular semanal y entreno en curso, la comida con sus macros
y el gasto estimado del día, y la tendencia de peso; cada módulo lleva a su sección.

Uso: scripts/e2e/todo.py <capturas> inicio
"""
import re
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, mas, pestana, sin_fotos_externas, vigilar_consola
import sembrar

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []


def foto(pg, nombre):
    pg.wait_for_timeout(900)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"), full_page=True)
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


email = f"inicio-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
hoy = sembrar.hoy()
# Plan calculado: hombre de 30 años, 180 cm, sentado; el gasto usa el último peso (79 kg): basal 1770 × 1,2 = 2124 kcal
c.api("POST", "/onboarding/complete", {
    "mode": "calculate", "effective_from": (hoy - timedelta(days=30)).isoformat(),
    "profile": {"objective": "maintain", "adjustment": 0, "age": 30, "equation": "male", "height_cm": 180, "weight_kg": 80,
                "activity": "sitting", "trainings_per_week": 0},
    "goals": {"calories": 2136, "protein": 128, "carbohydrates": 277, "fat": 64, "fiber": 30}})
# Ya recalculado esta semana, para que la web no cambie el objetivo durante el recorrido
c.api("POST", "/onboarding/weekly", {"effective_from": hoy.isoformat(), "maintenance_calories": 2136})
f = c.api("POST", "/foods/custom", {"user_id": c.uid, "display_name": "Plato de prueba", "calories_per_100g": 400,
                                    "protein_per_100g": 20, "carbohydrates_per_100g": 50, "fat_per_100g": 10})
logged = datetime.combine(hoy, datetime.strptime("00:05", "%H:%M").time(), sembrar.MADRID).isoformat()
c.api("POST", "/meals", {"user_id": c.uid, "meal_type": "breakfast", "logged_at": logged,
                         "items": [{"user_food_id": f["id"], "grams": 500, "quantity": 500, "unit": "g"}]})  # 2000 kcal
for dias, kg in [(20, 80.0), (2, 79.0)]:
    c.api("PUT", "/weight", {"user_id": c.uid, "measured_on": (hoy - timedelta(days=dias)).isoformat(), "weight_kg": kg})

with sync_playwright() as p:
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email})
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    sin_fotos_externas(pg)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)

    inicio = pg.locator("main.inicio")
    entreno = inicio.get_by_role("region", name="Entreno de hoy")
    mapa = entreno.get_by_role("link", name="Músculos de la semana", exact=False)
    expect(mapa).to_contain_text("Aún sin series esta semana")
    expect(mapa.get_by_role("img")).to_be_visible()
    comida = inicio.get_by_role("region", name="Comida", exact=True)
    expect(comida.locator(".inicio-total")).to_have_text("2.000 / 2.136 kcal")
    expect(comida.locator(".inicio-quedan")).to_have_text("Te quedan 136 kcal")
    expect(comida.locator(".macro-barra").first).to_contain_text("100 / 128 g")
    # Comido frente a gastado: la barra lleva el desglose en su etiqueta y, al lado, el balance de la semana
    expect(comida.locator(".balance")).to_have_attribute("aria-label", "Comido 2.000 kcal; gastado 2.124 kcal: base 2.124. Balance de la semana: −124 kcal.")
    expect(comida.locator(".balance-diferencia")).to_have_text("−124 kcal")
    # Cuerpo a todo el ancho: la última medida con su cambio y la curva de 8 semanas
    cuerpo = inicio.get_by_role("region", name="Cuerpo", exact=True)
    expect(cuerpo.locator(".cuerpo-cifra").first).to_contain_text("79 kg−1 kg")
    expect(cuerpo.locator(".cuerpo-cifra")).to_have_count(1)  # sin grasa medida, solo el peso
    expect(cuerpo.get_by_role("img", name="Peso de las últimas 8 semanas")).to_be_visible()
    foto(pg, "i1-inicio")

    # Cada módulo lleva a su sección
    mapa.click()
    expect(pg).to_have_url(BASE + "/gym")
    pestana(pg, "Inicio")
    comida.get_by_role("link").first.click()
    expect(pg).to_have_url(BASE + "/comida")
    pestana(pg, "Inicio")
    cuerpo.locator("a.inicio-comida-enlace").click()  # los días de pesarse hay otro enlace, «Toca pesarte»
    expect(pg).to_have_url(BASE + "/progreso")
    expect(pg.get_by_role("heading", name="Cuerpo y progreso", exact=True)).to_be_visible()
    # Debajo del cuerpo, el objetivo y el veredicto
    expect(pg.locator(".veredicto")).to_be_visible()
    expect(pg.locator(".veredicto-puntos li").first).to_be_visible()
    foto(pg, "i1b-progreso-veredicto")
    pestana(pg, "Inicio")

    # Un entreno corto: en curso y después terminado, con su gasto sumado al día
    mas(pg, "Entrenar")
    pg.get_by_role("button", name="Empezar entreno vacío").click()
    pg.get_by_role("button", name="Añadir ejercicio").click()
    pg.locator(".hoja").get_by_role("searchbox").fill("press de banca con barra")
    pg.locator(".hoja .fila-ej-btn", has_text="Press de banca con barra").first.click()
    pg.get_by_role("button", name="Añadir 1 ejercicio").click()
    fila = pg.locator(".ej").first.locator(".fila-serie:not(.cab)").first
    fila.locator(".celda").first.click()
    pg.locator(".teclas button", has_text="6").first.click()
    pg.locator(".teclas button", has_text="0").first.click()
    pg.get_by_role("button", name="Siguiente: repeticiones").click()
    pg.locator(".teclas button", has_text="8").first.click()
    pg.get_by_role("button", name="Ocultar").click()
    fila.get_by_role("button", name="Marcar serie como hecha").click()
    expect(fila.get_by_role("button", name="Serie hecha", exact=False)).to_be_visible()  # ya guardada
    pg.goto(BASE + "/")  # en el entreno no hay barra de pestañas
    expect(entreno).to_contain_text("En curso")
    foto(pg, "i2-en-curso")
    entreno.get_by_role("link", name="En curso", exact=False).click()
    pg.get_by_role("button", name="Terminar").click()
    descartar = pg.get_by_role("button", name="Terminar y descartarlas")
    if descartar.is_visible():
        descartar.click()
    expect(pg.get_by_text("Entreno terminado")).to_be_visible()
    pg.get_by_role("button", name="Hecho").click()
    pestana(pg, "Inicio")
    expect(entreno.get_by_role("link")).to_have_count(1)
    expect(mapa).to_contain_text("1 serie. 480 kg")
    expect(comida.locator(".balance")).to_have_attribute("aria-label", re.compile(r"entreno \d"))
    foto(pg, "i3-entreno-hecho")
    mapa.click()
    expect(pg.locator(".panel-mapa")).to_contain_text("1 serie. 480 kg")
    expect(pg.get_by_text("Movilidad")).to_have_count(0)
    pestana(pg, "Inicio")

    # El balance suma las kcal del cardio de la cuenta dueña del móvil.
    pg.evaluate("""async () => {
      const db = await new Promise((ok, mal) => {
        const r = indexedDB.open("opengains");
        r.onsuccess = () => ok(r.result);
        r.onerror = () => mal(r.error);
      });
      await new Promise((ok, mal) => {
        const tx = db.transaction(["meta", "actividades"], "readwrite");
        const meta = tx.objectStore("meta").get("perfilDelMovil");
        meta.onsuccess = () => {
          const ahora = Date.now();
          const inicio = new Date(ahora);
          inicio.setHours(0, 0, 0, 0);
          const base = { deporte: "carrera", inicio: Math.max(inicio.getTime(), ahora - 600000), fin: ahora, duracion: 600, enMovimiento: 600,
            distancia: 2000, desnivel: 0, fuente: "gps", nota: "", sensacion: null, parciales: [], mejoresMarcas: [], actualizado: ahora };
          const activ = tx.objectStore("actividades");
          activ.put({ ...base, id: "cardio-de-hoy", perfilId: meta.result.valor, kcal: 160 });
          activ.put({ ...base, id: "cardio-de-otra-persona", perfilId: "otra-persona", kcal: 400 });
        };
        tx.oncomplete = ok; tx.onerror = () => mal(tx.error);
      });
      db.close();
    }""")
    pg.reload()  # La escritura directa del recorrido no notifica a Dexie.
    expect(comida.locator(".balance")).to_have_attribute("aria-label", re.compile(r"actividad 160\."))
    cardio = inicio.get_by_role("region", name="Actividad", exact=True)
    expect(cardio).to_contain_text("2 km")
    expect(cardio.get_by_role("link")).to_have_attribute("href", "/cardio/cardio-de-hoy")  # sin Salud, solo la fila de la actividad
    expect(cardio.locator(".anillo-pasos")).to_have_count(0)
    foto(pg, "i4-cardio")

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
