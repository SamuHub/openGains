"""Recordatorio para pesarse: elegir día y hora en Perfil › Avisos, suscribir el móvil a Web Push y ver
«Toca pesarte» en Inicio ese día hasta que haya una pesada de hoy.

Chromium sin ventana no tiene servicio de push: el recorrido sustituye `pushManager` por uno falso y comprueba que la
suscripción llega a la API. El aviso en sí (service worker) solo se prueba en el iPhone.

Uso: scripts/e2e/todo.py <capturas> recordatorio
"""
import os
import subprocess
import sys
import time
from datetime import timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import completar, entrar, ir_perfil, pestana, quieta, vigilar_consola
import sembrar

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []
DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
LETRAS = ["L", "M", "X", "J", "V", "S", "D"]
ENDPOINT = f"https://push.example/e2e-{TEMA}-{int(time.time())}"

# pushManager falso: guarda las opciones de la suscripción y devuelve una con claves válidas.
PUSH_FALSO = """
(() => {
  const sub = { endpoint: "%s", toJSON() { return { endpoint: this.endpoint, expirationTime: null,
    keys: { p256dh: "B" + "A".repeat(86), auth: "Q".repeat(22) } }; } };
  const registro = { pushManager: { getSubscription: async () => null,
    subscribe: async (o) => { window.__suscripcion = { clave: o.applicationServerKey.length, visible: o.userVisibleOnly }; return sub; } } };
  Object.defineProperty(navigator.serviceWorker, "ready", { get: () => Promise.resolve(registro) });
  // Chromium sin ventana dice «denied» aunque el contexto conceda el permiso; en el móvil aún no se ha preguntado.
  Object.defineProperty(Notification, "permission", { get: () => "default" });
})();
""" % ENDPOINT


def foto(pg, nombre):
    pg.wait_for_timeout(900)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"), full_page=True)
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def psql(consulta):
    r = subprocess.run(["docker", "exec", os.environ["PG_PRUEBAS"], "psql", "-U", "postgres", "-d", os.environ["E2E_BASE"], "-tAc", consulta],
                       capture_output=True, text=True, check=True)
    return r.stdout.strip()


email = f"recordatorio-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
hoy = sembrar.hoy()
c.api("POST", "/onboarding/complete", {
    "mode": "calculate", "effective_from": (hoy - timedelta(days=30)).isoformat(),
    "profile": {"objective": "maintain", "adjustment": 0, "age": 30, "equation": "male", "height_cm": 180, "weight_kg": 80,
                "activity": "sitting", "trainings_per_week": 0},
    "goals": {"calories": 2136, "protein": 128, "carbohydrates": 277, "fat": 64, "fiber": 30}})
c.api("POST", "/onboarding/weekly", {"effective_from": hoy.isoformat(), "maintenance_calories": 2136})
c.api("PUT", "/weight", {"user_id": c.uid, "measured_on": (hoy - timedelta(days=3)).isoformat(), "weight_kg": 79.4})

