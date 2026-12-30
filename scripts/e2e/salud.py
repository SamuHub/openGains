"""Salud del iPhone: conectar HealthySync desde Perfil, recibir pasos con el token y verlos en Inicio
(con lo andado en el gasto) y en Actividad; recibir el peso y la grasa de la báscula y completar la medida a mano.

Uso: scripts/e2e/todo.py <capturas> salud
"""
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import completar, entrar, ir_perfil, pestana, quieta, vigilar_consola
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


def enviar(token, metricas, dispositivo="iphone-e2e"):
    """Lo que haría HealthySync: POST /api/apple-health/sync con el token."""
    cuerpo = {"device_id": dispositivo, "export_id": "e2e", "generated_at": datetime.now(sembrar.MADRID).isoformat(),
              "timezone": "Europe/Madrid", "source": "ios-healthkit", "schema_version": 2, "metrics": metricas, "workouts": [], "deletions": []}
    req = urllib.request.Request(BASE + "/api/apple-health/sync", method="POST", data=json.dumps(cuerpo).encode(),
                                 headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "X-Device-Id": dispositivo})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())


def muestra(id_, tipo, valor, unidad, dia, desde, hasta):
    a = datetime.combine(dia, datetime.strptime(desde, "%H:%M").time(), sembrar.MADRID)
    b = datetime.combine(dia, datetime.strptime(hasta, "%H:%M").time(), sembrar.MADRID)
    return {"id": id_, "type": tipo, "value": valor, "unit": unidad, "start_at": a.isoformat(), "end_at": b.isoformat(),
            "source_name": "iPhone", "metadata": {}}


email = f"salud-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
hoy = sembrar.hoy()
# Plan calculado: hombre de 30 años, 180 cm y 79 kg, basal 1770 kcal (como inicio.py).
c.api("POST", "/onboarding/complete", {
    "mode": "calculate", "effective_from": (hoy - timedelta(days=30)).isoformat(),
    "profile": {"objective": "maintain", "adjustment": 0, "age": 30, "equation": "male", "height_cm": 180, "weight_kg": 80,
                "activity": "sitting", "trainings_per_week": 0},
    "goals": {"calories": 2136, "protein": 128, "carbohydrates": 277, "fat": 64, "fiber": 30}})
# Ya recalculado esta semana, para que la web no cambie el objetivo durante el recorrido
c.api("POST", "/onboarding/weekly", {"effective_from": hoy.isoformat(), "maintenance_calories": 2136})
c.api("PUT", "/weight", {"user_id": c.uid, "measured_on": (hoy - timedelta(days=2)).isoformat(), "weight_kg": 79.0})

