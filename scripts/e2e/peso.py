"""Recorrido de un solo peso: el peso del gym de la dueña del móvil pasa a nutrición una vez y se
borra de los ajustes; después el gym y Perfil usan el último peso de nutrición. Las medidas se escriben en «Cuerpo y
progreso», también las de otros días, y sin conexión se guardan al volver.

Uso: scripts/e2e/todo.py <capturas> peso
"""
import re
import sys
import time
from datetime import timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import abrir_mas, completar, entrar, ir_perfil, pestana, quieta, sin_fotos_externas, vigilar_consola
import sembrar

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []
sin_red = {"activo": False}  # los fallos de red del tramo sin conexión no son errores

LEER_AJUSTES = """async () => {
  const db = await new Promise((ok, mal) => { const r = indexedDB.open("opengains"); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  const leer = (tabla, clave) => new Promise((ok) => { const r = db.transaction(tabla).objectStore(tabla).get(clave); r.onsuccess = () => ok(r.result); });
  const dueno = (await leer("meta", "perfilDelMovil")).valor;
  const a = await leer("ajustes", dueno);
  db.close();
  return { dueno, ajustes: a ?? null };
}"""

PONER_PESO = """async (kg) => {
  const db = await new Promise((ok, mal) => { const r = indexedDB.open("opengains"); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  const leer = (tabla, clave) => new Promise((ok) => { const r = db.transaction(tabla).objectStore(tabla).get(clave); r.onsuccess = () => ok(r.result); });
  const dueno = (await leer("meta", "perfilDelMovil")).valor;
  const a = await leer("ajustes", dueno);
  await new Promise((ok) => { const t = db.transaction("ajustes", "readwrite"); t.objectStore("ajustes").put({ ...a, perfilId: dueno, pesoCorporal: kg, actualizado: Date.now() }); t.oncomplete = ok; });
  db.close();
}"""


def pesos(c):
    return sorted(c.api("GET", f"/weight?user_id={c.uid}"), key=lambda m: m["measured_on"])


def esperar(condicion, que):
    for _ in range(60):
        if condicion():
            return
        time.sleep(0.5)
    raise AssertionError(que)


email = f"peso-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
hoy = sembrar.hoy()
c.objetivos(hoy - timedelta(days=7))