with sync_playwright() as p:
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email},
        permissions=["notifications"])
    ctx.add_init_script(PUSH_FALSO)
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    cuerpo = pg.locator("main.inicio").get_by_role("region", name="Cuerpo", exact=True)
    expect(cuerpo).to_contain_text("79,4")
    # Sin recordatorio guardado, el día de pesarse es el lunes.
    expect(cuerpo.get_by_role("link", name="Toca pesarte")).to_have_count(1 if hoy.weekday() == 0 else 0)

    # Perfil › Avisos: apagado; se activa para hoy a las 21:30.
    ir_perfil(pg)
    fila = pg.get_by_role("button", name="Recordatorio para pesarse Apagado")
    expect(fila).to_be_visible()
    fila.click()
    hoja = pg.locator(".hoja")
    expect(hoja).to_contain_text("Descalzo, con los pies secos")
    expect(hoja.get_by_role("radio", name="L")).to_have_attribute("aria-checked", "true")
    expect(hoja.get_by_label("Hora")).to_have_value("08:00")
    foto(pg, "r1-hoja")
    hoja.get_by_text("Avisarme", exact=True).click()
    expect(hoja.get_by_role("switch", name="Avisarme")).to_be_checked()
    hoja.get_by_role("radio", name=LETRAS[hoy.weekday()], exact=True).click()
    hoja.get_by_label("Hora").fill("21:30")
    foto(pg, "r2-hoja-lista")
    hoja.get_by_role("button", name="Guardar").click()
    expect(pg.get_by_role("button", name=f"Recordatorio para pesarse {DIAS[hoy.weekday()]}, 21:30")).to_be_visible()
    assert pg.evaluate("window.__suscripcion") == {"clave": 65, "visible": True}, pg.evaluate("window.__suscripcion")

    # En la API: el recordatorio con la zona del móvil y su próximo aviso, y la suscripción de este móvil.
    fila_db = psql(f"select a.activo, a.dia, a.hora, a.zona, a.proximo is not null from avisos a join suscripciones_push s using (perfil_id) where s.endpoint = '{ENDPOINT}'")
    assert fila_db == f"t|{(hoy.weekday() + 1) % 7}|21:30|Europe/Madrid|t", fila_db

    # Al reabrir la hoja, lo guardado.
    pg.get_by_role("button", name=f"Recordatorio para pesarse {DIAS[hoy.weekday()]}, 21:30").click()
    expect(hoja.get_by_role("switch", name="Avisarme")).to_be_checked()
    expect(hoja.get_by_role("radio", name=LETRAS[hoy.weekday()], exact=True)).to_have_attribute("aria-checked", "true")
    pg.keyboard.press("Escape")

    # Inicio: hoy toca pesarse y la última pesada es de hace tres días.
    pestana(pg, "Inicio")
    toca = cuerpo.get_by_role("link", name="Toca pesarte")
    expect(toca).to_have_attribute("href", "/progreso")
    foto(pg, "r3-inicio")
    cuerpo.screenshot(path=str(OUT / f"{TEMA}-r3-cuerpo.png"))

    # Tocar el aviso con la app abierta: el service worker manda ir a «Cuerpo y progreso».
    pg.evaluate("navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'IR', url: '/progreso' } }))")
    expect(pg).to_have_url(BASE + "/progreso")
    quieta(pg)

    # Sin medida de hoy, «Añadir medida» la escribe entera. Con ella, ya no toca.
    pg.get_by_role("link", name="Añadir medida").click()
    expect(pg.get_by_role("heading", name="Añadir medida")).to_be_visible()
    quieta(pg)
    pg.wait_for_timeout(600)
    foto(pg, "r4-medida")
    completar(pg, {"Peso": "79,1", "Grasa": "21,3"})
    expect(pg.get_by_role("link", name="Completar", exact=True)).to_be_visible()
    m = next(x for x in c.api("GET", f"/weight?user_id={c.uid}") if x["measured_on"] == hoy.isoformat())
    assert (float(m["weight_kg"]), float(m["body_fat_pct"]), m["source"]) == (79.1, 21.3, None), m
    pg.goto(BASE + "/")
    expect(cuerpo).to_contain_text("79,1")
    expect(cuerpo.get_by_role("link", name="Toca pesarte")).to_have_count(0)

    # Apagarlo: la fila dice «Apagado» y la API deja de programarlo.
    ir_perfil(pg)
    pg.get_by_role("button", name=f"Recordatorio para pesarse {DIAS[hoy.weekday()]}, 21:30").click()
    expect(hoja.get_by_role("switch", name="Avisarme")).to_be_checked()
    pg.wait_for_timeout(600)  # que la hoja termine de subir
    hoja.get_by_text("Avisarme", exact=True).click()
    expect(hoja.get_by_role("switch", name="Avisarme")).not_to_be_checked()
    hoja.get_by_role("button", name="Guardar").click()
    expect(pg.get_by_role("button", name="Recordatorio para pesarse Apagado")).to_be_visible()
    fila_db = psql(f"select a.activo, a.proximo is null from avisos a join suscripciones_push s using (perfil_id) where s.endpoint = '{ENDPOINT}'")
    assert fila_db == "f|t", fila_db

if errores:
    print("\n".join(errores))
    sys.exit(1)
print("ok")