with sync_playwright() as p:
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email},
        permissions=["clipboard-read", "clipboard-write"])
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    inicio = pg.locator("main.inicio")
    comida = inicio.get_by_role("region", name="Comida", exact=True)
    # Sin pasos, el gasto es el de siempre: 1770 × 1,2.
    expect(comida.locator(".balance")).to_have_attribute("aria-label", "Comido 0 kcal; gastado 2.124 kcal: base 2.124.")
    expect(inicio.get_by_role("region", name="Actividad", exact=True)).to_have_count(0)

    # Perfil › Salud del iPhone: conectar y copiar el token.
    ir_perfil(pg)
    fila = pg.get_by_role("button", name="Salud del iPhone Sin conectar")
    expect(fila).to_be_visible()
    fila.click()
    hoja = pg.locator(".hoja")
    expect(hoja.get_by_role("link", name="Instalar HealthySync")).to_have_attribute("href", "https://apps.apple.com/app/healthysync/id6776575569")
    foto(pg, "s1-conectar")
    hoja.get_by_role("button", name="Conectar").click()
    campo_token = hoja.get_by_label("Token", exact=True)
    expect(campo_token).not_to_have_value("")
    token = campo_token.input_value()
    assert token.startswith("opengains_"), token
    expect(hoja.get_by_label("Dirección", exact=True)).to_have_value(BASE)
    hoja.get_by_role("button", name="Copiar token").click()
    expect(pg.get_by_text("Token copiado.")).to_be_visible()
    assert pg.evaluate("navigator.clipboard.readText()") == token
    foto(pg, "s2-token")
    hoja.get_by_role("button", name="Hecho").click()
    expect(pg.get_by_role("button", name="Salud del iPhone Conectado")).to_be_visible()

    # HealthySync envía: la prueba de conexión (vacía) y los pasos de hoy y de ayer.
    assert enviar(token, [])["ok"] is True
    ayer = hoy - timedelta(days=1)
    r = enviar(token, [
        muestra("hk:p1", "step_count", 6000, "count", hoy, "09:00", "10:00"),
        muestra("hk:m1", "distance_walking_running", 4.0, "km", hoy, "09:00", "10:00"),
        muestra("hk:p0", "step_count", 8000, "count", ayer, "18:00", "19:00"),
        muestra("hk:peso", "body_mass", 79, "kg", hoy, "08:00", "08:00"),
    ])
    assert r == {"ok": True, "received": 4, "duplicates": 0, "deleted": 0}, r
    pg.get_by_role("button", name="Salud del iPhone Conectado").click()
    expect(hoja).to_contain_text("Último envío hoy a las")
    foto(pg, "s3-conectado")
    pg.keyboard.press("Escape")

    # Inicio: pasos de hoy en Actividad y lo andado en el gasto: 1770 + 177 + 0,5 × 79 × 4 = 2105.
    pg.reload()
    pestana(pg, "Inicio")
    actividad = inicio.get_by_role("region", name="Actividad", exact=True)
    expect(actividad).to_contain_text("6.000")
    expect(actividad).to_contain_text("Pasos hoy")
    expect(comida.locator(".balance")).to_have_attribute("aria-label", re.compile(r"gastado 2\.105 kcal: base 1\.947, andado 158\."))
    foto(pg, "s4-inicio")

    # Actividad › Movimiento (sin actividades abre en ella): hoy con la distancia, por horas y aún sin objetivo.
    actividad.get_by_role("link").click()
    expect(pg).to_have_url(BASE + "/cardio?ver=movimiento")
    expect(pg.get_by_role("tab", name="Movimiento")).to_have_attribute("aria-selected", "true")
    hoy_ = pg.get_by_role("region", name="Hoy", exact=True)
    expect(hoy_.locator("dd").first).to_have_text("6.000")
    expect(hoy_.locator("dd").nth(1)).to_contain_text("4")
    expect(hoy_.get_by_role("img", name=re.compile("Pasos por horas de hoy"))).to_be_visible()
    expect(hoy_.get_by_role("progressbar")).to_have_count(0)
    semana = pg.get_by_role("region", name="Esta semana")
    media = "7.000" if hoy.weekday() > 0 else "6.000"
    expect(semana.locator("dd").first).to_have_text(media)
    foto(pg, "s5-movimiento")

    # Tres semanas de historial: ya hay objetivo (mediana de 30 días, redondeada a 500) y el año tiene casillas.
    historial = [7000 + (i * 1373) % 5000 for i in range(2, 22)]
    r = enviar(token, [muestra(f"hk:h{i}", "step_count", v, "count", hoy - timedelta(days=i), "12:00", "13:00")
                       for i, v in zip(range(2, 22), historial)])
    assert r["received"] == 20, r
    previos = sorted([8000, *historial])
    objetivo = round(previos[len(previos) // 2] / 500) * 500
    pg.reload()
    expect(hoy_.get_by_role("progressbar")).to_have_attribute("aria-valuemax", str(objetivo))
    expect(hoy_).to_contain_text(f"Faltan {objetivo - 6000:,}".replace(",", ".") if objetivo - 6000 >= 1000 else f"Faltan {objetivo - 6000}")
    anio = pg.get_by_role("region", name="El año")
    expect(anio.get_by_role("img", name=re.compile(r"Pasos del año: 22 días con datos"))).to_be_visible()
    lunes_hoy = hoy - timedelta(days=hoy.weekday())
    ayer_ = hoy - timedelta(days=1)
    semana_ayer = 25 - (lunes_hoy - (ayer_ - timedelta(days=ayer_.weekday()))).days // 7
    anio.locator(".anual-rejilla").nth(1).locator("i").nth(semana_ayer * 7 + ayer_.weekday()).click()
    expect(anio.get_by_role("status")).to_contain_text("8.000 pasos")
    pg.wait_for_timeout(4000)  # que las barras terminen de crecer
    foto(pg, "s5b-movimiento-anio")

    # Inicio, sin actividad hoy: el anillo de pasos frente al objetivo y, al lado, por horas.
    pestana(pg, "Inicio")
    objetivo_txt = f"{objetivo:,}".replace(",", ".")
    expect(actividad).to_contain_text(f"Objetivo {objetivo_txt}")
    expect(actividad.get_by_role("img", name=f"6.000 pasos de {objetivo_txt}")).to_be_visible()
    expect(actividad.get_by_role("img", name="Pasos por horas: 9 h 6.000")).to_be_visible()
    foto(pg, "s5c-inicio-objetivo")
    actividad.locator("..").screenshot(path=str(OUT / f"{TEMA}-s5c-tarjetas.png"))

    # Un deporte a mano a la misma hora que los pasos: ya no cuentan como andado.
    c_inicio = datetime.combine(hoy, datetime.strptime("09:00", "%H:%M").time(), sembrar.MADRID)
    pg.evaluate("""async ([inicio]) => {
      const abrir = indexedDB.open("opengains");
      const db = await new Promise((ok) => { abrir.onsuccess = () => ok(abrir.result); });
      const perfil = await new Promise((ok) => { const r = db.transaction("meta").objectStore("meta").get("perfilDelMovil"); r.onsuccess = () => ok(r.result.valor); });
      const a = { id: "dep-e2e", perfilId: perfil, deporte: "futbol", inicio, fin: inicio + 3600000, duracion: 3600, enMovimiento: 3600,
        distancia: 0, desnivel: 0, kcal: null, fuente: "manual", intensidad: 2, nota: "", sensacion: null, parciales: [], mejoresMarcas: [],
        actualizado: Date.now() };
      await new Promise((ok) => { const t = db.transaction("actividades", "readwrite"); t.objectStore("actividades").put(a); t.oncomplete = ok; });
    }""", [int(c_inicio.timestamp() * 1000)])
    pg.reload()  # La escritura directa del recorrido no notifica a Dexie.
    pestana(pg, "Inicio")
    # Fútbol normal, 1 h: (7 − 1) × 79 = 474 kcal; lo andado se queda en 0.
    expect(comida.locator(".balance")).to_have_attribute("aria-label", re.compile(r"gastado 2\.421 kcal: .*actividad 474\."))
    # La actividad de hoy sale en una fila debajo del anillo, que se queda.
    ultima = actividad.locator(".inicio-ultima")
    expect(ultima).to_contain_text("Fútbol")
    expect(ultima).to_contain_text("1 h")
    expect(ultima).to_have_attribute("href", "/cardio/dep-e2e")
    expect(actividad.get_by_role("img", name=f"6.000 pasos de {objetivo_txt}")).to_be_visible()
    foto(pg, "s6-con-deporte")
    actividad.locator("..").screenshot(path=str(OUT / f"{TEMA}-s6-tarjetas.png"))

    # Báscula: la pesada de hoy llegó con los pasos. Ahora llega su grasa, y otra de por la noche que no cuenta.
    r = enviar(token, [muestra("hk:grasa", "body_fat_percentage", 0.214, "percent", hoy, "08:00", "08:00"),
                       muestra("hk:noche", "body_mass", 80.6, "kg", hoy, "08:30", "08:30"),
                       muestra("hk:antes", "body_mass", 80.2, "kg", hoy - timedelta(days=7), "08:00", "08:00"),
                       muestra("hk:antesg", "body_fat_percentage", 22, "percent", hoy - timedelta(days=7), "08:00", "08:00")])
    assert r["received"] == 4, r
    medida = next(m for m in c.api("GET", f"/weight?user_id={c.uid}") if m["measured_on"] == hoy.isoformat())
    assert (float(medida["weight_kg"]), float(medida["body_fat_pct"]), medida["source"]) == (79, 21.4, "health"), medida
    ir_perfil(pg)
    pg.reload()
    pg.get_by_role("link", name="Peso corporal 79 kg").click()  # con Salud, la fila no deja escribirlo
    expect(pg).to_have_url(BASE + "/progreso")
    quieta(pg)
    ultima = pg.locator(".cuerpo-ultima")
    expect(ultima).to_contain_text("21,4 %")
    expect(ultima).to_contain_text("Media semanal, frente a la del")
    foto(pg, "s7-cuerpo")
    ultima.get_by_role("link", name="Completar").click()
    quieta(pg)
    expect(pg.locator(".completar-medida")).to_contain_text("21,4")
    expect(pg.locator(".completar-campo")).to_have_count(5)  # sin la grasa: la trae Salud
    foto(pg, "s8-completar")
    completar(pg, {"Agua": "55,2", "Músculo": "40,1", "Hueso": "3,3", "BMR": "1790", "AMR": "2680"})
    expect(pg.get_by_role("region", name="Detalle")).to_contain_text("2.680")
    foto(pg, "s9-cuerpo-completo")
    # Un reenvío de Salud no toca lo añadido a mano.
    enviar(token, [muestra("hk:peso", "body_mass", 79, "kg", hoy, "08:00", "08:00")])
    medida = next(m for m in c.api("GET", f"/weight?user_id={c.uid}") if m["measured_on"] == hoy.isoformat())
    assert float(medida["muscle_pct"]) == 40.1 and medida["amr_kcal"] == 2680 and float(medida["weight_kg"]) == 79, medida

if errores:
    print("\n".join(errores))
    sys.exit(1)
print("ok")