with sync_playwright() as p:
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email})
    pg = ctx.new_page()
    vigilar_consola(pg, errores, activo=lambda: not sin_red["activo"])
    sin_fotos_externas(pg)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)

    # Un peso del gym de antes de la fusión: pasa a nutrición y desaparece de los ajustes
    pg.evaluate(PONER_PESO, 81.5)
    pg.reload()  # escrito por fuera de Dexie: la app lo ve al abrir
    esperar(lambda: [float(m["weight_kg"]) for m in pesos(c)] == [81.5], "el peso local no ha llegado a nutrición")
    assert pesos(c)[0]["measured_on"] == hoy.isoformat()
    esperar(lambda: pg.evaluate(LEER_AJUSTES)["ajustes"]["pesoCorporal"] is None, "el peso local no se ha borrado")

    # Perfil muestra el de nutrición y su fila lleva a «Cuerpo y progreso», donde se corrige
    ir_perfil(pg)
    fila = pg.get_by_role("link", name=re.compile(r"^Peso corporal [\d,]+ kg$"))
    expect(fila).to_contain_text("81,5 kg")

    fila.click()
    expect(pg).to_have_url(BASE + "/progreso")
    quieta(pg)
    pg.get_by_role("link", name="Completar", exact=True).click()
    quieta(pg)
    completar(pg, {"Peso": "8"})
    expect(pg.get_by_role("alert")).to_have_text("Entre 20 y 400 kg.")
    pg.wait_for_timeout(600)
    pg.screenshot(path=str(OUT / f"{TEMA}-a6-peso-de-hoy.png"))
    completar(pg, {"Peso": "80,8"})
    expect(pg.get_by_role("heading", name="Cuerpo y progreso")).to_be_visible()
    ir_perfil(pg)
    expect(fila).to_contain_text("80,8 kg")
    esperar(lambda: float(pesos(c)[-1]["weight_kg"]) == 80.8, "el peso no ha llegado a nutrición")
    assert pg.evaluate(LEER_AJUSTES)["ajustes"]["pesoCorporal"] is None

    # El porcentaje de los ejercicios con peso corporal, aparte y sin el peso
    pg.get_by_role("button", name="Peso corporal en ejercicios", exact=False).click()
    hoja = pg.get_by_role("dialog", name="Peso corporal en ejercicios")
    expect(hoja.locator("input[name=peso]")).to_have_count(0)
    hoja.locator("input[name=porcentaje]").fill("90")
    hoja.get_by_role("button", name="Guardar").click()
    expect(pg.get_by_role("button", name="Peso corporal en ejercicios", exact=False)).to_contain_text("90 %")
    pg.screenshot(path=str(OUT / f"{TEMA}-a5-perfil.png"))

    # El «+» ya no tiene «Pesarse» y su dirección lleva a Cuerpo y progreso
    expect(abrir_mas(pg).get_by_role("link", name="Pesarse")).to_have_count(0)
    pg.keyboard.press("Escape")

    # Completar otro día, escrito a mano: también la grasa, primero fuera de rango
    semana = (hoy - timedelta(days=7)).isoformat()
    c.api("PUT", "/weight", {"user_id": c.uid, "measured_on": semana, "weight_kg": 81.9})
    pg.goto(BASE + "/pesarse")
    expect(pg).to_have_url(BASE + "/progreso")
    pg.get_by_role("link", name="Completar", exact=True).click()
    expect(pg.get_by_role("heading", name="Completar medida")).to_be_visible()
    quieta(pg)
    pg.screenshot(path=str(OUT / f"{TEMA}-a7-completar.png"))
    completar(pg, {"Grasa": "80", "Músculo": "39,2"}, dia=semana)
    expect(pg.get_by_text("Entre 2 y 75 %.")).to_be_visible()
    pg.screenshot(path=str(OUT / f"{TEMA}-a7-completar-error.png"))
    completar(pg, {"Grasa": "20,1"})
    expect(pg.get_by_role("heading", name="Cuerpo y progreso")).to_be_visible()
    m = next(x for x in pesos(c) if x["measured_on"] == semana)
    assert float(m["weight_kg"]) == 81.9 and float(m["body_fat_pct"]) == 20.1 and float(m["muscle_pct"]) == 39.2 and m["amr_kcal"] is None, m
    # El detalle es el de la última completada, con su fecha
    detalle = pg.get_by_role("region", name="Detalle")
    expect(detalle).to_contain_text("39,2")
    expect(detalle).not_to_contain_text("AMR")

    # Sin conexión: se guarda en el móvil y se envía al volver, sin perder el peso
    quieta(pg)
    sin_red["activo"] = True
    ctx.set_offline(True)
    pg.get_by_role("link", name="Completar", exact=True).click()
    quieta(pg)
    completar(pg, {"Agua": "55,2", "Músculo": "40,1", "Hueso": "3,3", "BMR": "1790", "AMR": "2680"})
    expect(pg.get_by_text("Sin conexión: se guardará al volver.")).to_be_visible()
    time.sleep(1)
    assert pesos(c)[-1]["muscle_pct"] is None
    ctx.set_offline(False)
    esperar(lambda: pesos(c)[-1]["amr_kcal"] == 2680, "la medida sin conexión no se ha enviado al volver")
    sin_red["activo"] = False
    m = pesos(c)[-1]
    assert (float(m["weight_kg"]), float(m["body_water_pct"]), float(m["muscle_pct"]), float(m["bone_kg"]), m["bmr_kcal"]) == (80.8, 55.2, 40.1, 3.3, 1790), m
    expect(detalle).to_contain_text("2.680")
    expect(pg.get_by_role("link", name="Completar", exact=True)).to_have_count(0)
    expect(pg.get_by_role("link", name="Editar detalle")).to_be_visible()
    foto_cuerpo = OUT / f"{TEMA}-a8-cuerpo.png"
    pg.wait_for_timeout(900)
    pg.screenshot(path=str(foto_cuerpo), full_page=True)
    pg.get_by_role("button", name="Volver").click()

    # Comida › Progreso ya no tiene su «+»: enseña la última
    pestana(pg, "Comida")
    pg.get_by_role("tab", name="Progreso").click()
    expect(pg.get_by_text("Último: 80,8 kg", exact=False)).to_be_visible()
    expect(pg.get_by_role("button", name="Registrar peso")).to_have_count(0)

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
